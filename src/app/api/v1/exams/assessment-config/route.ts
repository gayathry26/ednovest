import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { ensureDefaultGradingSchemes } from '@/services/examinations.service';
import {
  GRADEBOOK_ADMIN_ROLES,
  getOrCreateAssessmentConfig,
} from '@/services/gradebook.service';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const schoolId = user.schoolId || 'edvonest-main-school';
    const { searchParams } = new URL(req.url);
    const examId = searchParams.get('examId') || '';
    const classId = searchParams.get('classId') || '';
    const subjectId = searchParams.get('subjectId') || '';

    const gradingSchemes = await ensureDefaultGradingSchemes(schoolId);

    if (examId && classId && subjectId) {
      const config = await getOrCreateAssessmentConfig({ schoolId, examId, classId, subjectId });
      const finalizedCount = await prisma.studentExamMark.count({
        where: { examId, classId, subjectId, status: { in: ['FINALIZED', 'PUBLISHED'] } },
      });
      return NextResponse.json({
        config,
        isLockedByFinalizedMarks: config.isLocked || finalizedCount > 0,
        gradingSchemes,
      });
    }

    const configs = await prisma.assessmentConfiguration.findMany({
      where: {
        schoolId,
        ...(examId ? { examId } : {}),
        ...(classId ? { classId } : {}),
      },
      include: {
        exam: { select: { id: true, name: true, term: true, status: true } },
        class: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true, code: true, type: true } },
        gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } },
        components: { orderBy: { displayOrder: 'asc' } },
      },
      orderBy: [{ updatedAt: 'desc' }],
    });

    return NextResponse.json({ configs, gradingSchemes });
  } catch (error: any) {
    console.error('[GET /api/v1/exams/assessment-config]', error);
    return NextResponse.json(
      { error: error.message || 'Failed to load assessment configuration' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!GRADEBOOK_ADMIN_ROLES.includes(user.role)) {
      return NextResponse.json(
        { error: 'Forbidden: Only authorized administrators can modify assessment configurations.' },
        { status: 403 }
      );
    }

    const schoolId = user.schoolId || 'edvonest-main-school';
    const body = await req.json();
    const { action = 'UPSERT_CONFIG' } = body;

    // 1. UPSERT_CONFIG — Dynamic Assessment Components + Rounding + Grade Scale
    if (action === 'UPSERT_CONFIG') {
      const {
        examId,
        classId,
        subjectId,
        passingMarks,
        calculationMethod = 'SUM',
        roundingRule = 'TWO_DECIMALS',
        gradingSchemeId,
        components,
      } = body;

      if (!examId || !classId || !subjectId) {
        return NextResponse.json(
          { error: 'examId, classId, and subjectId are required.' },
          { status: 400 }
        );
      }
      if (!Array.isArray(components) || components.length === 0) {
        return NextResponse.json(
          { error: 'At least one assessment component (e.g. Theory) is required.' },
          { status: 400 }
        );
      }

      const [exam, subject] = await Promise.all([
        prisma.exam.findUnique({ where: { id: examId } }),
        prisma.subject.findUnique({ where: { id: subjectId } }),
      ]);
      if (!exam || !subject || subject.classId !== classId) {
        return NextResponse.json(
          { error: 'Invalid exam or subject is not mapped to the selected class.' },
          { status: 400 }
        );
      }

      // Guard: prevent silent changes to configuration once marks are finalized/published
      const [existingConfig, finalizedMarksCount] = await Promise.all([
        prisma.assessmentConfiguration.findUnique({
          where: { examId_classId_subjectId: { examId, classId, subjectId } },
          include: { components: true },
        }),
        prisma.studentExamMark.count({
          where: { examId, classId, subjectId, status: { in: ['FINALIZED', 'PUBLISHED'] } },
        }),
      ]);

      if (exam.isLocked || exam.isPublished || existingConfig?.isLocked || finalizedMarksCount > 0) {
        return NextResponse.json(
          {
            error:
              'Assessment configuration is locked because marks have already been finalized/published. Authorize reopening before modifying structure.',
          },
          { status: 409 }
        );
      }

      // Validate components
      const normalizedComps = components.map((c: any, idx: number) => {
        const name = String(c.componentName || '').trim();
        const max = Number(c.maximumMarks);
        const weight = Number(c.weightage ?? max);
        if (!name) throw new Error(`Component #${idx + 1} requires a name.`);
        if (isNaN(max) || max <= 0) {
          throw new Error(`Component "${name}" maximum marks must be greater than 0.`);
        }
        return {
          id: c.id ? String(c.id) : null,
          componentName: name,
          componentType: String(c.componentType || 'THEORY').toUpperCase(),
          maximumMarks: max,
          passingMarks:
            c.passingMarks !== undefined && c.passingMarks !== null && c.passingMarks !== ''
              ? Number(c.passingMarks)
              : null,
          weightage: isNaN(weight) || weight <= 0 ? max : weight,
          displayOrder: idx + 1,
          isRequired: c.isRequired !== false,
        };
      });

      const computedMax = normalizedComps.reduce((sum, c) => sum + c.maximumMarks, 0);
      const resolvedPassing =
        passingMarks !== undefined && passingMarks !== null && passingMarks !== ''
          ? Number(passingMarks)
          : Math.round(computedMax * 0.33);
      if (resolvedPassing < 0 || resolvedPassing > computedMax) {
        return NextResponse.json(
          { error: `Passing marks (${resolvedPassing}) must be between 0 and total maximum (${computedMax}).` },
          { status: 400 }
        );
      }

      const saved = await prisma.$transaction(async (tx) => {
        let cfg = existingConfig;
        if (!cfg) {
          cfg = await tx.assessmentConfiguration.create({
            data: {
              schoolId,
              examId,
              classId,
              subjectId,
              maximumMarks: computedMax,
              passingMarks: resolvedPassing,
              calculationMethod,
              roundingRule,
              gradingSchemeId: gradingSchemeId || null,
            },
            include: { components: true },
          });
        } else {
          cfg = await tx.assessmentConfiguration.update({
            where: { id: cfg.id },
            data: {
              maximumMarks: computedMax,
              passingMarks: resolvedPassing,
              calculationMethod,
              roundingRule,
              gradingSchemeId: gradingSchemeId || null,
            },
            include: { components: true },
          });
        }

        // Preserve existing component IDs where updated; delete removed components cleanly
        const keepIds = normalizedComps.map((c) => c.id).filter(Boolean) as string[];
        await tx.assessmentComponent.deleteMany({
          where: {
            assessmentConfigurationId: cfg.id,
            ...(keepIds.length > 0 ? { id: { notIn: keepIds } } : {}),
          },
        });

        for (const comp of normalizedComps) {
          const existsComp = comp.id
            ? cfg.components.find((ec) => ec.id === comp.id)
            : null;
          if (existsComp) {
            await tx.assessmentComponent.update({
              where: { id: existsComp.id },
              data: {
                componentName: comp.componentName,
                componentType: comp.componentType,
                maximumMarks: comp.maximumMarks,
                passingMarks: comp.passingMarks,
                weightage: comp.weightage,
                displayOrder: comp.displayOrder,
                isRequired: comp.isRequired,
              },
            });
          } else {
            await tx.assessmentComponent.create({
              data: {
                assessmentConfigurationId: cfg.id,
                componentName: comp.componentName,
                componentType: comp.componentType,
                maximumMarks: comp.maximumMarks,
                passingMarks: comp.passingMarks,
                weightage: comp.weightage,
                displayOrder: comp.displayOrder,
                isRequired: comp.isRequired,
              },
            });
          }
        }

        // Sync ExamSchedule maxMarks / passMarks for single-source-of-truth consistency
        const sched = await tx.examSchedule.findFirst({ where: { examId, subjectId } });
        if (sched) {
          await tx.examSchedule.update({
            where: { id: sched.id },
            data: { maxMarks: computedMax, passMarks: resolvedPassing },
          });
        } else {
          await tx.examSchedule.create({
            data: {
              examId,
              subjectId,
              examDate: exam.startDate,
              maxMarks: computedMax,
              passMarks: resolvedPassing,
            },
          });
        }

        return tx.assessmentConfiguration.findUniqueOrThrow({
          where: { id: cfg.id },
          include: {
            components: { orderBy: { displayOrder: 'asc' } },
            gradingScheme: { include: { bands: { orderBy: { minPercent: 'desc' } } } },
          },
        });
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'UPSERT_ASSESSMENT_CONFIG',
        module: 'EXAMS',
        recordId: saved.id,
        newValue: `Configured ${subject.name} (${exam.name}): ${normalizedComps
          .map((c) => `${c.componentName}=${c.maximumMarks}`)
          .join(', ')} (Total ${computedMax})`,
      });

      return NextResponse.json({ success: true, config: saved });
    }

    // 2. UPSERT_GRADING_SCHEME — School-configurable CBSE / ICSE / State Board grading scales
    if (action === 'UPSERT_GRADING_SCHEME') {
      const { code, name, board = 'CBSE', passPercent = 33, isDefault = false, bands } = body;
      if (!code || !name || !Array.isArray(bands) || bands.length === 0) {
        return NextResponse.json(
          { error: 'code, name, and at least one grade band are required.' },
          { status: 400 }
        );
      }

      const scheme = await prisma.$transaction(async (tx) => {
        if (isDefault) {
          await tx.gradingScheme.updateMany({
            where: { schoolId },
            data: { isDefault: false },
          });
        }

        const upserted = await tx.gradingScheme.upsert({
          where: { schoolId_code: { schoolId, code: String(code).trim().toUpperCase() } },
          update: { name: String(name).trim(), board, passPercent: Number(passPercent), isDefault },
          create: {
            schoolId,
            code: String(code).trim().toUpperCase(),
            name: String(name).trim(),
            board,
            passPercent: Number(passPercent),
            isDefault,
          },
        });

        await tx.gradingScaleBand.deleteMany({ where: { gradingSchemeId: upserted.id } });
        await tx.gradingScaleBand.createMany({
          data: bands.map((b: any) => ({
            gradingSchemeId: upserted.id,
            minPercent: Number(b.minPercent),
            maxPercent: Number(b.maxPercent),
            gradeLabel: String(b.gradeLabel).trim(),
            gradePoint: Number(b.gradePoint ?? 0),
            descriptor: b.descriptor ? String(b.descriptor).trim() : null,
            isPassing: b.isPassing !== false,
          })),
        });

        return tx.gradingScheme.findUniqueOrThrow({
          where: { id: upserted.id },
          include: { bands: { orderBy: { minPercent: 'desc' } } },
        });
      });

      return NextResponse.json({ success: true, gradingScheme: scheme });
    }

    // 3. CREATE_EXAM — Create Examination linked cleanly to Academic Year & Grading Scheme
    if (action === 'CREATE_EXAM') {
      const { name, term = 'TERM 1', category = 'SUMMATIVE', academicYearId, gradingSchemeId, startDate, endDate } = body;
      if (!name || !String(name).trim()) {
        return NextResponse.json({ error: 'Examination name is required.' }, { status: 400 });
      }
      const exam = await prisma.exam.create({
        data: {
          name: String(name).trim(),
          term: String(term).trim(),
          category: String(category).toUpperCase(),
          academicYearId: academicYearId || null,
          gradingSchemeId: gradingSchemeId || null,
          status: 'SCHEDULED',
          startDate: startDate ? new Date(startDate) : new Date(),
          endDate: endDate ? new Date(endDate) : new Date(Date.now() + 86400000 * 7),
        },
      });
      return NextResponse.json({ success: true, exam });
    }

    return NextResponse.json({ error: `Unsupported action: ${action}` }, { status: 400 });
  } catch (error: any) {
    console.error('[POST /api/v1/exams/assessment-config]', error);
    return NextResponse.json(
      { error: error.message || 'Failed to save assessment configuration' },
      { status: 400 }
    );
  }
}
