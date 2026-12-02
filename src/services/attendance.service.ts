import { prisma } from '@/lib/db';
import { parseDateBounds } from '@/services/substitution.service';
import { dispatchTemplatedNotification } from '@/lib/notifications/adapters';

const VALID_STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'LEAVE'] as const;

export async function getSectionPeriodsForDate(
  sectionId: string,
  dateStr: string,
  academicYearId?: string | null
) {
  const { dayOfWeek } = parseDateBounds(dateStr);
  const targetYear = academicYearId
    ? await prisma.academicYear.findUnique({ where: { id: academicYearId } })
    : await prisma.academicYear.findFirst({ where: { isCurrent: true } });
  if (!targetYear) return { dayOfWeek, periods: [] };

  const published = await prisma.timetable.findFirst({
    where: {
      academicYearId: targetYear.id,
      sectionId,
      status: 'PUBLISHED',
    },
    include: {
      entries: {
        where: { dayOfWeek },
        include: {
          subject: { select: { id: true, name: true, code: true } },
          teacher: { include: { user: { select: { firstName: true, lastName: true } } } },
        },
        orderBy: { periodIndex: 'asc' },
      },
    },
  });

  if (!published) return { dayOfWeek, periods: [] };

  let periodDefs: Array<{ index: number; label: string; start: string; end: string }> = [];
  try {
    periodDefs = JSON.parse(published.periodsJson || '[]');
  } catch {
    periodDefs = [];
  }

  const periods = periodDefs.map((p) => {
    const entry = published.entries.find((e) => e.periodIndex === p.index);
    return {
      periodIndex: p.index,
      label: p.label,
      startTime: p.start,
      endTime: p.end,
      timetableEntryId: entry?.id || null,
      subjectName: entry?.subject?.name || 'Unscheduled',
      teacherName: entry ? `${entry.teacher.user.firstName} ${entry.teacher.user.lastName}` : null,
    };
  });

  return { dayOfWeek, timetableId: published.id, periods };
}

export async function saveAttendanceBatchAtomic(params: {
  schoolId?: string | null;
  academicYearId?: string | null;
  sectionId: string;
  dateStr: string;
  periodIndex?: number | null;
  timetableEntryId?: string | null;
  subjectId?: string | null;
  source?: 'MANUAL' | 'BIOMETRIC' | 'RFID';
  biometricDeviceId?: string | null;
  notifyParents?: boolean;
  records: Array<{ studentId: string; status: string; remarks?: string }>;
}) {
  const { dateKey, start, end } = parseDateBounds(params.dateStr);
  const periodIndex =
    params.periodIndex === null || params.periodIndex === undefined || params.periodIndex === 0
      ? null
      : Number(params.periodIndex);
  const source = params.source || 'MANUAL';

  const targetYear = params.academicYearId
    ? await prisma.academicYear.findUnique({ where: { id: params.academicYearId } })
    : await prisma.academicYear.findFirst({
        where: {
          isCurrent: true,
          ...(params.schoolId ? { OR: [{ schoolId: params.schoolId }, { schoolId: null }] } : {}),
        },
      });
  if (!targetYear) throw new Error('Selected academic year not found.');

  const section = await prisma.section.findUnique({
    where: { id: params.sectionId },
    include: { class: true },
  });
  if (!section) throw new Error('Selected section does not exist.');
  if (
    params.schoolId &&
    section.class.schoolId &&
    section.class.schoolId !== params.schoolId
  ) {
    throw new Error('Forbidden: Section belongs to another institution.');
  }

  let validTimetableEntryId: string | null = null;
  let resolvedSubjectId: string | null = params.subjectId || null;
  if (params.timetableEntryId) {
    const entry = await prisma.timetableEntry.findUnique({ where: { id: params.timetableEntryId } });
    if (entry && entry.sectionId === params.sectionId) {
      validTimetableEntryId = entry.id;
      if (!resolvedSubjectId) resolvedSubjectId = entry.subjectId;
    }
  }

  // Deduplicate incoming payload by studentId (last entry wins)
  const dedupedByStudent = new Map<string, { studentId: string; status: string; remarks?: string }>();
  for (const item of params.records) {
    if (!item.studentId) continue;
    dedupedByStudent.set(item.studentId, item);
  }

  const absentStudentIds: string[] = [];

  const { count: savedCount, createdCount, updatedCount } = await prisma.$transaction(async (tx) => {
    let count = 0;
    let created = 0;
    let updated = 0;

    for (const item of dedupedByStudent.values()) {
      const status = VALID_STATUSES.includes(item.status as any) ? item.status : 'PRESENT';

      // Strictly scope uniqueness by Institution/AcademicYear + Section + Student + Date + Session/Period
      const existingRows = await tx.attendanceRecord.findMany({
        where: {
          academicYearId: targetYear.id,
          studentId: item.studentId,
          sectionId: params.sectionId,
          date: { gte: start, lte: end },
          periodIndex: periodIndex,
        },
        orderBy: { createdAt: 'asc' },
      });

      const primary = existingRows[0];

      if (primary) {
        await tx.attendanceRecord.update({
          where: { id: primary.id },
          data: {
            status,
            remarks: item.remarks !== undefined ? (item.remarks.trim() || null) : primary.remarks,
            source,
            subjectId: resolvedSubjectId ?? primary.subjectId,
            biometricDeviceId: params.biometricDeviceId ?? primary.biometricDeviceId,
            timetableEntryId: validTimetableEntryId ?? primary.timetableEntryId,
          },
        });
        // Clean up any accidental legacy duplicate rows for the exact same slot
        if (existingRows.length > 1) {
          await tx.attendanceRecord.deleteMany({
            where: { id: { in: existingRows.slice(1).map((r) => r.id) } },
          });
        }
        updated++;
      } else {
        await tx.attendanceRecord.create({
          data: {
            academicYearId: targetYear.id,
            sectionId: params.sectionId,
            subjectId: resolvedSubjectId,
            studentId: item.studentId,
            date: start,
            periodIndex,
            timetableEntryId: validTimetableEntryId,
            status,
            source,
            biometricDeviceId: params.biometricDeviceId || null,
            remarks: item.remarks ? item.remarks.trim() || null : null,
          },
        });
        created++;
      }

      if (status === 'ABSENT') {
        absentStudentIds.push(item.studentId);
      }
      count++;
    }
    return { count, createdCount: created, updatedCount: updated };
  });

  // Trigger parent notifications for ABSENT students via Notification Engine
  let notifiedParents = 0;
  if (params.notifyParents !== false && absentStudentIds.length > 0) {
    const absentTemplate = await prisma.notificationTemplate.findFirst({
      where: { eventTrigger: 'ABSENT', isActive: true },
    });

    const students = await prisma.studentProfile.findMany({
      where: { id: { in: absentStudentIds } },
      include: {
        user: true,
        parents: { include: { parent: { include: { user: true } } } },
      },
    });

    const slotLabel = periodIndex ? `Period ${periodIndex}` : 'Morning Roll Call';

    for (const student of students) {
      const parentRel = student.parents[0];
      const parentUser = parentRel?.parent?.user;
      if (!parentUser) continue;

      const studentFullName = `${student.user.firstName} ${student.user.lastName}`;
      const recipientAddress = parentRel.parent.phone || parentUser.phone || parentUser.email;

      if (absentTemplate) {
        try {
          await dispatchTemplatedNotification({
            templateKey: absentTemplate.templateKey,
            userId: parentUser.id,
            recipientAddress,
            language: parentUser.preferredLanguage === 'ta' ? 'ta' : 'en',
            channels: ['IN_APP', 'SMS'],
            variables: {
              studentName: studentFullName,
              className: `${section.class.name}-${section.name}`,
              date: dateKey,
              period: slotLabel,
            },
          });
          notifiedParents++;
          continue;
        } catch {
          // Fall through to direct notification
        }
      }

      await prisma.notification.create({
        data: {
          userId: parentUser.id,
          title: `Absence Alert (${slotLabel}): ${student.user.firstName}`,
          message: `Your ward ${studentFullName} (${section.class.name}-${section.name}) was marked ABSENT for ${slotLabel} on ${dateKey}.`,
          type: 'ATTENDANCE',
          link: '/dashboard/attendance',
        },
      });
      notifiedParents++;
    }
  }

  return {
    count: savedCount,
    createdCount,
    updatedCount,
    absentCount: absentStudentIds.length,
    notifiedParents,
    date: dateKey,
    periodIndex,
    academicYearId: targetYear.id,
    savedAt: new Date().toISOString(),
  };
}

export interface BiometricPunchInput {
  identifier: string; // admissionNumber, employeeId, or user email
  punchTime?: string; // ISO string or YYYY-MM-DD HH:mm
  status?: 'PRESENT' | 'LATE' | 'ABSENT' | 'HALF_DAY';
}

export async function ingestBiometricPunchesAtomic(params: {
  deviceId: string;
  source: 'BIOMETRIC' | 'RFID';
  dateStr?: string;
  lateCutoffTime?: string; // e.g., "08:45"
  punches: BiometricPunchInput[];
}) {
  const currentYear = await prisma.academicYear.findFirst({ where: { isCurrent: true } });
  if (!currentYear) throw new Error('Active academic year not found.');

  const cutoff = params.lateCutoffTime || '08:45';
  const defaultDate = params.dateStr || new Date().toISOString().slice(0, 10);

  const results: Array<{
    identifier: string;
    matchedType: 'STUDENT' | 'TEACHER' | 'STAFF' | 'UNMATCHED';
    name?: string;
    status?: string;
    date?: string;
    message: string;
  }> = [];

  await prisma.$transaction(async (tx) => {
    for (const punch of params.punches) {
      const idTrim = String(punch.identifier || '').trim();
      if (!idTrim) continue;

      const punchStr = punch.punchTime || `${defaultDate} 08:20`;
      const punchDateStr = punchStr.slice(0, 10).match(/^\d{4}-\d{2}-\d{2}$/)
        ? punchStr.slice(0, 10)
        : defaultDate;
      const timeMatch = punchStr.match(/(\d{2}:\d{2})/);
      const punchHHMM = timeMatch ? timeMatch[1] : '08:20';
      const { start, end } = parseDateBounds(punchDateStr);

      const computedStatus = punch.status || (punchHHMM > cutoff ? 'LATE' : 'PRESENT');

      // 1. Try matching StudentProfile by admissionNumber or id
      const student = await tx.studentProfile.findFirst({
        where: {
          isArchived: false,
          OR: [{ admissionNumber: idTrim }, { id: idTrim }],
        },
        include: {
          user: true,
          enrollments: {
            where: { status: 'ACTIVE' },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      });

      if (student) {
        const sectionId = student.enrollments[0]?.sectionId;
        if (!sectionId) {
          results.push({
            identifier: idTrim,
            matchedType: 'STUDENT',
            name: `${student.user.firstName} ${student.user.lastName}`,
            message: 'Skipped: Student has no active section enrollment.',
          });
          continue;
        }

        const existing = await tx.attendanceRecord.findFirst({
          where: {
            studentId: student.id,
            sectionId,
            date: { gte: start, lte: end },
            periodIndex: null,
          },
        });

        const studentStatus = computedStatus === 'HALF_DAY' ? 'LATE' : computedStatus;
        if (existing) {
          await tx.attendanceRecord.update({
            where: { id: existing.id },
            data: {
              status: studentStatus,
              source: params.source,
              biometricDeviceId: params.deviceId,
              remarks: `Punch @ ${punchHHMM} (${params.deviceId})`,
            },
          });
        } else {
          await tx.attendanceRecord.create({
            data: {
              studentId: student.id,
              academicYearId: currentYear.id,
              sectionId,
              date: start,
              periodIndex: null,
              status: studentStatus,
              source: params.source,
              biometricDeviceId: params.deviceId,
              remarks: `Punch @ ${punchHHMM} (${params.deviceId})`,
            },
          });
        }

        results.push({
          identifier: idTrim,
          matchedType: 'STUDENT',
          name: `${student.user.firstName} ${student.user.lastName}`,
          status: studentStatus,
          date: punchDateStr,
          message: `Recorded ${studentStatus} via ${params.source} (${punchHHMM})`,
        });
        continue;
      }

      // 2. Try matching TeacherProfile by employeeCode
      const teacher = await tx.teacherProfile.findFirst({
        where: { OR: [{ employeeCode: idTrim }, { id: idTrim }] },
        include: { user: true },
      });

      if (teacher) {
        const staffStatus = computedStatus === 'LATE' ? 'PRESENT' : computedStatus;
        const existing = await tx.staffAttendanceRecord.findFirst({
          where: { teacherProfileId: teacher.id, date: { gte: start, lte: end } },
        });

        if (existing) {
          await tx.staffAttendanceRecord.update({
            where: { id: existing.id },
            data: { status: staffStatus, checkInTime: punchHHMM },
          });
        } else {
          await tx.staffAttendanceRecord.create({
            data: {
              teacherProfileId: teacher.id,
              date: start,
              status: staffStatus,
              checkInTime: punchHHMM,
            },
          });
        }

        results.push({
          identifier: idTrim,
          matchedType: 'TEACHER',
          name: `${teacher.user.firstName} ${teacher.user.lastName}`,
          status: staffStatus,
          date: punchDateStr,
          message: `Teacher check-in ${punchHHMM} (${staffStatus})`,
        });
        continue;
      }

      // 3. Try matching StaffProfile by employeeCode
      const staff = await tx.staffProfile.findFirst({
        where: { OR: [{ employeeCode: idTrim }, { id: idTrim }] },
        include: { user: true },
      });

      if (staff) {
        const staffStatus = computedStatus === 'LATE' ? 'PRESENT' : computedStatus;
        const existing = await tx.staffAttendanceRecord.findFirst({
          where: { staffProfileId: staff.id, date: { gte: start, lte: end } },
        });

        if (existing) {
          await tx.staffAttendanceRecord.update({
            where: { id: existing.id },
            data: { status: staffStatus, checkInTime: punchHHMM },
          });
        } else {
          await tx.staffAttendanceRecord.create({
            data: {
              staffProfileId: staff.id,
              date: start,
              status: staffStatus,
              checkInTime: punchHHMM,
            },
          });
        }

        results.push({
          identifier: idTrim,
          matchedType: 'STAFF',
          name: `${staff.user.firstName} ${staff.user.lastName}`,
          status: staffStatus,
          date: punchDateStr,
          message: `Staff check-in ${punchHHMM} (${staffStatus})`,
        });
        continue;
      }

      results.push({
        identifier: idTrim,
        matchedType: 'UNMATCHED',
        message: 'No active student, teacher, or staff found with this ID.',
      });
    }
  });

  return {
    deviceId: params.deviceId,
    source: params.source,
    processed: results.length,
    matchedCount: results.filter((r) => r.matchedType !== 'UNMATCHED').length,
    unmatchedCount: results.filter((r) => r.matchedType === 'UNMATCHED').length,
    results,
  };
}

export async function getAttendanceShortageReport(params: {
  classId?: string;
  sectionId?: string;
  thresholdPercent?: number;
  periodFilter?: 'DAILY' | 'ALL';
}) {
  const threshold = Number(params.thresholdPercent ?? 75);
  const currentYear = await prisma.academicYear.findFirst({ where: { isCurrent: true } });
  if (!currentYear) throw new Error('Active academic year not found.');

  const students = await prisma.studentProfile.findMany({
    where: {
      isArchived: false,
      enrollments: {
        some: {
          status: 'ACTIVE',
          ...(params.classId ? { classId: params.classId } : {}),
          ...(params.sectionId ? { sectionId: params.sectionId } : {}),
        },
      },
    },
    include: {
      user: { select: { firstName: true, lastName: true, email: true } },
      enrollments: {
        where: { status: 'ACTIVE' },
        include: { class: true, section: true },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
      parents: {
        include: { parent: { include: { user: { select: { id: true, firstName: true, lastName: true, phone: true, email: true, preferredLanguage: true } } } } },
        take: 1,
      },
    },
    orderBy: { rollNumber: 'asc' },
  });

  const studentIds = students.map((s) => s.id);
  const records = studentIds.length
    ? await prisma.attendanceRecord.findMany({
        where: {
          academicYearId: currentYear.id,
          studentId: { in: studentIds },
          ...(params.periodFilter === 'DAILY' ? { periodIndex: null } : {}),
        },
        select: { studentId: true, status: true, date: true, periodIndex: true },
      })
    : [];

  const statsMap = new Map<
    string,
    { total: number; present: number; late: number; absent: number; leave: number }
  >();

  for (const rec of records) {
    const cur = statsMap.get(rec.studentId) || {
      total: 0,
      present: 0,
      late: 0,
      absent: 0,
      leave: 0,
    };
    cur.total++;
    if (rec.status === 'PRESENT') cur.present++;
    else if (rec.status === 'LATE') cur.late++;
    else if (rec.status === 'ABSENT') cur.absent++;
    else if (rec.status === 'LEAVE') cur.leave++;
    statsMap.set(rec.studentId, cur);
  }

  const rows = students.map((s) => {
    const st = statsMap.get(s.id) || { total: 0, present: 0, late: 0, absent: 0, leave: 0 };
    const attended = st.present + st.late;
    const attendancePercent =
      st.total > 0 ? Number(((attended / st.total) * 100).toFixed(1)) : 100;

    // Formula: (attended + x) / (total + x) >= threshold / 100  =>  x >= (t*total - 100*attended) / (100 - t)
    let daysNeeded = 0;
    if (st.total > 0 && attendancePercent < threshold && threshold < 100) {
      daysNeeded = Math.max(
        1,
        Math.ceil((threshold * st.total - 100 * attended) / (100 - threshold))
      );
    }

    const riskLevel: 'CRITICAL' | 'WARNING' | 'SAFE' | 'NO_DATA' =
      st.total === 0
        ? 'NO_DATA'
        : attendancePercent < 65
        ? 'CRITICAL'
        : attendancePercent < threshold
        ? 'WARNING'
        : 'SAFE';

    const enrollment = s.enrollments[0];
    const parent = s.parents[0]?.parent;

    return {
      studentId: s.id,
      admissionNumber: s.admissionNumber,
      rollNumber: s.rollNumber || '-',
      name: `${s.user.firstName} ${s.user.lastName}`,
      classId: enrollment?.classId || null,
      className: enrollment?.class?.name || 'Unassigned',
      sectionId: enrollment?.sectionId || null,
      sectionName: enrollment?.section?.name || '-',
      parentUserId: parent?.user?.id || null,
      parentName: parent?.user ? `${parent.user.firstName} ${parent.user.lastName}` : null,
      parentPhone: parent?.phone || parent?.user?.phone || null,
      totalDays: st.total,
      presentDays: st.present,
      lateDays: st.late,
      absentDays: st.absent,
      leaveDays: st.leave,
      attendancePercent,
      isShortage: st.total > 0 && attendancePercent < threshold,
      daysNeeded,
      riskLevel,
    };
  });

  rows.sort((a, b) => a.attendancePercent - b.attendancePercent);

  return {
    academicYear: { id: currentYear.id, name: currentYear.name },
    thresholdPercent: threshold,
    summary: {
      totalStudents: rows.length,
      shortageCount: rows.filter((r) => r.isShortage).length,
      criticalCount: rows.filter((r) => r.riskLevel === 'CRITICAL').length,
      warningCount: rows.filter((r) => r.riskLevel === 'WARNING').length,
      safeCount: rows.filter((r) => r.riskLevel === 'SAFE').length,
    },
    students: rows,
  };
}

/**
 * Attendance History: Previously saved attendance registers grouped by date, section, and session.
 */
export async function getAttendanceHistory(params: {
  academicYearId?: string | null;
  allowedSectionIds?: string[] | null;
  sectionId?: string | null;
  classId?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
}) {
  const targetYear = params.academicYearId
    ? await prisma.academicYear.findUnique({ where: { id: params.academicYearId } })
    : await prisma.academicYear.findFirst({ where: { isCurrent: true } });

  const where: any = {};
  if (targetYear) where.academicYearId = targetYear.id;

  if (params.sectionId) {
    where.sectionId = params.sectionId;
  } else if (params.allowedSectionIds && params.allowedSectionIds.length > 0) {
    where.sectionId = { in: params.allowedSectionIds };
  } else if (params.allowedSectionIds && params.allowedSectionIds.length === 0) {
    return { academicYear: targetYear ? { id: targetYear.id, name: targetYear.name } : null, sessions: [] };
  }

  if (params.classId) {
    where.section = { classId: params.classId };
  }

  if (params.fromDate || params.toDate) {
    where.date = {};
    if (params.fromDate) where.date.gte = parseDateBounds(params.fromDate).start;
    if (params.toDate) where.date.lte = parseDateBounds(params.toDate).end;
  }

  const records = await prisma.attendanceRecord.findMany({
    where,
    include: {
      section: { include: { class: { select: { id: true, name: true } } } },
      student: { include: { user: { select: { firstName: true, lastName: true } } } },
    },
    orderBy: [{ date: 'desc' }, { updatedAt: 'desc' }],
    take: 800,
  });

  const grouped = new Map<
    string,
    {
      key: string;
      date: string;
      academicYearId: string;
      classId: string;
      className: string;
      sectionId: string;
      sectionName: string;
      periodIndex: number | null;
      sessionLabel: string;
      total: number;
      present: number;
      absent: number;
      leave: number;
      late: number;
      attendancePercent: number;
      lastUpdatedAt: string;
      records: Array<{
        id: string;
        studentId: string;
        studentName: string;
        admissionNumber: string;
        status: string;
        remarks: string | null;
      }>;
    }
  >();

  for (const r of records) {
    const dateKey = r.date.toISOString().slice(0, 10);
    const key = `${dateKey}::${r.sectionId}::${r.periodIndex ?? 'DAILY'}`;
    let grp = grouped.get(key);
    if (!grp) {
      grp = {
        key,
        date: dateKey,
        academicYearId: r.academicYearId,
        classId: r.section.class.id,
        className: r.section.class.name,
        sectionId: r.sectionId,
        sectionName: r.section.name,
        periodIndex: r.periodIndex,
        sessionLabel: r.periodIndex ? `Period ${r.periodIndex}` : 'Daily Roll Call',
        total: 0,
        present: 0,
        absent: 0,
        leave: 0,
        late: 0,
        attendancePercent: 0,
        lastUpdatedAt: r.updatedAt.toISOString(),
        records: [],
      };
      grouped.set(key, grp);
    }

    grp.total++;
    if (r.status === 'PRESENT') grp.present++;
    else if (r.status === 'ABSENT') grp.absent++;
    else if (r.status === 'LEAVE') grp.leave++;
    else if (r.status === 'LATE') grp.late++;

    if (r.updatedAt.toISOString() > grp.lastUpdatedAt) {
      grp.lastUpdatedAt = r.updatedAt.toISOString();
    }

    grp.records.push({
      id: r.id,
      studentId: r.studentId,
      studentName: `${r.student.user.firstName} ${r.student.user.lastName}`.trim(),
      admissionNumber: r.student.admissionNumber,
      status: r.status,
      remarks: r.remarks,
    });
  }

  const sessions = Array.from(grouped.values()).map((s) => ({
    ...s,
    attendancePercent: s.total > 0 ? Math.round(((s.present + s.late) / s.total) * 100) : 0,
  }));

  sessions.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.lastUpdatedAt.localeCompare(a.lastUpdatedAt)));

  return {
    academicYear: targetYear ? { id: targetYear.id, name: targetYear.name } : null,
    sessions,
  };
}

/**
 * Absentees Report: Absent & on-leave students for the selected date/scope plus notification history.
 */
export async function getAbsenteesReport(params: {
  academicYearId?: string | null;
  allowedSectionIds?: string[] | null;
  sectionId?: string | null;
  classId?: string | null;
  dateStr?: string | null;
}) {
  const dateStr = params.dateStr || new Date().toISOString().slice(0, 10);
  const { start, end, dateKey } = parseDateBounds(dateStr);

  const targetYear = params.academicYearId
    ? await prisma.academicYear.findUnique({ where: { id: params.academicYearId } })
    : await prisma.academicYear.findFirst({ where: { isCurrent: true } });

  const where: any = {
    date: { gte: start, lte: end },
    status: { in: ['ABSENT', 'LEAVE'] },
  };
  if (targetYear) where.academicYearId = targetYear.id;
  if (params.sectionId) {
    where.sectionId = params.sectionId;
  } else if (params.allowedSectionIds && params.allowedSectionIds.length > 0) {
    where.sectionId = { in: params.allowedSectionIds };
  } else if (params.allowedSectionIds && params.allowedSectionIds.length === 0) {
    return { date: dateKey, absentees: [], notifications: [], summary: { totalAbsent: 0, totalLeave: 0, notifiedCount: 0 } };
  }
  if (params.classId) {
    where.section = { classId: params.classId };
  }

  const [absRecords, notifications] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where,
      include: {
        section: { include: { class: { select: { id: true, name: true } } } },
        student: {
          include: {
            user: { select: { firstName: true, lastName: true, email: true } },
            parents: {
              include: { parent: { include: { user: { select: { id: true, firstName: true, lastName: true, phone: true } } } } },
              take: 1,
            },
          },
        },
      },
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
    }),
    prisma.notification.findMany({
      where: {
        type: 'ATTENDANCE',
        createdAt: { gte: new Date(start.getTime() - 24 * 60 * 60 * 1000) },
      },
      include: {
        user: { select: { firstName: true, lastName: true, email: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
    }),
  ]);

  const absentees = absRecords.map((r) => {
    const parent = r.student.parents[0]?.parent;
    return {
      id: r.id,
      studentId: r.studentId,
      studentName: `${r.student.user.firstName} ${r.student.user.lastName}`.trim(),
      admissionNumber: r.student.admissionNumber,
      className: r.section.class.name,
      sectionName: r.section.name,
      sectionId: r.sectionId,
      periodIndex: r.periodIndex,
      sessionLabel: r.periodIndex ? `Period ${r.periodIndex}` : 'Daily Roll Call',
      status: r.status,
      remarks: r.remarks || '',
      parentName: parent?.user ? `${parent.user.firstName} ${parent.user.lastName}`.trim() : 'Parent on file',
      parentPhone: parent?.phone || parent?.user?.phone || r.student.emergencyContact || '-',
      recordedAt: r.updatedAt.toISOString(),
    };
  });

  return {
    date: dateKey,
    absentees,
    notifications: notifications.map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      recipientName: n.user ? `${n.user.firstName} ${n.user.lastName}`.trim() : 'Parent',
      recipientContact: n.user?.phone || n.user?.email || '-',
      isRead: n.isRead,
      sentAt: n.createdAt.toISOString(),
    })),
    summary: {
      totalAbsent: absentees.filter((a) => a.status === 'ABSENT').length,
      totalLeave: absentees.filter((a) => a.status === 'LEAVE').length,
      notifiedCount: notifications.length,
    },
  };
}

/**
 * Attendance Analytics: Daily trend, section-wise attendance percentages, and actionable insights.
 */
export async function getAttendanceAnalytics(params: {
  academicYearId?: string | null;
  allowedSectionIds?: string[] | null;
  classId?: string | null;
  sectionId?: string | null;
  days?: number;
}) {
  const days = Math.min(Math.max(params.days || 14, 7), 60);
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - days);
  since.setUTCHours(0, 0, 0, 0);

  const targetYear = params.academicYearId
    ? await prisma.academicYear.findUnique({ where: { id: params.academicYearId } })
    : await prisma.academicYear.findFirst({ where: { isCurrent: true } });

  const where: any = {
    date: { gte: since },
  };
  if (targetYear) where.academicYearId = targetYear.id;
  if (params.sectionId) {
    where.sectionId = params.sectionId;
  } else if (params.allowedSectionIds && params.allowedSectionIds.length > 0) {
    where.sectionId = { in: params.allowedSectionIds };
  } else if (params.allowedSectionIds && params.allowedSectionIds.length === 0) {
    return {
      academicYear: targetYear ? { id: targetYear.id, name: targetYear.name } : null,
      overallPercent: 0,
      totalRecords: 0,
      presentTotal: 0,
      absentTotal: 0,
      leaveTotal: 0,
      dailyTrend: [],
      sectionBreakdown: [],
    };
  }
  if (params.classId) {
    where.section = { classId: params.classId };
  }

  const records = await prisma.attendanceRecord.findMany({
    where,
    include: {
      section: { include: { class: { select: { id: true, name: true } } } },
    },
    orderBy: { date: 'asc' },
  });

  let presentTotal = 0;
  let absentTotal = 0;
  let leaveTotal = 0;
  let lateTotal = 0;

  const byDate = new Map<string, { date: string; total: number; present: number; absent: number; leave: number; late: number }>();
  const bySection = new Map<string, { sectionId: string; label: string; total: number; present: number; absent: number; leave: number; late: number }>();

  for (const r of records) {
    const dk = r.date.toISOString().slice(0, 10);
    const dRow = byDate.get(dk) || { date: dk, total: 0, present: 0, absent: 0, leave: 0, late: 0 };
    dRow.total++;
    const sLabel = `${r.section.class.name} – Section ${r.section.name}`;
    const sRow = bySection.get(r.sectionId) || { sectionId: r.sectionId, label: sLabel, total: 0, present: 0, absent: 0, leave: 0, late: 0 };
    sRow.total++;

    if (r.status === 'PRESENT') {
      presentTotal++;
      dRow.present++;
      sRow.present++;
    } else if (r.status === 'ABSENT') {
      absentTotal++;
      dRow.absent++;
      sRow.absent++;
    } else if (r.status === 'LEAVE') {
      leaveTotal++;
      dRow.leave++;
      sRow.leave++;
    } else if (r.status === 'LATE') {
      lateTotal++;
      dRow.late++;
      sRow.late++;
    }

    byDate.set(dk, dRow);
    bySection.set(r.sectionId, sRow);
  }

  const totalRecords = records.length;
  const overallPercent =
    totalRecords > 0 ? Number((((presentTotal + lateTotal) / totalRecords) * 100).toFixed(1)) : 0;

  return {
    academicYear: targetYear ? { id: targetYear.id, name: targetYear.name } : null,
    overallPercent,
    totalRecords,
    presentTotal: presentTotal + lateTotal,
    absentTotal,
    leaveTotal,
    dailyTrend: Array.from(byDate.values()).map((d) => ({
      ...d,
      percent: d.total > 0 ? Math.round(((d.present + d.late) / d.total) * 100) : 0,
    })),
    sectionBreakdown: Array.from(bySection.values())
      .map((s) => ({
        ...s,
        percent: s.total > 0 ? Math.round(((s.present + s.late) / s.total) * 100) : 0,
      }))
      .sort((a, b) => b.percent - a.percent),
  };
}
