'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Clock,
  Coffee,
  CalendarDays,
  User,
  MapPin,
  Sparkles,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';
import { Card } from './Card';
import { Badge } from './Badge';

export interface TimetableGridProps {
  monthLabel?: string;
  actionHref?: string;
  className?: string;
}

const DAY_INDEX_TO_NAME: Record<number, string> = {
  0: 'SUNDAY',
  1: 'MONDAY',
  2: 'TUESDAY',
  3: 'WEDNESDAY',
  4: 'THURSDAY',
  5: 'FRIDAY',
  6: 'SATURDAY',
};

const DAY_SHORT: Record<string, string> = {
  MONDAY: 'Mon',
  TUESDAY: 'Tue',
  WEDNESDAY: 'Wed',
  THURSDAY: 'Thu',
  FRIDAY: 'Fri',
  SATURDAY: 'Sat',
};

const PASTEL_STYLES = [
  'bg-[#8EDDE6]/85 text-[#14142B]',
  'bg-[#F3F28A]/90 text-[#14142B]',
  'bg-[#C9B8F5]/85 text-[#14142B]',
  'bg-[#BFEBD0]/90 text-[#14142B]',
  'bg-[#FFD9C7]/90 text-[#14142B]',
  'bg-[#FFD6DC]/90 text-[#14142B]',
];

function parseMinutes(t: string): number {
  if (!t) return 0;
  const [h, m] = t.split(':').map((n) => parseInt(n, 10));
  if (isNaN(h)) return 0;
  return h * 60 + (isNaN(m) ? 0 : m);
}

function formatTime12(t: string): string {
  if (!t) return '';
  const mins = parseMinutes(t);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? 'pm' : 'am';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export const TimetableGrid: React.FC<TimetableGridProps> = ({
  monthLabel,
  className = '',
}) => {
  const [viewMode, setViewMode] = useState<'day' | 'week'>('week');
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<any>(null);

  // Admin selector states
  const [yearId, setYearId] = useState('');
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  // Teacher mode toggle (teaching vs advisor)
  const [teacherMode, setTeacherMode] = useState<'teaching' | 'advisor' | ''>('');

  // Live clock for current day, ongoing period, time indicator & next upcoming class
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);

  const fetchPublished = useCallback(
    async (opts?: { yearId?: string; sectionId?: string; mode?: string }) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (opts?.yearId) params.set('academicYearId', opts.yearId);
        if (opts?.sectionId) params.set('sectionId', opts.sectionId);
        if (opts?.mode) params.set('mode', opts.mode);

        const res = await fetch(`/api/timetable/published?${params.toString()}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        setPayload(data);

        if (data.selectedAcademicYearId && !opts?.yearId) {
          setYearId(data.selectedAcademicYearId);
        }
        if (data.selectedClassId && !opts?.sectionId) {
          setClassId(data.selectedClassId);
        }
        if (data.selectedSectionId && !opts?.sectionId) {
          setSectionId(data.selectedSectionId);
        }
        if (data.teacherViewMode && !opts?.mode) {
          setTeacherMode(data.teacherViewMode);
        }
      } catch (err) {
        console.error('Failed to fetch published timetable:', err);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    fetchPublished();
  }, [fetchPublished]);

  const displayMonth =
    monthLabel || now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const todayDayName = DAY_INDEX_TO_NAME[now.getDay()] || 'MONDAY';
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const formattedNow = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const timetable = payload?.timetable || null;
  const workingDays: string[] = timetable?.workingDays || [
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
  ];
  const configuredPeriods: Array<{ index: number; label: string; start: string; end: string }> =
    timetable?.periods?.length
      ? timetable.periods
      : [
          { index: 1, label: 'Period 1', start: '08:30', end: '09:15' },
          { index: 2, label: 'Period 2', start: '09:15', end: '10:00' },
          { index: 3, label: 'Period 3', start: '10:15', end: '11:00' },
          { index: 4, label: 'Period 4', start: '11:00', end: '11:45' },
          { index: 5, label: 'Period 5', start: '12:15', end: '13:00' },
          { index: 6, label: 'Period 6', start: '13:00', end: '13:45' },
        ];
  const breaks: Array<{ afterPeriod: number; label: string; startTime: string; endTime: string }> =
    timetable?.breaks || [];
  const entries: any[] = timetable?.entries || [];

  // Active day for Day view (today if a working day, otherwise Monday)
  const activeDayName = workingDays.includes(todayDayName) ? todayDayName : workingDays[0] || 'MONDAY';

  // Compute current week dates mapped to MONDAY..SATURDAY
  const weekDateMap = useMemo(() => {
    const map: Record<string, number> = {};
    const currentDayIdx = now.getDay(); // 0 Sun..6 Sat
    const mondayOffset = currentDayIdx === 0 ? -6 : 1 - currentDayIdx;
    const monday = new Date(now);
    monday.setDate(now.getDate() + mondayOffset);
    ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'].forEach((d, idx) => {
      const dt = new Date(monday);
      dt.setDate(monday.getDate() + idx);
      map[d] = dt.getDate();
    });
    return map;
  }, [now]);

  // Compute today's sorted entries, ongoing period & next upcoming class
  const todayEntries = useMemo(
    () =>
      entries
        .filter((e) => e.dayOfWeek === activeDayName)
        .sort((a, b) => a.periodIndex - b.periodIndex),
    [entries, activeDayName]
  );

  const ongoingEntry = useMemo(() => {
    if (activeDayName !== todayDayName) return null;
    return (
      todayEntries.find(
        (e) => nowMinutes >= parseMinutes(e.startTime) && nowMinutes < parseMinutes(e.endTime)
      ) || null
    );
  }, [todayEntries, activeDayName, todayDayName, nowMinutes]);

  const nextUpcomingEntry = useMemo(() => {
    if (activeDayName === todayDayName) {
      const upcomingToday = todayEntries.find((e) => parseMinutes(e.startTime) > nowMinutes);
      if (upcomingToday) return { ...upcomingToday, isToday: true };
    }
    // Fallback: first class of the active/next working day
    if (todayEntries.length > 0) return { ...todayEntries[0], isToday: false };
    return null;
  }, [todayEntries, activeDayName, todayDayName, nowMinutes]);

  // Configured periods merged with any extra period index present in entries
  const displayPeriods = useMemo(() => {
    const map = new Map<number, { index: number; label: string; start: string; end: string }>();
    for (const p of configuredPeriods) map.set(p.index, p);
    for (const e of entries) {
      if (!map.has(e.periodIndex)) {
        map.set(e.periodIndex, {
          index: e.periodIndex,
          label: `Period ${e.periodIndex}`,
          start: e.startTime,
          end: e.endTime,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.index - b.index);
  }, [configuredPeriods, entries]);

  // Dynamic current-time line percentage across the timetable's actual [firstPeriodStart, lastPeriodEnd]
  const timeIndicatorPct = useMemo(() => {
    const firstStart = displayPeriods[0] ? parseMinutes(displayPeriods[0].start) : 8 * 60 + 30;
    const lastEnd = displayPeriods[displayPeriods.length - 1]
      ? parseMinutes(displayPeriods[displayPeriods.length - 1].end)
      : 14 * 60;
    const span = Math.max(60, lastEnd - firstStart);
    const clamped = Math.max(firstStart, Math.min(lastEnd, nowMinutes));
    return Math.round(((clamped - firstStart) / span) * 100);
  }, [nowMinutes, displayPeriods]);

  const classesList: any[] = payload?.classes || [];
  const selectedClassObj =
    classesList.find((c) => c.id === classId) || classesList[0] || null;

  const handleAdminYearChange = (newYearId: string) => {
    setYearId(newYearId);
    fetchPublished({ yearId: newYearId, sectionId });
  };

  const handleAdminClassChange = (newClassId: string) => {
    setClassId(newClassId);
    const cls = classesList.find((c) => c.id === newClassId);
    const firstSec = cls?.sections?.[0]?.id || '';
    setSectionId(firstSec);
    if (firstSec) {
      fetchPublished({ yearId, sectionId: firstSec });
    }
  };

  const handleAdminSectionChange = (newSectionId: string) => {
    setSectionId(newSectionId);
    fetchPublished({ yearId, sectionId: newSectionId });
  };

  const handleTeacherModeSwitch = (mode: 'teaching' | 'advisor') => {
    setTeacherMode(mode);
    fetchPublished({ yearId, mode });
  };

  // Build Day view timeline combining periods + breaks in chronological order
  const dayTimelineItems = useMemo(() => {
    const items: Array<
      | { kind: 'PERIOD'; entry: any; idx: number }
      | { kind: 'BREAK'; label: string; startTime: string; endTime: string }
    > = [];
    todayEntries.forEach((entry, idx) => {
      items.push({ kind: 'PERIOD', entry, idx });
      const brk = breaks.find((b) => b.afterPeriod === entry.periodIndex);
      if (brk) {
        items.push({
          kind: 'BREAK',
          label: brk.label,
          startTime: brk.startTime,
          endTime: brk.endTime,
        });
      }
    });
    return items;
  }, [todayEntries, breaks]);

  return (
    <Card className={`p-5 sm:p-6 flex flex-col justify-between gap-4 ${className}`}>
      {/* TOP ROW: Title + Role-appropriate Controls + Day/Week Toggle */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-[16px] font-bold text-[#14142B] tracking-tight">
                {displayMonth}
              </h3>
              {timetable && (
                <Badge variant="success" size="xs">
                  Published v{timetable.version}
                </Badge>
              )}
            </div>
            <p className="text-xs text-[#6B7280] mt-0.5">
              {payload?.contextLabel || 'Official Finalized Timetable'}
              {payload?.academicYearName ? ` · ${payload.academicYearName}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Teacher / Class Advisor mode toggle when applicable */}
            {payload?.hasAdvisorSection && (
              <div className="inline-flex items-center p-0.5 rounded-full bg-[#F5F6FA] border border-[#ECEEF4] text-[11px]">
                <button
                  type="button"
                  onClick={() => handleTeacherModeSwitch('teaching')}
                  className={`px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer ${
                    teacherMode === 'teaching'
                      ? 'bg-[#F2545B] text-white'
                      : 'text-[#6B7280] hover:text-[#14142B]'
                  }`}
                >
                  My Teaching
                </button>
                <button
                  type="button"
                  onClick={() => handleTeacherModeSwitch('advisor')}
                  className={`px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer ${
                    teacherMode === 'advisor'
                      ? 'bg-[#F2545B] text-white'
                      : 'text-[#6B7280] hover:text-[#14142B]'
                  }`}
                >
                  Advisor Class
                </button>
              </div>
            )}

            {/* Day / Week Toggle */}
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
        </div>

        {/* Admin / Principal Selectors (Academic Year, Class, Section) — View Only */}
        {payload?.canSelectSection && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F0F2F7] text-xs">
            <select
              aria-label="Dashboard Academic Year"
              value={yearId}
              onChange={(e) => handleAdminYearChange(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-[#F5F6FA] border border-[#E2E5EE] text-[#14142B] font-semibold focus:outline-none focus:border-[#F2545B]"
            >
              {(payload.academicYears || []).map((y: any) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Dashboard Class"
              value={classId}
              onChange={(e) => handleAdminClassChange(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-[#F5F6FA] border border-[#E2E5EE] text-[#14142B] font-semibold focus:outline-none focus:border-[#F2545B]"
            >
              {classesList.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Dashboard Section"
              value={sectionId}
              onChange={(e) => handleAdminSectionChange(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-[#F5F6FA] border border-[#E2E5EE] text-[#14142B] font-semibold focus:outline-none focus:border-[#F2545B]"
            >
              {(selectedClassObj?.sections || []).map((s: any) => (
                <option key={s.id} value={s.id}>
                  Section {s.name} {s.hasPublished ? '●' : '(Unpublished)'}
                </option>
              ))}
            </select>

            {/* Live Status Pill: Ongoing OR Next Upcoming Class */}
            <div className="ml-auto flex items-center gap-2">
              {ongoingEntry ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF0F1] text-[#F2545B] text-[11px] font-bold">
                  <span className="w-2 h-2 rounded-full bg-[#F2545B] animate-pulse" />
                  Live: {ongoingEntry.subjectName} ({formatTime12(ongoingEntry.startTime)})
                </span>
              ) : nextUpcomingEntry ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6F8FA] text-[#0E7490] text-[11px] font-semibold">
                  <Clock className="w-3 h-3" />
                  Next: {nextUpcomingEntry.subjectName} · {formatTime12(nextUpcomingEntry.startTime)}
                </span>
              ) : null}
            </div>
          </div>
        )}

        {/* Non-admin live/upcoming banner */}
        {!payload?.canSelectSection && (ongoingEntry || nextUpcomingEntry) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F0F2F7] text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#6B7280] font-medium">
              <Clock className="w-3.5 h-3.5 text-[#F2545B]" />
              Current Time: <strong className="text-[#14142B]">{formattedNow}</strong>
            </span>
            {ongoingEntry ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF0F1] text-[#F2545B] text-[11px] font-bold">
                <span className="w-2 h-2 rounded-full bg-[#F2545B] animate-pulse" />
                Ongoing: {ongoingEntry.subjectName} ({ongoingEntry.roomNumber || 'Campus'})
              </span>
            ) : nextUpcomingEntry ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6F8FA] text-[#0E7490] text-[11px] font-semibold">
                Next Class: {nextUpcomingEntry.subjectName} at{' '}
                {formatTime12(nextUpcomingEntry.startTime)}
              </span>
            ) : null}
          </div>
        )}
      </div>

      {/* BODY */}
      {loading ? (
        <div className="h-[260px] rounded-2xl bg-[#FAFBFD] animate-pulse flex items-center justify-center text-xs text-[#A0A4B0]">
          Loading finalized timetable...
        </div>
      ) : !timetable || entries.length === 0 ? (
        <div className="py-10 px-6 rounded-2xl bg-[#FAFBFD] border border-dashed border-[#E2E5EE] text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center mx-auto">
            <CalendarDays className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-[#14142B]">No Published Timetable Available</p>
          <p className="text-xs text-[#6B7280] max-w-md mx-auto">
            {payload?.message ||
              'An official timetable has not been published for this class and section yet.'}
          </p>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          {viewMode === 'day' ? (
            /* DAY VIEW */
            <motion.div
              key={`day-${activeDayName}-${timetable.id}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs text-[#6B7280] pb-2 border-b border-[#F0F2F7]">
                <span className="font-bold text-[#14142B]">
                  {DAY_SHORT[activeDayName]} {weekDateMap[activeDayName]} —{' '}
                  {activeDayName === todayDayName ? "Today's Schedule" : `${activeDayName} Schedule`}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#14142B] text-white text-[10px] font-semibold">
                  <Clock className="w-3 h-3 text-[#F2545B]" /> {formattedNow}
                </span>
              </div>

              {dayTimelineItems.length === 0 ? (
                <p className="text-xs text-[#6B7280] py-6 text-center">
                  No periods scheduled for {activeDayName}.
                </p>
              ) : (
                dayTimelineItems.map((item, i) => {
                  if (item.kind === 'BREAK') {
                    return (
                      <div
                        key={`d-brk-${i}`}
                        className="px-4 py-2 rounded-xl bg-[#FEF9C3]/60 border border-[#FDE047]/60 flex items-center justify-between text-xs text-[#854D0E]"
                      >
                        <span className="font-semibold flex items-center gap-1.5">
                          <Coffee className="w-3.5 h-3.5" /> {item.label}
                        </span>
                        <span className="font-medium">
                          {formatTime12(item.startTime)} – {formatTime12(item.endTime)}
                        </span>
                      </div>
                    );
                  }

                  const e = item.entry;
                  const isNow = ongoingEntry?.id === e.id;
                  const tone = PASTEL_STYLES[item.idx % PASTEL_STYLES.length];
                  return (
                    <div
                      key={e.id}
                      className={`p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3 transition-all ${tone} ${
                        isNow ? 'ring-2 ring-[#F2545B] shadow-sm' : ''
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-white/70 text-[#14142B]">
                            Period {e.periodIndex}
                          </span>
                          <p className="text-sm font-bold text-[#14142B]">{e.subjectName}</p>
                          {isNow && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F2545B] text-white text-[10px] font-bold">
                              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                              Ongoing
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#14142B]/75 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatTime12(e.startTime)} – {formatTime12(e.endTime)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <User className="w-3 h-3" />
                            {payload?.roleScope === 'TEACHER'
                              ? `${e.className} – Sec ${e.sectionName}`
                              : e.teacherName}
                          </span>
                          {e.roomNumber && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              {e.roomNumber}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </motion.div>
          ) : (
            /* WEEK VIEW */
            <motion.div
              key={`week-${timetable.id}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="overflow-x-auto pb-1"
            >
              <div className="min-w-[620px]">
                {/* Day Headers */}
                <div
                  className="grid items-center gap-1.5 mb-2"
                  style={{
                    gridTemplateColumns: `64px repeat(${workingDays.length}, minmax(0, 1fr))`,
                  }}
                >
                  <div className="text-[10px] font-semibold text-[#A0A4B0] text-right pr-2">
                    Period
                  </div>
                  {workingDays.map((day) => {
                    const isToday = day === activeDayName;
                    return (
                      <div
                        key={day}
                        className={`py-2 px-1.5 text-center rounded-xl transition-all ${
                          isToday
                            ? 'bg-white border-2 border-[#C8E4F3] shadow-[0_4px_12px_rgba(20,20,43,0.06)] relative z-10'
                            : 'bg-[#EFF5FA]/70'
                        }`}
                      >
                        <div
                          className={`text-[11px] font-bold ${
                            isToday ? 'text-[#14142B]' : 'text-[#6B7280]'
                          }`}
                        >
                          {DAY_SHORT[day] || day.slice(0, 3)} {weekDateMap[day] || ''}
                        </div>
                        {day === todayDayName && (
                          <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-[#14142B] text-white text-[9px] font-semibold leading-none">
                            Today
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Live Current Time Indicator */}
                <div className="relative">
                  <div
                    className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
                    style={{ top: `${Math.max(6, Math.min(92, timeIndicatorPct))}%` }}
                  >
                    <span className="px-1.5 py-0.5 rounded-full bg-[#14142B] text-white text-[9px] font-semibold leading-none shrink-0 shadow-xs">
                      {formattedNow}
                    </span>
                    <div className="flex-1 h-[1.5px] bg-[#F2545B]/55 relative">
                      <span className="w-2 h-2 rounded-full bg-[#F2545B] absolute left-[35%] -top-[3px] ring-2 ring-white" />
                    </div>
                  </div>

                  {/* Period Rows + Break Rows */}
                  <div className="space-y-1.5">
                    {displayPeriods.map((pDef) => {
                      const pIdx = pDef.index;
                      const brk = breaks.find((b) => b.afterPeriod === pIdx);
                      const sampleEntry = entries.find((e) => e.periodIndex === pIdx);
                      const rowStart = sampleEntry?.startTime || pDef.start;
                      return (
                        <React.Fragment key={`row-p-${pIdx}`}>
                          <div
                            className="grid gap-1.5 items-stretch"
                            style={{
                              gridTemplateColumns: `64px repeat(${workingDays.length}, minmax(0, 1fr))`,
                            }}
                          >
                            <div className="pr-2 py-2 text-right flex flex-col justify-center">
                              <span className="text-[10.5px] font-bold text-[#14142B] truncate" title={pDef.label}>
                                {pDef.label.replace(/^Period\s+/i, 'P')}
                              </span>
                              {rowStart && (
                                <span className="text-[9px] text-[#A0A4B0] leading-tight">
                                  {formatTime12(rowStart)}
                                </span>
                              )}
                            </div>

                            {workingDays.map((day, dIdx) => {
                              const entry = entries.find(
                                (e) => e.dayOfWeek === day && e.periodIndex === pIdx
                              );
                              const isToday = day === activeDayName;
                              const isLive = entry && ongoingEntry?.id === entry.id;
                              const tone = isToday
                                ? PASTEL_STYLES[(pIdx - 1) % PASTEL_STYLES.length]
                                : 'bg-[#F2F3F7] text-[#14142B]';

                              return (
                                <div
                                  key={`${day}-${pIdx}`}
                                  className={`rounded-xl p-2 min-h-[60px] flex flex-col justify-between transition-all ${
                                    entry
                                      ? `${tone} ${
                                          isLive
                                            ? 'ring-2 ring-[#F2545B] shadow-sm'
                                            : isToday
                                            ? 'shadow-2xs'
                                            : ''
                                        }`
                                      : 'bg-[#FAFBFD] border border-dashed border-[#ECEEF4]'
                                  }`}
                                >
                                  {entry ? (
                                    <>
                                      <div className="min-w-0">
                                        <div className="flex items-center justify-between gap-1">
                                          <p className="text-[11px] font-bold truncate leading-tight">
                                            {entry.subjectName}
                                          </p>
                                          {isLive && (
                                            <span className="w-2 h-2 rounded-full bg-[#F2545B] shrink-0 animate-pulse" />
                                          )}
                                        </div>
                                        <p className="text-[9.5px] opacity-75 truncate mt-0.5">
                                          {payload?.roleScope === 'TEACHER'
                                            ? `${entry.className} · Sec ${entry.sectionName}`
                                            : entry.teacherName}
                                        </p>
                                      </div>
                                      <div className="flex items-center justify-between gap-1 text-[9px] opacity-65 pt-1">
                                        <span className="truncate">{entry.roomNumber || '—'}</span>
                                        <span className="shrink-0">
                                          {formatTime12(entry.startTime)}
                                        </span>
                                      </div>
                                    </>
                                  ) : (
                                    <span className="text-[9.5px] text-[#CBD5E1] my-auto text-center">
                                      —
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* Break / Lunch Strip */}
                          {brk && (
                            <div
                              className="grid gap-1.5 items-center"
                              style={{
                                gridTemplateColumns: `64px repeat(${workingDays.length}, minmax(0, 1fr))`,
                              }}
                            >
                              <div className="text-[9px] font-semibold text-[#A16207] text-right pr-2">
                                {formatTime12(brk.startTime)}
                              </div>
                              <div
                                className="px-3 py-1 rounded-lg bg-[#FEF9C3]/65 text-[#854D0E] text-[10px] font-semibold flex items-center justify-center gap-1.5"
                                style={{ gridColumn: `2 / span ${workingDays.length}` }}
                              >
                                <Coffee className="w-3 h-3" />
                                <span>
                                  {brk.label} ({formatTime12(brk.startTime)} –{' '}
                                  {formatTime12(brk.endTime)})
                                </span>
                              </div>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </Card>
  );
};
