import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function backfillTimetables() {
  console.log('🔄 Backfilling legacy TimetableEntry rows into parent Timetable records...');

  // Find orphan TimetableEntry rows (timetableId is null)
  const orphans = await prisma.timetableEntry.findMany({
    where: { timetableId: null },
    include: { section: { include: { class: true } }, academicYear: true },
  });

  // Group by academicYearId + sectionId
  const groups = new Map<string, typeof orphans>();
  for (const e of orphans) {
    const key = `${e.academicYearId}::${e.sectionId}`;
    const arr = groups.get(key) || [];
    arr.push(e);
    groups.set(key, arr);
  }

  for (const [, entries] of groups) {
    const sample = entries[0];
    const schoolId = sample.academicYear.schoolId || sample.section.class.schoolId || 'edvonest-main-school';

    // Find or create a PUBLISHED timetable for this section & year
    let tt = await prisma.timetable.findFirst({
      where: {
        academicYearId: sample.academicYearId,
        sectionId: sample.sectionId,
        status: 'PUBLISHED',
      },
    });

    if (!tt) {
      tt = await prisma.timetable.create({
        data: {
          schoolId,
          academicYearId: sample.academicYearId,
          classId: sample.section.classId,
          sectionId: sample.sectionId,
          timetableName: `${sample.section.class.name} - Section ${sample.section.name} Official Timetable`,
          status: 'PUBLISHED',
          version: 1,
          publishedAt: new Date(),
        },
      });
    }

    // Link unique (dayOfWeek, periodIndex) entries to this timetable
    const seen = new Set<string>();
    for (const entry of entries) {
      const slotKey = `${entry.dayOfWeek}::${entry.periodIndex}`;
      if (seen.has(slotKey)) {
        // Delete duplicate orphan slot so unique index stays clean
        await prisma.timetableEntry.delete({ where: { id: entry.id } });
        continue;
      }
      seen.add(slotKey);
      await prisma.timetableEntry.update({
        where: { id: entry.id },
        data: { timetableId: tt.id },
      });
    }
    console.log(
      `  ✅ Linked ${seen.size} entries to PUBLISHED timetable for ${sample.section.class.name} - ${sample.section.name}`
    );
  }

  // Ensure Vikram Verma is set as Class Advisor of Class 10 - Section A if no advisor is set yet
  const vikram = await prisma.teacherProfile.findFirst({
    where: { user: { email: 'teacher.math@edvonest.com' } },
  });
  if (vikram) {
    const class10SecA = await prisma.section.findFirst({
      where: {
        name: 'A',
        class: { name: 'Class 10' },
        classTeacherId: null,
      },
    });
    if (class10SecA) {
      await prisma.section.update({
        where: { id: class10SecA.id },
        data: { classTeacherId: vikram.id },
      });
      console.log('  ✅ Assigned Vikram Verma as Class Advisor for Class 10 - Section A');
    }
  }

  console.log('✅ Timetable backfill complete!');
}

if (require.main === module) {
  backfillTimetables()
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
