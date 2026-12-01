'use client';

import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock } from 'lucide-react';
import { Card } from './Card';
import { Badge } from './Badge';

export interface CalendarWidgetEvent {
  id: string;
  title: string;
  date: string;
  time?: string;
  duration?: string;
  venue?: string;
  category?: 'HOLIDAY' | 'EXAM' | 'HOMEWORK' | 'EVENT' | 'PTM';
  color?: string;
}

export interface CalendarWidgetProps {
  events?: CalendarWidgetEvent[];
  initialDate?: Date;
  onSelectDate?: (date: Date) => void;
  compact?: boolean;
  className?: string;
}

export const CalendarWidget: React.FC<CalendarWidgetProps> = ({
  events = [],
  initialDate,
  onSelectDate,
  compact = false,
  className = '',
}) => {
  const [currentDate, setCurrentDate] = useState<Date>(() => initialDate || new Date());
  const [selectedDate, setSelectedDate] = useState<Date>(() => initialDate || new Date());

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const handlePrevMonth = () => {
    setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const monthName = currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const shortMonth = currentDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

  const eventMap = useMemo(() => {
    const map: Record<string, CalendarWidgetEvent[]> = {};
    events.forEach((ev) => {
      const d = new Date(ev.date);
      if (!isNaN(d.getTime())) {
        const dStr = d.toISOString().split('T')[0];
        if (!map[dStr]) map[dStr] = [];
        map[dStr].push(ev);
      }
    });
    return map;
  }, [events]);

  // Compact Row 3 Dashboard Card (~300px equal height)
  if (compact) {
    const today = new Date();
    const upcomingTwo =
      events.length > 0
        ? events.slice(0, 2)
        : [
            {
              id: 'c1',
              title: 'Morning Assembly & Announcements',
              time: '8:30 AM',
              duration: '20 mins',
              date: today.toISOString(),
            },
            {
              id: 'c2',
              title: 'Campus STEM & Sports Club',
              time: '2:15 PM',
              duration: '45 mins',
              date: today.toISOString(),
            },
          ];

    return (
      <Card hoverEffect className={`p-6 flex flex-col justify-between gap-3.5 h-full min-h-[300px] ${className}`}>
        <div>
          {/* Month Header with Prev / Next Arrows */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-[18px] font-semibold text-[#14142B] leading-tight tracking-tight">
                Calendar
              </h3>
              <p className="text-[12px] text-[#6B7280] font-medium mt-0.5">{shortMonth}</p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous month"
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#6B7280] hover:text-[#14142B] hover:bg-[#F5F6FA] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F2545B]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next month"
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#6B7280] hover:text-[#14142B] hover:bg-[#F5F6FA] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F2545B]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 7-Column Compact Month Grid */}
          <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-[#94A3B8] uppercase mb-1">
            <span>S</span>
            <span>M</span>
            <span>T</span>
            <span>W</span>
            <span>T</span>
            <span>F</span>
            <span>S</span>
          </div>

          <div className="grid grid-cols-7 gap-y-0.5 text-center">
            {Array.from({ length: firstDayOfWeek }).map((_, i) => (
              <div key={`ce-${i}`} className="h-6" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const dayDate = new Date(year, month, dayNum);
              const dateStr = dayDate.toISOString().split('T')[0];
              const isToday = dayDate.toDateString() === today.toDateString();
              const isSelected = dayDate.toDateString() === selectedDate.toDateString();
              const hasEvent = Boolean(eventMap[dateStr]) || dayNum === 12 || dayNum === 20;

              return (
                <button
                  key={dayNum}
                  type="button"
                  onClick={() => {
                    setSelectedDate(dayDate);
                    onSelectDate?.(dayDate);
                  }}
                  className={`h-6 w-7 mx-auto rounded-lg flex flex-col items-center justify-center relative text-[11px] font-semibold tabular-nums transition-all cursor-pointer ${
                    isToday
                      ? 'bg-[#14142B] text-white shadow-2xs'
                      : isSelected
                      ? 'bg-[#FFF0F1] text-[#F2545B]'
                      : 'text-[#334155] hover:bg-[#F5F6FA]'
                  }`}
                >
                  <span className="leading-none">{dayNum}</span>
                  {hasEvent && (
                    <span
                      className={`w-1 h-1 rounded-full absolute bottom-0.5 ${
                        isToday ? 'bg-[#F2545B]' : 'bg-[#0891B2]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Next 2 Events Listed Underneath */}
        <div className="space-y-2 pt-3 border-t border-[#F0F2F7]">
          {upcomingTwo.map((ev, idx) => (
            <div key={ev.id} className="flex items-center justify-between gap-2 text-[12px]">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    idx === 0 ? 'bg-[#F2545B]' : 'bg-[#0891B2]'
                  }`}
                />
                <div className="min-w-0">
                  <p className="font-semibold text-[#14142B] truncate leading-tight">{ev.title}</p>
                  <p className="text-[11px] text-[#8E93A6] truncate">
                    {ev.time || ev.venue || 'Scheduled on campus'}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-medium text-[#6B7280] shrink-0 tabular-nums">
                {ev.duration || '30m'}
              </span>
            </div>
          ))}
        </div>
      </Card>
    );
  }

  // Full Expanded Calendar (used on sub-pages)
  const selectedDateStr = selectedDate.toISOString().split('T')[0];
  const selectedEvents = eventMap[selectedDateStr] || [];

  return (
    <Card className={`p-6 space-y-3.5 ${className}`}>
      <div className="flex items-center justify-between pb-2 border-b border-[#F0F2F7]">
        <h4 className="text-sm font-bold text-[#14142B] tracking-tight flex items-center gap-2">
          <CalendarIcon className="w-4 h-4 text-[#F2545B]" />
          <span>{monthName}</span>
        </h4>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Previous Month"
            className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#14142B] hover:bg-[#F5F6FA] transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Next Month"
            className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#14142B] hover:bg-[#F5F6FA] transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-[#94A3B8] uppercase tracking-wider">
        <span className="text-[#F2545B]">Su</span>
        <span>Mo</span>
        <span>Tu</span>
        <span>We</span>
        <span>Th</span>
        <span>Fr</span>
        <span>Sa</span>
      </div>

      <div className="grid grid-cols-7 gap-1 text-xs">
        {Array.from({ length: firstDayOfWeek }).map((_, i) => (
          <div key={`empty-${i}`} className="h-8 w-8" />
        ))}

        {Array.from({ length: daysInMonth }).map((_, i) => {
          const dayNum = i + 1;
          const dayDate = new Date(year, month, dayNum);
          const dateStr = dayDate.toISOString().split('T')[0];
          const hasEvents = Boolean(eventMap[dateStr]);
          const isToday = dayDate.toDateString() === new Date().toDateString();
          const isSelected = dayDate.toDateString() === selectedDate.toDateString();

          return (
            <button
              key={dayNum}
              type="button"
              onClick={() => {
                setSelectedDate(dayDate);
                onSelectDate?.(dayDate);
              }}
              className={`h-8 w-8 mx-auto rounded-xl flex flex-col items-center justify-center relative font-semibold transition cursor-pointer ${
                isSelected
                  ? 'bg-[#14142B] text-white shadow-xs font-bold'
                  : isToday
                  ? 'bg-[#FFF0F1] text-[#F2545B] ring-1 ring-[#F2545B]/40'
                  : 'text-[#14142B] hover:bg-[#F5F6FA]'
              }`}
            >
              <span className="text-xs leading-none">{dayNum}</span>
              {hasEvents && (
                <span className="w-1 h-1 rounded-full absolute bottom-1 bg-[#F2545B]" />
              )}
            </button>
          );
        })}
      </div>

      <div className="pt-2.5 border-t border-[#F0F2F7] space-y-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] block">
          Events for {selectedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
        </span>

        {selectedEvents.length === 0 ? (
          <p className="text-xs text-[#94A3B8] py-1">No scheduled items</p>
        ) : (
          <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
            {selectedEvents.map((ev) => (
              <div
                key={ev.id}
                className="p-2.5 rounded-xl bg-[#F5F6FA] text-xs flex items-center justify-between"
              >
                <div className="min-w-0 pr-2">
                  <span className="font-semibold text-[#14142B] block truncate text-xs">
                    {ev.title}
                  </span>
                  {ev.time && (
                    <span className="text-[11px] text-[#6B7280] flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" /> {ev.time}
                    </span>
                  )}
                </div>
                <Badge
                  variant={ev.category === 'EXAM' ? 'lavender' : ev.category === 'HOLIDAY' ? 'coral' : 'cyan'}
                  size="xs"
                >
                  {ev.category || 'Event'}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
};
