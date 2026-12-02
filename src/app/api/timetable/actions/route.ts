import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import {
  DEFAULT_BREAKS,
  DEFAULT_PERIOD_TIMES,
  DEFAULT_WORKING_DAYS,
  safeParseBreaks,
  safeParsePeriods,
  safeParseWorkingDays,
  TimetablePeriod,
  validatePeriodDefinitions,
  validateTimetableForPublish,
  validateTimetableSlot,
} from '@/lib/timetable/validation';
import {
  loadTimetableSnapshot,
  notifyTeachersOnTimetablePublish,
} from '@/lib/timetable/notifications';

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
    const {
      action,
      academicYearId,
      sectionId,
      timetableId,
      workingDays,
      periods,
      breaks,
      timetableName,
      syncEntryTimings = true,
    } = body;

    if (!academicYearId || !sectionId) {
      return NextResponse.json({ error: 'academicYearId and sectionId are required.' }, { status: 400 });
    }

    const section = await prisma.section.findUnique({
      where: { id: sectionId },
      include: { class: { include: { sections: { where: { isActive: true } } } } },
    });
    if (!section || (section.class.schoolId && section.class.schoolId !== schoolId)) {
      return NextResponse.json({ error: 'Invalid class or section.' }, { status: 404 });
    }

    // Validate custom periods whenever provided
    let cleanPeriods: TimetablePeriod[] | undefined;
    if (Array.isArray(periods)) {
      const normalized = periods.map((p: any, idx: number) => ({
        index: Number(p.index) || idx + 1,
        label: String(p.label || `Period ${Number(p.index) || idx + 1}`).trim(),
        start: String(p.start || '08:30').trim(),
        end: String(p.end || '09:15').trim(),
      }));
      const periodConflicts = validatePeriodDefinitions(normalized);
      if (periodConflicts.length > 0) {
        return NextResponse.json(
          { error: periodConflicts[0].message, conflicts: periodConflicts },
          { status: 409 }
        );
      }
      cleanPeriods = normalized;
    }

    // 1. SAVE_DRAFT: Creates or updates the draft timetable metadata (periods, breaks, workingDays)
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
        if (latestPub) {
          return NextResponse.json(
            {
              error:
                'This timetable is currently PUBLISHED. Click "Edit Timetable" first to unlock a draft before modifying periods or timings.',
            },
            { status: 409 }
          );
        }
        draft = await prisma.timetable.create({
          data: {
            schoolId,
            academicYearId,
            classId: section.classId,
            sectionId: section.id,
            timetableName:
              timetableName || `${section.class.name} - Section ${section.name} Timetable`,
            status: 'DRAFT',
            version: 1,
            workingDaysJson: JSON.stringify(workingDays || DEFAULT_WORKING_DAYS),
            periodsJson: JSON.stringify(cleanPeriods || DEFAULT_PERIOD_TIMES),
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
            periodsJson: cleanPeriods ? JSON.stringify(cleanPeriods) : draft.periodsJson,
            breaksJson: breaks ? JSON.stringify(breaks) : draft.breaksJson,
            updatedAt: new Date(),
          },
        });

        // If period structure changed, clean up entries outside active period indexes & optionally sync timings
        if (cleanPeriods) {
          const validIndexes = cleanPeriods.map((p) => p.index);
          await prisma.timetableEntry.deleteMany({
            where: {
              timetableId: draft.id,
              periodIndex: { notIn: validIndexes },
            },
          });

          if (syncEntryTimings) {
            for (const p of cleanPeriods) {
              await prisma.timetableEntry.updateMany({
                where: { timetableId: draft.id, periodIndex: p.index },
                data: { startTime: p.start, endTime: p.end },
              });
            }
          }
        }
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
          periodCount: safeParsePeriods(draft.periodsJson).length,
        }),
      });

      return NextResponse.json({
        success: true,
        message: `Saved draft (${safeParsePeriods(draft.periodsJson).length} periods) for ${section.class.name} – Section ${section.name}.`,
        timetable: {
          ...draft,
          workingDays: safeParseWorkingDays(draft.workingDaysJson),
          periods: safeParsePeriods(draft.periodsJson),
          breaks: safeParseBreaks(draft.breaksJson),
        },
      });
    }

    // 1b. APPLY_STRUCTURE_TO_CLASS: Applies configured periods/breaks/workingDays to all sections of this class
    if (action === 'APPLY_STRUCTURE_TO_CLASS') {
      const periodsToApply = cleanPeriods || DEFAULT_PERIOD_TIMES;
      const daysToApply = workingDays || DEFAULT_WORKING_DAYS;
      const breaksToApply = breaks || DEFAULT_BREAKS;

      let updatedCount = 0;
      const skippedPublished: string[] = [];

      for (const sec of section.class.sections) {
        const existingDraft = await prisma.timetable.findFirst({
          where: { schoolId, academicYearId, sectionId: sec.id, status: 'DRAFT' },
          orderBy: { updatedAt: 'desc' },
        });
        const existingPub = await prisma.timetable.findFirst({
          where: { schoolId, academicYearId, sectionId: sec.id, status: 'PUBLISHED' },
          orderBy: { version: 'desc' },
        });

        if (existingDraft) {
          await prisma.timetable.update({
            where: { id: existingDraft.id },
            data: {
              workingDaysJson: JSON.stringify(daysToApply),
              periodsJson: JSON.stringify(periodsToApply),
              breaksJson: JSON.stringify(breaksToApply),
              updatedAt: new Date(),
            },
          });
          updatedCount++;
        } else if (!existingPub) {
          await prisma.timetable.create({
            data: {
              schoolId,
              academicYearId,
              classId: section.classId,
              sectionId: sec.id,
              timetableName: `${section.class.name} - Section ${sec.name} Timetable`,
              status: 'DRAFT',
              version: 1,
              workingDaysJson: JSON.stringify(daysToApply),
              periodsJson: JSON.stringify(periodsToApply),
              breaksJson: JSON.stringify(breaksToApply),
              createdById: user.id,
            },
          });
          updatedCount++;
        } else {
          skippedPublished.push(`Section ${sec.name}`);
        }
      }

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'APPLY_PERIOD_STRUCTURE_TO_CLASS',
        module: 'TIMETABLE',
        recordId: section.classId,
        newValue: JSON.stringify({
          className: section.class.name,
          periodCount: periodsToApply.length,
          updatedCount,
          skippedPublished,
        }),
      });

      const skipNote =
        skippedPublished.length > 0
          ? ` (${skippedPublished.join(', ')} already published — click Edit Timetable on them to extend)`
          : '';
      return NextResponse.json({
        success: true,
        message: `Applied ${periodsToApply.length}-period structure to ${updatedCount} section(s) of ${section.class.name}.${skipNote}`,
      });
    }

    // 1c. SAVE_TO_SECTIONS: Saves timetable (and optionally publishes) to one or more chosen sections of this class
    if (action === 'SAVE_TO_SECTIONS') {
      const requestedIds: string[] =
        Array.isArray(body.targetSectionIds) && body.targetSectionIds.length > 0
          ? Array.from(new Set(body.targetSectionIds.map((id: any) => String(id))))
          : [sectionId];
      const publishAfterSave = Boolean(body.publishAfterSave);

      const validClassSections = section.class.sections.filter((s) =>
        requestedIds.includes(s.id)
      );
      if (validClassSections.length === 0) {
        return NextResponse.json(
          { error: 'Please select at least one valid section of this class to save to.' },
          { status: 400 }
        );
      }

      const periodsToApply = cleanPeriods || DEFAULT_PERIOD_TIMES;
      const daysToApply = workingDays || DEFAULT_WORKING_DAYS;
      const breaksToApply = breaks || DEFAULT_BREAKS;

      // Load source section's working entries (draft preferred, else published)
      const sourceTimetable =
        (timetableId
          ? await prisma.timetable.findFirst({
              where: { id: timetableId, schoolId },
              include: { entries: true },
            })
          : null) ||
        (await prisma.timetable.findFirst({
          where: { schoolId, academicYearId, sectionId, status: 'DRAFT' },
          include: { entries: true },
          orderBy: { updatedAt: 'desc' },
        })) ||
        (await prisma.timetable.findFirst({
          where: { schoolId, academicYearId, sectionId, status: 'PUBLISHED' },
          include: { entries: true },
          orderBy: { version: 'desc' },
        }));

      const sourceEntries = sourceTimetable?.entries || [];

      const results: Array<{
        sectionId: string;
        sectionName: string;
        status: 'SAVED_DRAFT' | 'PUBLISHED' | 'SKIPPED_PUBLISHED' | 'PUBLISH_BLOCKED';
        copiedSlots: number;
        skippedClashes: number;
        note: string;
      }> = [];

      // Process the current/source section FIRST so its draft is persisted before clash-checking other sections
      const orderedTargets = [
        ...validClassSections.filter((s) => s.id === sectionId),
        ...validClassSections.filter((s) => s.id !== sectionId),
      ];

      for (const targetSec of orderedTargets) {
        let targetDraft = await prisma.timetable.findFirst({
          where: { schoolId, academicYearId, sectionId: targetSec.id, status: 'DRAFT' },
          include: { entries: true },
          orderBy: { updatedAt: 'desc' },
        });
        const existingPub = await prisma.timetable.findFirst({
          where: { schoolId, academicYearId, sectionId: targetSec.id, status: 'PUBLISHED' },
          orderBy: { version: 'desc' },
        });

        if (!targetDraft) {
          if (existingPub && targetSec.id === sectionId) {
            results.push({
              sectionId: targetSec.id,
              sectionName: targetSec.name,
              status: 'SKIPPED_PUBLISHED',
              copiedSlots: 0,
              skippedClashes: 0,
              note: `Section ${targetSec.name} is already Published — click "Edit Timetable" first.`,
            });
            continue;
          }
          targetDraft = await prisma.timetable.create({
            data: {
              schoolId,
              academicYearId,
              classId: section.classId,
              sectionId: targetSec.id,
              timetableName:
                targetSec.id === sectionId && timetableName
                  ? timetableName
                  : `${section.class.name} - Section ${targetSec.name} Timetable`,
              status: 'DRAFT',
              version: existingPub ? existingPub.version + 1 : 1,
              workingDaysJson: JSON.stringify(daysToApply),
              periodsJson: JSON.stringify(periodsToApply),
              breaksJson: JSON.stringify(breaksToApply),
              createdById: user.id,
            },
            include: { entries: true },
          });
        } else {
          await prisma.timetable.update({
            where: { id: targetDraft.id },
            data: {
              timetableName:
                targetSec.id === sectionId && timetableName
                  ? timetableName
                  : targetDraft.timetableName,
              workingDaysJson: JSON.stringify(daysToApply),
              periodsJson: JSON.stringify(periodsToApply),
              breaksJson: JSON.stringify(breaksToApply),
              updatedAt: new Date(),
            },
          });

          const validIndexes = periodsToApply.map((p) => p.index);
          await prisma.timetableEntry.deleteMany({
            where: { timetableId: targetDraft.id, periodIndex: { notIn: validIndexes } },
          });
          if (syncEntryTimings) {
            for (const p of periodsToApply) {
              await prisma.timetableEntry.updateMany({
                where: { timetableId: targetDraft.id, periodIndex: p.index },
                data: { startTime: p.start, endTime: p.end },
              });
            }
          }
        }

        let copiedSlots = 0;
        let skippedClashes = 0;

        // Copy non-clashing slots to other selected sections of the same class
        if (targetSec.id !== sectionId && sourceEntries.length > 0) {
          const existingKeys = new Set(
            targetDraft.entries.map((e) => `${e.dayOfWeek}::${e.periodIndex}`)
          );
          for (const entry of sourceEntries) {
            const key = `${entry.dayOfWeek}::${entry.periodIndex}`;
            if (existingKeys.has(key)) continue;

            const slotCheck = await validateTimetableSlot({
              schoolId,
              academicYearId,
              sectionId: targetSec.id,
              timetableId: targetDraft.id,
              subjectId: entry.subjectId,
              teacherId: entry.teacherId,
              classroomId: entry.classroomId,
              dayOfWeek: entry.dayOfWeek,
              periodIndex: entry.periodIndex,
              configuredPeriods: periodsToApply,
              strictMasterData: Boolean(entry.classroomId),
            });

            if (slotCheck.conflicts.length === 0 && slotCheck.resolvedPeriod) {
              await prisma.timetableEntry.create({
                data: {
                  timetableId: targetDraft.id,
                  academicYearId,
                  sectionId: targetSec.id,
                  subjectId: entry.subjectId,
                  teacherId: entry.teacherId,
                  classroomId: entry.classroomId,
                  dayOfWeek: entry.dayOfWeek,
                  periodIndex: entry.periodIndex,
                  startTime: slotCheck.resolvedPeriod.start,
                  endTime: slotCheck.resolvedPeriod.end,
                  roomNumber: slotCheck.resolvedClassroom
                    ? `${slotCheck.resolvedClassroom.name} (${slotCheck.resolvedClassroom.roomNumber})`
                    : entry.roomNumber,
                },
              });
              existingKeys.add(key);
              copiedSlots++;
            } else {
              skippedClashes++;
            }
          }
        }

        if (publishAfterSave) {
          const validation = await validateTimetableForPublish(targetDraft.id, schoolId);
          if (!validation.valid) {
            results.push({
              sectionId: targetSec.id,
              sectionName: targetSec.name,
              status: 'PUBLISH_BLOCKED',
              copiedSlots,
              skippedClashes,
              note: `Section ${targetSec.name} saved as Draft (not published: ${validation.conflicts[0]?.message || 'needs valid slots'}).`,
            });
            continue;
          }

          const prevSlots = existingPub
            ? await loadTimetableSnapshot(existingPub.id)
            : [];
          const nextSlots = await loadTimetableSnapshot(targetDraft.id);

          const now = new Date();
          await prisma.$transaction(async (tx) => {
            await tx.timetable.updateMany({
              where: { schoolId, academicYearId, sectionId: targetSec.id, status: 'PUBLISHED' },
              data: { status: 'ARCHIVED' },
            });
            await tx.timetable.update({
              where: { id: targetDraft!.id },
              data: {
                status: 'PUBLISHED',
                publishedAt: now,
                publishedById: user.id,
                updatedAt: now,
              },
            });
          });

          await notifyTeachersOnTimetablePublish({
            className: section.class.name,
            sectionName: targetSec.name,
            previousSlots: prevSlots,
            nextSlots,
          });

          results.push({
            sectionId: targetSec.id,
            sectionName: targetSec.name,
            status: 'PUBLISHED',
            copiedSlots,
            skippedClashes,
            note: `Section ${targetSec.name} published`,
          });
        } else {
          const extra =
            targetSec.id !== sectionId
              ? skippedClashes > 0
                ? ` (${copiedSlots} slots copied, ${skippedClashes} skipped due to same-period teacher/room clash)`
                : copiedSlots > 0
                ? ` (${copiedSlots} slots copied)`
                : ' (period structure synced)'
              : '';
          results.push({
            sectionId: targetSec.id,
            sectionName: targetSec.name,
            status: 'SAVED_DRAFT',
            copiedSlots,
            skippedClashes,
            note: `Section ${targetSec.name} saved${extra}`,
          });
        }
      }

      await logAudit({
        schoolId,
        userId: user.id,
        action: publishAfterSave ? 'SAVE_AND_PUBLISH_SECTIONS' : 'SAVE_TIMETABLE_TO_SECTIONS',
        module: 'TIMETABLE',
        recordId: section.classId,
        newValue: JSON.stringify({
          className: section.class.name,
          sourceSection: section.name,
          results,
        }),
      });

      const summaryMessage = results.map((r) => r.note).join(' · ');
      return NextResponse.json({
        success: true,
        message: `${section.class.name}: ${summaryMessage}`,
        results,
      });
    }

    // 2. START_EDIT: Clones an existing PUBLISHED timetable (including periodsJson) into a new DRAFT version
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
            periodsJson: published.periodsJson,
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
              classroomId: e.classroomId,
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

      // Persist latest workingDays/periods/breaks before validating if provided
      if (workingDays || cleanPeriods || breaks || timetableName) {
        await prisma.timetable.update({
          where: { id: draft.id },
          data: {
            timetableName: timetableName || draft.timetableName,
            workingDaysJson: workingDays ? JSON.stringify(workingDays) : draft.workingDaysJson,
            periodsJson: cleanPeriods ? JSON.stringify(cleanPeriods) : draft.periodsJson,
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

      const previousPublished = await prisma.timetable.findFirst({
        where: { schoolId, academicYearId, sectionId, status: 'PUBLISHED' },
        orderBy: { version: 'desc' },
      });
      const prevSlots = previousPublished
        ? await loadTimetableSnapshot(previousPublished.id)
        : [];
      const nextSlots = await loadTimetableSnapshot(draft.id);

      const now = new Date();
      const published = await prisma.$transaction(async (tx) => {
        await tx.timetable.updateMany({
          where: {
            schoolId,
            academicYearId,
            sectionId,
            status: 'PUBLISHED',
          },
          data: { status: 'ARCHIVED' },
        });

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

      await notifyTeachersOnTimetablePublish({
        className: section.class.name,
        sectionName: section.name,
        previousSlots: prevSlots,
        nextSlots,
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
          periodCount: safeParsePeriods(published.periodsJson).length,
        }),
      });

      return NextResponse.json({
        success: true,
        message: `Published official timetable v${published.version} (${safeParsePeriods(published.periodsJson).length} periods) for ${section.class.name} – Section ${section.name}!`,
        timetable: published,
      });
    }

    // 4. RESET_DRAFT: Discards active draft cleanly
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
