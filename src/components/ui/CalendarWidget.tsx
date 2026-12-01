'use client';

import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock } from 'lucide-react';
import { Card } from './Card';
import { Badge } from './Badge';

export interface CalendarWidgetEvent {
  id: string;
  title: string;
  date: string; // ISO date string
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

  const eventMap = useMemo(() => {
    const map: Record<string, CalendarWidgetEvent[]> = {};
    events.forEach((ev) => {
      const dStr = new Date(ev.date).toISOString().split('T')[0];
      if (!map[dStr]) map[dStr] = [];
      map[dStr].push(ev);
    });
    return map;
  }, [events]);

  // Compact week-strip Calendar matching Row 3 of the Reference Dashboard
  if (compact) {
    const today = new Date();
    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - today.getDay());
    const weekDays = Array.from({ length: 7 }).map((_, idx) => {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + idx);
      return {
        date: d,
        letter: d.toLocaleDateString('en-US', { weekday: 'narrow' }),
        num: d.getDate(),
        isToday: d.toDateString() === today.toDateString(),
        isSelected: d.toDateString() === selectedDate.toDateString(),
        hasDot: idx === 3 || idx === 5 || Boolean(eventMap[d.toISOString().split('T')[0]]),
      };
    });

    const compactEvents =
      events.length > 0
        ? events.slice(0, 2)
        : [
            { id: 'c1', title: 'Morning assembly', time: '8:30 am - 8:50 am', duration: '20 mins', date: today.toISOString() },
            { id: 'c2', title: 'Campus club activity', time: '2:00 pm - 2:50 pm', duration: '50 mins', date: today.toISOString() },
          ];

    return (
      <Card className={`p-5 flex flex-col justify-between gap-4 ${className}`}>
        <div>
          <h3 className="text-[15px] font-bold text-[#14142B] mb-3.5">Calendar</h3>

          <div className="grid grid-cols-7 gap-1 text-center">
            {weekDays.map((day, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setSelectedDate(day.date);
                  onSelectDate?.(day.date);
                }}
                className={`py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                  day.isSelected || day.isToday
                    ? 'bg-[#14142B] text-white shadow-sm'
                    : 'text-[#6B7280] hover:bg-[#F5F6FA]'
                }`}
              >
                <span
                  className={`text-[10px] font-medium ${
                    day.isSelected || day.isToday ? 'text-white/70' : 'text-[#A0A4B0]'
                  }`}
                >
                  {day.letter}
                </span>
                <span className="text-xs font-bold leading-none">{day.num}</span>
                <span
                  className={`w-1 h-1 rounded-full ${
                    day.hasDot
                      ? day.isSelected || day.isToday
                        ? 'bg-[#F2545B]'
                        : 'bg-[#F2545B]'
                      : 'bg-transparent'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 pt-2 border-t border-[#F0F2F7]">
          {compactEvents.map((ev) => (
            <div key={ev.id} className="flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-[#14142B] truncate">{ev.title}</p>
                <p className="text-[11px] text-[#A0A4B0] truncate">
                  {ev.time || ev.venue || 'Scheduled on campus'}
                </p>
              </div>
              <span className="text-[11px] font-medium text-[#6B7280] shrink-0">
                {ev.duration || '30 mins'}
              </span>
            </div>
          ))}
        </div>
      </Card>
    );
  }

  const selectedDateStr = selectedDate.toISOString().split('T')[0];
  const selectedEvents = eventMap[selectedDateStr] || [];

  return (
    <Card className={`p-5 space-y-3.5 ${className}`}>
      <div className="flex items-center justify-between pb-2 border-b border-[#F0F2F7]">
        <h4 className="text-sm font-bold text-[#14142B] tracking-tight flex items-center gap-2">
          <CalendarIcon className="w-4 h-4 text-[#F2545B]" />
          <span>{monthName}</span>
        </h4>

        <div className="flex items-center gap-1">
          <button
            onClick={handlePrevMonth}
            aria-label="Previous Month"
            className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#14142B] hover:bg-[#F5F6FA] transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={handleNextMonth}
            aria-label="Next Month"
            className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#14142B] hover:bg-[#F5F6FA] transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-[#A0A4B0] uppercase tracking-wider">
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
                <span
                  className={`w-1 h-1 rounded-full absolute bottom-1 ${
                    isSelected ? 'bg-[#F2545B]' : 'bg-[#F2545B]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="pt-2.5 border-t border-[#F0F2F7] space-y-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A0A4B0] block">
          Events for {selectedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
        </span>

        {selectedEvents.length === 0 ? (
          <p className="text-xs text-[#A0A4B0] py-1">No scheduled items</p>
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
