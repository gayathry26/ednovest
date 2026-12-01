import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import {
  DEFAULT_BREAKS,
  DEFAULT_WORKING_DAYS,
  safeParseBreaks,
  safeParseWorkingDays,
  validateTimetableForPublish,
} from '@/lib/timetable/validation';

const ADMIN_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'];

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ADMIN_ROLES.includes(user.role)) {
      return NextResponse.json(
        { error: 'Forbidden: Only school administrators and principals can manage timetable lifecycle.' },
        { status: 403 }
      );
    }

    const schoolId = user.schoolId || 'edvonest-main-school';
    const body = await req.json();
    const { action, academicYearId, sectionId, timetableId, workingDays, breaks, timetableName } = body;

    if (!academicYearId || !sectionId) {
      return NextResponse.json({ error: 'academicYearId and sectionId are required.' }, { status: 400 });
    }

    const section = await prisma.section.findUnique({
      where: { id: sectionId },
      include: { class: true },
    });
    if (!section || (section.class.schoolId && section.class.schoolId !== schoolId)) {
      return NextResponse.json({ error: 'Invalid class or section.' }, { status: 404 });
    }

    // 1. SAVE_DRAFT: Creates or updates the draft timetable metadata (working days, breaks, name)
    if (action === 'SAVE_DRAFT') {
      let draft = timetableId
        ? await prisma.timetable.findFirst({ where: { id: timetableId, schoolId, status: 'DRAFT' } })
        : await prisma.timetable.findFirst({
            where: { schoolId, academicYearId, sectionId, status: 'DRAFT' },
            orderBy: { updatedAt: 'desc' },
          });

      if (!draft) {
        const latestPub = await prisma.timetable.findFirst({
          where: { schoolId, academicYearId, sectionId, status: 'PUBLISHED' },
          orderBy: { version: 'desc' },
        });
        draft = await prisma.timetable.create({
          data: {
            schoolId,
            academicYearId,
            classId: section.classId,
            sectionId: section.id,
            timetableName:
              timetableName || `${section.class.name} - Section ${section.name} Timetable`,
            status: 'DRAFT',
            version: latestPub ? latestPub.version + 1 : 1,
            workingDaysJson: JSON.stringify(workingDays || DEFAULT_WORKING_DAYS),
            breaksJson: JSON.stringify(breaks || DEFAULT_BREAKS),
            createdById: user.id,
          },
        });
      } else {
        draft = await prisma.timetable.update({
          where: { id: draft.id },
          data: {
            timetableName: timetableName || draft.timetableName,
            workingDaysJson: workingDays ? JSON.stringify(workingDays) : draft.workingDaysJson,
            breaksJson: breaks ? JSON.stringify(breaks) : draft.breaksJson,
            updatedAt: new Date(),
          },
        });
      }

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'SAVE_TIMETABLE_DRAFT',
        module: 'TIMETABLE',
        recordId: draft.id,
        newValue: JSON.stringify({
          section: `${section.class.name}-${section.name}`,
          version: draft.version,
        }),
      });

      return NextResponse.json({
        success: true,
        message: `Draft saved for ${section.class.name} – Section ${section.name}.`,
        timetable: {
          ...draft,
          workingDays: safeParseWorkingDays(draft.workingDaysJson),
          breaks: safeParseBreaks(draft.breaksJson),
        },
      });
    }

    // 2. START_EDIT: Clones an existing PUBLISHED timetable into a new DRAFT version
    // while keeping the PUBLISHED timetable 100% live on the main dashboard.
    if (action === 'START_EDIT') {
      const existingDraft = await prisma.timetable.findFirst({
        where: { schoolId, academicYearId, sectionId, status: 'DRAFT' },
        include: { entries: true },
      });
      if (existingDraft) {
        return NextResponse.json({
          success: true,
          message: 'Resumed existing draft.',
          timetableId: existingDraft.id,
        });
      }

      const published = await prisma.timetable.findFirst({
        where: { schoolId, academicYearId, sectionId, status: 'PUBLISHED' },
        include: { entries: true },
        orderBy: { version: 'desc' },
      });

      if (!published) {
        // No published yet — create a fresh draft v1
        const fresh = await prisma.timetable.create({
          data: {
            schoolId,
            academicYearId,
            classId: section.classId,
            sectionId: section.id,
            timetableName: `${section.class.name} - Section ${section.name} Timetable`,
            status: 'DRAFT',
            version: 1,
            createdById: user.id,
          },
        });
        return NextResponse.json({
          success: true,
          message: 'Draft editor opened.',
          timetableId: fresh.id,
        });
      }

      const cloned = await prisma.$transaction(async (tx) => {
        const newDraft = await tx.timetable.create({
          data: {
            schoolId,
            academicYearId: published.academicYearId,
            classId: published.classId,
            sectionId: published.sectionId,
            timetableName: published.timetableName,
            status: 'DRAFT',
            version: published.version + 1,
            workingDaysJson: published.workingDaysJson,
            breaksJson: published.breaksJson,
            createdById: user.id,
          },
        });

        if (published.entries.length > 0) {
          await tx.timetableEntry.createMany({
            data: published.entries.map((e) => ({
              timetableId: newDraft.id,
              academicYearId: e.academicYearId,
              sectionId: e.sectionId,
              subjectId: e.subjectId,
              teacherId: e.teacherId,
              dayOfWeek: e.dayOfWeek,
              periodIndex: e.periodIndex,
              startTime: e.startTime,
              endTime: e.endTime,
              roomNumber: e.roomNumber,
            })),
          });
        }

        return newDraft;
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'START_EDIT_PUBLISHED_TIMETABLE',
        module: 'TIMETABLE',
        recordId: cloned.id,
        newValue: JSON.stringify({
          section: `${section.class.name}-${section.name}`,
          fromVersion: published.version,
          draftVersion: cloned.version,
        }),
      });

      return NextResponse.json({
        success: true,
        message: `Editing draft v${cloned.version} created. Previous v${published.version} stays live on the dashboard until you publish.`,
        timetableId: cloned.id,
      });
    }

    // 3. PUBLISH: Full backend validation + atomic swap of PUBLISHED timetable
    if (action === 'PUBLISH') {
      const draft = timetableId
        ? await prisma.timetable.findFirst({ where: { id: timetableId, schoolId, status: 'DRAFT' } })
        : await prisma.timetable.findFirst({
            where: { schoolId, academicYearId, sectionId, status: 'DRAFT' },
            orderBy: { updatedAt: 'desc' },
          });

      if (!draft) {
        return NextResponse.json(
          { error: 'No draft timetable found to publish for this class & section.' },
          { status: 400 }
        );
      }

      // Persist latest workingDays/breaks before validating if provided
      if (workingDays || breaks || timetableName) {
        await prisma.timetable.update({
          where: { id: draft.id },
          data: {
            timetableName: timetableName || draft.timetableName,
            workingDaysJson: workingDays ? JSON.stringify(workingDays) : draft.workingDaysJson,
            breaksJson: breaks ? JSON.stringify(breaks) : draft.breaksJson,
          },
        });
      }

      const validation = await validateTimetableForPublish(draft.id, schoolId);
      if (!validation.valid) {
        return NextResponse.json(
          {
            error: validation.conflicts[0]?.message || 'Timetable validation failed.',
            conflicts: validation.conflicts,
          },
          { status: 409 }
        );
      }

      const now = new Date();
      const published = await prisma.$transaction(async (tx) => {
        // Archive previous PUBLISHED versions for this section + year
        await tx.timetable.updateMany({
          where: {
            schoolId,
            academicYearId,
            sectionId,
            status: 'PUBLISHED',
          },
          data: { status: 'ARCHIVED' },
        });

        // Promote draft to PUBLISHED
        return tx.timetable.update({
          where: { id: draft.id },
          data: {
            status: 'PUBLISHED',
            publishedAt: now,
            publishedById: user.id,
            updatedAt: now,
          },
        });
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'PUBLISH_TIMETABLE',
        module: 'TIMETABLE',
        recordId: published.id,
        newValue: JSON.stringify({
          section: `${section.class.name}-${section.name}`,
          version: published.version,
          entriesCount: validation.timetable?.entries.length || 0,
        }),
      });

      return NextResponse.json({
        success: true,
        message: `Published official timetable v${published.version} for ${section.class.name} – Section ${section.name}!`,
        timetable: published,
      });
    }

    // 4. RESET_DRAFT: Discards unsaved/active draft cleanly (restoring published version if one exists)
    if (action === 'RESET_DRAFT') {
      const drafts = await prisma.timetable.findMany({
        where: { schoolId, academicYearId, sectionId, status: 'DRAFT' },
      });

      if (drafts.length > 0) {
        await prisma.timetable.deleteMany({
          where: { id: { in: drafts.map((d) => d.id) } },
        });

        await logAudit({
          schoolId,
          userId: user.id,
          action: 'RESET_TIMETABLE_DRAFT',
          module: 'TIMETABLE',
          recordId: drafts[0].id,
          newValue: JSON.stringify({
            section: `${section.class.name}-${section.name}`,
            discardedCount: drafts.length,
          }),
        });
      }

      return NextResponse.json({
        success: true,
        message: `Draft changes discarded for ${section.class.name} – Section ${section.name}.`,
      });
    }

    return NextResponse.json({ error: `Unsupported action: ${action}` }, { status: 400 });
  } catch (error: any) {
    console.error('[Timetable Actions POST]', error);
    return NextResponse.json({ error: error.message || 'Timetable action failed' }, { status: 500 });
  }
}
