import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import {
  assertTeacherScopeAccess,
  hasRbacPermission,
  resolveUserRbacContext,
} from '@/lib/rbac';
import { ensureDefaultGradingSchemes } from '@/services/examinations.service';
import {
  DEFAULT_CO_SCHOLASTIC_CATEGORIES,
  computeClassSectionResults,
  ensureDefaultReportCardTemplates,
  generateReportCardsAtomic,
  getFullReportCardDetail,
  getReportCardAnalytics,
  normalizeBoardCode,
  saveReportCardRemarks,
  transitionReportCardWorkflowAtomic,
} from '@/services/report-cards.service';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const rbac = await resolveUserRbacContext(user);
    const schoolId = rbac.schoolId;
    const { searchParams } = new URL(req.url);
    const mode = (searchParams.get('mode') || 'meta').toLowerCase();

    // Parent / Student portal published report cards endpoint
    if (mode === 'parent') {
      let allowedStudentIds: string[] = [];
      if (user.role === 'PARENT') {
        const parentProfile = await prisma.parentProfile.findUnique({
          where: { userId: user.id },
          include: { students: { select: { studentId: true } } },
        });
        allowedStudentIds = parentProfile?.students.map((s) => s.studentId) || [];
      } else if (user.role === 'STUDENT') {
        const sp = await prisma.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
        if (sp) allowedStudentIds = [sp.id];
      } else if (rbac.isSchoolAdmin || ['PRINCIPAL', 'VICE_PRINCIPAL'].includes(user.role)) {
        const reqStudentId = searchParams.get('studentId');
        if (reqStudentId) allowedStudentIds = [reqStudentId];
      }

      const requestedStudentId = searchParams.get('studentId');
      if (requestedStudentId && ['PARENT', 'STUDENT'].includes(user.role) && !allowedStudentIds.includes(requestedStudentId)) {
        return NextResponse.json({ error: 'Forbidden: You can only view your own child’s published report cards.' }, { status: 403 });
      }

      const filterIds = requestedStudentId ? [requestedStudentId] : allowedStudentIds;
      if (['PARENT', 'STUDENT'].includes(user.role) && filterIds.length === 0) {
        return NextResponse.json({ publishedReportCards: [] });
      }

      const publications = await prisma.reportCardPublication.findMany({
        where: {
          schoolId,
          parentVisible: true,
          isRevoked: false,
          ...(filterIds.length > 0 ? { studentId: { in: filterIds } } : {}),
          reportCard: { status: 'PUBLISHED' },
        },
        include: {
          exam: { select: { id: true, name: true, term: true, category: true } },
          student: {
            include: { user: { select: { firstName: true, lastName: true } } },
          },
          reportCard: {
            include: {
              academicYear: { select: { id: true, name: true } },
              class: { select: { id: true, name: true } },
              section: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { publishedAt: 'desc' },
      });

      return NextResponse.json({
        publishedReportCards: publications.map((p) => ({
          publicationId: p.id,
          reportCardId: p.reportCardId,
          studentId: p.studentId,
          studentName: `${p.student.user.firstName} ${p.student.user.lastName}`.trim(),
          admissionNumber: p.student.admissionNumber,
          academicYear: p.reportCard.academicYear.name,
          className: p.reportCard.class.name,
          sectionName: p.reportCard.section.name,
          examId: p.exam.id,
          examName: p.exam.name,
          term: p.exam.term,
          board: p.reportCard.board,
          version: p.reportCard.version,
          totalObtainedMarks: p.reportCard.totalObtainedMarks,
          totalMaxMarks: p.reportCard.totalMaxMarks,
          percentage: p.reportCard.percentage,
          overallGrade: p.reportCard.overallGrade,
          resultStatus: p.reportCard.resultStatus,
          classRank: p.reportCard.classRank,
          attendancePercent: p.reportCard.attendancePercent,
          publishedAt: p.publishedAt.toISOString(),
          downloadCount: p.downloadCount,
        })),
      });
    }

    // Detail mode (also allowed for Parent/Student on PUBLISHED cards of their own child!)
    if (mode === 'detail') {
      const reportCardId = searchParams.get('reportCardId');
      const studentId = searchParams.get('studentId');
      const isParentOrStudent = ['PARENT', 'STUDENT'].includes(user.role);

      if (isParentOrStudent) {
        if (!reportCardId) {
          return NextResponse.json({ error: 'reportCardId is required.' }, { status: 400 });
        }
        const rc = await prisma.studentReportCard.findFirst({
          where: { id: reportCardId, schoolId, status: 'PUBLISHED' },
          select: { studentId: true },
        });
        if (!rc) {
          return NextResponse.json({ error: 'Published report card not found.' }, { status: 404 });
        }
        if (user.role === 'PARENT') {
          const pp = await prisma.parentProfile.findUnique({
            where: { userId: user.id },
            include: { students: { select: { studentId: true } } },
          });
          const allowed = pp?.students.map((s) => s.studentId) || [];
          if (!allowed.includes(rc.studentId)) {
            return NextResponse.json({ error: 'Forbidden: Child mismatch.' }, { status: 403 });
          }
        } else {
          const sp = await prisma.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
          if (!sp || sp.id !== rc.studentId) {
            return NextResponse.json({ error: 'Forbidden: Student mismatch.' }, { status: 403 });
          }
        }

        const detail = await getFullReportCardDetail({
          schoolId,
          reportCardId,
          parentMode: true,
        });
        return NextResponse.json({ reportCard: detail });
      }

      if (!rbac.isSuperAdmin && !hasRbacPermission(rbac.permissions, 'exams.view')) {
        return NextResponse.json({ error: 'Forbidden: Exams permission required.' }, { status: 403 });
      }

      const detail = await getFullReportCardDetail({
        schoolId,
        reportCardId,
        academicYearId: searchParams.get('academicYearId'),
        examId: searchParams.get('examId'),
        classId: searchParams.get('classId'),
        sectionId: searchParams.get('sectionId'),
        studentId,
      });
      return NextResponse.json({ reportCard: detail });
    }

    // All staff modes require exams.view
    if (!rbac.isSuperAdmin && !hasRbacPermission(rbac.permissions, 'exams.view')) {
      return NextResponse.json({ error: 'Forbidden: Examinations access required.' }, { status: 403 });
    }

    // META mode: selectors, templates, grading schemes, configs, recent batches
    if (mode === 'meta') {
      const requestedYearId = searchParams.get('academicYearId');
      const isTeacherScoped = rbac.dataScope.level === 'ASSIGNED_CLASSES';
      const assignedSecIds = rbac.dataScope.assignedSectionIds;

      const [academicYears, classes, gradingSchemes, templates] = await Promise.all([
        prisma.academicYear.findMany({
          where: { OR: [{ schoolId }, { schoolId: null }] },
          orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
        }),
        prisma.class.findMany({
          where: {
            isActive: true,
            OR: [{ schoolId }, { schoolId: null }],
            ...(isTeacherScoped
              ? {
                  sections: {
                    some: {
                      isActive: true,
                      id: { in: assignedSecIds.length ? assignedSecIds : ['__NONE__'] },
                    },
                  },
                }
              : {}),
          },
          include: {
            sections: {
              where: {
                isActive: true,
                ...(isTeacherScoped
                  ? { id: { in: assignedSecIds.length ? assignedSecIds : ['__NONE__'] } }
                  : {}),
              },
              orderBy: { name: 'asc' },
            },
          },
          orderBy: { numericOrder: 'asc' },
        }),
        ensureDefaultGradingSchemes(schoolId),
        ensureDefaultReportCardTemplates(schoolId),
      ]);

      const activeYear =
        (requestedYearId && academicYears.find((y) => y.id === requestedYearId)) ||
        academicYears.find((y) => y.isCurrent) ||
        academicYears[0] ||
        null;

      const [exams, configs, batches] = await Promise.all([
        prisma.exam.findMany({
          where: activeYear ? { OR: [{ academicYearId: activeYear.id }, { academicYearId: null }] } : undefined,
          orderBy: { startDate: 'desc' },
          select: {
            id: true,
            name: true,
            term: true,
            category: true,
            status: true,
            academicYearId: true,
            gradingSchemeId: true,
            isPublished: true,
          },
        }),
        prisma.reportCardConfiguration.findMany({
          where: { schoolId, ...(activeYear ? { academicYearId: activeYear.id } : {}), isActive: true },
          include: {
            template: { select: { id: true, name: true, board: true } },
            gradingScheme: { select: { id: true, name: true, board: true, passPercent: true } },
            components: { orderBy: { sortOrder: 'asc' } },
          },
          orderBy: { updatedAt: 'desc' },
        }),
        prisma.reportCardGenerationBatch.findMany({
          where: { schoolId, ...(activeYear ? { academicYearId: activeYear.id } : {}) },
          include: {
            exam: { select: { name: true } },
            class: { select: { name: true } },
            section: { select: { name: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 15,
        }),
      ]);

      return NextResponse.json({
        academicYears: academicYears.map((y) => ({ id: y.id, name: y.name, isCurrent: y.isCurrent })),
        activeAcademicYearId: activeYear?.id || '',
        classes: classes.map((c) => ({
          id: c.id,
          name: c.name,
          sections: c.sections.map((s) => ({ id: s.id, name: s.name })),
        })),
        exams,
        gradingSchemes,
        templates: templates.map((t) => {
          let categories = DEFAULT_CO_SCHOLASTIC_CATEGORIES;
          try {
            const p = JSON.parse(t.coScholasticCategoriesJson);
            if (Array.isArray(p) && p.length) categories = p;
          } catch {}
          return { ...t, coScholasticCategories: categories };
        }),
        configurations: configs,
        recentBatches: batches,
        capabilities: {
          canGenerate: !rbac.isPrincipalReadOnly && ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER', 'CLASS_TEACHER'].includes(user.role),
          canVerify: !rbac.isPrincipalReadOnly && ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER', 'CLASS_TEACHER'].includes(user.role),
          canPrincipalApprove: !rbac.isPrincipalReadOnly && ['SUPER_ADMIN', 'SCHOOL_ADMIN'].includes(user.role),
          canPublish: !rbac.isPrincipalReadOnly && ['SUPER_ADMIN', 'SCHOOL_ADMIN'].includes(user.role),
          canManageTemplates: !rbac.isPrincipalReadOnly && ['SUPER_ADMIN', 'SCHOOL_ADMIN'].includes(user.role),
        },
      });
    }

    const academicYearId = searchParams.get('academicYearId') || '';
    const classId = searchParams.get('classId') || '';
    const sectionId = searchParams.get('sectionId') || '';
    const examId = searchParams.get('examId') || '';
    const board = searchParams.get('board') || null;
    const resultStatus = searchParams.get('resultStatus') || 'ALL';

    if (!academicYearId || !classId || !sectionId || !examId) {
      return NextResponse.json(
        { error: 'academicYearId, classId, sectionId, and examId are required.' },
        { status: 400 }
      );
    }

    if (rbac.dataScope.level === 'ASSIGNED_CLASSES') {
      const scopeErr = assertTeacherScopeAccess(rbac, { sectionId });
      if (scopeErr) return scopeErr;
    }

    if (mode === 'analytics') {
      const analytics = await getReportCardAnalytics({
        schoolId,
        academicYearId,
        classId,
        sectionId,
        examId,
        board,
      });
      return NextResponse.json({ analytics });
    }

    // Default: RESULTS & DASHBOARD SUMMARY
    const results = await computeClassSectionResults({
      schoolId,
      academicYearId,
      classId,
      sectionId,
      examId,
      board,
      resultStatusFilter: resultStatus,
    });

    return NextResponse.json(results);
  } catch (error: any) {
    console.error('[GET /api/v1/report-cards]', error);
    return NextResponse.json({ error: error.message || 'Failed to load report cards' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const rbac = await resolveUserRbacContext(user);
    const schoolId = rbac.schoolId;
    const body = await req.json();
    const action = String(body.action || '').toUpperCase().trim();
    const actorName = `${user.firstName} ${user.lastName}`.trim();

    // Parent/Student download counter tracking
    if (action === 'RECORD_DOWNLOAD') {
      const reportCardId = String(body.reportCardId || '');
      if (!reportCardId) return NextResponse.json({ error: 'reportCardId is required' }, { status: 400 });
      await prisma.reportCardPublication.updateMany({
        where: { reportCardId, schoolId },
        data: { downloadCount: { increment: 1 }, lastDownloadedAt: new Date() },
      });
      return NextResponse.json({ success: true });
    }

    // STRICT POLICY: PRINCIPAL is view-only and cannot mutate/generate/publish report cards
    if (rbac.isPrincipalReadOnly) {
      return NextResponse.json(
        { error: 'Forbidden: Principal role has view-only access and cannot modify report cards.' },
        { status: 403 }
      );
    }

    if (!rbac.isSuperAdmin && !hasRbacPermission(rbac.permissions, ['exams.create', 'exams.edit', 'marks.enter', 'marks.approve'], 'any')) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges for report card operations.' }, { status: 403 });
    }

    if (action === 'GENERATE') {
      const { academicYearId, examId, classId, sectionId, board, templateId, studentIds, allowPartialMarks, reason } = body;
      if (!academicYearId || !examId || !classId || !sectionId) {
        return NextResponse.json({ error: 'academicYearId, examId, classId, and sectionId are required.' }, { status: 400 });
      }
      if (rbac.dataScope.level === 'ASSIGNED_CLASSES') {
        const scopeErr = assertTeacherScopeAccess(rbac, { sectionId });
        if (scopeErr) return scopeErr;
      }

      const result = await generateReportCardsAtomic({
        schoolId,
        academicYearId,
        examId,
        classId,
        sectionId,
        board,
        templateId,
        studentIds: Array.isArray(studentIds) ? studentIds : undefined,
        allowPartialMarks: Boolean(allowPartialMarks),
        actorId: user.id,
        actorName,
        actorRole: user.role,
        reason,
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'GENERATE_REPORT_CARDS',
        module: 'REPORT_CARDS',
        recordId: result.batchId || undefined,
        newValue: JSON.stringify({
          examId,
          classId,
          sectionId,
          generatedCount: result.generatedCount,
          incompleteCount: result.incompleteCount,
        }),
      });

      return NextResponse.json(result);
    }

    if (action === 'WORKFLOW') {
      const { reportCardIds, workflowAction, comments } = body;
      if (!Array.isArray(reportCardIds) || reportCardIds.length === 0 || !workflowAction) {
        return NextResponse.json({ error: 'reportCardIds and workflowAction are required.' }, { status: 400 });
      }

      const result = await transitionReportCardWorkflowAtomic({
        schoolId,
        reportCardIds,
        action: String(workflowAction).toUpperCase() as any,
        comments,
        actorId: user.id,
        actorName,
        actorRole: user.role,
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: `REPORT_CARD_${String(workflowAction).toUpperCase()}`,
        module: 'REPORT_CARDS',
        newValue: JSON.stringify({ count: result.updatedCount, comments }),
      });

      return NextResponse.json(result);
    }

    if (action === 'SAVE_REMARKS') {
      const {
        reportCardId,
        classTeacherRemark,
        improvementSuggestions,
        strengthsAchievements,
        principalRemark,
        coScholastic,
      } = body;
      if (!reportCardId) {
        return NextResponse.json({ error: 'reportCardId is required.' }, { status: 400 });
      }

      const saved = await saveReportCardRemarks({
        schoolId,
        reportCardId,
        classTeacherRemark,
        improvementSuggestions,
        strengthsAchievements,
        principalRemark,
        coScholastic,
        actorId: user.id,
        actorName,
      });

      return NextResponse.json({ success: true, remark: saved });
    }

    if (action === 'SAVE_TEMPLATE') {
      if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(user.role)) {
        return NextResponse.json({ error: 'Forbidden: Only Admin or Principal can manage templates.' }, { status: 403 });
      }

      const {
        id,
        name,
        code,
        board,
        layoutType,
        headerTitle,
        showLogo,
        showStudentPhoto,
        showClassRank,
        showAttendance,
        showCoScholastic,
        showComponentBreakdown,
        showTeacherRemarks,
        showSchoolSeal,
        coScholasticCategories,
        footerNote,
        isDefault,
      } = body;

      if (!name) return NextResponse.json({ error: 'Template name is required.' }, { status: 400 });

      const cleanBoard = normalizeBoardCode(board);
      const catsJson = JSON.stringify(
        Array.isArray(coScholasticCategories) && coScholasticCategories.length > 0
          ? coScholasticCategories.map((c: unknown) => String(c).trim()).filter(Boolean)
          : DEFAULT_CO_SCHOLASTIC_CATEGORIES
      );

      if (isDefault) {
        await prisma.reportCardTemplate.updateMany({
          where: { schoolId, board: cleanBoard },
          data: { isDefault: false },
        });
      }

      const saved = id
        ? await prisma.reportCardTemplate.update({
            where: { id },
            data: {
              name: String(name).trim(),
              board: cleanBoard,
              layoutType: layoutType || 'BOARD_OFFICIAL',
              headerTitle: headerTitle || 'PROGRESS REPORT CARD',
              showLogo: showLogo ?? true,
              showStudentPhoto: showStudentPhoto ?? true,
              showClassRank: showClassRank ?? true,
              showAttendance: showAttendance ?? true,
              showCoScholastic: showCoScholastic ?? true,
              showComponentBreakdown: showComponentBreakdown ?? true,
              showTeacherRemarks: showTeacherRemarks ?? true,
              showSchoolSeal: showSchoolSeal ?? true,
              coScholasticCategoriesJson: catsJson,
              footerNote: footerNote ?? null,
              isDefault: Boolean(isDefault),
            },
          })
        : await prisma.reportCardTemplate.create({
            data: {
              schoolId,
              name: String(name).trim(),
              code: String(code || `${cleanBoard}_${Date.now().toString().slice(-4)}`).toUpperCase().replace(/[^A-Z0-9_]/g, '_'),
              board: cleanBoard,
              layoutType: layoutType || 'BOARD_OFFICIAL',
              headerTitle: headerTitle || 'PROGRESS REPORT CARD',
              showLogo: showLogo ?? true,
              showStudentPhoto: showStudentPhoto ?? true,
              showClassRank: showClassRank ?? true,
              showAttendance: showAttendance ?? true,
              showCoScholastic: showCoScholastic ?? true,
              showComponentBreakdown: showComponentBreakdown ?? true,
              showTeacherRemarks: showTeacherRemarks ?? true,
              showSchoolSeal: showSchoolSeal ?? true,
              coScholasticCategoriesJson: catsJson,
              footerNote: footerNote ?? null,
              isDefault: Boolean(isDefault),
            },
          });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'SAVE_REPORT_CARD_TEMPLATE',
        module: 'REPORT_CARDS',
        recordId: saved.id,
        newValue: JSON.stringify({ name: saved.name, board: saved.board }),
      });

      return NextResponse.json({ success: true, template: saved });
    }

    if (action === 'SAVE_CONFIG') {
      if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(user.role)) {
        return NextResponse.json({ error: 'Forbidden: Only Admin or Principal can update report card configuration.' }, { status: 403 });
      }
      const {
        academicYearId,
        classId = null,
        examId = null,
        board = 'CBSE',
        templateId,
        gradingSchemeId = null,
        enableClassRank = true,
        passCriteriaMode = 'ALL_SUBJECTS',
        minAttendancePercent = 75,
        requireAllSubjectsComplete = true,
        requireAttendanceData = false,
        components = [],
      } = body;

      if (!academicYearId || !templateId) {
        return NextResponse.json({ error: 'academicYearId and templateId are required.' }, { status: 400 });
      }

      const existing = await prisma.reportCardConfiguration.findFirst({
        where: { schoolId, academicYearId, classId: classId || null, examId: examId || null },
      });

      const saved = await prisma.$transaction(async (tx) => {
        const cfg = existing
          ? await tx.reportCardConfiguration.update({
              where: { id: existing.id },
              data: {
                board: normalizeBoardCode(board),
                templateId,
                gradingSchemeId: gradingSchemeId || null,
                enableClassRank: Boolean(enableClassRank),
                passCriteriaMode,
                minAttendancePercent: Number(minAttendancePercent) || 75,
                requireAllSubjectsComplete: Boolean(requireAllSubjectsComplete),
                requireAttendanceData: Boolean(requireAttendanceData),
              },
            })
          : await tx.reportCardConfiguration.create({
              data: {
                schoolId,
                academicYearId,
                classId: classId || null,
                examId: examId || null,
                board: normalizeBoardCode(board),
                templateId,
                gradingSchemeId: gradingSchemeId || null,
                enableClassRank: Boolean(enableClassRank),
                passCriteriaMode,
                minAttendancePercent: Number(minAttendancePercent) || 75,
                requireAllSubjectsComplete: Boolean(requireAllSubjectsComplete),
                requireAttendanceData: Boolean(requireAttendanceData),
              },
            });

        if (Array.isArray(components) && components.length > 0) {
          await tx.reportCardAssessmentComponent.deleteMany({ where: { configurationId: cfg.id } });
          await tx.reportCardAssessmentComponent.createMany({
            data: components.map((c: any, idx: number) => ({
              configurationId: cfg.id,
              componentName: String(c.componentName || 'Theory'),
              componentType: String(c.componentType || 'THEORY').toUpperCase(),
              weightagePercent: Number(c.weightagePercent) || 100,
              maxMarks: Number(c.maxMarks) || 100,
              sortOrder: idx + 1,
              isRequired: c.isRequired !== false,
            })),
          });
        }
        return cfg;
      });

      return NextResponse.json({ success: true, configuration: saved });
    }

    return NextResponse.json({ error: `Unsupported action: ${action}` }, { status: 400 });
  } catch (error: any) {
    console.error('[POST /api/v1/report-cards]', error);
    const status = String(error?.message || '').startsWith('Forbidden') ? 403 : 400;
    return NextResponse.json({ error: error.message || 'Operation failed' }, { status });
  }
}
