import { prisma } from '@/lib/db';
import { dispatchNotification } from '@/lib/notifications';
import { formatTime12h } from '@/lib/timetable/validation';

export interface PublishedSlotSnapshot {
  dayOfWeek: string;
  periodIndex: number;
  startTime: string;
  endTime: string;
  subjectId: string;
  subjectName: string;
  teacherId: string;
  teacherUserId: string;
  classroomId: string | null;
  roomLabel: string;
}

export async function loadTimetableSnapshot(timetableId: string): Promise<PublishedSlotSnapshot[]> {
  const entries = await prisma.timetableEntry.findMany({
    where: { timetableId },
    include: {
      subject: { select: { name: true } },
      teacher: { select: { id: true, userId: true } },
      classroom: { select: { name: true, roomNumber: true } },
    },
  });

  return entries.map((e) => ({
    dayOfWeek: e.dayOfWeek,
    periodIndex: e.periodIndex,
    startTime: e.startTime,
    endTime: e.endTime,
    subjectId: e.subjectId,
    subjectName: e.subject?.name || 'Subject',
    teacherId: e.teacherId,
    teacherUserId: e.teacher.userId,
    classroomId: e.classroomId || null,
    roomLabel: e.classroom
      ? `${e.classroom.name} (${e.classroom.roomNumber})`
      : e.roomNumber || 'Room TBA',
  }));
}

function formatDayShort(day: string): string {
  return day.charAt(0).toUpperCase() + day.slice(1).toLowerCase();
}

/**
 * Diffs the previously published timetable against the newly published timetable for a section
 * and sends targeted IN_APP notifications to every affected teacher.
 */
export async function notifyTeachersOnTimetablePublish(params: {
  className: string;
  sectionName: string;
  previousSlots: PublishedSlotSnapshot[];
  nextSlots: PublishedSlotSnapshot[];
}) {
  const { className, sectionName, previousSlots, nextSlots } = params;
  const classSectionLabel = `${className} – Section ${sectionName}`;

  const prevMap = new Map<string, PublishedSlotSnapshot>();
  for (const s of previousSlots) {
    prevMap.set(`${s.dayOfWeek}::${s.periodIndex}`, s);
  }
  const nextMap = new Map<string, PublishedSlotSnapshot>();
  for (const s of nextSlots) {
    nextMap.set(`${s.dayOfWeek}::${s.periodIndex}`, s);
  }

  const allKeys = new Set<string>([...prevMap.keys(), ...nextMap.keys()]);

  // Aggregate changes per teacher userId so a multi-period publish sends clean, readable notifications
  const messagesByUser = new Map<string, Array<{ title: string; detail: string }>>();
  const pushMsg = (userId: string, title: string, detail: string) => {
    const arr = messagesByUser.get(userId) || [];
    arr.push({ title, detail });
    messagesByUser.set(userId, arr);
  };

  for (const key of allKeys) {
    const prev = prevMap.get(key);
    const next = nextMap.get(key);

    if (!prev && next) {
      // Newly assigned class
      pushMsg(
        next.teacherUserId,
        `New Class Assigned: ${next.subjectName}`,
        `${classSectionLabel} · ${formatDayShort(next.dayOfWeek)} Period ${next.periodIndex} (${formatTime12h(
          next.startTime
        )} – ${formatTime12h(next.endTime)}) in ${next.roomLabel}`
      );
      continue;
    }

    if (prev && !next) {
      // Cancelled / removed period
      pushMsg(
        prev.teacherUserId,
        `Class Cancelled / Removed: ${prev.subjectName}`,
        `${classSectionLabel} · ${formatDayShort(prev.dayOfWeek)} Period ${prev.periodIndex} was removed from the published timetable.`
      );
      continue;
    }

    if (prev && next) {
      // Teacher changed
      if (prev.teacherId !== next.teacherId) {
        pushMsg(
          prev.teacherUserId,
          `Class Reassigned: ${prev.subjectName}`,
          `${classSectionLabel} · ${formatDayShort(prev.dayOfWeek)} Period ${prev.periodIndex} has been reassigned to another faculty member.`
        );
        pushMsg(
          next.teacherUserId,
          `New Class Assigned: ${next.subjectName}`,
          `${classSectionLabel} · ${formatDayShort(next.dayOfWeek)} Period ${next.periodIndex} (${formatTime12h(
            next.startTime
          )} – ${formatTime12h(next.endTime)}) in ${next.roomLabel}`
        );
        continue;
      }

      // Same teacher — check classroom, subject, or period time changes
      const changes: string[] = [];
      if (prev.roomLabel !== next.roomLabel || prev.classroomId !== next.classroomId) {
        changes.push(`Classroom changed from ${prev.roomLabel} to ${next.roomLabel}`);
      }
      if (prev.subjectId !== next.subjectId) {
        changes.push(`Subject changed from ${prev.subjectName} to ${next.subjectName}`);
      }
      if (prev.startTime !== next.startTime || prev.endTime !== next.endTime) {
        changes.push(
          `Timing updated to ${formatTime12h(next.startTime)} – ${formatTime12h(next.endTime)}`
        );
      }

      if (changes.length > 0) {
        const title =
          changes.length === 1 && changes[0].startsWith('Classroom')
            ? `Classroom Changed: ${next.subjectName}`
            : `Timetable Updated: ${next.subjectName}`;
        pushMsg(
          next.teacherUserId,
          title,
          `${classSectionLabel} · ${formatDayShort(next.dayOfWeek)} Period ${next.periodIndex}: ${changes.join('; ')}.`
        );
      }
    }
  }

  for (const [userId, items] of messagesByUser.entries()) {
    if (items.length === 1) {
      await dispatchNotification({
        userId,
        title: items[0].title,
        message: items[0].detail,
        type: 'TIMETABLE_UPDATE',
        link: '/dashboard/my-timetable',
        channels: ['IN_APP'],
      });
    } else if (items.length > 1) {
      const summary = items
        .slice(0, 3)
        .map((i) => `${i.title} (${i.detail})`)
        .join(' | ');
      const more = items.length > 3 ? ` (+${items.length - 3} more changes)` : '';
      await dispatchNotification({
        userId,
        title: `Timetable Published: ${items.length} updates for ${classSectionLabel}`,
        message: `${summary}${more}`,
        type: 'TIMETABLE_UPDATE',
        link: '/dashboard/my-timetable',
        channels: ['IN_APP'],
      });
    }
  }
}
