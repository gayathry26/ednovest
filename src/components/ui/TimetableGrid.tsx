'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Card } from './Card';

export interface TimetableBlock {
  id: string;
  dayIndex: number; // 0 = Sun ... 6 = Sat
  subject: string;
  timeRange: string;
  startHour: number; // e.g. 9
  durationHours: number; // e.g. 1.5
  room?: string;
  teacher?: string;
  pastel?: 'cyan' | 'yellow' | 'lavender' | 'mint' | 'peach' | 'pink';
  isLive?: boolean;
}

export interface TimetableGridProps {
  monthLabel?: string;
  blocks?: TimetableBlock[];
  actionHref?: string;
  className?: string;
}

const DEFAULT_BLOCKS: TimetableBlock[] = [
  // Monday (1)
  { id: 'm1', dayIndex: 1, subject: 'Social Science', timeRange: '9:00 am - 10:30 am', startHour: 9, durationHours: 1.5, room: 'Room 104' },
  { id: 'm2', dayIndex: 1, subject: 'History', timeRange: '11:00 am - 12:30 pm', startHour: 11, durationHours: 1.5, room: 'Room 104' },
  { id: 'm3', dayIndex: 1, subject: 'English', timeRange: '1:00 pm - 1:45 pm', startHour: 13, durationHours: 0.75, room: 'Room 102' },
  // Tuesday (2)
  { id: 't1', dayIndex: 2, subject: 'English', timeRange: '9:00 am - 10:30 am', startHour: 9, durationHours: 1.5, room: 'Room 102' },
  { id: 't2', dayIndex: 2, subject: 'Science', timeRange: '10:30 am - 12:30 pm', startHour: 10.6, durationHours: 1.8, room: 'Lab 2' },
  { id: 't3', dayIndex: 2, subject: 'History', timeRange: '1:00 pm - 1:45 pm', startHour: 13, durationHours: 0.75, room: 'Room 104' },
  // Wednesday (3) - Featured Today
  { id: 'w1', dayIndex: 3, subject: 'Mathematics', timeRange: '9:00 am - 10:30 am', startHour: 9, durationHours: 1.5, room: 'Room 101', pastel: 'cyan', isLive: true },
  { id: 'w2', dayIndex: 3, subject: 'Science', timeRange: '10:30 am - 12:30 pm', startHour: 10.6, durationHours: 1.9, room: 'Physics Lab', pastel: 'yellow' },
  { id: 'w3', dayIndex: 3, subject: 'Computer Sc.', timeRange: '12:45 pm - 1:45 pm', startHour: 12.75, durationHours: 0.9, room: 'Lab 1', pastel: 'lavender' },
  // Thursday (4)
  { id: 'th1', dayIndex: 4, subject: 'Social Science', timeRange: '9:00 am - 10:30 am', startHour: 9, durationHours: 1.5, room: 'Room 104' },
  { id: 'th2', dayIndex: 4, subject: 'English Lit.', timeRange: '11:00 am - 12:30 pm', startHour: 11, durationHours: 1.5, room: 'Room 102' },
  { id: 'th3', dayIndex: 4, subject: 'Mathematics', timeRange: '1:00 pm - 1:45 pm', startHour: 13, durationHours: 0.75, room: 'Room 101' },
  // Friday (5)
  { id: 'f1', dayIndex: 5, subject: 'English', timeRange: '9:00 am - 10:30 am', startHour: 9, durationHours: 1.5, room: 'Room 102' },
  { id: 'f2', dayIndex: 5, subject: 'Science', timeRange: '10:45 am - 12:30 pm', startHour: 10.75, durationHours: 1.75, room: 'Chem Lab' },
  { id: 'f3', dayIndex: 5, subject: 'Mathematics', timeRange: '1:00 pm - 1:45 pm', startHour: 13, durationHours: 0.75, room: 'Room 101' },
];

const PASTEL_MAP = {
  cyan: 'bg-[#8EDDE6] text-[#14142B]',
  yellow: 'bg-[#F3F28A] text-[#14142B]',
  lavender: 'bg-[#C9B8F5] text-[#14142B]',
  mint: 'bg-[#BFEBD0] text-[#14142B]',
  peach: 'bg-[#FFD9C7] text-[#14142B]',
  pink: 'bg-[#FFD6DC] text-[#14142B]',
};

const HOURS = ['9 am', '10 am', '11 am', '12 pm', '1 pm'];

export const TimetableGrid: React.FC<TimetableGridProps> = ({
  monthLabel,
  blocks = DEFAULT_BLOCKS,
  actionHref = '/dashboard/timetable',
  className = '',
}) => {
  const [viewMode, setViewMode] = useState<'day' | 'week'>('week');

  const today = new Date();
  const displayMonth =
    monthLabel ||
    today.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  // Build week days centered around current week (Sun..Sat), highlighting today (or Wed if weekend)
  const dayOfWeek = today.getDay();
  const activeDayIndex = dayOfWeek === 0 || dayOfWeek === 6 ? 3 : dayOfWeek;
  const startOfWeek = new Date(today);
  startOfWeek.setDate(today.getDate() - dayOfWeek);

  const weekDays = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(startOfWeek);
    d.setDate(startOfWeek.getDate() + i);
    return {
      index: i,
      shortName: d.toLocaleDateString('en-US', { weekday: 'short' }),
      dateNum: d.getDate(),
      isHoliday: i === 0 || i === 6,
      isToday: i === activeDayIndex,
    };
  });

  // Normalize blocks so activeDayIndex gets pastel colors even on Mon/Tue/Thu/Fri
  const pastelCycle: Array<'cyan' | 'yellow' | 'lavender' | 'mint' | 'peach'> = [
    'cyan',
    'yellow',
    'lavender',
    'mint',
    'peach',
  ];

  const getBlocksForDay = (dayIdx: number) =>
    blocks.filter((b) => b.dayIndex === dayIdx);

  const todayBlocks = getBlocksForDay(activeDayIndex);

  return (
    <Card className={`p-5 sm:p-6 flex flex-col justify-between ${className}`}>
      {/* Header: Month + Day/Week Toggle */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <h3 className="text-[16px] font-bold text-[#14142B] tracking-tight">
          {displayMonth}
        </h3>

        <div className="inline-flex items-center p-1 rounded-full bg-[#F5F6FA] border border-[#ECEEF4]">
          <button
            type="button"
            onClick={() => setViewMode('day')}
            className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              viewMode === 'day'
                ? 'bg-[#14142B] text-white shadow-xs'
                : 'text-[#6B7280] hover:text-[#14142B]'
            }`}
          >
            Day
          </button>
          <button
            type="button"
            onClick={() => setViewMode('week')}
            className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              viewMode === 'week'
                ? 'bg-[#14142B] text-white shadow-xs'
                : 'text-[#6B7280] hover:text-[#14142B]'
            }`}
          >
            Week
          </button>
        </div>
      </div>

      {viewMode === 'day' ? (
        /* Focused Day View */
        <div className="space-y-3 py-2">
          <div className="flex items-center justify-between text-xs text-[#6B7280] pb-2 border-b border-[#F0F2F7]">
            <span className="font-semibold text-[#14142B]">
              {weekDays[activeDayIndex].shortName} {weekDays[activeDayIndex].dateNum} — Today&apos;s Classes
            </span>
            <Link
              href={actionHref}
              className="text-[#F2545B] font-semibold hover:underline"
            >
              Full timetable &rarr;
            </Link>
          </div>
          {todayBlocks.map((block, idx) => {
            const tone = block.pastel || pastelCycle[idx % pastelCycle.length];
            return (
              <div
                key={block.id}
                className={`p-4 rounded-2xl flex items-center justify-between gap-4 ${PASTEL_MAP[tone]}`}
              >
                <div>
                  <p className="text-sm font-bold text-[#14142B]">{block.subject}</p>
                  <p className="text-xs text-[#14142B]/70 mt-0.5">
                    {block.timeRange} {block.room ? `• ${block.room}` : ''}
                  </p>
                </div>
                <Link
                  href={actionHref}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#14142B] text-white text-[11px] font-semibold hover:bg-[#232346] transition-colors shrink-0"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F2545B]" />
                  <span>Go to class</span>
                </Link>
              </div>
            );
          })}
        </div>
      ) : (
        /* Weekly Calendar Grid matching Reference */
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[600px]">
            {/* Day Header Row */}
            <div className="grid grid-cols-[54px_repeat(7,1fr)] items-center gap-1.5 mb-2">
              <div />
              {weekDays.map((day) => (
                <div
                  key={day.index}
                  className={`py-2 px-1 text-center rounded-xl transition-all ${
                    day.isToday
                      ? 'bg-white border-2 border-[#C8E4F3] shadow-[0_4px_12px_rgba(20,20,43,0.06)] -mb-3 pb-3 z-10 relative'
                      : 'bg-[#EFF5FA]/70'
                  }`}
                >
                  <div
                    className={`text-[11px] font-semibold ${
                      day.isToday ? 'text-[#14142B]' : 'text-[#6B7280]'
                    }`}
                  >
                    {day.shortName} {day.dateNum}
                  </div>
                  {day.isToday && (
                    <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#14142B] text-white text-[9.5px] font-semibold leading-none">
                      Today
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Schedule Body Grid with Time Axis + Coral "Now" Line */}
            <div className="relative grid grid-cols-[54px_repeat(7,1fr)] gap-1.5 pt-2">
              {/* Coral Current Time Indicator Line */}
              <div
                className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
                style={{ top: '42px' }}
              >
                <span className="px-1.5 py-0.5 rounded-full bg-[#14142B] text-white text-[9px] font-semibold leading-none shrink-0 shadow-xs">
                  9:30 am
                </span>
                <div className="flex-1 h-[1.5px] bg-[#F2545B]/50 relative">
                  <span className="w-2 h-2 rounded-full bg-[#F2545B] absolute left-[46%] -top-[3px] ring-2 ring-white" />
                </div>
              </div>

              {/* Left Time Axis */}
              <div className="flex flex-col justify-between h-[240px] text-[10.5px] font-medium text-[#A0A4B0] pr-2 text-right select-none">
                {HOURS.map((h) => (
                  <span key={h}>{h}</span>
                ))}
              </div>

              {/* 7 Day Columns */}
              {weekDays.map((day) => {
                const dayBlocks = getBlocksForDay(day.index);

                if (day.isHoliday) {
                  return (
                    <div
                      key={day.index}
                      className="h-[240px] rounded-xl bg-[#FAFBFD] border border-dashed border-[#ECEEF4] flex items-center justify-center"
                    >
                      <span className="text-[11px] font-medium text-[#A0A4B0] -rotate-90 tracking-wide">
                        Holiday
                      </span>
                    </div>
                  );
                }

                return (
                  <div
                    key={day.index}
                    className={`h-[240px] rounded-2xl p-1 flex flex-col gap-1.5 transition-all ${
                      day.isToday
                        ? 'bg-white border-2 border-[#C8E4F3] shadow-[0_6px_18px_rgba(20,20,43,0.06)] z-10'
                        : 'bg-transparent'
                    }`}
                  >
                    {dayBlocks.map((block, bIdx) => {
                      const tone =
                        day.isToday
                          ? block.pastel || pastelCycle[bIdx % pastelCycle.length]
                          : null;

                      return (
                        <div
                          key={block.id}
                          className={`rounded-xl p-2 flex flex-col justify-between transition-all ${
                            tone
                              ? `${PASTEL_MAP[tone]} shadow-2xs`
                              : 'bg-[#F2F3F7] text-[#6B7280]'
                          }`}
                          style={{
                            flex: block.durationHours,
                          }}
                        >
                          <div className="min-w-0">
                            <p
                              className={`text-[11px] font-bold truncate leading-tight ${
                                tone ? 'text-[#14142B]' : 'text-[#6B7280]'
                              }`}
                            >
                              {block.subject}
                            </p>
                            <p
                              className={`text-[9.5px] truncate mt-0.5 ${
                                tone ? 'text-[#14142B]/70' : 'text-[#A0A4B0]'
                              }`}
                            >
                              {block.timeRange}
                            </p>
                          </div>

                          {day.isToday && bIdx === 0 && (
                            <Link
                              href={actionHref}
                              className="mt-1.5 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-full bg-[#14142B] hover:bg-[#232346] text-white text-[9.5px] font-semibold transition-colors w-fit"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-[#F2545B]" />
                              <span>Go to class</span>
                            </Link>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
};
