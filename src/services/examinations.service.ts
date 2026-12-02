import { prisma } from '@/lib/db';
import QRCode from 'qrcode';

export interface BandDef {
  minPercent: number;
  maxPercent: number;
  gradeLabel: string;
  gradePoint: number;
  descriptor: string;
  isPassing: boolean;
}

const DEFAULT_SCHEMES: Array<{
  code: string;
  name: string;
  board: string;
  passPercent: number;
  isDefault: boolean;
  bands: BandDef[];
}> = [
  {
    code: 'CBSE_9_POINT',
    name: 'CBSE 9-Point Scholastic Scale',
    board: 'CBSE',
    passPercent: 33,
    isDefault: true,
    bands: [
      { minPercent: 91, maxPercent: 100, gradeLabel: 'A1', gradePoint: 10, descriptor: 'Outstanding', isPassing: true },
      { minPercent: 81, maxPercent: 90.99, gradeLabel: 'A2', gradePoint: 9, descriptor: 'Excellent', isPassing: true },
      { minPercent: 71, maxPercent: 80.99, gradeLabel: 'B1', gradePoint: 8, descriptor: 'Very Good', isPassing: true },
      { minPercent: 61, maxPercent: 70.99, gradeLabel: 'B2', gradePoint: 7, descriptor: 'Good', isPassing: true },
      { minPercent: 51, maxPercent: 60.99, gradeLabel: 'C1', gradePoint: 6, descriptor: 'Above Average', isPassing: true },
      { minPercent: 41, maxPercent: 50.99, gradeLabel: 'C2', gradePoint: 5, descriptor: 'Average', isPassing: true },
      { minPercent: 33, maxPercent: 40.99, gradeLabel: 'D', gradePoint: 4, descriptor: 'Marginal Pass', isPassing: true },
      { minPercent: 0, maxPercent: 32.99, gradeLabel: 'E', gradePoint: 0, descriptor: 'Needs Improvement', isPassing: false },
    ],
  },
  {
    code: 'ICSE_GRADE',
    name: 'CISCE / ICSE Percentage & Grade Scale',
    board: 'ICSE',
    passPercent: 35,
    isDefault: false,
    bands: [
      { minPercent: 90, maxPercent: 100, gradeLabel: '1 (Very Good)', gradePoint: 10, descriptor: 'Distinction', isPassing: true },
      { minPercent: 80, maxPercent: 89.99, gradeLabel: '2 (Very Good)', gradePoint: 9, descriptor: 'First Class', isPassing: true },
      { minPercent: 70, maxPercent: 79.99, gradeLabel: '3 (Credit)', gradePoint: 8, descriptor: 'Credit', isPassing: true },
      { minPercent: 60, maxPercent: 69.99, gradeLabel: '4 (Credit)', gradePoint: 7, descriptor: 'Credit', isPassing: true },
      { minPercent: 50, maxPercent: 59.99, gradeLabel: '5 (Credit)', gradePoint: 6, descriptor: 'Pass with Credit', isPassing: true },
      { minPercent: 35, maxPercent: 49.99, gradeLabel: '7 (Pass)', gradePoint: 4, descriptor: 'Pass', isPassing: true },
      { minPercent: 0, maxPercent: 34.99, gradeLabel: '9 (Fail)', gradePoint: 0, descriptor: 'Fail', isPassing: false },
    ],
  },
  {
    code: 'TN_STATE',
    name: 'Tamil Nadu State Board / Matriculation',
    board: 'TN_STATE',
    passPercent: 35,
    isDefault: false,
    bands: [
      { minPercent: 90, maxPercent: 100, gradeLabel: 'O', gradePoint: 10, descriptor: 'Outstanding', isPassing: true },
      { minPercent: 75, maxPercent: 89.99, gradeLabel: 'A+', gradePoint: 9, descriptor: 'Distinction', isPassing: true },
      { minPercent: 60, maxPercent: 74.99, gradeLabel: 'A', gradePoint: 8, descriptor: 'First Class', isPassing: true },
      { minPercent: 50, maxPercent: 59.99, gradeLabel: 'B', gradePoint: 6, descriptor: 'Second Class', isPassing: true },
      { minPercent: 35, maxPercent: 49.99, gradeLabel: 'C', gradePoint: 4, descriptor: 'Pass', isPassing: true },
      { minPercent: 0, maxPercent: 34.99, gradeLabel: 'RA', gradePoint: 0, descriptor: 'Re-Appear', isPassing: false },
    ],
  },
];

export async function ensureDefaultGradingSchemes(schoolId = 'edvonest-main-school') {
  const existingCount = await prisma.gradingScheme.count({ where: { schoolId } });
  if (existingCount > 0) {
    return prisma.gradingScheme.findMany({
      where: { schoolId },
      include: { bands: { orderBy: { minPercent: 'desc' } } },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
  }

  for (const s of DEFAULT_SCHEMES) {
    await prisma.gradingScheme.upsert({
      where: { schoolId_code: { schoolId, code: s.code } },
      update: {},
      create: {
        schoolId,
        code: s.code,
        name: s.name,
        board: s.board,
        passPercent: s.passPercent,
        isDefault: s.isDefault,
        bands: { create: s.bands },
      },
    });
  }

  return prisma.gradingScheme.findMany({
    where: { schoolId },
    include: { bands: { orderBy: { minPercent: 'desc' } } },
    orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
  });
}

export function resolveGrade(
  percentage: number,
  bands: Array<{ minPercent: number; maxPercent: number; gradeLabel: string; gradePoint: number; isPassing: boolean }>
) {
  const pct = Math.max(0, Math.min(100, percentage));
  for (const b of bands) {
    if (pct >= b.minPercent && pct <= b.maxPercent + 0.01) {
      return { grade: b.gradeLabel, gradePoint: b.gradePoint, isPassing: b.isPassing };
    }
  }
  return { grade: pct >= 33 ? 'D' : 'E', gradePoint: pct >= 33 ? 4 : 0, isPassing: pct >= 33 };
}

export async function publishExamResultsAtomic(params: {
  examId: string;
  publisherId: string;
  publisherLabel: string;
  schoolId: string;
}) {
  const schemes = await ensureDefaultGradingSchemes(params.schoolId);
  const defaultScheme = schemes.find((s) => s.isDefault) || schemes[0];

  return prisma.$transaction(async (tx) => {
    const exam = await tx.exam.findUnique({
      where: { id: params.examId },
      include: {
        gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } },
        schedules: {
          include: {
            subject: true,
            markEntries: {
              include: {
                student: {
                  include: {
                    user: true,
                    enrollments: { where: { status: 'ACTIVE' }, orderBy: { createdAt: 'desc' }, take: 1 },
                    parents: { include: { parent: { include: { user: true } } }, take: 1 },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!exam) throw new Error('Examination not found.');
    if (exam.schedules.length === 0) throw new Error('Cannot publish an exam with no subject schedules.');

    const activeScheme = exam.gradingScheme || defaultScheme;
    const bands = activeScheme?.bands || [];

    // Collect all students who have mark entries in this exam
    const studentMap = new Map<
      string,
      {
        studentId: string;
        userId: string;
        parentUserId: string | null;
        studentName: string;
        classId: string | null;
        sectionId: string | null;
        totalObtained: number;
        totalMax: number;
        failedSubjects: number;
        gradePointsSum: number;
        subjectCount: number;
      }
    >();

    const gradebookRows = await tx.studentExamMark.findMany({
      where: { examId: exam.id },
      select: {
        studentId: true,
        subjectId: true,
        attendanceStatus: true,
        totalMarks: true,
        maxMarks: true,
        percentage: true,
        isPassed: true,
      },
    });
    const gbLookup = new Map(
      gradebookRows.map((g) => [`${g.studentId}::${g.subjectId}`, g])
    );

    for (const sched of exam.schedules) {
      for (const entry of sched.markEntries) {
        const cur = studentMap.get(entry.studentId) || {
          studentId: entry.studentId,
          userId: entry.student.user.id,
          parentUserId: entry.student.parents[0]?.parent?.user?.id || null,
          studentName: `${entry.student.user.firstName} ${entry.student.user.lastName}`,
          classId: entry.student.enrollments[0]?.classId || null,
          sectionId: entry.student.enrollments[0]?.sectionId || null,
          totalObtained: 0,
          totalMax: 0,
          failedSubjects: 0,
          gradePointsSum: 0,
          subjectCount: 0,
        };

        const gb = gbLookup.get(`${entry.studentId}::${sched.subjectId}`);
        if (gb && (gb.attendanceStatus === 'EXEMPTED' || gb.attendanceStatus === 'MEDICAL_LEAVE')) {
          studentMap.set(entry.studentId, cur);
          continue; // Exempted subjects are never counted as 0 or failed
        }

        const effectiveMax = gb?.maxMarks && gb.maxMarks > 0 ? gb.maxMarks : sched.maxMarks;
        const isAbsent = gb ? gb.attendanceStatus === 'ABSENT' : entry.isAbsent;
        const obtained = isAbsent
          ? 0
          : gb && gb.totalMarks !== null
          ? gb.totalMarks
          : Math.min(sched.maxMarks, (entry.theoryMarks || 0) + (entry.practicalMarks || 0) + (entry.graceMarks || 0));
        const subjPct =
          gb?.percentage !== null && gb?.percentage !== undefined
            ? gb.percentage
            : effectiveMax > 0
            ? (obtained / effectiveMax) * 100
            : 0;
        const g = resolveGrade(subjPct, bands);

        cur.totalObtained += obtained;
        cur.totalMax += effectiveMax;
        cur.subjectCount += 1;
        cur.gradePointsSum += isAbsent ? 0 : g.gradePoint;
        if (isAbsent || (gb?.isPassed === false) || (!gb && obtained < sched.passMarks)) {
          cur.failedSubjects += 1;
        }
        studentMap.set(entry.studentId, cur);
      }
    }

    const studentsList = Array.from(studentMap.values());
    if (studentsList.length === 0) {
      throw new Error('Cannot publish exam before faculty have entered student marks.');
    }

    // Compute percentages and rankings (class rank & section rank)
    const computed = studentsList.map((s) => {
      const percentage = s.totalMax > 0 ? Number(((s.totalObtained / s.totalMax) * 100).toFixed(2)) : 0;
      const overall = resolveGrade(percentage, bands);
      const gpa = s.subjectCount > 0 ? Number((s.gradePointsSum / s.subjectCount).toFixed(2)) : overall.gradePoint;
      const resultStatus =
        s.failedSubjects === 0 ? 'PASS' : s.failedSubjects <= 2 ? 'COMPARTMENT' : 'FAIL';
      return {
        ...s,
        percentage,
        overallGrade: overall.grade,
        gpa,
        resultStatus,
        classRank: 1,
        sectionRank: 1,
      };
    });

    // Assign Class Ranks (grouped by classId)
    const byClass = new Map<string, typeof computed>();
    for (const row of computed) {
      const k = row.classId || 'ALL';
      if (!byClass.has(k)) byClass.set(k, []);
      byClass.get(k)!.push(row);
    }
    for (const group of byClass.values()) {
      group.sort((a, b) => b.percentage - a.percentage);
      group.forEach((row, idx) => {
        if (idx > 0 && group[idx - 1].percentage === row.percentage) {
          row.classRank = group[idx - 1].classRank;
        } else {
          row.classRank = idx + 1;
        }
      });
    }

    // Assign Section Ranks (grouped by sectionId)
    const bySection = new Map<string, typeof computed>();
    for (const row of computed) {
      const k = row.sectionId || 'ALL';
      if (!bySection.has(k)) bySection.set(k, []);
      bySection.get(k)!.push(row);
    }
    for (const group of bySection.values()) {
      group.sort((a, b) => b.percentage - a.percentage);
      group.forEach((row, idx) => {
        if (idx > 0 && group[idx - 1].percentage === row.percentage) {
          row.sectionRank = group[idx - 1].sectionRank;
        } else {
          row.sectionRank = idx + 1;
        }
      });
    }

    const now = new Date();
    const summaries = [];

    for (const row of computed) {
      // Compute attendance % for this student in exam's academic year
      const attRecs = await tx.attendanceRecord.findMany({
        where: {
          studentId: row.studentId,
          ...(exam.academicYearId ? { academicYearId: exam.academicYearId } : {}),
          periodIndex: null,
        },
        select: { status: true },
      });
      const attPct =
        attRecs.length > 0
          ? Number(
              (
                (attRecs.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length /
                  attRecs.length) *
                100
              ).toFixed(1)
            )
          : 100;

      const summary = await tx.examResultSummary.upsert({
        where: { examId_studentId: { examId: exam.id, studentId: row.studentId } },
        update: {
          classId: row.classId,
          sectionId: row.sectionId,
          totalObtained: row.totalObtained,
          totalMax: row.totalMax,
          percentage: row.percentage,
          overallGrade: row.overallGrade,
          gpa: row.gpa,
          classRank: row.classRank,
          sectionRank: row.sectionRank,
          resultStatus: row.resultStatus,
          attendancePercent: attPct,
          publishedAt: now,
        },
        create: {
          examId: exam.id,
          studentId: row.studentId,
          classId: row.classId,
          sectionId: row.sectionId,
          totalObtained: row.totalObtained,
          totalMax: row.totalMax,
          percentage: row.percentage,
          overallGrade: row.overallGrade,
          gpa: row.gpa,
          classRank: row.classRank,
          sectionRank: row.sectionRank,
          resultStatus: row.resultStatus,
          attendancePercent: attPct,
          publishedAt: now,
        },
      });
      summaries.push(summary);

      // Notify student & parent
      const recipients = [row.userId, ...(row.parentUserId ? [row.parentUserId] : [])];
      for (const uid of recipients) {
        await tx.notification.create({
          data: {
            userId: uid,
            title: `Results Published: ${exam.name}`,
            message: `${row.studentName} achieved ${row.percentage}% (Grade ${row.overallGrade}, Rank #${row.classRank}) in ${exam.name}. View & print the official report card.`,
            type: 'EXAM',
            link: '/dashboard/exams',
          },
        });
      }
    }

    const publishedExam = await tx.exam.update({
      where: { id: exam.id },
      data: {
        gradingSchemeId: activeScheme?.id || exam.gradingSchemeId,
        status: 'PUBLISHED',
        isPublished: true,
        isLocked: true,
        publishedById: params.publisherId,
        publishedAt: now,
        lockedAt: now,
        lockedBy: params.publisherLabel,
      },
    });

    return { exam: publishedExam, publishedCount: summaries.length, summaries };
  });
}

export async function getStudentReportCardPayload(examId: string, studentId: string, schoolId: string) {
  const schemes = await ensureDefaultGradingSchemes(schoolId);
  const defaultScheme = schemes.find((s) => s.isDefault) || schemes[0];

  const [school, exam, student, summary, coScholastic, gradebookMarks] = await Promise.all([
    prisma.school.findUnique({ where: { id: schoolId } }).then((s) => s || prisma.school.findFirst()),
    prisma.exam.findUnique({
      where: { id: examId },
      include: {
        academicYear: true,
        gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } },
        schedules: {
          include: {
            subject: true,
            markEntries: { where: { studentId } },
          },
          orderBy: { examDate: 'asc' },
        },
      },
    }),
    prisma.studentProfile.findUnique({
      where: { id: studentId },
      include: {
        user: true,
        enrollments: { where: { status: 'ACTIVE' }, include: { class: true, section: true }, take: 1 },
      },
    }),
    prisma.examResultSummary.findUnique({
      where: { examId_studentId: { examId, studentId } },
    }),
    prisma.coScholasticGrade.findMany({
      where: { examId, studentId },
      orderBy: { areaName: 'asc' },
    }),
    prisma.studentExamMark.findMany({
      where: { examId, studentId },
      include: {
        components: {
          include: { component: true },
          orderBy: { component: { displayOrder: 'asc' } },
        },
      },
    }),
  ]);

  if (!exam || !student) throw new Error('Exam or student record not found.');

  const bands = exam.gradingScheme?.bands || defaultScheme?.bands || [];
  const gbBySub = new Map(gradebookMarks.map((g) => [g.subjectId, g]));

  const subjects = exam.schedules
    .filter((s) => s.markEntries.length > 0 || gbBySub.has(s.subjectId))
    .map((sched) => {
      const m = sched.markEntries[0];
      const gb = gbBySub.get(sched.subjectId);
      const attendanceStatus = gb?.attendanceStatus || (m?.isAbsent ? 'ABSENT' : 'PRESENT');
      const isAbsent = attendanceStatus === 'ABSENT';
      const isExempted = attendanceStatus === 'EXEMPTED' || attendanceStatus === 'MEDICAL_LEAVE';
      const maxMarks = gb?.maxMarks ?? sched.maxMarks;
      const totalObtained =
        isAbsent || isExempted
          ? 0
          : gb?.totalMarks !== null && gb?.totalMarks !== undefined
          ? gb.totalMarks
          : Math.min(sched.maxMarks, (m?.theoryMarks || 0) + (m?.practicalMarks || 0) + (m?.graceMarks || 0));
      const pct =
        gb?.percentage !== null && gb?.percentage !== undefined
          ? gb.percentage
          : maxMarks > 0
          ? Number(((totalObtained / maxMarks) * 100).toFixed(1))
          : 0;
      const g = resolveGrade(pct, bands);
      return {
        subjectId: sched.subjectId,
        subjectName: sched.subject.name,
        subjectCode: sched.subject.code || '',
        maxMarks,
        passMarks: sched.passMarks,
        theoryMarks: m?.theoryMarks ?? 0,
        practicalMarks: m?.practicalMarks ?? 0,
        graceMarks: m?.graceMarks ?? 0,
        totalObtained,
        isAbsent,
        attendanceStatus,
        components: (gb?.components || []).map((c) => ({
          name: c.component.componentName,
          type: c.component.componentType,
          maxMarks: c.component.maximumMarks,
          marksObtained: c.marksObtained,
          attendanceStatus: c.attendanceStatus,
        })),
        percentage: pct,
        grade: gb?.grade || (isAbsent ? 'AB' : isExempted ? 'EX' : g.grade),
        gradePoint: gb?.gradePoint ?? (isAbsent ? 0 : g.gradePoint),
        passed: gb?.isPassed ?? (!isAbsent && totalObtained >= sched.passMarks),
        remarks: gb?.remarks || m?.remarks || '',
      };
    });

  const qrPayload = JSON.stringify({
    type: 'EDVONEST_REPORT_CARD',
    school: school?.name,
    examId: exam.id,
    examName: exam.name,
    studentId: student.id,
    admissionNumber: student.admissionNumber,
    percentage: summary?.percentage ?? 0,
    grade: summary?.overallGrade ?? '-',
    rank: summary?.classRank ?? null,
    publishedAt: exam.publishedAt,
  });

  const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 140, margin: 1 });

  return {
    school: school
      ? {
          name: school.name,
          board: school.board,
          affiliationNo: school.affiliationNo,
          address: school.address,
          city: school.city,
          state: school.state,
          phone: school.phone,
          email: school.email,
        }
      : null,
    exam: {
      id: exam.id,
      name: exam.name,
      term: exam.term,
      category: exam.category,
      academicYear: exam.academicYear?.name || '2026–2027',
      status: exam.status,
      isPublished: exam.isPublished,
      publishedAt: exam.publishedAt,
      gradingSchemeName: exam.gradingScheme?.name || defaultScheme?.name || 'CBSE 9-Point',
    },
    student: {
      id: student.id,
      admissionNumber: student.admissionNumber,
      rollNumber: student.rollNumber || '-',
      name: `${student.user.firstName} ${student.user.lastName}`,
      dob: student.dob,
      fatherName: student.fatherName || '-',
      motherName: student.motherName || '-',
      className: student.enrollments[0]?.class?.name || '-',
      sectionName: student.enrollments[0]?.section?.name || '-',
      house: student.house || 'Emerald',
    },
    subjects,
    coScholastic,
    summary,
    qrDataUrl,
  };
}
