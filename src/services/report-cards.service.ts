import { prisma } from '@/lib/db';
import { ensureDefaultGradingSchemes, resolveGrade } from './examinations.service';

export const DEFAULT_CO_SCHOLASTIC_CATEGORIES = [
  'Art Education',
  'Physical Education',
  'Discipline',
  'Communication Skills',
  'Behaviour',
  'Life Skills',
];

export type ReportCardWorkflowStatus =
  | 'DRAFT'
  | 'MARKS_VERIFIED'
  | 'TEACHER_APPROVED'
  | 'PRINCIPAL_APPROVED'
  | 'PUBLISHED'
  | 'REJECTED'
  | 'REVISION_REQUESTED';

export interface ComponentScoreDetail {
  componentName: string;
  componentType: string;
  maxMarks: number;
  obtainedMarks: number | null;
  attendanceStatus: string;
}

export interface ComputedSubjectResult {
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  maxMarks: number;
  passingMarks: number;
  obtainedMarks: number | null;
  percentage: number | null;
  grade: string;
  gradePoint: number;
  isPassed: boolean | null;
  attendanceStatus: string;
  marksStatus: string; // PENDING, DRAFT, SUBMITTED, APPROVED, FINALIZED, PUBLISHED
  components: ComponentScoreDetail[];
  remarks: string;
}

export interface ComputedStudentResultRow {
  studentId: string;
  admissionNumber: string;
  rollNumber: string;
  studentName: string;
  email: string;
  dob: string;
  gender: string;
  photoUrl: string | null;
  parentName: string;
  parentPhone: string;
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  totalSubjects: number;
  enteredSubjects: number;
  marksEntryStatus: 'COMPLETED' | 'PARTIAL' | 'PENDING';
  totalMaxMarks: number;
  totalObtainedMarks: number;
  percentage: number;
  overallGrade: string;
  overallGradePoint: number;
  resultStatus: 'PASS' | 'FAIL' | 'COMPARTMENT' | 'INCOMPLETE';
  classRank: number | null;
  attendance: {
    workingDays: number;
    daysPresent: number;
    daysAbsent: number;
    attendancePercent: number;
  };
  subjects: ComputedSubjectResult[];
  validationIssues: string[];
  isReadyForGeneration: boolean;
  reportCard: {
    id: string;
    version: number;
    status: string;
    isLocked: boolean;
    board: string;
    templateId: string | null;
    issueDate: string | null;
    generatedAt: string;
    verifiedAt: string | null;
    teacherApprovedAt: string | null;
    principalApprovedAt: string | null;
    publishedAt: string | null;
    rejectionReason: string | null;
    remarks: {
      classTeacherRemark: string;
      improvementSuggestions: string;
      strengthsAchievements: string;
      principalRemark: string;
      coScholastic: Array<{ category: string; grade: string; remarks?: string }>;
    };
    approvalsCount: number;
    revisionsCount: number;
    downloadCount: number;
  } | null;
}

/**
 * Idempotently seeds official CBSE, ICSE, and State Board report card templates for a school.
 */
export async function ensureDefaultReportCardTemplates(schoolId = 'edvonest-main-school') {
  const defaults = [
    {
      code: 'CBSE_OFFICIAL',
      name: 'CBSE Official Progress Report',
      board: 'CBSE',
      layoutType: 'BOARD_OFFICIAL',
      headerTitle: 'ACADEMIC PROGRESS REPORT CARD (CBSE)',
      footerNote: 'Graded as per CBSE 9-Point Scholastic Assessment Guidelines. Computer generated official report card.',
      isDefault: true,
    },
    {
      code: 'ICSE_OFFICIAL',
      name: 'CISCE / ICSE Academic Report Card',
      board: 'ICSE',
      layoutType: 'CLASSIC_BORDERED',
      headerTitle: 'STATEMENT OF MARKS & PROGRESS REPORT (ICSE)',
      footerNote: 'Evaluated under CISCE / ICSE continuous and summative percentage & grade norms.',
      isDefault: false,
    },
    {
      code: 'STATE_BOARD_OFFICIAL',
      name: 'State Board / Matriculation Report Card',
      board: 'STATE_BOARD',
      layoutType: 'MODERN_CORAL',
      headerTitle: 'TERM EXAMINATION PROGRESS REPORT (STATE BOARD)',
      footerNote: 'Issued by the Institution Examination Cell under State Board assessment rules.',
      isDefault: false,
    },
  ];

  const categoriesJson = JSON.stringify(DEFAULT_CO_SCHOLASTIC_CATEGORIES);

  for (const tpl of defaults) {
    await prisma.reportCardTemplate.upsert({
      where: { schoolId_code: { schoolId, code: tpl.code } },
      update: {},
      create: {
        schoolId,
        code: tpl.code,
        name: tpl.name,
        board: tpl.board,
        layoutType: tpl.layoutType,
        headerTitle: tpl.headerTitle,
        coScholasticCategoriesJson: categoriesJson,
        footerNote: tpl.footerNote,
        isDefault: tpl.isDefault,
        isActive: true,
      },
    });
  }

  return prisma.reportCardTemplate.findMany({
    where: { schoolId, isActive: true },
    orderBy: [{ isDefault: 'desc' }, { board: 'asc' }, { name: 'asc' }],
  });
}

export function normalizeBoardCode(board?: string | null): string {
  const b = String(board || '').toUpperCase().trim();
  if (b.includes('ICSE') || b.includes('CISCE')) return 'ICSE';
  if (b.includes('STATE') || b.includes('TN') || b.includes('MATRIC')) return 'STATE_BOARD';
  return 'CBSE';
}

function matchGradingSchemeForBoard(
  schemes: Awaited<ReturnType<typeof ensureDefaultGradingSchemes>>,
  explicitBoard?: string | null,
  preferredSchemeId?: string | null
) {
  if (explicitBoard) {
    const norm = normalizeBoardCode(explicitBoard);
    const matched = schemes.find((s) => normalizeBoardCode(s.board) === norm);
    if (matched) return matched;
  }
  if (preferredSchemeId) {
    const exact = schemes.find((s) => s.id === preferredSchemeId);
    if (exact) return exact;
  }
  return schemes.find((s) => s.isDefault) || schemes[0];
}

/**
 * Core real-time computation engine:
 * Fetches actual enrolled students, configured subjects, Marks Entry (StudentExamMark + StudentComponentMark
 * with ExamMarkEntry fallback), AttendanceRecord, CoScholasticGrade, and existing StudentReportCard records.
 */
export async function computeClassSectionResults(params: {
  schoolId: string;
  academicYearId: string;
  classId: string;
  sectionId: string;
  examId: string;
  board?: string | null;
  resultStatusFilter?: string | null;
  enableClassRank?: boolean;
}) {
  const { schoolId, academicYearId, classId, sectionId, examId } = params;

  const [
    school,
    academicYear,
    exam,
    classObj,
    sectionObj,
    gradingSchemes,
    templates,
    enrollments,
    classSubjects,
    assessmentConfigs,
    gradebookMarks,
    legacySchedules,
    existingReportCards,
    coScholasticRows,
  ] = await Promise.all([
    prisma.school.findUnique({ where: { id: schoolId } }).then((s) => s || prisma.school.findFirst()),
    prisma.academicYear.findUnique({ where: { id: academicYearId } }),
    prisma.exam.findUnique({
      where: { id: examId },
      include: { gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } } },
    }),
    prisma.class.findUnique({ where: { id: classId } }),
    prisma.section.findUnique({
      where: { id: sectionId },
      include: { classTeacher: { include: { user: { select: { firstName: true, lastName: true } } } } },
    }),
    ensureDefaultGradingSchemes(schoolId),
    ensureDefaultReportCardTemplates(schoolId),
    prisma.studentEnrollment.findMany({
      where: {
        academicYearId,
        classId,
        sectionId,
        status: 'ACTIVE',
        student: { isArchived: false },
      },
      include: {
        student: {
          include: {
            user: { select: { firstName: true, lastName: true, email: true, avatarUrl: true } },
            parents: {
              include: { parent: { include: { user: { select: { firstName: true, lastName: true, phone: true } } } } },
              take: 1,
            },
          },
        },
      },
      orderBy: [{ rollNumber: 'asc' }, { createdAt: 'asc' }],
    }),
    prisma.subject.findMany({
      where: { classId, isActive: true },
      orderBy: { name: 'asc' },
    }),
    prisma.assessmentConfiguration.findMany({
      where: { examId, classId },
      include: {
        components: { orderBy: { displayOrder: 'asc' } },
        gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } },
      },
    }),
    prisma.studentExamMark.findMany({
      where: { examId, classId, sectionId },
      include: {
        components: { include: { component: true } },
        subject: { select: { id: true, name: true, code: true } },
      },
    }),
    prisma.examSchedule.findMany({
      where: { examId },
      include: {
        subject: { select: { id: true, name: true, code: true, classId: true } },
        markEntries: true,
      },
    }),
    prisma.studentReportCard.findMany({
      where: { schoolId, academicYearId, examId, classId, sectionId },
      include: {
        subjects: { orderBy: { sortOrder: 'asc' } },
        remarkRecord: true,
        publication: true,
        _count: { select: { approvals: true, revisionHistory: true } },
      },
    }),
    prisma.coScholasticGrade.findMany({
      where: { examId },
    }),
  ]);

  if (!exam) throw new Error('Selected examination not found.');
  if (!classObj || !sectionObj) throw new Error('Selected class or section not found.');

  // Check active ReportCardConfiguration for this exam/class/year
  const activeConfig = await prisma.reportCardConfiguration.findFirst({
    where: {
      schoolId,
      academicYearId,
      isActive: true,
      OR: [
        { examId, classId },
        { examId, classId: null },
        { examId: null, classId },
        { examId: null, classId: null },
      ],
    },
    include: {
      template: true,
      gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } },
      components: { orderBy: { sortOrder: 'asc' } },
    },
    orderBy: { updatedAt: 'desc' },
  });

  const resolvedBoard = normalizeBoardCode(
    params.board || activeConfig?.board || exam.gradingScheme?.board || school?.board || 'CBSE'
  );
  const scheme = matchGradingSchemeForBoard(
    gradingSchemes,
    params.board || activeConfig?.board || null,
    activeConfig?.gradingSchemeId || exam.gradingSchemeId
  );
  const activeTemplate =
    activeConfig?.template ||
    templates.find((t) => normalizeBoardCode(t.board) === resolvedBoard) ||
    templates[0];

  let templateCoScholasticCategories = DEFAULT_CO_SCHOLASTIC_CATEGORIES;
  if (activeTemplate?.coScholasticCategoriesJson) {
    try {
      const parsed = JSON.parse(activeTemplate.coScholasticCategoriesJson);
      if (Array.isArray(parsed) && parsed.length > 0) templateCoScholasticCategories = parsed;
    } catch {}
  }

  // Fetch attendance records for all enrolled students in this academic year & section
  const studentIds = enrollments.map((e) => e.studentId);
  const attendanceRecords =
    studentIds.length > 0
      ? await prisma.attendanceRecord.findMany({
          where: {
            academicYearId,
            sectionId,
            studentId: { in: studentIds },
            periodIndex: null, // Daily roll call attendance
          },
          select: { studentId: true, status: true },
        })
      : [];

  const attByStudent = new Map<string, { workingDays: number; daysPresent: number; daysAbsent: number }>();
  for (const a of attendanceRecords) {
    const cur = attByStudent.get(a.studentId) || { workingDays: 0, daysPresent: 0, daysAbsent: 0 };
    cur.workingDays++;
    if (a.status === 'PRESENT' || a.status === 'LATE') cur.daysPresent++;
    else if (a.status === 'ABSENT') cur.daysAbsent++;
    attByStudent.set(a.studentId, cur);
  }

  const configBySubject = new Map(assessmentConfigs.map((c) => [c.subjectId, c]));
  const markByStudentSubject = new Map(gradebookMarks.map((m) => [`${m.studentId}::${m.subjectId}`, m]));
  const legacyByStudentSubject = new Map<string, { maxMarks: number; passMarks: number; theory: number; practical: number; grace: number; isAbsent: boolean; remarks: string }>();
  for (const sch of legacySchedules) {
    for (const me of sch.markEntries) {
      legacyByStudentSubject.set(`${me.studentId}::${sch.subjectId}`, {
        maxMarks: sch.maxMarks,
        passMarks: sch.passMarks,
        theory: me.theoryMarks,
        practical: me.practicalMarks,
        grace: me.graceMarks,
        isAbsent: me.isAbsent,
        remarks: me.remarks || '',
      });
    }
  }

  const rcByStudent = new Map(existingReportCards.map((rc) => [rc.studentId, rc]));
  const coByStudent = new Map<string, Array<{ area: string; grade: string; remarks: string }>>();
  for (const co of coScholasticRows) {
    const arr = coByStudent.get(co.studentId) || [];
    arr.push({ area: co.areaName, grade: co.grade, remarks: co.teacherRemarks || '' });
    coByStudent.set(co.studentId, arr);
  }

  // Determine the subject list (all active subjects mapped to class)
  const subjectsList = classSubjects;
  const bands = scheme?.bands || [];
  const enableRank = params.enableClassRank ?? activeConfig?.enableClassRank ?? true;

  const computedRows: ComputedStudentResultRow[] = enrollments.map((enr, idx) => {
    const stu = enr.student;
    const parent = stu.parents[0]?.parent;
    const parentName =
      stu.fatherName ||
      stu.motherName ||
      (parent?.user ? `${parent.user.firstName} ${parent.user.lastName}`.trim() : 'Parent / Guardian');
    const parentPhone =
      stu.fatherPhone || parent?.phone || parent?.user?.phone || stu.emergencyContact || '-';

    const subjectResults: ComputedSubjectResult[] = [];
    const validationIssues: string[] = [];

    if (!scheme || bands.length === 0) {
      validationIssues.push('No grading scheme configured for this board.');
    }
    if (subjectsList.length === 0) {
      validationIssues.push(`No active subjects are mapped to ${classObj.name}.`);
    }

    let totalMax = 0;
    let totalObtained = 0;
    let enteredCount = 0;
    let failedSubjects = 0;

    for (const sub of subjectsList) {
      const cfg = configBySubject.get(sub.id);
      const gbMark = markByStudentSubject.get(`${stu.id}::${sub.id}`);
      const legMark = legacyByStudentSubject.get(`${stu.id}::${sub.id}`);

      const subSchemeBands = cfg?.gradingScheme?.bands?.length ? cfg.gradingScheme.bands : bands;
      const maxM = gbMark?.maxMarks ?? cfg?.maximumMarks ?? legMark?.maxMarks ?? 100;
      const passM = cfg?.passingMarks ?? legMark?.passMarks ?? Math.round((maxM * (scheme?.passPercent ?? 33)) / 100);

      if (gbMark && (gbMark.totalMarks !== null || gbMark.attendanceStatus !== 'PRESENT')) {
        enteredCount++;
        const obtained = gbMark.attendanceStatus === 'ABSENT' ? 0 : (gbMark.totalMarks ?? 0);
        const pct = maxM > 0 ? Number(((obtained / maxM) * 100).toFixed(2)) : 0;
        const resolved = resolveGrade(pct, subSchemeBands);
        const isPassed = gbMark.attendanceStatus === 'ABSENT' ? false : (obtained >= passM && resolved.isPassing);
        if (!isPassed) failedSubjects++;

        totalMax += maxM;
        totalObtained += obtained;

        const compDetails: ComponentScoreDetail[] = gbMark.components.map((cm) => ({
          componentName: cm.component.componentName,
          componentType: cm.component.componentType,
          maxMarks: cm.component.maximumMarks,
          obtainedMarks: cm.marksObtained,
          attendanceStatus: cm.attendanceStatus,
        }));

        subjectResults.push({
          subjectId: sub.id,
          subjectName: sub.name,
          subjectCode: sub.code || 'SUB',
          maxMarks: maxM,
          passingMarks: passM,
          obtainedMarks: obtained,
          percentage: pct,
          grade: gbMark.attendanceStatus === 'ABSENT' ? 'AB' : (gbMark.grade || resolved.grade),
          gradePoint: gbMark.attendanceStatus === 'ABSENT' ? 0 : (gbMark.gradePoint ?? resolved.gradePoint),
          isPassed,
          attendanceStatus: gbMark.attendanceStatus,
          marksStatus: gbMark.status,
          components: compDetails,
          remarks: gbMark.remarks || '',
        });
      } else if (legMark) {
        enteredCount++;
        const obtained = legMark.isAbsent ? 0 : legMark.theory + legMark.practical + legMark.grace;
        const pct = maxM > 0 ? Number(((obtained / maxM) * 100).toFixed(2)) : 0;
        const resolved = resolveGrade(pct, subSchemeBands);
        const isPassed = legMark.isAbsent ? false : (obtained >= passM && resolved.isPassing);
        if (!isPassed) failedSubjects++;

        totalMax += maxM;
        totalObtained += obtained;

        subjectResults.push({
          subjectId: sub.id,
          subjectName: sub.name,
          subjectCode: sub.code || 'SUB',
          maxMarks: maxM,
          passingMarks: passM,
          obtainedMarks: obtained,
          percentage: pct,
          grade: legMark.isAbsent ? 'AB' : resolved.grade,
          gradePoint: legMark.isAbsent ? 0 : resolved.gradePoint,
          isPassed,
          attendanceStatus: legMark.isAbsent ? 'ABSENT' : 'PRESENT',
          marksStatus: 'ENTERED',
          components: [
            { componentName: 'Theory', componentType: 'THEORY', maxMarks: maxM, obtainedMarks: legMark.theory, attendanceStatus: legMark.isAbsent ? 'ABSENT' : 'PRESENT' },
            ...(legMark.practical > 0
              ? [{ componentName: 'Practical', componentType: 'PRACTICAL', maxMarks: 0, obtainedMarks: legMark.practical, attendanceStatus: 'PRESENT' }]
              : []),
          ],
          remarks: legMark.remarks,
        });
      } else {
        validationIssues.push(`Missing marks for ${sub.name}`);
        subjectResults.push({
          subjectId: sub.id,
          subjectName: sub.name,
          subjectCode: sub.code || 'SUB',
          maxMarks: maxM,
          passingMarks: passM,
          obtainedMarks: null,
          percentage: null,
          grade: '-',
          gradePoint: 0,
          isPassed: null,
          attendanceStatus: 'PENDING',
          marksStatus: 'PENDING',
          components: cfg?.components.map((c) => ({
            componentName: c.componentName,
            componentType: c.componentType,
            maxMarks: c.maximumMarks,
            obtainedMarks: null,
            attendanceStatus: 'PENDING',
          })) || [],
          remarks: '',
        });
      }
    }

    const marksEntryStatus: 'COMPLETED' | 'PARTIAL' | 'PENDING' =
      subjectsList.length > 0 && enteredCount === subjectsList.length
        ? 'COMPLETED'
        : enteredCount > 0
        ? 'PARTIAL'
        : 'PENDING';

    const overallPct = totalMax > 0 ? Number(((totalObtained / totalMax) * 100).toFixed(2)) : 0;
    const overallResolved = resolveGrade(overallPct, bands);

    let resultStatus: 'PASS' | 'FAIL' | 'COMPARTMENT' | 'INCOMPLETE' = 'INCOMPLETE';
    if (enteredCount > 0 && (enteredCount === subjectsList.length || !activeConfig?.requireAllSubjectsComplete)) {
      if (failedSubjects === 0 && overallResolved.isPassing) {
        resultStatus = 'PASS';
      } else if (failedSubjects === 1 && subjectsList.length >= 3) {
        resultStatus = 'COMPARTMENT';
      } else {
        resultStatus = 'FAIL';
      }
    }

    const att = attByStudent.get(stu.id) || { workingDays: 0, daysPresent: 0, daysAbsent: 0 };
    const attendancePercent =
      att.workingDays > 0 ? Number(((att.daysPresent / att.workingDays) * 100).toFixed(1)) : 0;

    if (activeConfig?.requireAttendanceData && att.workingDays === 0) {
      validationIssues.push('Attendance data not recorded for this student yet.');
    }

    const existingRc = rcByStudent.get(stu.id) || null;
    let parsedCoScholastic: Array<{ category: string; grade: string; remarks?: string }> = [];
    if (existingRc?.remarkRecord?.coScholasticJson) {
      try {
        parsedCoScholastic = JSON.parse(existingRc.remarkRecord.coScholasticJson);
      } catch {}
    } else if (existingRc?.coScholasticJson) {
      try {
        parsedCoScholastic = JSON.parse(existingRc.coScholasticJson);
      } catch {}
    } else {
      const existingCo = coByStudent.get(stu.id) || [];
      parsedCoScholastic = templateCoScholasticCategories.map((cat) => {
        const matched = existingCo.find((c) => c.area.toLowerCase() === cat.toLowerCase());
        return { category: cat, grade: matched?.grade || 'A', remarks: matched?.remarks || '' };
      });
    }

    const isReady =
      enteredCount > 0 &&
      subjectsList.length > 0 &&
      (!activeConfig?.requireAllSubjectsComplete || enteredCount === subjectsList.length) &&
      Boolean(scheme && bands.length > 0);

    return {
      studentId: stu.id,
      admissionNumber: stu.admissionNumber,
      rollNumber: enr.rollNumber || stu.rollNumber || String(idx + 1).padStart(2, '0'),
      studentName: `${stu.user.firstName} ${stu.user.lastName}`.trim(),
      email: stu.user.email,
      dob: stu.dob.toISOString().slice(0, 10),
      gender: stu.gender,
      photoUrl: stu.user.avatarUrl || null,
      parentName,
      parentPhone,
      classId: classObj.id,
      className: classObj.name,
      sectionId: sectionObj.id,
      sectionName: sectionObj.name,
      totalSubjects: subjectsList.length,
      enteredSubjects: enteredCount,
      marksEntryStatus,
      totalMaxMarks: Number(totalMax.toFixed(2)),
      totalObtainedMarks: Number(totalObtained.toFixed(2)),
      percentage: overallPct,
      overallGrade: enteredCount > 0 ? overallResolved.grade : '-',
      overallGradePoint: enteredCount > 0 ? overallResolved.gradePoint : 0,
      resultStatus,
      classRank: null,
      attendance: {
        workingDays: att.workingDays,
        daysPresent: att.daysPresent,
        daysAbsent: att.daysAbsent,
        attendancePercent,
      },
      subjects: subjectResults,
      validationIssues,
      isReadyForGeneration: isReady,
      reportCard: existingRc
        ? {
            id: existingRc.id,
            version: existingRc.version,
            status: existingRc.status,
            isLocked: existingRc.isLocked,
            board: existingRc.board,
            templateId: existingRc.templateId,
            issueDate: existingRc.issueDate ? existingRc.issueDate.toISOString().slice(0, 10) : null,
            generatedAt: existingRc.generatedAt.toISOString(),
            verifiedAt: existingRc.verifiedAt ? existingRc.verifiedAt.toISOString() : null,
            teacherApprovedAt: existingRc.teacherApprovedAt ? existingRc.teacherApprovedAt.toISOString() : null,
            principalApprovedAt: existingRc.principalApprovedAt ? existingRc.principalApprovedAt.toISOString() : null,
            publishedAt: existingRc.publishedAt ? existingRc.publishedAt.toISOString() : null,
            rejectionReason: existingRc.rejectionReason,
            remarks: {
              classTeacherRemark: existingRc.remarkRecord?.classTeacherRemark || '',
              improvementSuggestions: existingRc.remarkRecord?.improvementSuggestions || '',
              strengthsAchievements: existingRc.remarkRecord?.strengthsAchievements || '',
              principalRemark: existingRc.remarkRecord?.principalRemark || '',
              coScholastic: parsedCoScholastic,
            },
            approvalsCount: existingRc._count.approvals,
            revisionsCount: existingRc._count.revisionHistory,
            downloadCount: existingRc.publication?.downloadCount ?? 0,
          }
        : null,
    };
  });

  // Compute dense Class Rank across evaluated students when enabled
  if (enableRank) {
    const ranked = computedRows
      .filter((r) => r.enteredSubjects > 0 && r.resultStatus !== 'FAIL')
      .sort((a, b) => b.percentage - a.percentage || b.totalObtainedMarks - a.totalObtainedMarks);
    let currentRank = 0;
    let lastPct = -1;
    for (const r of ranked) {
      if (r.percentage !== lastPct) {
        currentRank++;
        lastPct = r.percentage;
      }
      r.classRank = currentRank;
    }
  }

  // Summary metrics
  const summary = {
    totalEnrolledStudents: computedRows.length,
    marksEntryCompleted: computedRows.filter((r) => r.marksEntryStatus === 'COMPLETED').length,
    resultsPending: computedRows.filter((r) => r.marksEntryStatus !== 'COMPLETED').length,
    reportCardsGenerated: computedRows.filter((r) => r.reportCard !== null).length,
    awaitingPrincipalApproval: computedRows.filter(
      (r) =>
        r.reportCard &&
        ['MARKS_VERIFIED', 'TEACHER_APPROVED'].includes(r.reportCard.status)
    ).length,
    publishedReportCards: computedRows.filter((r) => r.reportCard?.status === 'PUBLISHED').length,
  };

  // Optional resultStatus filter
  const filteredRows = params.resultStatusFilter && params.resultStatusFilter !== 'ALL'
    ? computedRows.filter((r) => {
        const f = params.resultStatusFilter!.toUpperCase();
        if (['PASS', 'FAIL', 'COMPARTMENT', 'INCOMPLETE'].includes(f)) return r.resultStatus === f;
        if (f === 'NOT_GENERATED') return !r.reportCard;
        return r.reportCard?.status === f;
      })
    : computedRows;

  return {
    school: {
      id: school?.id || schoolId,
      name: school?.name || 'EdvoNest International School',
      affiliationNo: school?.affiliationNo || 'CBSE-AFF-2026',
      board: resolvedBoard,
      email: school?.email || 'info@edvonest.edu',
      phone: school?.phone || '+91-00000-00000',
      address: [school?.address, school?.city, school?.state, school?.pincode].filter(Boolean).join(', '),
      logoUrl: school?.logoUrl || null,
    },
    academicYear: academicYear ? { id: academicYear.id, name: academicYear.name } : null,
    exam: { id: exam.id, name: exam.name, term: exam.term, category: exam.category, status: exam.status },
    classInfo: { id: classObj.id, name: classObj.name },
    sectionInfo: {
      id: sectionObj.id,
      name: sectionObj.name,
      classTeacherName: sectionObj.classTeacher
        ? `${sectionObj.classTeacher.user.firstName} ${sectionObj.classTeacher.user.lastName}`.trim()
        : 'Class Advisor',
    },
    gradingScheme: scheme
      ? {
          id: scheme.id,
          code: scheme.code,
          name: scheme.name,
          board: scheme.board,
          passPercent: scheme.passPercent,
          bands: scheme.bands,
        }
      : null,
    activeTemplate: activeTemplate
      ? {
          id: activeTemplate.id,
          name: activeTemplate.name,
          code: activeTemplate.code,
          board: activeTemplate.board,
          layoutType: activeTemplate.layoutType,
          headerTitle: activeTemplate.headerTitle,
          showLogo: activeTemplate.showLogo,
          showStudentPhoto: activeTemplate.showStudentPhoto,
          showClassRank: activeTemplate.showClassRank,
          showAttendance: activeTemplate.showAttendance,
          showCoScholastic: activeTemplate.showCoScholastic,
          showComponentBreakdown: activeTemplate.showComponentBreakdown,
          showTeacherRemarks: activeTemplate.showTeacherRemarks,
          showSchoolSeal: activeTemplate.showSchoolSeal,
          coScholasticCategories: templateCoScholasticCategories,
          footerNote: activeTemplate.footerNote || '',
        }
      : null,
    summary,
    students: filteredRows,
    allStudentsCount: computedRows.length,
  };
}

/**
 * Generates (or regenerates after revision) individual or bulk report cards in one atomic transaction.
 */
export async function generateReportCardsAtomic(params: {
  schoolId: string;
  academicYearId: string;
  examId: string;
  classId: string;
  sectionId: string;
  board?: string | null;
  templateId?: string | null;
  studentIds?: string[];
  allowPartialMarks?: boolean;
  actorId: string;
  actorName: string;
  actorRole: string;
  reason?: string;
}) {
  const computed = await computeClassSectionResults({
    schoolId: params.schoolId,
    academicYearId: params.academicYearId,
    classId: params.classId,
    sectionId: params.sectionId,
    examId: params.examId,
    board: params.board,
  });

  const targetStudents =
    params.studentIds && params.studentIds.length > 0
      ? computed.students.filter((s) => params.studentIds!.includes(s.studentId))
      : computed.students;

  if (targetStudents.length === 0) {
    throw new Error('No enrolled students found matching the selected criteria.');
  }

  const templates = await ensureDefaultReportCardTemplates(params.schoolId);
  const chosenTemplate =
    (params.templateId && templates.find((t) => t.id === params.templateId)) ||
    templates.find((t) => t.id === computed.activeTemplate?.id) ||
    templates[0];

  const eligible: ComputedStudentResultRow[] = [];
  const skippedIncomplete: Array<{ studentId: string; studentName: string; admissionNumber: string; issues: string[] }> = [];
  const skippedLocked: Array<{ studentId: string; studentName: string; reason: string }> = [];

  for (const stu of targetStudents) {
    // Published & locked cards cannot be overwritten without authorized revision reopen
    if (stu.reportCard?.isLocked && stu.reportCard.status === 'PUBLISHED') {
      skippedLocked.push({
        studentId: stu.studentId,
        studentName: stu.studentName,
        reason: 'Published report card is locked. Request an authorized revision before regenerating.',
      });
      continue;
    }

    const canProceed = params.allowPartialMarks
      ? stu.enteredSubjects > 0 && Boolean(computed.gradingScheme)
      : stu.isReadyForGeneration;

    if (!canProceed) {
      skippedIncomplete.push({
        studentId: stu.studentId,
        studentName: stu.studentName,
        admissionNumber: stu.admissionNumber,
        issues:
          stu.validationIssues.length > 0
            ? stu.validationIssues
            : ['Marks have not been entered for any subject yet.'],
      });
      continue;
    }

    eligible.push(stu);
  }

  if (eligible.length === 0) {
    return {
      success: false,
      batchId: null,
      generatedCount: 0,
      incompleteCount: skippedIncomplete.length,
      lockedCount: skippedLocked.length,
      skippedIncomplete,
      skippedLocked,
      reportCards: [],
      message:
        skippedLocked.length > 0
          ? 'Selected report cards are published and locked. Use "Request Revision" to reopen for corrections.'
          : 'No eligible students had complete marks ready for report card generation.',
    };
  }

  const batchResult = await prisma.$transaction(async (tx) => {
    const batch = await tx.reportCardGenerationBatch.create({
      data: {
        schoolId: params.schoolId,
        academicYearId: params.academicYearId,
        examId: params.examId,
        classId: params.classId,
        sectionId: params.sectionId,
        templateId: chosenTemplate?.id || null,
        generatedById: params.actorId,
        totalStudents: targetStudents.length,
        generatedCount: eligible.length,
        incompleteCount: skippedIncomplete.length,
        status: skippedIncomplete.length === 0 ? 'COMPLETED' : 'PARTIAL',
        validationSummaryJson: JSON.stringify({ skippedIncomplete, skippedLocked }),
      },
    });

    const createdCards: Array<{ id: string; studentId: string; version: number; status: string }> = [];

    for (const stu of eligible) {
      const existing = await tx.studentReportCard.findUnique({
        where: {
          schoolId_academicYearId_examId_studentId: {
            schoolId: params.schoolId,
            academicYearId: params.academicYearId,
            examId: params.examId,
            studentId: stu.studentId,
          },
        },
        include: { remarkRecord: true },
      });

      const nextVersion = existing ? existing.version + 1 : 1;
      const defaultRemark =
        stu.percentage >= 85
          ? 'Excellent academic performance. Keep up the consistent dedication.'
          : stu.percentage >= 65
          ? 'Good progress overall. Continued practice will help achieve top distinction.'
          : stu.percentage >= 40
          ? 'Satisfactory effort. Focused revision in weaker areas is recommended.'
          : 'Needs structured academic guidance and regular practice across core subjects.';

      const coScholasticArr =
        stu.reportCard?.remarks.coScholastic?.length
          ? stu.reportCard.remarks.coScholastic
          : (computed.activeTemplate?.coScholasticCategories || DEFAULT_CO_SCHOLASTIC_CATEGORIES).map((cat) => ({
              category: cat,
              grade: 'A',
              remarks: '',
            }));

      const snapshotPayload = {
        version: nextVersion,
        generatedAt: new Date().toISOString(),
        school: computed.school,
        academicYear: computed.academicYear,
        exam: computed.exam,
        classInfo: computed.classInfo,
        sectionInfo: computed.sectionInfo,
        template: computed.activeTemplate,
        gradingScheme: computed.gradingScheme,
        student: {
          studentId: stu.studentId,
          studentName: stu.studentName,
          admissionNumber: stu.admissionNumber,
          rollNumber: stu.rollNumber,
          dob: stu.dob,
          gender: stu.gender,
          photoUrl: stu.photoUrl,
          parentName: stu.parentName,
          parentPhone: stu.parentPhone,
        },
        performance: {
          totalMaxMarks: stu.totalMaxMarks,
          totalObtainedMarks: stu.totalObtainedMarks,
          percentage: stu.percentage,
          overallGrade: stu.overallGrade,
          overallGradePoint: stu.overallGradePoint,
          resultStatus: stu.resultStatus,
          classRank: stu.classRank,
        },
        attendance: stu.attendance,
        subjects: stu.subjects,
        coScholastic: coScholasticArr,
        remarks: {
          classTeacherRemark: existing?.remarkRecord?.classTeacherRemark || defaultRemark,
          improvementSuggestions: existing?.remarkRecord?.improvementSuggestions || '',
          strengthsAchievements: existing?.remarkRecord?.strengthsAchievements || '',
          principalRemark: existing?.remarkRecord?.principalRemark || '',
        },
      };

      const rc = existing
        ? await tx.studentReportCard.update({
            where: { id: existing.id },
            data: {
              templateId: chosenTemplate?.id || existing.templateId,
              batchId: batch.id,
              gradingSchemeId: computed.gradingScheme?.id || existing.gradingSchemeId,
              board: computed.school.board,
              version: nextVersion,
              status: 'DRAFT',
              isLocked: false,
              totalMaxMarks: stu.totalMaxMarks,
              totalObtainedMarks: stu.totalObtainedMarks,
              percentage: stu.percentage,
              overallGrade: stu.overallGrade,
              overallGradePoint: stu.overallGradePoint,
              resultStatus: stu.resultStatus,
              classRank: stu.classRank,
              workingDays: stu.attendance.workingDays,
              daysPresent: stu.attendance.daysPresent,
              daysAbsent: stu.attendance.daysAbsent,
              attendancePercent: stu.attendance.attendancePercent,
              coScholasticJson: JSON.stringify(coScholasticArr),
              generatedById: params.actorId,
              generatedAt: new Date(),
              rejectionReason: null,
              snapshotJson: JSON.stringify(snapshotPayload),
            },
          })
        : await tx.studentReportCard.create({
            data: {
              schoolId: params.schoolId,
              academicYearId: params.academicYearId,
              examId: params.examId,
              classId: params.classId,
              sectionId: params.sectionId,
              studentId: stu.studentId,
              templateId: chosenTemplate?.id || null,
              batchId: batch.id,
              gradingSchemeId: computed.gradingScheme?.id || null,
              board: computed.school.board,
              version: 1,
              status: 'DRAFT',
              isLocked: false,
              totalMaxMarks: stu.totalMaxMarks,
              totalObtainedMarks: stu.totalObtainedMarks,
              percentage: stu.percentage,
              overallGrade: stu.overallGrade,
              overallGradePoint: stu.overallGradePoint,
              resultStatus: stu.resultStatus,
              classRank: stu.classRank,
              workingDays: stu.attendance.workingDays,
              daysPresent: stu.attendance.daysPresent,
              daysAbsent: stu.attendance.daysAbsent,
              attendancePercent: stu.attendance.attendancePercent,
              coScholasticJson: JSON.stringify(coScholasticArr),
              issueDate: new Date(),
              generatedById: params.actorId,
              generatedAt: new Date(),
              snapshotJson: JSON.stringify(snapshotPayload),
            },
          });

      // Replace subject snapshot rows cleanly
      await tx.studentReportCardSubject.deleteMany({ where: { reportCardId: rc.id } });
      if (stu.subjects.length > 0) {
        await tx.studentReportCardSubject.createMany({
          data: stu.subjects.map((sub, i) => ({
            reportCardId: rc.id,
            subjectId: sub.subjectId,
            subjectName: sub.subjectName,
            subjectCode: sub.subjectCode,
            maxMarks: sub.maxMarks,
            passingMarks: sub.passingMarks,
            obtainedMarks: sub.obtainedMarks ?? 0,
            percentage: sub.percentage ?? 0,
            grade: sub.grade,
            gradePoint: sub.gradePoint,
            isPassed: sub.isPassed ?? false,
            attendanceStatus: sub.attendanceStatus,
            componentsJson: JSON.stringify(sub.components),
            remarks: sub.remarks || null,
            sortOrder: i + 1,
          })),
        });
      }

      // Ensure StudentReportCardRemark exists
      await tx.studentReportCardRemark.upsert({
        where: { reportCardId: rc.id },
        create: {
          reportCardId: rc.id,
          classTeacherRemark: defaultRemark,
          coScholasticJson: JSON.stringify(coScholasticArr),
          updatedById: params.actorId,
        },
        update: {},
      });

      // Record Revision History
      await tx.reportCardRevisionHistory.create({
        data: {
          reportCardId: rc.id,
          version: nextVersion,
          changeType: existing ? 'REGENERATED' : 'GENERATED',
          reason: params.reason || (existing ? 'Regenerated from latest marks' : 'Initial report card generation'),
          previousSnapshotJson: existing?.snapshotJson || null,
          newSnapshotJson: JSON.stringify(snapshotPayload),
          changedById: params.actorId,
          changedByName: params.actorName,
        },
      });

      if (existing) {
        await tx.reportCardApproval.create({
          data: {
            reportCardId: rc.id,
            fromStatus: existing.status,
            toStatus: 'DRAFT',
            action: 'REGENERATE',
            actedById: params.actorId,
            actedByName: params.actorName,
            actedByRole: params.actorRole,
            comments: params.reason || `Regenerated v${nextVersion}`,
          },
        });
      }

      createdCards.push({ id: rc.id, studentId: rc.studentId, version: rc.version, status: rc.status });
    }

    return { batch, createdCards };
  });

  return {
    success: true,
    batchId: batchResult.batch.id,
    generatedCount: batchResult.createdCards.length,
    incompleteCount: skippedIncomplete.length,
    lockedCount: skippedLocked.length,
    skippedIncomplete,
    skippedLocked,
    reportCards: batchResult.createdCards,
  };
}

/**
 * Approval, Publishing & Revision Workflow:
 * DRAFT -> MARKS_VERIFIED -> TEACHER_APPROVED -> PRINCIPAL_APPROVED -> PUBLISHED
 * Plus REJECT and authorized REQUEST_REVISION (reopens PUBLISHED cards with audit trail).
 */
export async function transitionReportCardWorkflowAtomic(params: {
  schoolId: string;
  reportCardIds: string[];
  action:
    | 'VERIFY_MARKS'
    | 'TEACHER_APPROVE'
    | 'PRINCIPAL_APPROVE'
    | 'REJECT'
    | 'PUBLISH'
    | 'REQUEST_REVISION';
  comments?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
}) {
  const cards = await prisma.studentReportCard.findMany({
    where: { id: { in: params.reportCardIds }, schoolId: params.schoolId },
    include: {
      exam: { select: { id: true, name: true } },
      student: {
        include: {
          user: { select: { firstName: true, lastName: true } },
          parents: { include: { parent: { include: { user: { select: { id: true } } } } }, take: 2 },
        },
      },
      remarkRecord: true,
    },
  });

  if (cards.length === 0) {
    throw new Error('No matching report cards found.');
  }

  const isPrincipalOrAdmin = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'].includes(params.actorRole);
  const isTeacherOrAbove = isPrincipalOrAdmin || ['TEACHER', 'CLASS_TEACHER'].includes(params.actorRole);

  if (['PRINCIPAL_APPROVE', 'REJECT', 'PUBLISH', 'REQUEST_REVISION'].includes(params.action) && !isPrincipalOrAdmin) {
    throw new Error('Forbidden: Only Principal or School Administrator can perform this approval/publishing action.');
  }
  if (['VERIFY_MARKS', 'TEACHER_APPROVE'].includes(params.action) && !isTeacherOrAbove) {
    throw new Error('Forbidden: Only authorized teachers or administrators can verify or approve marks.');
  }
  if ((params.action === 'REJECT' || params.action === 'REQUEST_REVISION') && !params.comments?.trim()) {
    throw new Error('A reason/comment is required when rejecting or requesting a revision.');
  }

  const now = new Date();
  const updatedIds: string[] = [];

  await prisma.$transaction(async (tx) => {
    for (const card of cards) {
      let nextStatus: ReportCardWorkflowStatus = card.status as ReportCardWorkflowStatus;
      const updateData: any = {};

      if (params.action === 'VERIFY_MARKS') {
        if (card.isLocked && card.status === 'PUBLISHED') {
          throw new Error('Published report cards are read-only. Request a revision first.');
        }
        nextStatus = 'MARKS_VERIFIED';
        updateData.status = nextStatus;
        updateData.verifiedById = params.actorId;
        updateData.verifiedAt = now;
        updateData.rejectionReason = null;
      } else if (params.action === 'TEACHER_APPROVE') {
        if (card.isLocked && card.status === 'PUBLISHED') {
          throw new Error('Published report cards are read-only.');
        }
        nextStatus = 'TEACHER_APPROVED';
        updateData.status = nextStatus;
        if (!card.verifiedAt) {
          updateData.verifiedById = params.actorId;
          updateData.verifiedAt = now;
        }
        updateData.teacherApprovedById = params.actorId;
        updateData.teacherApprovedAt = now;
        updateData.rejectionReason = null;
      } else if (params.action === 'PRINCIPAL_APPROVE') {
        if (card.isLocked && card.status === 'PUBLISHED') {
          throw new Error('Report card is already published.');
        }
        nextStatus = 'PRINCIPAL_APPROVED';
        updateData.status = nextStatus;
        updateData.principalApprovedById = params.actorId;
        updateData.principalApprovedAt = now;
        updateData.rejectionReason = null;
      } else if (params.action === 'REJECT') {
        if (card.status === 'PUBLISHED') {
          throw new Error('Use Request Revision to reopen an already published report card.');
        }
        nextStatus = 'REJECTED';
        updateData.status = nextStatus;
        updateData.isLocked = false;
        updateData.rejectionReason = params.comments?.trim();
      } else if (params.action === 'PUBLISH') {
        // Allow Principal/Admin to publish from PRINCIPAL_APPROVED (or auto-record principal approval if School Admin/Principal)
        if (!['PRINCIPAL_APPROVED', 'TEACHER_APPROVED', 'MARKS_VERIFIED'].includes(card.status)) {
          throw new Error(`Report card must be verified/approved before publishing (current status: ${card.status}).`);
        }
        nextStatus = 'PUBLISHED';
        updateData.status = nextStatus;
        updateData.isLocked = true;
        updateData.issueDate = card.issueDate || now;
        if (!card.principalApprovedAt) {
          updateData.principalApprovedById = params.actorId;
          updateData.principalApprovedAt = now;
        }
        updateData.publishedById = params.actorId;
        updateData.publishedAt = now;

        // Refresh snapshot with latest remarks before locking
        if (card.snapshotJson && card.remarkRecord) {
          try {
            const snap = JSON.parse(card.snapshotJson);
            snap.remarks = {
              classTeacherRemark: card.remarkRecord.classTeacherRemark || '',
              improvementSuggestions: card.remarkRecord.improvementSuggestions || '',
              strengthsAchievements: card.remarkRecord.strengthsAchievements || '',
              principalRemark: card.remarkRecord.principalRemark || '',
            };
            if (card.remarkRecord.coScholasticJson) {
              snap.coScholastic = JSON.parse(card.remarkRecord.coScholasticJson);
            }
            snap.publishedAt = now.toISOString();
            updateData.snapshotJson = JSON.stringify(snap);
          } catch {}
        }

        await tx.reportCardPublication.upsert({
          where: { reportCardId: card.id },
          create: {
            schoolId: params.schoolId,
            reportCardId: card.id,
            studentId: card.studentId,
            examId: card.examId,
            publishedById: params.actorId,
            publishedAt: now,
            parentVisible: true,
            parentNotified: true,
            isRevoked: false,
          },
          update: {
            publishedById: params.actorId,
            publishedAt: now,
            parentVisible: true,
            parentNotified: true,
            isRevoked: false,
            revokedAt: null,
            revokedReason: null,
          },
        });

        // Notify linked parents
        for (const pMap of card.student.parents) {
          const pUserId = pMap.parent?.user?.id;
          if (pUserId) {
            await tx.notification.create({
              data: {
                userId: pUserId,
                title: `Report Card Published: ${card.exam.name}`,
                message: `The official ${card.exam.name} report card for ${card.student.user.firstName} ${card.student.user.lastName} is now published and ready to view/download in the Parent Portal.`,
                type: 'EXAM_RESULT',
                link: '/dashboard/parent-portal-v2',
              },
            });
          }
        }
      } else if (params.action === 'REQUEST_REVISION') {
        nextStatus = 'REVISION_REQUESTED';
        updateData.status = nextStatus;
        updateData.isLocked = false;
        updateData.rejectionReason = params.comments?.trim();

        await tx.reportCardPublication.updateMany({
          where: { reportCardId: card.id },
          data: {
            isRevoked: true,
            parentVisible: false,
            revokedAt: now,
            revokedReason: params.comments?.trim() || 'Authorized revision requested',
          },
        });

        await tx.reportCardRevisionHistory.create({
          data: {
            reportCardId: card.id,
            version: card.version,
            changeType: 'CORRECTION_REOPENED',
            reason: params.comments?.trim() || 'Authorized post-publication correction requested',
            previousSnapshotJson: card.snapshotJson,
            newSnapshotJson: null,
            changedById: params.actorId,
            changedByName: params.actorName,
          },
        });
      }

      await tx.studentReportCard.update({
        where: { id: card.id },
        data: updateData,
      });

      await tx.reportCardApproval.create({
        data: {
          reportCardId: card.id,
          fromStatus: card.status,
          toStatus: nextStatus,
          action: params.action,
          actedById: params.actorId,
          actedByName: params.actorName,
          actedByRole: params.actorRole,
          comments: params.comments?.trim() || null,
          actedAt: now,
        },
      });

      updatedIds.push(card.id);
    }
  });

  return {
    success: true,
    updatedCount: updatedIds.length,
    updatedIds,
    action: params.action,
  };
}

/**
 * Updates teacher remarks, improvement suggestions, strengths, principal remark & co-scholastic grades.
 * Strictly blocks editing locked/published report cards.
 */
export async function saveReportCardRemarks(params: {
  schoolId: string;
  reportCardId: string;
  classTeacherRemark?: string;
  improvementSuggestions?: string;
  strengthsAchievements?: string;
  principalRemark?: string;
  coScholastic?: Array<{ category: string; grade: string; remarks?: string }>;
  actorId: string;
  actorName: string;
}) {
  const card = await prisma.studentReportCard.findFirst({
    where: { id: params.reportCardId, schoolId: params.schoolId },
    include: { remarkRecord: true },
  });
  if (!card) throw new Error('Report card not found.');
  if (card.isLocked && card.status === 'PUBLISHED') {
    throw new Error('Published report cards are read-only. Request an authorized revision to make changes.');
  }

  const coJson = params.coScholastic ? JSON.stringify(params.coScholastic) : card.remarkRecord?.coScholasticJson || card.coScholasticJson;

  const updatedRemark = await prisma.$transaction(async (tx) => {
    const rec = await tx.studentReportCardRemark.upsert({
      where: { reportCardId: card.id },
      create: {
        reportCardId: card.id,
        classTeacherRemark: params.classTeacherRemark ?? null,
        improvementSuggestions: params.improvementSuggestions ?? null,
        strengthsAchievements: params.strengthsAchievements ?? null,
        principalRemark: params.principalRemark ?? null,
        coScholasticJson: coJson,
        updatedById: params.actorId,
      },
      update: {
        ...(params.classTeacherRemark !== undefined ? { classTeacherRemark: params.classTeacherRemark } : {}),
        ...(params.improvementSuggestions !== undefined ? { improvementSuggestions: params.improvementSuggestions } : {}),
        ...(params.strengthsAchievements !== undefined ? { strengthsAchievements: params.strengthsAchievements } : {}),
        ...(params.principalRemark !== undefined ? { principalRemark: params.principalRemark } : {}),
        ...(params.coScholastic ? { coScholasticJson: coJson } : {}),
        updatedById: params.actorId,
      },
    });

    if (params.coScholastic) {
      await tx.studentReportCard.update({
        where: { id: card.id },
        data: { coScholasticJson: coJson },
      });
    }

    await tx.reportCardRevisionHistory.create({
      data: {
        reportCardId: card.id,
        version: card.version,
        changeType: 'REMARKS_UPDATED',
        reason: 'Updated teacher remarks / co-scholastic assessment',
        changedById: params.actorId,
        changedByName: params.actorName,
      },
    });

    return rec;
  });

  return updatedRemark;
}

/**
 * Fetches full printable report card detail (including approval trail & revision history).
 * For PUBLISHED cards, serves the frozen snapshot for historical accuracy.
 */
export async function getFullReportCardDetail(params: {
  schoolId: string;
  reportCardId?: string | null;
  academicYearId?: string | null;
  examId?: string | null;
  classId?: string | null;
  sectionId?: string | null;
  studentId?: string | null;
  parentMode?: boolean;
}) {
  let card = params.reportCardId
    ? await prisma.studentReportCard.findFirst({
        where: { id: params.reportCardId, schoolId: params.schoolId },
        include: {
          academicYear: { select: { id: true, name: true } },
          exam: { select: { id: true, name: true, term: true, category: true } },
          class: { select: { id: true, name: true } },
          section: {
            include: { classTeacher: { include: { user: { select: { firstName: true, lastName: true } } } } },
          },
          student: {
            include: {
              user: { select: { firstName: true, lastName: true, email: true, avatarUrl: true } },
              parents: {
                include: { parent: { include: { user: { select: { firstName: true, lastName: true, phone: true } } } } },
                take: 1,
              },
            },
          },
          template: true,
          gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } },
          subjects: { orderBy: { sortOrder: 'asc' } },
          remarkRecord: true,
          approvals: { orderBy: { actedAt: 'desc' } },
          publication: true,
          revisionHistory: { orderBy: { changedAt: 'desc' } },
        },
      })
    : null;

  if (!card && params.academicYearId && params.examId && params.studentId) {
    card = await prisma.studentReportCard.findUnique({
      where: {
        schoolId_academicYearId_examId_studentId: {
          schoolId: params.schoolId,
          academicYearId: params.academicYearId,
          examId: params.examId,
          studentId: params.studentId,
        },
      },
      include: {
        academicYear: { select: { id: true, name: true } },
        exam: { select: { id: true, name: true, term: true, category: true } },
        class: { select: { id: true, name: true } },
        section: {
          include: { classTeacher: { include: { user: { select: { firstName: true, lastName: true } } } } },
        },
        student: {
          include: {
            user: { select: { firstName: true, lastName: true, email: true, avatarUrl: true } },
            parents: {
              include: { parent: { include: { user: { select: { firstName: true, lastName: true, phone: true } } } } },
              take: 1,
            },
          },
        },
        template: true,
        gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } },
        subjects: { orderBy: { sortOrder: 'asc' } },
        remarkRecord: true,
        approvals: { orderBy: { actedAt: 'desc' } },
        publication: true,
        revisionHistory: { orderBy: { changedAt: 'desc' } },
      },
    });
  }

  if (params.parentMode) {
    if (!card || card.status !== 'PUBLISHED' || card.publication?.isRevoked) {
      throw new Error('This report card is not currently published for parent viewing.');
    }
  }

  const school =
    (await prisma.school.findUnique({ where: { id: params.schoolId } })) ||
    (await prisma.school.findFirst());

  if (card) {
    let coScholastic: Array<{ category: string; grade: string; remarks?: string }> = [];
    try {
      const rawCo = card.remarkRecord?.coScholasticJson || card.coScholasticJson;
      if (rawCo) coScholastic = JSON.parse(rawCo);
    } catch {}

    const parentRel = card.student.parents[0]?.parent;
    const parentName =
      card.student.fatherName ||
      card.student.motherName ||
      (parentRel?.user ? `${parentRel.user.firstName} ${parentRel.user.lastName}`.trim() : 'Parent / Guardian');

    return {
      isGenerated: true,
      id: card.id,
      version: card.version,
      status: card.status,
      isLocked: card.isLocked,
      board: card.board,
      issueDate: (card.issueDate || card.generatedAt).toISOString().slice(0, 10),
      school: {
        name: school?.name || 'EdvoNest International School',
        affiliationNo: school?.affiliationNo || 'CBSE-AFF-2026',
        board: card.board,
        address: [school?.address, school?.city, school?.state, school?.pincode].filter(Boolean).join(', '),
        phone: school?.phone || '+91-00000-00000',
        email: school?.email || 'info@edvonest.edu',
        logoUrl: school?.logoUrl || null,
      },
      template: card.template
        ? {
            id: card.template.id,
            name: card.template.name,
            board: card.template.board,
            layoutType: card.template.layoutType,
            headerTitle: card.template.headerTitle,
            showLogo: card.template.showLogo,
            showStudentPhoto: card.template.showStudentPhoto,
            showClassRank: card.template.showClassRank,
            showAttendance: card.template.showAttendance,
            showCoScholastic: card.template.showCoScholastic,
            showComponentBreakdown: card.template.showComponentBreakdown,
            showTeacherRemarks: card.template.showTeacherRemarks,
            showSchoolSeal: card.template.showSchoolSeal,
            footerNote: card.template.footerNote || '',
          }
        : null,
      academicYear: card.academicYear.name,
      exam: card.exam,
      student: {
        id: card.student.id,
        name: `${card.student.user.firstName} ${card.student.user.lastName}`.trim(),
        admissionNumber: card.student.admissionNumber,
        rollNumber: card.student.rollNumber || '-',
        className: card.class.name,
        sectionName: card.section.name,
        dob: card.student.dob.toISOString().slice(0, 10),
        gender: card.student.gender,
        photoUrl: card.student.user.avatarUrl || null,
        parentName,
      },
      subjects: card.subjects.map((s) => {
        let components: ComponentScoreDetail[] = [];
        try {
          if (s.componentsJson) components = JSON.parse(s.componentsJson);
        } catch {}
        return {
          subjectId: s.subjectId,
          subjectName: s.subjectName,
          subjectCode: s.subjectCode || 'SUB',
          maxMarks: s.maxMarks,
          passingMarks: s.passingMarks,
          obtainedMarks: s.obtainedMarks,
          percentage: s.percentage,
          grade: s.grade,
          gradePoint: s.gradePoint,
          isPassed: s.isPassed,
          attendanceStatus: s.attendanceStatus,
          components,
          remarks: s.remarks || '',
        };
      }),
      overall: {
        totalMaxMarks: card.totalMaxMarks,
        totalObtainedMarks: card.totalObtainedMarks,
        percentage: card.percentage,
        overallGrade: card.overallGrade,
        overallGradePoint: card.overallGradePoint,
        resultStatus: card.resultStatus,
        classRank: card.classRank,
      },
      attendance: {
        workingDays: card.workingDays,
        daysPresent: card.daysPresent,
        daysAbsent: card.daysAbsent,
        attendancePercent: card.attendancePercent,
      },
      coScholastic,
      remarks: {
        classTeacherRemark: card.remarkRecord?.classTeacherRemark || '',
        improvementSuggestions: card.remarkRecord?.improvementSuggestions || '',
        strengthsAchievements: card.remarkRecord?.strengthsAchievements || '',
        principalRemark: card.remarkRecord?.principalRemark || '',
      },
      signatures: {
        classTeacherName: card.section.classTeacher
          ? `${card.section.classTeacher.user.firstName} ${card.section.classTeacher.user.lastName}`.trim()
          : 'Class Teacher',
        principalApprovedAt: card.principalApprovedAt ? card.principalApprovedAt.toISOString() : null,
        publishedAt: card.publishedAt ? card.publishedAt.toISOString() : null,
      },
      gradingScale: card.gradingScheme?.bands || [],
      approvals: card.approvals.map((a) => ({
        id: a.id,
        fromStatus: a.fromStatus,
        toStatus: a.toStatus,
        action: a.action,
        actedByName: a.actedByName,
        actedByRole: a.actedByRole,
        comments: a.comments,
        actedAt: a.actedAt.toISOString(),
      })),
      revisionHistory: card.revisionHistory.map((rev) => ({
        id: rev.id,
        version: rev.version,
        changeType: rev.changeType,
        reason: rev.reason,
        changedByName: rev.changedByName,
        changedAt: rev.changedAt.toISOString(),
      })),
    };
  }

  // Live preview even before generating a saved snapshot
  if (params.academicYearId && params.examId && params.classId && params.sectionId && params.studentId) {
    const computed = await computeClassSectionResults({
      schoolId: params.schoolId,
      academicYearId: params.academicYearId,
      classId: params.classId,
      sectionId: params.sectionId,
      examId: params.examId,
    });
    const stu = computed.students.find((s) => s.studentId === params.studentId);
    if (!stu) throw new Error('Student not found in selected class/section.');

    return {
      isGenerated: false,
      id: null,
      version: 0,
      status: 'NOT_GENERATED',
      isLocked: false,
      board: computed.school.board,
      issueDate: new Date().toISOString().slice(0, 10),
      school: computed.school,
      template: computed.activeTemplate,
      academicYear: computed.academicYear?.name || '2026-2027',
      exam: computed.exam,
      student: {
        id: stu.studentId,
        name: stu.studentName,
        admissionNumber: stu.admissionNumber,
        rollNumber: stu.rollNumber,
        className: stu.className,
        sectionName: stu.sectionName,
        dob: stu.dob,
        gender: stu.gender,
        photoUrl: stu.photoUrl,
        parentName: stu.parentName,
      },
      subjects: stu.subjects,
      overall: {
        totalMaxMarks: stu.totalMaxMarks,
        totalObtainedMarks: stu.totalObtainedMarks,
        percentage: stu.percentage,
        overallGrade: stu.overallGrade,
        overallGradePoint: stu.overallGradePoint,
        resultStatus: stu.resultStatus,
        classRank: stu.classRank,
      },
      attendance: stu.attendance,
      coScholastic: (computed.activeTemplate?.coScholasticCategories || DEFAULT_CO_SCHOLASTIC_CATEGORIES).map(
        (cat) => ({ category: cat, grade: 'A', remarks: '' })
      ),
      remarks: {
        classTeacherRemark: '',
        improvementSuggestions: '',
        strengthsAchievements: '',
        principalRemark: '',
      },
      signatures: {
        classTeacherName: computed.sectionInfo.classTeacherName,
        principalApprovedAt: null,
        publishedAt: null,
      },
      gradingScale: computed.gradingScheme?.bands || [],
      approvals: [],
      revisionHistory: [],
    };
  }

  throw new Error('Report card not found.');
}

/**
 * Phase 7 — Result Analytics from actual examination results.
 */
export async function getReportCardAnalytics(params: {
  schoolId: string;
  academicYearId: string;
  classId: string;
  sectionId: string;
  examId: string;
  board?: string | null;
}) {
  const computed = await computeClassSectionResults(params);
  const evaluated = computed.students.filter((s) => s.enteredSubjects > 0);

  const pcts = evaluated.map((s) => s.percentage);
  const classAverage =
    pcts.length > 0 ? Number((pcts.reduce((a, b) => a + b, 0) / pcts.length).toFixed(1)) : 0;
  const highestPercentage = pcts.length > 0 ? Math.max(...pcts) : 0;
  const lowestPercentage = pcts.length > 0 ? Math.min(...pcts) : 0;

  const highestStudent = evaluated.find((s) => s.percentage === highestPercentage) || null;
  const lowestStudent = evaluated.find((s) => s.percentage === lowestPercentage) || null;

  const passedCount = evaluated.filter((s) => s.resultStatus === 'PASS').length;
  const failedCount = evaluated.filter((s) => s.resultStatus === 'FAIL' || s.resultStatus === 'COMPARTMENT').length;
  const passPercentage = evaluated.length > 0 ? Number(((passedCount / evaluated.length) * 100).toFixed(1)) : 0;
  const failPercentage = evaluated.length > 0 ? Number(((failedCount / evaluated.length) * 100).toFixed(1)) : 0;

  // Subject-wise analytics
  const subjMap = new Map<
    string,
    { subjectId: string; subjectName: string; scores: number[]; maxMarks: number; passed: number; total: number }
  >();
  for (const stu of evaluated) {
    for (const sub of stu.subjects) {
      if (sub.obtainedMarks === null) continue;
      const cur = subjMap.get(sub.subjectId) || {
        subjectId: sub.subjectId,
        subjectName: sub.subjectName,
        scores: [],
        maxMarks: sub.maxMarks,
        passed: 0,
        total: 0,
      };
      cur.scores.push(sub.obtainedMarks);
      cur.total++;
      if (sub.isPassed) cur.passed++;
      subjMap.set(sub.subjectId, cur);
    }
  }

  const subjectAverages = Array.from(subjMap.values()).map((s) => ({
    subjectId: s.subjectId,
    subjectName: s.subjectName,
    maxMarks: s.maxMarks,
    averageMarks: s.scores.length > 0 ? Number((s.scores.reduce((a, b) => a + b, 0) / s.scores.length).toFixed(1)) : 0,
    highestMarks: s.scores.length > 0 ? Math.max(...s.scores) : 0,
    lowestMarks: s.scores.length > 0 ? Math.min(...s.scores) : 0,
    passPercent: s.total > 0 ? Number(((s.passed / s.total) * 100).toFixed(1)) : 0,
    evaluatedStudents: s.total,
  }));

  // Grade distribution
  const gradeCounts = new Map<string, number>();
  for (const stu of evaluated) {
    const g = stu.overallGrade || '-';
    gradeCounts.set(g, (gradeCounts.get(g) || 0) + 1);
  }
  const gradeDistribution = Array.from(gradeCounts.entries()).map(([grade, count]) => ({
    grade,
    count,
    percent: evaluated.length > 0 ? Number(((count / evaluated.length) * 100).toFixed(1)) : 0,
  }));

  // Term-to-term comparison across exams in same academic year
  const yearExams = await prisma.exam.findMany({
    where: { academicYearId: params.academicYearId },
    orderBy: { startDate: 'asc' },
    select: { id: true, name: true, term: true },
  });

  const termComparison: Array<{ examId: string; examName: string; term: string; averagePercent: number; studentsEvaluated: number }> = [];
  for (const ex of yearExams) {
    const marks = await prisma.studentExamMark.findMany({
      where: { examId: ex.id, classId: params.classId, sectionId: params.sectionId, totalMarks: { not: null } },
      select: { studentId: true, totalMarks: true, maxMarks: true },
    });
    if (marks.length === 0) continue;
    const byStu = new Map<string, { obt: number; max: number }>();
    for (const m of marks) {
      const c = byStu.get(m.studentId) || { obt: 0, max: 0 };
      c.obt += m.totalMarks || 0;
      c.max += m.maxMarks || 100;
      byStu.set(m.studentId, c);
    }
    const stuPcts = Array.from(byStu.values()).map((x) => (x.max > 0 ? (x.obt / x.max) * 100 : 0));
    const avg = stuPcts.length > 0 ? Number((stuPcts.reduce((a, b) => a + b, 0) / stuPcts.length).toFixed(1)) : 0;
    termComparison.push({
      examId: ex.id,
      examName: ex.name,
      term: ex.term,
      averagePercent: avg,
      studentsEvaluated: stuPcts.length,
    });
  }

  // Students requiring academic improvement (< 50% or any failed subject)
  const studentsRequiringImprovement = evaluated
    .filter((s) => s.percentage < 50 || s.resultStatus === 'FAIL' || s.resultStatus === 'COMPARTMENT')
    .sort((a, b) => a.percentage - b.percentage)
    .map((s) => ({
      studentId: s.studentId,
      studentName: s.studentName,
      admissionNumber: s.admissionNumber,
      rollNumber: s.rollNumber,
      percentage: s.percentage,
      overallGrade: s.overallGrade,
      resultStatus: s.resultStatus,
      weakSubjects: s.subjects
        .filter((sub) => sub.obtainedMarks !== null && (sub.isPassed === false || (sub.percentage ?? 100) < 50))
        .map((sub) => `${sub.subjectName} (${sub.obtainedMarks}/${sub.maxMarks})`),
    }));

  return {
    totalEnrolled: computed.students.length,
    totalEvaluated: evaluated.length,
    classAverage,
    highestMarks: highestStudent
      ? {
          studentName: highestStudent.studentName,
          obtained: highestStudent.totalObtainedMarks,
          max: highestStudent.totalMaxMarks,
          percentage: highestStudent.percentage,
        }
      : null,
    lowestMarks: lowestStudent
      ? {
          studentName: lowestStudent.studentName,
          obtained: lowestStudent.totalObtainedMarks,
          max: lowestStudent.totalMaxMarks,
          percentage: lowestStudent.percentage,
        }
      : null,
    passedCount,
    failedCount,
    passPercentage,
    failPercentage,
    subjectAverages,
    gradeDistribution,
    termComparison,
    studentsRequiringImprovement,
  };
}
