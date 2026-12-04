import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import { verifySectionAccess } from '@/lib/classAdvisorGuard';
import { parseDateBounds } from '@/services/substitution.service';
import {
  getAbsenteesReport,
  getAttendanceAnalytics,
  getAttendanceHistory,
  getSectionPeriodsForDate,
  saveAttendanceBatchAtomic,
} from '@/services/attendance.service';
import {
  assertTeacherScopeAccess,
  requireRbacPermission,
} from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireRbacPermission('attendance.view', {
      resourceLabel: 'ATTENDANCE_VIEW',
    });
    if (auth.error) return auth.error;
    const { user, rbac } = auth;

    const { searchParams } = new URL(req.url);
    const mode = (searchParams.get('mode') || 'register').toLowerCase();
    const academicYearId = searchParams.get('academicYearId');
    const classId = searchParams.get('classId');
    const sectionId = searchParams.get('sectionId');
    const dateStr = searchParams.get('date') || new Date().toISOString().slice(0, 10);
    const periodParam = searchParams.get('periodIndex');
    const includePeriods = searchParams.get('includePeriods') === '1';

    // Respect teacher class & section assignments strictly
    if (rbac.dataScope.level === 'ASSIGNED_CLASSES' && sectionId) {
      const scopeErr = assertTeacherScopeAccess(rbac, { sectionId });
      if (scopeErr) {
        const legacyAccess = await verifySectionAccess(user, sectionId);
        if (!legacyAccess.authorized) return scopeErr;
      }
    }

    const allowedSectionIds =
      rbac.dataScope.level === 'ASSIGNED_CLASSES'
        ? rbac.dataScope.assignedSectionIds
        : null;

    if (mode === 'history') {
      const data = await getAttendanceHistory({
        academicYearId,
        allowedSectionIds,
        sectionId,
        classId,
        fromDate: searchParams.get('fromDate'),
        toDate: searchParams.get('toDate'),
      });
      return NextResponse.json(data);
    }

    if (mode === 'absentees') {
      const data = await getAbsenteesReport({
        academicYearId,
        allowedSectionIds,
        sectionId,
        classId,
        dateStr,
      });
      return NextResponse.json(data);
    }

    if (mode === 'analytics') {
      const data = await getAttendanceAnalytics({
        academicYearId,
        allowedSectionIds,
        classId,
        sectionId,
        days: Number(searchParams.get('days') || 14),
      });
      return NextResponse.json(data);
    }

    // Default mode: Common Attendance Register
    const targetYear = academicYearId
      ? await prisma.academicYear.findUnique({ where: { id: academicYearId } })
      : await prisma.academicYear.findFirst({
          where: { isCurrent: true, OR: [{ schoolId: rbac.schoolId }, { schoolId: null }] },
        });

    const { start, end } = parseDateBounds(dateStr);

    const periodFilter =
      periodParam === null || periodParam === '' || periodParam === 'DAILY'
        ? null
        : periodParam === 'ALL'
        ? undefined
        : Number(periodParam);

    const [records, enrollments, periodSchedule] = await Promise.all([
      prisma.attendanceRecord.findMany({
        where: {
          ...(targetYear ? { academicYearId: targetYear.id } : {}),
          ...(sectionId
            ? { sectionId }
            : allowedSectionIds !== null
              ? { sectionId: { in: allowedSectionIds.length ? allowedSectionIds : ['__NONE__'] } }
              : {}),
          date: { gte: start, lte: end },
          ...(periodFilter !== undefined ? { periodIndex: periodFilter } : {}),
        },
        include: {
          student: { include: { user: true } },
          timetableEntry: { include: { subject: true } },
        },
        orderBy: [{ periodIndex: 'asc' }, { createdAt: 'asc' }],
      }),
      sectionId
        ? prisma.studentEnrollment.findMany({
            where: {
              sectionId,
              status: 'ACTIVE',
              ...(targetYear ? { academicYearId: targetYear.id } : {}),
              student: { isArchived: false },
            },
            include: {
              student: {
                include: {
                  user: { select: { firstName: true, lastName: true, email: true } },
                  parents: {
                    include: { parent: { select: { phone: true } } },
                    take: 1,
                  },
                },
              },
              class: { select: { id: true, name: true } },
              section: { select: { id: true, name: true } },
            },
            orderBy: [{ rollNumber: 'asc' }, { createdAt: 'asc' }],
          })
        : Promise.resolve([]),
      includePeriods && sectionId
        ? getSectionPeriodsForDate(sectionId, dateStr, targetYear?.id)
        : Promise.resolve(undefined),
    ]);

    const enrolledStudents = enrollments.map((enr) => ({
      id: enr.student.id,
      admissionNumber: enr.student.admissionNumber,
      rollNumber: enr.rollNumber || enr.student.rollNumber || '-',
      name: `${enr.student.user.firstName} ${enr.student.user.lastName}`.trim(),
      email: enr.student.user.email,
      parentPhone: enr.student.parents[0]?.parent?.phone || null,
      emergencyContact: enr.student.emergencyContact || null,
      classId: enr.classId,
      sectionId: enr.sectionId,
      className: enr.class.name,
      sectionName: enr.section.name,
    }));

    const lastSavedAt =
      records.length > 0
        ? records
            .map((r) => r.updatedAt.toISOString())
            .sort()
            .at(-1) || null
        : null;

    return NextResponse.json({
      academicYearId: targetYear?.id || null,
      academicYearName: targetYear?.name || null,
      recordState: records.length > 0 ? 'SAVED' : 'NOT_MARKED',
      lastSavedAt,
      records,
      enrolledStudents,
      ...(periodSchedule ? { periodSchedule } : {}),
    });
  } catch (error: any) {
    console.error('[GET /api/attendance]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRbacPermission(['attendance.create', 'attendance.edit'], {
      mode: 'any',
      resourceLabel: 'ATTENDANCE_SAVE',
    });
    if (auth.error) return auth.error;
    const { user, rbac } = auth;

    if (['STUDENT', 'PARENT'].includes(user.role)) {
      return NextResponse.json(
        { error: 'Forbidden: Insufficient privileges to submit attendance' },
        { status: 403 }
      );
    }

    const {
      academicYearId = null,
      sectionId,
      dateStr,
      periodIndex = null,
      timetableEntryId = null,
      subjectId = null,
      notifyParents = true,
      records,
    } = await req.json();

    if (!sectionId || !records || !Array.isArray(records)) {
      return NextResponse.json({ error: 'Invalid attendance payload' }, { status: 400 });
    }

    // Respect teacher class & section assignments strictly
    if (rbac.dataScope.level === 'ASSIGNED_CLASSES') {
      const scopeErr = assertTeacherScopeAccess(rbac, { sectionId });
      if (scopeErr) {
        const legacyAccess = await verifySectionAccess(user, sectionId);
        if (!legacyAccess.authorized) return scopeErr;
      }
    }

    const result = await saveAttendanceBatchAtomic({
      schoolId: rbac.schoolId,
      academicYearId,
      sectionId,
      dateStr: dateStr || new Date().toISOString().slice(0, 10),
      periodIndex,
      timetableEntryId,
      subjectId,
      notifyParents,
      source: 'MANUAL',
      records,
    });

    await logAudit({
      schoolId: rbac.schoolId,
      userId: user.id,
      action: periodIndex ? 'MARK_PERIOD_ATTENDANCE' : 'BATCH_MARK_ATTENDANCE',
      module: 'ATTENDANCE',
      newValue: JSON.stringify({
        academicYearId: result.academicYearId,
        sectionId,
        date: result.date,
        periodIndex: result.periodIndex,
        count: result.count,
        createdCount: result.createdCount,
        updatedCount: result.updatedCount,
        absentCount: result.absentCount,
        notifiedParents: result.notifiedParents,
      }),
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    console.error('[POST /api/attendance]', error);
    const status = String(error?.message || '').startsWith('Forbidden') ? 403 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }
}
