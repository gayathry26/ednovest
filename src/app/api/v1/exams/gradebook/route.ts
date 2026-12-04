import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { ensureDefaultGradingSchemes, resolveGrade } from '@/services/examinations.service';
import {
  GRADEBOOK_ADMIN_ROLES,
  GRADEBOOK_PUBLISH_ROLES,
  GRADEBOOK_TEACHER_ROLES,
  getEnrolledStudentsForSection,
  getOrCreateAssessmentConfig,
  getTeacherAuthorizedScope,
  isTeacherAuthorizedForSubject,
  saveSubjectMarksAtomic,
  transitionSubjectWorkflowAtomic,
} from '@/services/gradebook.service';

const ALLOWED_ROLES = [...GRADEBOOK_ADMIN_ROLES, ...GRADEBOOK_TEACHER_ROLES];

function summarizeStatus(marks: Array<{ status: string }>, totalStudents: number): string {
  if (marks.length === 0) return 'PENDING';
  const statuses = new Set(marks.map((m) => m.status));
  if (statuses.has('PUBLISHED') && marks.length >= totalStudents) return 'PUBLISHED';
  if (statuses.has('FINALIZED') && marks.length >= totalStudents) return 'FINALIZED';
  if (statuses.has('RETURNED')) return 'RETURNED';
  if (statuses.has('APPROVED') && marks.length >= totalStudents) return 'APPROVED';
  if (statuses.has('SUBMITTED') && marks.length >= totalStudents) return 'SUBMITTED';
  return 'DRAFT';
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ALLOWED_ROLES.includes(user.role)) {
      return NextResponse.json(
        { error: 'Forbidden: Only authorized faculty and administrators can access the gradebook.' },
        { status: 403 }
      );
    }

    const schoolId = user.schoolId || 'edvonest-main-school';
    const { searchParams } = new URL(req.url);
    const mode = searchParams.get('mode') || 'meta';
    const requestedYearId = searchParams.get('academicYearId') || '';
    const classId = searchParams.get('classId') || '';
    const sectionId = searchParams.get('sectionId') || '';
    const examId = searchParams.get('examId') || '';
    const subjectId = searchParams.get('subjectId') || '';
    const studentId = searchParams.get('studentId') || '';

    const isAdmin = GRADEBOOK_ADMIN_ROLES.includes(user.role);
    const canPublish = GRADEBOOK_PUBLISH_ROLES.includes(user.role);

    // -------------------------------------------------------------
    // MODE: META — Hierarchical selectors (Year -> Class -> Section -> Exam -> Subject)
    // -------------------------------------------------------------
    if (mode === 'meta') {
      const [academicYears, allClasses, gradingSchemes] = await Promise.all([
        prisma.academicYear.findMany({
          where: { OR: [{ schoolId }, { schoolId: null }] },
          orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
        }),
        prisma.class.findMany({
          where: { isActive: true, OR: [{ schoolId }, { schoolId: null }] },
          include: {
            sections: { where: { isActive: true }, orderBy: { name: 'asc' } },
            subjects: { where: { isActive: true }, orderBy: { name: 'asc' } },
          },
          orderBy: { numericOrder: 'asc' },
        }),
        ensureDefaultGradingSchemes(schoolId),
      ]);

      const activeYear =
        (requestedYearId && academicYears.find((y) => y.id === requestedYearId)) ||
        academicYears.find((y) => y.isCurrent) ||
        academicYears[0] ||
        null;

      const exams = await prisma.exam.findMany({
        where: activeYear
          ? { OR: [{ academicYearId: activeYear.id }, { academicYearId: null }] }
          : undefined,
        include: {
          gradingScheme: { select: { id: true, name: true, code: true, board: true } },
        },
        orderBy: { startDate: 'desc' },
      });

      // Filter classes/sections/subjects to Teacher's assigned scope if non-admin
      const teacherScope = await getTeacherAuthorizedScope(user, activeYear?.id);
      const classes = isAdmin
        ? allClasses.map((c) => ({
            id: c.id,
            name: c.name,
            sections: c.sections.map((s) => ({ id: s.id, name: s.name })),
            subjects: c.subjects.map((sub) => ({
              id: sub.id,
              name: sub.name,
              code: sub.code,
              type: sub.type,
            })),
          }))
        : allClasses
            .map((c) => {
              const allowedSections = c.sections.filter((s) =>
                c.subjects.some((sub) => isTeacherAuthorizedForSubject(teacherScope, c.id, s.id, sub.id))
              );
              const allowedSubjects = c.subjects.filter((sub) =>
                allowedSections.some((s) => isTeacherAuthorizedForSubject(teacherScope, c.id, s.id, sub.id))
              );
              return {
                id: c.id,
                name: c.name,
                sections: allowedSections.map((s) => ({ id: s.id, name: s.name })),
                subjects: allowedSubjects.map((sub) => ({
                  id: sub.id,
                  name: sub.name,
                  code: sub.code,
                  type: sub.type,
                })),
              };
            })
            .filter((c) => c.sections.length > 0 && c.subjects.length > 0);

      const isPrincipalViewOnly = user.role === 'PRINCIPAL';
      return NextResponse.json({
        permissions: {
          isAdmin: isAdmin && !isPrincipalViewOnly,
          isReadOnly: isPrincipalViewOnly,
          canConfigure: isAdmin && !isPrincipalViewOnly,
          canApprove: isAdmin && !isPrincipalViewOnly,
          canPublish: canPublish && !isPrincipalViewOnly,
          canEnterMarks: !isPrincipalViewOnly,
          isTeacher: !isAdmin,
        },
        academicYears: academicYears.map((y) => ({
          id: y.id,
          name: y.name.replace(/\?/g, '-'),
          isCurrent: y.isCurrent,
        })),
        selectedAcademicYearId: activeYear?.id || '',
        classes,
        exams: exams.map((e) => ({
          id: e.id,
          name: e.name,
          term: e.term,
          category: e.category,
          status: e.status,
          isLocked: e.isLocked,
          isPublished: e.isPublished,
          startDate: e.startDate,
          endDate: e.endDate,
          academicYearId: e.academicYearId,
          gradingScheme: e.gradingScheme,
        })),
        gradingSchemes,
      });
    }

    // -------------------------------------------------------------
    // MODE: ENTRY — Subject-wise Marks Entry Table (Phase 2)
    // -------------------------------------------------------------
    if (mode === 'entry') {
      if (!classId || !sectionId || !examId || !subjectId) {
        return NextResponse.json(
          { error: 'classId, sectionId, examId, and subjectId are required.' },
          { status: 400 }
        );
      }

      const [exam, section, subject] = await Promise.all([
        prisma.exam.findUnique({
          where: { id: examId },
          include: { gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } } },
        }),
        prisma.section.findUnique({ where: { id: sectionId }, include: { class: true } }),
        prisma.subject.findUnique({ where: { id: subjectId } }),
      ]);

      if (!exam || !section || !subject) {
        return NextResponse.json({ error: 'Exam, section, or subject not found.' }, { status: 404 });
      }
      if (section.classId !== classId) {
        return NextResponse.json({ error: 'Section does not belong to selected class.' }, { status: 400 });
      }
      if (subject.classId !== classId) {
        return NextResponse.json({ error: 'Subject is not assigned to selected class.' }, { status: 400 });
      }

      const teacherScope = await getTeacherAuthorizedScope(user, exam.academicYearId || requestedYearId);
      if (!isTeacherAuthorizedForSubject(teacherScope, classId, sectionId, subjectId)) {
        return NextResponse.json(
          { error: 'Forbidden: You are not assigned to this class, section, and subject.' },
          { status: 403 }
        );
      }

      const [config, students, schemes] = await Promise.all([
        getOrCreateAssessmentConfig({ schoolId, examId, classId, subjectId }),
        getEnrolledStudentsForSection({
          classId,
          sectionId,
          academicYearId: requestedYearId || exam.academicYearId,
        }),
        ensureDefaultGradingSchemes(schoolId),
      ]);

      const activeScheme =
        config.gradingScheme ||
        exam.gradingScheme ||
        schemes.find((s) => s.isDefault) ||
        schemes[0];

      const existingMarks = await prisma.studentExamMark.findMany({
        where: {
          examId,
          classId,
          sectionId,
          subjectId,
          studentId: { in: students.map((s) => s.id) },
        },
        include: {
          components: true,
          auditLogs: { orderBy: { changedAt: 'desc' }, take: 5 },
        },
      });
      const markByStudent = new Map(existingMarks.map((m) => [m.studentId, m]));

      const rows = students.map((stu) => {
        const m = markByStudent.get(stu.id);
        const compMap: Record<
          string,
          { marksObtained: number | null; attendanceStatus: string; remarks: string }
        > = {};
        for (const c of config.components) {
          const found = m?.components.find((mc) => mc.assessmentComponentId === c.id);
          compMap[c.id] = {
            marksObtained: found?.marksObtained ?? null,
            attendanceStatus: found?.attendanceStatus || 'PRESENT',
            remarks: found?.remarks || '',
          };
        }
        return {
          studentId: stu.id,
          rollNumber: stu.rollNumber,
          admissionNumber: stu.admissionNumber,
          studentName: stu.name,
          markId: m?.id || null,
          status: m?.status || 'PENDING',
          attendanceStatus: m?.attendanceStatus || 'PRESENT',
          totalMarks: m?.totalMarks ?? null,
          maxMarks: m?.maxMarks ?? config.maximumMarks,
          percentage: m?.percentage ?? null,
          grade: m?.grade || null,
          gradePoint: m?.gradePoint ?? null,
          isPassed: m?.isPassed ?? null,
          remarks: m?.remarks || '',
          returnReason: m?.returnReason || null,
          components: compMap,
        };
      });

      const auditTrail = existingMarks
        .flatMap((m) =>
          m.auditLogs.map((l) => {
            const stu = students.find((s) => s.id === m.studentId);
            return {
              id: l.id,
              studentName: stu?.name || m.studentId,
              action: l.action,
              changedByName: l.changedByName,
              reason: l.reason,
              previousValue: l.previousValue,
              updatedValue: l.updatedValue,
              changedAt: l.changedAt,
            };
          })
        )
        .sort((a, b) => new Date(b.changedAt).getTime() - new Date(a.changedAt).getTime())
        .slice(0, 20);

      const enteredCount = rows.filter(
        (r) => r.status !== 'PENDING' && (r.attendanceStatus !== 'PRESENT' || r.totalMarks !== null)
      ).length;
      const aggregateStatus = summarizeStatus(existingMarks, students.length);

      return NextResponse.json({
        context: {
          examId: exam.id,
          examName: exam.name,
          examStatus: exam.status,
          examLocked: exam.isLocked || exam.isPublished,
          classId: section.classId,
          className: section.class.name,
          sectionId: section.id,
          sectionName: section.name,
          subjectId: subject.id,
          subjectName: subject.name,
          subjectCode: subject.code || '',
        },
        configuration: {
          id: config.id,
          maximumMarks: config.maximumMarks,
          passingMarks: config.passingMarks,
          calculationMethod: config.calculationMethod,
          roundingRule: config.roundingRule,
          isLocked: config.isLocked,
          gradingScheme: activeScheme
            ? {
                id: activeScheme.id,
                name: activeScheme.name,
                board: activeScheme.board,
                passPercent: activeScheme.passPercent,
                bands: activeScheme.bands,
              }
            : null,
          components: config.components,
        },
        summary: {
          totalStudents: students.length,
          enteredCount,
          pendingCount: Math.max(0, students.length - enteredCount),
          aggregateStatus,
          returnReason: existingMarks.find((m) => m.returnReason)?.returnReason || null,
        },
        rows,
        auditTrail,
      });
    }

    // -------------------------------------------------------------
    // MODE: OVERVIEW — All Subjects Overview (Phase 3)
    // -------------------------------------------------------------
    if (mode === 'overview') {
      if (!classId || !sectionId || !examId) {
        return NextResponse.json(
          { error: 'classId, sectionId, and examId are required.' },
          { status: 400 }
        );
      }

      const [exam, section, classSubjects, allocations, timetableEntries] =
        await Promise.all([
          prisma.exam.findUnique({ where: { id: examId } }),
          prisma.section.findUnique({ where: { id: sectionId }, include: { class: true } }),
          prisma.subject.findMany({
            where: { classId, isActive: true },
            orderBy: { name: 'asc' },
          }),
          prisma.teacherAllocation.findMany({
            where: {
              classId,
              ...(requestedYearId ? { academicYearId: requestedYearId } : {}),
            },
            include: { teacher: { include: { user: { select: { firstName: true, lastName: true } } } } },
          }),
          prisma.timetableEntry.findMany({
            where: {
              sectionId,
              timetable: { status: 'PUBLISHED' },
            },
            include: { teacher: { include: { user: { select: { firstName: true, lastName: true } } } } },
          }),
        ]);

      if (!exam || !section) {
        return NextResponse.json({ error: 'Exam or section not found.' }, { status: 404 });
      }

      const students = await getEnrolledStudentsForSection({
        classId,
        sectionId,
        academicYearId: requestedYearId || exam.academicYearId,
      });

      const teacherScope = await getTeacherAuthorizedScope(user, requestedYearId || exam.academicYearId);
      const visibleSubjects = isAdmin
        ? classSubjects
        : classSubjects.filter((sub) =>
            isTeacherAuthorizedForSubject(teacherScope, classId, sectionId, sub.id)
          );

      const [configs, allMarks] = await Promise.all([
        prisma.assessmentConfiguration.findMany({
          where: { examId, classId, subjectId: { in: visibleSubjects.map((s) => s.id) } },
          include: { components: { orderBy: { displayOrder: 'asc' } } },
        }),
        prisma.studentExamMark.findMany({
          where: {
            examId,
            classId,
            sectionId,
            subjectId: { in: visibleSubjects.map((s) => s.id) },
            studentId: { in: students.map((s) => s.id) },
          },
        }),
      ]);

      const configBySub = new Map(configs.map((c) => [c.subjectId, c]));

      const subjects = visibleSubjects.map((sub) => {
        const cfg = configBySub.get(sub.id);
        const subMarks = allMarks.filter((m) => m.subjectId === sub.id);
        const enteredCount = subMarks.filter(
          (m) => m.attendanceStatus !== 'PRESENT' || m.totalMarks !== null
        ).length;
        const pendingCount = Math.max(0, students.length - enteredCount);
        const completionPercent =
          students.length > 0 ? Math.round((enteredCount / students.length) * 100) : 0;

        const ttTeacher = timetableEntries.find((t) => t.subjectId === sub.id)?.teacher;
        const allocTeacher =
          allocations.find((a) => a.subjectId === sub.id && a.sectionId === sectionId)?.teacher ||
          allocations.find((a) => a.subjectId === sub.id)?.teacher;
        const assigned = ttTeacher || allocTeacher;
        const teacherName = assigned
          ? `${assigned.user.firstName} ${assigned.user.lastName}`.trim()
          : 'Unassigned';

        return {
          subjectId: sub.id,
          subjectName: sub.name,
          subjectCode: sub.code || '',
          subjectType: sub.type,
          assignedTeacher: teacherName,
          maxMarks: cfg?.maximumMarks ?? 100,
          passingMarks: cfg?.passingMarks ?? 33,
          componentsSummary: cfg?.components?.length
            ? cfg.components.map((c) => `${c.componentName} (${c.maximumMarks})`).join(' + ')
            : 'Default Split (100)',
          totalStudents: students.length,
          enteredCount,
          pendingCount,
          completionPercent,
          status: summarizeStatus(subMarks, students.length),
          canEdit:
            !exam.isLocked &&
            !exam.isPublished &&
            (isAdmin || !subMarks.some((m) => ['SUBMITTED', 'APPROVED', 'FINALIZED', 'PUBLISHED'].includes(m.status))),
        };
      });

      return NextResponse.json({
        examName: exam.name,
        className: section.class.name,
        sectionName: section.name,
        totalStudents: students.length,
        subjects,
      });
    }

    // -------------------------------------------------------------
    // MODE: MATRIX — Each Student × All Subjects Marks Broadsheet
    // -------------------------------------------------------------
    if (mode === 'matrix') {
      if (!classId || !sectionId || !examId) {
        return NextResponse.json(
          { error: 'classId, sectionId, and examId are required.' },
          { status: 400 }
        );
      }

      const [exam, section, classSubjects, schemes] = await Promise.all([
        prisma.exam.findUnique({
          where: { id: examId },
          include: { gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } } },
        }),
        prisma.section.findUnique({ where: { id: sectionId }, include: { class: true } }),
        prisma.subject.findMany({
          where: { classId, isActive: true },
          orderBy: { name: 'asc' },
        }),
        ensureDefaultGradingSchemes(schoolId),
      ]);

      if (!exam || !section) {
        return NextResponse.json({ error: 'Exam or section not found.' }, { status: 404 });
      }

      const students = await getEnrolledStudentsForSection({
        classId,
        sectionId,
        academicYearId: requestedYearId || exam.academicYearId,
      });

      const teacherScope = await getTeacherAuthorizedScope(user, requestedYearId || exam.academicYearId);
      const visibleSubjects = isAdmin
        ? classSubjects
        : classSubjects.filter((sub) =>
            isTeacherAuthorizedForSubject(teacherScope, classId, sectionId, sub.id)
          );

      const [configs, allMarks] = await Promise.all([
        prisma.assessmentConfiguration.findMany({
          where: { examId, classId, subjectId: { in: visibleSubjects.map((s) => s.id) } },
          include: { components: { orderBy: { displayOrder: 'asc' } } },
        }),
        prisma.studentExamMark.findMany({
          where: {
            examId,
            classId,
            sectionId,
            subjectId: { in: visibleSubjects.map((s) => s.id) },
            studentId: { in: students.map((s) => s.id) },
          },
          include: {
            components: { include: { component: true }, orderBy: { component: { displayOrder: 'asc' } } },
          },
        }),
      ]);

      const configBySub = new Map(configs.map((c) => [c.subjectId, c]));
      const markByKey = new Map(allMarks.map((m) => [`${m.studentId}::${m.subjectId}`, m]));
      const bands =
        exam.gradingScheme?.bands ||
        (schemes.find((s) => s.isDefault) || schemes[0])?.bands ||
        [];

      const subjectsMeta = visibleSubjects.map((sub) => {
        const cfg = configBySub.get(sub.id);
        const subScored = allMarks.filter(
          (m) => m.subjectId === sub.id && m.attendanceStatus === 'PRESENT' && m.totalMarks !== null
        );
        const avg =
          subScored.length > 0
            ? Number(
                (subScored.reduce((acc, m) => acc + (m.totalMarks || 0), 0) / subScored.length).toFixed(1)
              )
            : null;
        return {
          subjectId: sub.id,
          subjectName: sub.name,
          subjectCode: sub.code || '',
          maxMarks: cfg?.maximumMarks ?? 100,
          passingMarks: cfg?.passingMarks ?? 33,
          averageMarks: avg,
          enteredCount: allMarks.filter(
            (m) => m.subjectId === sub.id && (m.attendanceStatus !== 'PRESENT' || m.totalMarks !== null)
          ).length,
        };
      });

      const finalizedSet = new Set(['FINALIZED', 'PUBLISHED']);

      const rows = students.map((stu) => {
        const subjectMarks: Record<
          string,
          {
            totalMarks: number | null;
            maxMarks: number;
            percentage: number | null;
            grade: string;
            attendanceStatus: string;
            status: string;
            isPassed: boolean | null;
            componentSummary: string;
          }
        > = {};

        let enteredObtained = 0;
        let enteredMax = 0;
        let enteredSubjectsCount = 0;
        let passedCount = 0;
        let failedCount = 0;
        let allFinalized = visibleSubjects.length > 0;

        for (const sub of visibleSubjects) {
          const cfg = configBySub.get(sub.id);
          const m = markByKey.get(`${stu.id}::${sub.id}`);
          const maxM = m?.maxMarks ?? cfg?.maximumMarks ?? 100;

          if (!m || (m.attendanceStatus === 'PRESENT' && m.totalMarks === null)) {
            allFinalized = false;
            subjectMarks[sub.id] = {
              totalMarks: null,
              maxMarks: maxM,
              percentage: null,
              grade: '-',
              attendanceStatus: 'PENDING',
              status: 'PENDING',
              isPassed: null,
              componentSummary: '',
            };
            continue;
          }

          enteredSubjectsCount++;
          if (!finalizedSet.has(m.status)) allFinalized = false;
          if (m.isPassed === true) passedCount++;
          if (m.isPassed === false) failedCount++;

          if (m.attendanceStatus === 'PRESENT' && m.totalMarks !== null) {
            enteredObtained += m.totalMarks;
            enteredMax += maxM;
          } else if (m.attendanceStatus === 'ABSENT') {
            enteredMax += maxM;
          }

          subjectMarks[sub.id] = {
            totalMarks: m.totalMarks,
            maxMarks: maxM,
            percentage: m.percentage,
            grade: m.grade || '-',
            attendanceStatus: m.attendanceStatus,
            status: m.status,
            isPassed: m.isPassed,
            componentSummary: m.components
              .map((c) => `${c.component.componentName.slice(0, 1)}:${c.marksObtained ?? c.attendanceStatus}`)
              .join(' '),
          };
        }

        const overallPct =
          enteredMax > 0 ? Number(((enteredObtained / enteredMax) * 100).toFixed(1)) : null;
        const overallGrade = overallPct !== null ? resolveGrade(overallPct, bands).grade : '-';

        const resultStatus =
          enteredSubjectsCount === 0
            ? 'PENDING'
            : !allFinalized
            ? 'IN_PROGRESS'
            : failedCount === 0
            ? 'PASS'
            : failedCount <= 2
            ? 'COMPARTMENT'
            : 'FAIL';

        return {
          studentId: stu.id,
          rollNumber: stu.rollNumber,
          admissionNumber: stu.admissionNumber,
          studentName: stu.name,
          subjectMarks,
          enteredSubjectsCount,
          totalSubjectsCount: visibleSubjects.length,
          enteredObtained: enteredSubjectsCount > 0 ? Number(enteredObtained.toFixed(1)) : null,
          enteredMax,
          overallPercentage: overallPct,
          overallGrade,
          passedCount,
          failedCount,
          allFinalized,
          resultStatus,
        };
      });

      return NextResponse.json({
        examName: exam.name,
        className: section.class.name,
        sectionName: section.name,
        totalStudents: students.length,
        subjects: subjectsMeta,
        rows,
      });
    }

    // -------------------------------------------------------------
    // MODE: STUDENT — Student-wise Complete Marks View (Phase 4)
    // -------------------------------------------------------------
    if (mode === 'student') {
      if (!classId || !sectionId || !examId) {
        return NextResponse.json(
          { error: 'classId, sectionId, and examId are required.' },
          { status: 400 }
        );
      }

      const [exam, section, classSubjects, schemes] = await Promise.all([
        prisma.exam.findUnique({
          where: { id: examId },
          include: { gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } } },
        }),
        prisma.section.findUnique({ where: { id: sectionId }, include: { class: true } }),
        prisma.subject.findMany({ where: { classId, isActive: true }, orderBy: { name: 'asc' } }),
        ensureDefaultGradingSchemes(schoolId),
      ]);

      if (!exam || !section) {
        return NextResponse.json({ error: 'Exam or section not found.' }, { status: 404 });
      }

      const students = await getEnrolledStudentsForSection({
        classId,
        sectionId,
        academicYearId: requestedYearId || exam.academicYearId,
      });

      const selectedStudent =
        (studentId && students.find((s) => s.id === studentId)) || students[0] || null;

      if (!selectedStudent) {
        return NextResponse.json({
          students: [],
          selectedStudent: null,
          subjects: [],
          overall: null,
        });
      }

      const [configs, marks] = await Promise.all([
        prisma.assessmentConfiguration.findMany({
          where: { examId, classId },
          include: { components: { orderBy: { displayOrder: 'asc' } } },
        }),
        prisma.studentExamMark.findMany({
          where: { examId, studentId: selectedStudent.id },
          include: { components: { include: { component: true } } },
        }),
      ]);

      const configBySub = new Map(configs.map((c) => [c.subjectId, c]));
      const markBySub = new Map(marks.map((m) => [m.subjectId, m]));
      const bands =
        exam.gradingScheme?.bands ||
        (schemes.find((s) => s.isDefault) || schemes[0])?.bands ||
        [];

      const subjectRows = classSubjects.map((sub) => {
        const cfg = configBySub.get(sub.id);
        const m = markBySub.get(sub.id);

        const findCompMarks = (type: string) => {
          const found = m?.components.find((c) => c.component.componentType === type);
          if (!found) {
            const hasDef = cfg?.components.some((c) => c.componentType === type);
            return hasDef ? { configured: true, value: null, status: 'PENDING' } : { configured: false, value: null, status: 'NA' };
          }
          return {
            configured: true,
            value: found.marksObtained,
            status: found.attendanceStatus,
          };
        };

        return {
          subjectId: sub.id,
          subjectName: sub.name,
          subjectCode: sub.code || '',
          maxMarks: m?.maxMarks ?? cfg?.maximumMarks ?? 100,
          theory: findCompMarks('THEORY'),
          practical: findCompMarks('PRACTICAL'),
          internal: findCompMarks('INTERNAL'),
          allComponents: (m?.components || []).map((c) => ({
            name: c.component.componentName,
            type: c.component.componentType,
            maxMarks: c.component.maximumMarks,
            marksObtained: c.marksObtained,
            attendanceStatus: c.attendanceStatus,
          })),
          attendanceStatus: m?.attendanceStatus || 'PENDING',
          status: m?.status || 'PENDING',
          totalMarks: m?.totalMarks ?? null,
          percentage: m?.percentage ?? null,
          grade: m?.grade || '-',
          isPassed: m?.isPassed ?? null,
          remarks: m?.remarks || '',
        };
      });

      const finalizedStatuses = new Set(['FINALIZED', 'PUBLISHED']);
      const allRequiredFinalized =
        subjectRows.length > 0 &&
        subjectRows.every(
          (r) =>
            finalizedStatuses.has(r.status) &&
            (r.attendanceStatus !== 'PRESENT' || r.totalMarks !== null)
        );

      const evaluatedRows = subjectRows.filter(
        (r) => r.status !== 'PENDING' && r.attendanceStatus !== 'EXEMPTED' && r.attendanceStatus !== 'MEDICAL_LEAVE'
      );
      const numericRows = evaluatedRows.filter((r) => r.totalMarks !== null);
      const overallObtained = numericRows.reduce((sum, r) => sum + (r.totalMarks || 0), 0);
      const overallMax = evaluatedRows.reduce((sum, r) => sum + (r.maxMarks || 0), 0);
      const overallPercentage =
        allRequiredFinalized && overallMax > 0
          ? Number(((overallObtained / overallMax) * 100).toFixed(2))
          : null;
      const overallResolved =
        overallPercentage !== null ? resolveGrade(overallPercentage, bands) : null;

      const passedSubjects = subjectRows.filter((r) => r.isPassed === true).length;
      const failedSubjects = subjectRows.filter((r) => r.isPassed === false).length;
      const pendingSubjects = subjectRows.filter(
        (r) => !finalizedStatuses.has(r.status)
      ).length;

      const overallStatus = !allRequiredFinalized
        ? 'PENDING_FINALIZATION'
        : failedSubjects === 0
        ? 'PASS'
        : failedSubjects <= 2
        ? 'COMPARTMENT'
        : 'FAIL';

      return NextResponse.json({
        examName: exam.name,
        className: section.class.name,
        sectionName: section.name,
        students,
        selectedStudent,
        subjects: subjectRows,
        overall: {
          overallResultReady: allRequiredFinalized,
          overallObtained: allRequiredFinalized ? Number(overallObtained.toFixed(2)) : null,
          overallMax,
          overallPercentage,
          overallGrade: overallResolved?.grade || '-',
          totalSubjects: subjectRows.length,
          passedSubjects,
          failedSubjects,
          pendingSubjects,
          overallStatus,
        },
      });
    }

    // -------------------------------------------------------------
    // MODE: ANALYTICS — Subject-wise Performance Analytics (Phase 9)
    // -------------------------------------------------------------
    if (mode === 'analytics') {
      if (!classId || !sectionId || !examId || !subjectId) {
        return NextResponse.json(
          { error: 'classId, sectionId, examId, and subjectId are required.' },
          { status: 400 }
        );
      }

      const [exam, section, subject] = await Promise.all([
        prisma.exam.findUnique({ where: { id: examId } }),
        prisma.section.findUnique({ where: { id: sectionId }, include: { class: true } }),
        prisma.subject.findUnique({ where: { id: subjectId } }),
      ]);

      if (!exam || !section || !subject) {
        return NextResponse.json({ error: 'Exam, section, or subject not found.' }, { status: 404 });
      }

      const students = await getEnrolledStudentsForSection({
        classId,
        sectionId,
        academicYearId: requestedYearId || exam.academicYearId,
      });

      const config = await getOrCreateAssessmentConfig({ schoolId, examId, classId, subjectId });
      const marks = await prisma.studentExamMark.findMany({
        where: {
          examId,
          classId,
          sectionId,
          subjectId,
          studentId: { in: students.map((s) => s.id) },
        },
      });
      const markByStudent = new Map(marks.map((m) => [m.studentId, m]));

      const presentScored: Array<{
        studentId: string;
        rollNumber: string;
        admissionNumber: string;
        name: string;
        totalMarks: number;
        maxMarks: number;
        percentage: number;
        grade: string;
        isPassed: boolean;
      }> = [];
      const missingStudents: Array<{ studentId: string; rollNumber: string; admissionNumber: string; name: string }> = [];
      const gradeCounts = new Map<string, number>();

      let absentCount = 0;
      let exemptedCount = 0;
      let passCount = 0;
      let failureCount = 0;

      for (const stu of students) {
        const m = markByStudent.get(stu.id);
        if (!m || (m.attendanceStatus === 'PRESENT' && m.totalMarks === null)) {
          missingStudents.push({
            studentId: stu.id,
            rollNumber: stu.rollNumber,
            admissionNumber: stu.admissionNumber,
            name: stu.name,
          });
          continue;
        }
        if (m.attendanceStatus === 'ABSENT' || m.grade === 'AB') {
          absentCount++;
          failureCount++;
          gradeCounts.set('AB', (gradeCounts.get('AB') || 0) + 1);
          continue;
        }
        if (m.attendanceStatus === 'EXEMPTED' || m.attendanceStatus === 'MEDICAL_LEAVE') {
          exemptedCount++;
          gradeCounts.set(m.grade || 'EX', (gradeCounts.get(m.grade || 'EX') || 0) + 1);
          continue;
        }
        const total = m.totalMarks ?? 0;
        const pct = m.percentage ?? 0;
        const grade = m.grade || '-';
        const passed = Boolean(m.isPassed);
        if (passed) passCount++;
        else failureCount++;
        gradeCounts.set(grade, (gradeCounts.get(grade) || 0) + 1);
        presentScored.push({
          studentId: stu.id,
          rollNumber: stu.rollNumber,
          admissionNumber: stu.admissionNumber,
          name: stu.name,
          totalMarks: total,
          maxMarks: m.maxMarks,
          percentage: pct,
          grade,
          isPassed: passed,
        });
      }

      const avgMarks =
        presentScored.length > 0
          ? Number(
              (
                presentScored.reduce((sum, s) => sum + s.totalMarks, 0) / presentScored.length
              ).toFixed(2)
            )
          : 0;
      const avgPct =
        presentScored.length > 0
          ? Number(
              (
                presentScored.reduce((sum, s) => sum + s.percentage, 0) / presentScored.length
              ).toFixed(2)
            )
          : 0;
      const highestMarks =
        presentScored.length > 0 ? Math.max(...presentScored.map((s) => s.totalMarks)) : 0;
      const lowestMarks =
        presentScored.length > 0 ? Math.min(...presentScored.map((s) => s.totalMarks)) : 0;
      const evaluatedCount = passCount + failureCount;
      const passPercentage =
        evaluatedCount > 0 ? Number(((passCount / evaluatedCount) * 100).toFixed(1)) : 0;

      const attentionStudents = presentScored
        .filter((s) => !s.isPassed || s.percentage < 45)
        .sort((a, b) => a.percentage - b.percentage);

      const gradeDistribution = Array.from(gradeCounts.entries()).map(([grade, count]) => ({
        grade,
        count,
        percent:
          students.length > 0 ? Number(((count / students.length) * 100).toFixed(1)) : 0,
      }));

      return NextResponse.json({
        subjectName: subject.name,
        className: section.class.name,
        sectionName: section.name,
        examName: exam.name,
        maxMarks: config.maximumMarks,
        passingMarks: config.passingMarks,
        metrics: {
          totalStudents: students.length,
          evaluatedCount: presentScored.length,
          classAverage: avgMarks,
          averagePercentage: avgPct,
          highestMarks,
          lowestMarks,
          passPercentage,
          passCount,
          failureCount,
          absentCount,
          exemptedCount,
          missingMarksCount: missingStudents.length,
        },
        gradeDistribution,
        missingStudents,
        attentionStudents,
        topPerformers: [...presentScored].sort((a, b) => b.totalMarks - a.totalMarks).slice(0, 5),
      });
    }

    return NextResponse.json({ error: `Unsupported mode: ${mode}` }, { status: 400 });
  } catch (error: any) {
    console.error('[GET /api/v1/exams/gradebook]', error);
    return NextResponse.json(
      { error: error.message || 'Failed to load gradebook data' },
      { status: error.statusCode || 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role === 'PRINCIPAL') {
      return NextResponse.json(
        { error: 'Forbidden: Principal has view-only access and cannot modify examination marks or workflow status.' },
        { status: 403 }
      );
    }
    if (!ALLOWED_ROLES.includes(user.role)) {
      return NextResponse.json(
        { error: 'Forbidden: Only authorized faculty and administrators can update gradebook marks.' },
        { status: 403 }
      );
    }

    const schoolId = user.schoolId || 'edvonest-main-school';
    const body = await req.json();
    const { action, examId, classId, sectionId, subjectId, entries, reason } = body;

    if (!examId || !classId || !sectionId || !subjectId) {
      return NextResponse.json(
        { error: 'examId, classId, sectionId, and subjectId are required.' },
        { status: 400 }
      );
    }

    if (action === 'SAVE_DRAFT' || action === 'SAVE_MARKS') {
      if (!Array.isArray(entries) || entries.length === 0) {
        return NextResponse.json({ error: 'At least one student mark row is required.' }, { status: 400 });
      }
      const result = await saveSubjectMarksAtomic({
        user,
        schoolId,
        examId,
        classId,
        sectionId,
        subjectId,
        mode: action,
        entries,
        reason,
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: action === 'SAVE_DRAFT' ? 'SAVE_GRADEBOOK_DRAFT' : 'SAVE_GRADEBOOK_MARKS',
        module: 'EXAMS',
        recordId: `${examId}:${sectionId}:${subjectId}`,
        newValue: `Saved ${result.savedCount} student mark entries (${action})`,
      });

      return NextResponse.json({ success: true, ...result });
    }

    if (['SUBMIT', 'APPROVE', 'RETURN', 'FINALIZE', 'REOPEN', 'PUBLISH'].includes(action)) {
      const result = await transitionSubjectWorkflowAtomic({
        user,
        schoolId,
        examId,
        classId,
        sectionId,
        subjectId,
        action,
        reason,
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: `GRADEBOOK_${action}`,
        module: 'EXAMS',
        recordId: `${examId}:${sectionId}:${subjectId}`,
        newValue: `Transitioned ${result.affectedCount} mark records to ${result.targetStatus}${reason ? ` (${reason})` : ''}`,
      });

      return NextResponse.json(result);
    }

    return NextResponse.json({ error: `Unsupported action: ${action}` }, { status: 400 });
  } catch (error: any) {
    console.error('[POST /api/v1/exams/gradebook]', error);
    const status =
      error.statusCode ||
      (error.message?.includes('Forbidden') || error.message?.includes('LOCKED') ? 403 : 400);
    return NextResponse.json({ error: error.message || 'Gradebook operation failed' }, { status });
  }
}
