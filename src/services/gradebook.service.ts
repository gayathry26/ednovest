import { prisma } from '@/lib/db';
import { SessionUser } from '@/lib/auth';
import { dispatchNotification } from '@/lib/notifications';
import {
  ensureDefaultGradingSchemes,
  publishExamResultsAtomic,
  resolveGrade,
} from '@/services/examinations.service';

export const GRADEBOOK_ADMIN_ROLES = [
  'SUPER_ADMIN',
  'SCHOOL_ADMIN',
  'PRINCIPAL',
  'VICE_PRINCIPAL',
];
export const GRADEBOOK_PUBLISH_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'];
export const GRADEBOOK_TEACHER_ROLES = ['TEACHER', 'CLASS_TEACHER'];

export interface ComponentInput {
  assessmentComponentId: string;
  marksObtained: number | null;
  attendanceStatus?: 'PRESENT' | 'ABSENT' | 'EXEMPTED' | 'MEDICAL_LEAVE';
  remarks?: string | null;
}

export interface StudentMarkInput {
  studentId: string;
  attendanceStatus?: 'PRESENT' | 'ABSENT' | 'EXEMPTED' | 'MEDICAL_LEAVE' | 'WITHHELD';
  remarks?: string | null;
  components: ComponentInput[];
}

export function applyRounding(value: number, rule: string): number {
  switch (rule) {
    case 'NEAREST_INT':
      return Math.round(value);
    case 'NEAREST_HALF':
      return Math.round(value * 2) / 2;
    case 'CEIL':
      return Math.ceil(value);
    case 'TWO_DECIMALS':
    default:
      return Number(value.toFixed(2));
  }
}

/**
 * Fetches enrolled students strictly for the chosen (classId, sectionId) and academicYearId.
 * Falls back to active enrollment in (classId, sectionId) only if exam has no academicYearId.
 * NEVER mixes students from another class or section.
 */
export async function getEnrolledStudentsForSection(params: {
  classId: string;
  sectionId: string;
  academicYearId?: string | null;
}) {
  const { classId, sectionId, academicYearId } = params;

  const baseWhere: any = {
    classId,
    sectionId,
    status: 'ACTIVE',
    student: { isArchived: false },
  };

  let enrollments = await prisma.studentEnrollment.findMany({
    where: academicYearId ? { ...baseWhere, academicYearId } : baseWhere,
    include: {
      student: {
        include: {
          user: { select: { id: true, firstName: true, lastName: true, email: true } },
        },
      },
    },
    orderBy: [{ student: { rollNumber: 'asc' } }, { student: { admissionNumber: 'asc' } }],
  });

  // If the selected academic year has no fresh enrollment roll-over yet for this exact section,
  // check active enrollments strictly within this SAME classId & sectionId so existing cohorts work cleanly
  if (enrollments.length === 0 && academicYearId) {
    enrollments = await prisma.studentEnrollment.findMany({
      where: baseWhere,
      include: {
        student: {
          include: {
            user: { select: { id: true, firstName: true, lastName: true, email: true } },
          },
        },
      },
      orderBy: [{ student: { rollNumber: 'asc' } }, { student: { admissionNumber: 'asc' } }],
    });
  }

  // Deduplicate by studentId preserving order
  const seen = new Set<string>();
  const students: Array<{
    id: string;
    userId: string;
    rollNumber: string;
    admissionNumber: string;
    name: string;
    email: string;
  }> = [];

  for (const enr of enrollments) {
    if (seen.has(enr.studentId)) continue;
    seen.add(enr.studentId);
    students.push({
      id: enr.student.id,
      userId: enr.student.user.id,
      rollNumber: enr.student.rollNumber || '-',
      admissionNumber: enr.student.admissionNumber,
      name: `${enr.student.user.firstName} ${enr.student.user.lastName}`.trim(),
      email: enr.student.user.email,
    });
  }

  return students;
}

/**
 * Computes the exact set of (classId, sectionId, subjectId) combinations a Teacher is authorized
 * to access & enter marks for, derived strictly from Teachers & HR allocations and published timetables.
 */
export async function getTeacherAuthorizedScope(user: SessionUser, academicYearId?: string | null) {
  if (GRADEBOOK_ADMIN_ROLES.includes(user.role)) {
    return { isAdmin: true, teacherId: null, pairs: [] as Array<{ classId: string; sectionId: string | null; subjectId: string | null }> };
  }

  const teacher = await prisma.teacherProfile.findUnique({
    where: { userId: user.id },
    include: {
      teacherAllocations: {
        where: academicYearId ? { academicYearId } : undefined,
      },
      teacherSubjects: {
        include: { subject: { select: { id: true, classId: true } } },
      },
      sections: { where: { isActive: true } },
    },
  });

  if (!teacher) {
    return { isAdmin: false, teacherId: null, pairs: [] };
  }

  const pubEntries = await prisma.timetableEntry.findMany({
    where: {
      teacherId: teacher.id,
      ...(academicYearId ? { academicYearId } : {}),
      timetable: { status: 'PUBLISHED' },
    },
    select: {
      sectionId: true,
      subjectId: true,
      section: { select: { classId: true } },
    },
  });

  const pairs: Array<{ classId: string; sectionId: string | null; subjectId: string | null }> = [];
  for (const a of teacher.teacherAllocations) {
    pairs.push({ classId: a.classId, sectionId: a.sectionId, subjectId: a.subjectId });
  }
  for (const pe of pubEntries) {
    pairs.push({ classId: pe.section.classId, sectionId: pe.sectionId, subjectId: pe.subjectId });
  }
  for (const ts of teacher.teacherSubjects) {
    if (ts.subject.classId) {
      pairs.push({ classId: ts.subject.classId, sectionId: null, subjectId: ts.subjectId });
    }
  }

  return { isAdmin: false, teacherId: teacher.id, pairs };
}

export function isTeacherAuthorizedForSubject(
  scope: Awaited<ReturnType<typeof getTeacherAuthorizedScope>>,
  classId: string,
  sectionId: string,
  subjectId: string
): boolean {
  if (scope.isAdmin) return true;
  if (!scope.teacherId) return false;
  return scope.pairs.some(
    (p) =>
      p.classId === classId &&
      (p.sectionId === null || p.sectionId === sectionId) &&
      (p.subjectId === null || p.subjectId === subjectId)
  );
}

/**
 * Returns or initializes the normalized AssessmentConfiguration + AssessmentComponents
 * for (examId, classId, subjectId) without hardcoding practicals for non-practical subjects.
 */
export async function getOrCreateAssessmentConfig(params: {
  schoolId: string;
  examId: string;
  classId: string;
  subjectId: string;
}) {
  const { schoolId, examId, classId, subjectId } = params;

  const existing = await prisma.assessmentConfiguration.findUnique({
    where: { examId_classId_subjectId: { examId, classId, subjectId } },
    include: {
      components: { orderBy: { displayOrder: 'asc' } },
      gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } },
    },
  });
  if (existing && existing.components.length > 0) {
    return existing;
  }

  const [exam, subject, schedule, schemes] = await Promise.all([
    prisma.exam.findUnique({ where: { id: examId } }),
    prisma.subject.findUnique({ where: { id: subjectId } }),
    prisma.examSchedule.findFirst({ where: { examId, subjectId } }),
    ensureDefaultGradingSchemes(schoolId),
  ]);

  if (!exam || !subject) {
    throw new Error('Examination or subject not found.');
  }

  const maxMarks = schedule?.maxMarks || 100;
  const passMarks = schedule?.passMarks || Math.round(maxMarks * 0.33);
  const defaultScheme =
    schemes.find((s) => s.id === exam.gradingSchemeId) ||
    schemes.find((s) => s.isDefault) ||
    schemes[0];

  const subjNameLower = subject.name.toLowerCase();
  const isLabOrPractical =
    subject.type === 'LAB' ||
    subjNameLower.includes('science') ||
    subjNameLower.includes('physics') ||
    subjNameLower.includes('chemistry') ||
    subjNameLower.includes('biology') ||
    subjNameLower.includes('computer');

  const defaultComponents = isLabOrPractical
    ? [
        {
          componentName: 'Theory',
          componentType: 'THEORY',
          maximumMarks: Math.round(maxMarks * 0.7),
          weightage: 70,
          displayOrder: 1,
          isRequired: true,
        },
        {
          componentName: 'Practical',
          componentType: 'PRACTICAL',
          maximumMarks: Math.round(maxMarks * 0.2),
          weightage: 20,
          displayOrder: 2,
          isRequired: true,
        },
        {
          componentName: 'Internal',
          componentType: 'INTERNAL',
          maximumMarks: maxMarks - Math.round(maxMarks * 0.7) - Math.round(maxMarks * 0.2),
          weightage: 10,
          displayOrder: 3,
          isRequired: true,
        },
      ]
    : [
        {
          componentName: 'Theory',
          componentType: 'THEORY',
          maximumMarks: Math.round(maxMarks * 0.8),
          weightage: 80,
          displayOrder: 1,
          isRequired: true,
        },
        {
          componentName: 'Internal',
          componentType: 'INTERNAL',
          maximumMarks: maxMarks - Math.round(maxMarks * 0.8),
          weightage: 20,
          displayOrder: 2,
          isRequired: true,
        },
      ];

  if (existing) {
    await prisma.assessmentComponent.createMany({
      data: defaultComponents.map((c) => ({
        ...c,
        assessmentConfigurationId: existing.id,
      })),
    });
    return prisma.assessmentConfiguration.findUniqueOrThrow({
      where: { id: existing.id },
      include: {
        components: { orderBy: { displayOrder: 'asc' } },
        gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } },
      },
    });
  }

  return prisma.assessmentConfiguration.create({
    data: {
      schoolId,
      examId,
      classId,
      subjectId,
      maximumMarks: maxMarks,
      passingMarks: passMarks,
      calculationMethod: 'SUM',
      roundingRule: 'TWO_DECIMALS',
      gradingSchemeId: defaultScheme?.id || null,
      components: {
        create: defaultComponents,
      },
    },
    include: {
      components: { orderBy: { displayOrder: 'asc' } },
      gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } },
    },
  });
}

/**
 * Pure server-side derivation of totalMarks, percentage, grade, gradePoint & pass status
 * from validated component marks & attendance status.
 */
export function computeSubjectMarkMetrics(params: {
  config: {
    maximumMarks: number;
    passingMarks: number;
    calculationMethod: string;
    roundingRule: string;
    components: Array<{
      id: string;
      componentName: string;
      componentType: string;
      maximumMarks: number;
      passingMarks: number | null;
      weightage: number;
      isRequired: boolean;
    }>;
  };
  bands: Array<{
    minPercent: number;
    maxPercent: number;
    gradeLabel: string;
    gradePoint: number;
    isPassing: boolean;
  }>;
  attendanceStatus: string;
  componentInputs: ComponentInput[];
}) {
  const { config, bands, attendanceStatus, componentInputs } = params;

  // Validate every component ID belongs to this configuration & marks bounds
  const compById = new Map(config.components.map((c) => [c.id, c]));
  const inputByCompId = new Map<string, ComponentInput>();
  for (const inp of componentInputs) {
    const def = compById.get(inp.assessmentComponentId);
    if (!def) {
      throw new Error(`Invalid assessment component "${inp.assessmentComponentId}" for this subject.`);
    }
    const cAtt = inp.attendanceStatus || 'PRESENT';
    if (cAtt === 'PRESENT' && inp.marksObtained !== null && inp.marksObtained !== undefined) {
      const val = Number(inp.marksObtained);
      if (isNaN(val) || val < 0) {
        throw new Error(`${def.componentName}: Marks cannot be negative (${inp.marksObtained}).`);
      }
      if (val > def.maximumMarks) {
        throw new Error(
          `${def.componentName}: Entered marks (${val}) exceed maximum allowed (${def.maximumMarks}).`
        );
      }
    }
    inputByCompId.set(inp.assessmentComponentId, inp);
  }

  // Overall non-numeric attendance statuses (NEVER treated as 0!)
  if (attendanceStatus === 'ABSENT') {
    return {
      totalMarks: null,
      maxMarks: config.maximumMarks,
      percentage: null,
      grade: 'AB',
      gradePoint: 0,
      isPassed: false,
      isComplete: true,
      theoryMirror: 0,
      practicalMirror: 0,
      internalMirror: 0,
    };
  }
  if (attendanceStatus === 'EXEMPTED' || attendanceStatus === 'MEDICAL_LEAVE') {
    return {
      totalMarks: null,
      maxMarks: 0,
      percentage: null,
      grade: attendanceStatus === 'EXEMPTED' ? 'EX' : 'ML',
      gradePoint: null,
      isPassed: true,
      isComplete: true,
      theoryMirror: 0,
      practicalMirror: 0,
      internalMirror: 0,
    };
  }
  if (attendanceStatus === 'WITHHELD') {
    return {
      totalMarks: null,
      maxMarks: config.maximumMarks,
      percentage: null,
      grade: 'WH',
      gradePoint: null,
      isPassed: null,
      isComplete: false,
      theoryMirror: 0,
      practicalMirror: 0,
      internalMirror: 0,
    };
  }

  let effectiveMax = 0;
  let sumObtained = 0;
  let weightedPctSum = 0;
  let activeWeightSum = 0;
  let missingRequired = false;
  let anyRequiredAbsent = false;
  let allComponentsAbsent = true;
  let componentPassFailed = false;
  let anyEntered = false;

  let theoryMirror = 0;
  let practicalMirror = 0;
  let internalMirror = 0;

  for (const def of config.components) {
    const inp = inputByCompId.get(def.id);
    const cAtt = inp?.attendanceStatus || 'PRESENT';

    if (cAtt === 'EXEMPTED' || cAtt === 'MEDICAL_LEAVE') {
      allComponentsAbsent = false;
      continue; // Excluded from effective max marks
    }

    effectiveMax += def.maximumMarks;

    if (cAtt === 'ABSENT') {
      if (def.isRequired) anyRequiredAbsent = true;
      continue;
    }

    allComponentsAbsent = false;
    const raw = inp?.marksObtained;
    if (raw === null || raw === undefined || (raw as any) === '') {
      if (def.isRequired) missingRequired = true;
      continue;
    }

    anyEntered = true;
    const val = Number(raw);
    sumObtained += val;

    if (def.maximumMarks > 0 && def.weightage > 0) {
      weightedPctSum += (val / def.maximumMarks) * def.weightage;
      activeWeightSum += def.weightage;
    }
    if (def.passingMarks !== null && def.passingMarks !== undefined && val < def.passingMarks) {
      componentPassFailed = true;
    }

    if (def.componentType === 'THEORY') theoryMirror += val;
    else if (def.componentType === 'PRACTICAL') practicalMirror += val;
    else internalMirror += val;
  }

  if (allComponentsAbsent && config.components.length > 0 && effectiveMax > 0) {
    return {
      totalMarks: null,
      maxMarks: effectiveMax,
      percentage: null,
      grade: 'AB',
      gradePoint: 0,
      isPassed: false,
      isComplete: true,
      theoryMirror: 0,
      practicalMirror: 0,
      internalMirror: 0,
    };
  }

  if (effectiveMax === 0) {
    // All components were exempted
    return {
      totalMarks: null,
      maxMarks: 0,
      percentage: null,
      grade: 'EX',
      gradePoint: null,
      isPassed: true,
      isComplete: true,
      theoryMirror: 0,
      practicalMirror: 0,
      internalMirror: 0,
    };
  }

  if (!anyEntered) {
    return {
      totalMarks: null,
      maxMarks: effectiveMax,
      percentage: null,
      grade: null,
      gradePoint: null,
      isPassed: null,
      isComplete: false,
      theoryMirror: 0,
      practicalMirror: 0,
      internalMirror: 0,
    };
  }

  let totalMarks = applyRounding(sumObtained, config.roundingRule);
  let percentage =
    config.calculationMethod === 'WEIGHTED' && activeWeightSum > 0
      ? Number(((weightedPctSum / activeWeightSum) * 100).toFixed(2))
      : Number(((totalMarks / effectiveMax) * 100).toFixed(2));

  if (config.calculationMethod === 'WEIGHTED' && activeWeightSum > 0) {
    totalMarks = applyRounding((percentage / 100) * effectiveMax, config.roundingRule);
  }

  const effectivePassMarks =
    config.maximumMarks > 0
      ? Number(((config.passingMarks / config.maximumMarks) * effectiveMax).toFixed(2))
      : config.passingMarks;

  const resolved = resolveGrade(percentage, bands);
  const isPassed =
    !anyRequiredAbsent &&
    !componentPassFailed &&
    totalMarks >= effectivePassMarks &&
    resolved.isPassing;

  return {
    totalMarks,
    maxMarks: effectiveMax,
    percentage,
    grade: anyRequiredAbsent ? 'AB' : resolved.grade,
    gradePoint: anyRequiredAbsent ? 0 : resolved.gradePoint,
    isPassed,
    isComplete: !missingRequired,
    theoryMirror,
    practicalMirror,
    internalMirror,
  };
}

/**
 * Bulk transactional save of student marks for (examId, classId, sectionId, subjectId)
 * with backend validation, audit logs, and atomic single-source-of-truth sync to ExamMarkEntry.
 */
export async function saveSubjectMarksAtomic(params: {
  user: SessionUser;
  schoolId: string;
  examId: string;
  classId: string;
  sectionId: string;
  subjectId: string;
  mode: 'SAVE_DRAFT' | 'SAVE_MARKS';
  entries: StudentMarkInput[];
  reason?: string;
}) {
  const { user, schoolId, examId, classId, sectionId, subjectId, mode, entries, reason } = params;

  const [exam, section, subject] = await Promise.all([
    prisma.exam.findUnique({
      where: { id: examId },
      include: { gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } } },
    }),
    prisma.section.findUnique({ where: { id: sectionId }, include: { class: true } }),
    prisma.subject.findUnique({ where: { id: subjectId } }),
  ]);

  if (!exam) throw new Error('Examination not found.');
  if (!section || section.classId !== classId) {
    throw new Error('Selected section does not belong to the chosen class.');
  }
  if (!subject || subject.classId !== classId) {
    throw new Error('Selected subject is not mapped to the chosen class.');
  }
  if (exam.isLocked || exam.isPublished || exam.status === 'PUBLISHED') {
    throw new Error(
      'This examination is PUBLISHED & LOCKED. Reopen authorization from Principal or Admin is required to modify marks.'
    );
  }

  // Enforce Teacher RBAC
  const scope = await getTeacherAuthorizedScope(user, exam.academicYearId);
  if (!isTeacherAuthorizedForSubject(scope, classId, sectionId, subjectId)) {
    const err: any = new Error(
      'Forbidden: You are not assigned to enter marks for this class, section, and subject.'
    );
    err.statusCode = 403;
    throw err;
  }

  const config = await getOrCreateAssessmentConfig({ schoolId, examId, classId, subjectId });
  const schemes = await ensureDefaultGradingSchemes(schoolId);
  const activeScheme =
    config.gradingScheme ||
    exam.gradingScheme ||
    schemes.find((s) => s.isDefault) ||
    schemes[0];
  const bands = activeScheme?.bands || [];

  // Verify every student strictly belongs to (classId, sectionId)
  const enrolledStudents = await getEnrolledStudentsForSection({
    classId,
    sectionId,
    academicYearId: exam.academicYearId,
  });
  const enrolledSet = new Set(enrolledStudents.map((s) => s.id));
  for (const row of entries) {
    if (!enrolledSet.has(row.studentId)) {
      throw new Error(
        `Student (${row.studentId}) is not actively enrolled in ${section.class.name} – Section ${section.name}.`
      );
    }
  }

  // Check existing marks for immutability / workflow guards before opening write loop
  const existingMarks = await prisma.studentExamMark.findMany({
    where: {
      examId,
      subjectId,
      studentId: { in: entries.map((e) => e.studentId) },
    },
    include: { components: true },
  });
  const existingByStudent = new Map(existingMarks.map((m) => [m.studentId, m]));

  const isAdmin = GRADEBOOK_ADMIN_ROLES.includes(user.role);
  for (const row of entries) {
    const prev = existingByStudent.get(row.studentId);
    if (prev && ['FINALIZED', 'PUBLISHED'].includes(prev.status)) {
      const err: any = new Error(
        'Marks for this subject are FINALIZED / PUBLISHED and locked. Use authorized Reopen first.'
      );
      err.statusCode = 403;
      throw err;
    }
    if (!isAdmin && prev && ['SUBMITTED', 'APPROVED'].includes(prev.status)) {
      const err: any = new Error(
        'Marks have already been submitted for review and cannot be edited unless Admin returns them for correction.'
      );
      err.statusCode = 403;
      throw err;
    }
  }

  // Pre-compute and validate every row on the backend before writing
  const computedRows = entries.map((row) => {
    const attStatus = row.attendanceStatus || 'PRESENT';
    const metrics = computeSubjectMarkMetrics({
      config,
      bands,
      attendanceStatus: attStatus,
      componentInputs: row.components || [],
    });
    if (mode === 'SAVE_MARKS' && attStatus === 'PRESENT' && !metrics.isComplete) {
      const stu = enrolledStudents.find((s) => s.id === row.studentId);
      throw new Error(
        `Incomplete required component marks for ${stu?.name || row.studentId}. Use Save Draft for partial entries.`
      );
    }
    return { row, attStatus, metrics };
  });

  const actorName = `${user.firstName} ${user.lastName}`.trim() || user.email;

  const savedMarks = await prisma.$transaction(async (tx) => {
    // Ensure a single ExamSchedule exists for (examId, subjectId) for seamless Report Card sync
    let schedule = await tx.examSchedule.findFirst({ where: { examId, subjectId } });
    if (!schedule) {
      schedule = await tx.examSchedule.create({
        data: {
          examId,
          subjectId,
          examDate: exam.startDate,
          maxMarks: config.maximumMarks,
          passMarks: config.passingMarks,
        },
      });
    } else if (schedule.maxMarks !== config.maximumMarks || schedule.passMarks !== config.passingMarks) {
      schedule = await tx.examSchedule.update({
        where: { id: schedule.id },
        data: { maxMarks: config.maximumMarks, passMarks: config.passingMarks },
      });
    }

    const output = [];

    for (const { row, attStatus, metrics } of computedRows) {
      const prev = existingByStudent.get(row.studentId);
      const nextStatus = prev?.status === 'RETURNED' ? 'DRAFT' : prev?.status || 'DRAFT';

      const prevSnapshot = prev
        ? JSON.stringify({
            status: prev.status,
            attendanceStatus: prev.attendanceStatus,
            totalMarks: prev.totalMarks,
            grade: prev.grade,
            components: prev.components.map((c) => ({
              componentId: c.assessmentComponentId,
              marks: c.marksObtained,
              att: c.attendanceStatus,
            })),
          })
        : null;

      const saved = await tx.studentExamMark.upsert({
        where: {
          examId_studentId_subjectId: {
            examId,
            studentId: row.studentId,
            subjectId,
          },
        },
        update: {
          classId,
          sectionId,
          assessmentConfigurationId: config.id,
          status: nextStatus,
          attendanceStatus: attStatus,
          totalMarks: metrics.totalMarks,
          maxMarks: metrics.maxMarks,
          percentage: metrics.percentage,
          grade: metrics.grade,
          gradePoint: metrics.gradePoint,
          isPassed: metrics.isPassed,
          remarks: row.remarks ?? null,
          enteredById: user.id,
        },
        create: {
          schoolId,
          examId,
          studentId: row.studentId,
          classId,
          sectionId,
          subjectId,
          assessmentConfigurationId: config.id,
          status: 'DRAFT',
          attendanceStatus: attStatus,
          totalMarks: metrics.totalMarks,
          maxMarks: metrics.maxMarks,
          percentage: metrics.percentage,
          grade: metrics.grade,
          gradePoint: metrics.gradePoint,
          isPassed: metrics.isPassed,
          remarks: row.remarks ?? null,
          enteredById: user.id,
        },
      });

      // Upsert component-level marks
      for (const compDef of config.components) {
        const compInp = (row.components || []).find((c) => c.assessmentComponentId === compDef.id);
        const compAtt =
          attStatus !== 'PRESENT'
            ? attStatus === 'WITHHELD'
              ? 'PRESENT'
              : attStatus
            : compInp?.attendanceStatus || 'PRESENT';
        const compVal =
          compAtt === 'PRESENT' && compInp?.marksObtained !== null && compInp?.marksObtained !== undefined
            ? Number(compInp.marksObtained)
            : null;

        await tx.studentComponentMark.upsert({
          where: {
            studentExamMarkId_assessmentComponentId: {
              studentExamMarkId: saved.id,
              assessmentComponentId: compDef.id,
            },
          },
          update: {
            marksObtained: compVal,
            attendanceStatus: compAtt,
            remarks: compInp?.remarks ?? null,
          },
          create: {
            studentExamMarkId: saved.id,
            assessmentComponentId: compDef.id,
            marksObtained: compVal,
            attendanceStatus: compAtt,
            remarks: compInp?.remarks ?? null,
          },
        });
      }

      const nextSnapshot = JSON.stringify({
        status: saved.status,
        attendanceStatus: attStatus,
        totalMarks: metrics.totalMarks,
        grade: metrics.grade,
        components: (row.components || []).map((c) => ({
          componentId: c.assessmentComponentId,
          marks: c.marksObtained,
          att: c.attendanceStatus || 'PRESENT',
        })),
      });

      if (prevSnapshot !== nextSnapshot) {
        await tx.marksAuditLog.create({
          data: {
            studentExamMarkId: saved.id,
            action: mode,
            previousValue: prevSnapshot,
            updatedValue: nextSnapshot,
            changedById: user.id,
            changedByName: actorName,
            reason: reason || (mode === 'SAVE_DRAFT' ? 'Draft marks saved' : 'Subject marks saved'),
          },
        });
      }

      // Atomic Single-Source-of-Truth Sync to ExamMarkEntry (used by Report Cards & Rankings)
      const existingLegacy = await tx.examMarkEntry.findFirst({
        where: { examScheduleId: schedule.id, studentId: row.studentId },
      });
      const legacyData = {
        theoryMarks: metrics.theoryMirror,
        practicalMarks: metrics.practicalMirror,
        graceMarks: metrics.internalMirror,
        isAbsent: attStatus === 'ABSENT' || metrics.grade === 'AB',
        remarks:
          attStatus === 'EXEMPTED'
            ? `EXEMPTED${row.remarks ? ` - ${row.remarks}` : ''}`
            : row.remarks || null,
      };
      if (existingLegacy) {
        await tx.examMarkEntry.update({ where: { id: existingLegacy.id }, data: legacyData });
      } else {
        await tx.examMarkEntry.create({
          data: { examScheduleId: schedule.id, studentId: row.studentId, ...legacyData },
        });
      }

      output.push(saved);
    }

    if (exam.status === 'SCHEDULED' || exam.status === 'DRAFT') {
      await tx.exam.update({ where: { id: examId }, data: { status: 'MARKS_ENTRY' } });
    }

    return output;
  });

  return { savedCount: savedMarks.length, configId: config.id };
}

/**
 * Transitions marks workflow for (examId, classId, sectionId, subjectId):
 * SUBMIT | APPROVE | RETURN | FINALIZE | REOPEN | PUBLISH
 */
export async function transitionSubjectWorkflowAtomic(params: {
  user: SessionUser;
  schoolId: string;
  examId: string;
  classId: string;
  sectionId: string;
  subjectId: string;
  action: 'SUBMIT' | 'APPROVE' | 'RETURN' | 'FINALIZE' | 'REOPEN' | 'PUBLISH';
  reason?: string;
}) {
  const { user, schoolId, examId, classId, sectionId, subjectId, action, reason } = params;
  const isAdmin = GRADEBOOK_ADMIN_ROLES.includes(user.role);
  const canPublish = GRADEBOOK_PUBLISH_ROLES.includes(user.role);

  if (action === 'SUBMIT') {
    const scope = await getTeacherAuthorizedScope(user);
    if (!isTeacherAuthorizedForSubject(scope, classId, sectionId, subjectId)) {
      const err: any = new Error('Forbidden: You are not assigned to submit marks for this subject.');
      err.statusCode = 403;
      throw err;
    }
  } else if (['APPROVE', 'RETURN', 'FINALIZE'].includes(action)) {
    if (!isAdmin) {
      const err: any = new Error('Forbidden: Only Admin, Principal, or Vice Principal can perform this action.');
      err.statusCode = 403;
      throw err;
    }
  } else if (['REOPEN', 'PUBLISH'].includes(action)) {
    if (!canPublish) {
      const err: any = new Error('Forbidden: Only Principal or Admin can reopen or publish final marks.');
      err.statusCode = 403;
      throw err;
    }
  }

  if (action === 'RETURN' && (!reason || reason.trim().length < 3)) {
    throw new Error('Please provide a clear reason when returning marks for correction.');
  }
  if (action === 'REOPEN' && (!reason || reason.trim().length < 5)) {
    throw new Error('An authorization reason (min 5 characters) is required to reopen finalized marks.');
  }

  const marks = await prisma.studentExamMark.findMany({
    where: { examId, classId, sectionId, subjectId },
    include: { student: { include: { user: true } } },
  });

  if (marks.length === 0) {
    throw new Error('No entered marks found for this subject yet.');
  }

  const enrolled = await getEnrolledStudentsForSection({ classId, sectionId });
  if (['SUBMIT', 'FINALIZE', 'PUBLISH'].includes(action)) {
    const missing = enrolled.filter((stu) => {
      const m = marks.find((x) => x.studentId === stu.id);
      if (!m) return true;
      if (m.attendanceStatus === 'PRESENT' && m.totalMarks === null) return true;
      return false;
    });
    if (missing.length > 0) {
      throw new Error(
        `Cannot ${action.toLowerCase()}: ${missing.length} student(s) still have pending or incomplete marks (${missing
          .slice(0, 3)
          .map((s) => s.name)
          .join(', ')}).`
      );
    }
  }

  const actorName = `${user.firstName} ${user.lastName}`.trim() || user.email;
  const now = new Date();

  const statusByAction: Record<typeof action, string> = {
    SUBMIT: 'SUBMITTED',
    APPROVE: 'APPROVED',
    RETURN: 'RETURNED',
    FINALIZE: 'FINALIZED',
    REOPEN: 'DRAFT',
    PUBLISH: 'PUBLISHED',
  };
  const targetStatus = statusByAction[action];

  await prisma.$transaction(async (tx) => {
    for (const m of marks) {
      const prevStatus = m.status;
      await tx.studentExamMark.update({
        where: { id: m.id },
        data: {
          status: targetStatus,
          ...(action === 'SUBMIT' ? { submittedById: user.id, submittedAt: now, returnReason: null } : {}),
          ...(action === 'APPROVE' ? { approvedById: user.id, approvedAt: now, returnReason: null } : {}),
          ...(action === 'RETURN' ? { returnReason: reason?.trim() || 'Correction requested' } : {}),
          ...(action === 'FINALIZE' ? { finalizedById: user.id, finalizedAt: now } : {}),
          ...(action === 'REOPEN' ? { finalizedAt: null, returnReason: reason?.trim() } : {}),
        },
      });

      await tx.marksAuditLog.create({
        data: {
          studentExamMarkId: m.id,
          action,
          previousValue: JSON.stringify({ status: prevStatus, totalMarks: m.totalMarks, grade: m.grade }),
          updatedValue: JSON.stringify({ status: targetStatus, totalMarks: m.totalMarks, grade: m.grade }),
          changedById: user.id,
          changedByName: actorName,
          reason: reason || `Workflow transitioned ${prevStatus} -> ${targetStatus}`,
        },
      });
    }

    // Lock assessment configuration once marks are finalized/published; unlock on authorized reopen
    if (action === 'FINALIZE' || action === 'PUBLISH') {
      await tx.assessmentConfiguration.updateMany({
        where: { examId, classId, subjectId },
        data: { isLocked: true },
      });
    } else if (action === 'REOPEN') {
      await tx.assessmentConfiguration.updateMany({
        where: { examId, classId, subjectId },
        data: { isLocked: false },
      });
      await tx.exam.update({
        where: { id: examId },
        data: { status: 'REOPENED', isLocked: false, isPublished: false, reopenReason: reason },
      });
    }
  });

  // Notify teacher if marks were returned for correction
  if (action === 'RETURN') {
    const entererIds = Array.from(new Set(marks.map((m) => m.enteredById).filter(Boolean))) as string[];
    const subj = await prisma.subject.findUnique({ where: { id: subjectId }, select: { name: true } });
    for (const uid of entererIds) {
      await dispatchNotification({
        userId: uid,
        title: `Marks Returned for Correction: ${subj?.name || 'Subject'}`,
        message: `Reason: ${reason}. Please review and resubmit in Examinations.`,
        type: 'EXAM',
        link: '/dashboard/exams',
      });
    }
  }

  let publishSummary = null;
  if (action === 'PUBLISH') {
    publishSummary = await publishExamResultsAtomic({
      examId,
      publisherId: user.id,
      publisherLabel: `${actorName} (${user.role})`,
      schoolId,
    });
  }

  return {
    success: true,
    action,
    targetStatus,
    affectedCount: marks.length,
    publishSummary,
  };
}
