'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import {
  Clock,
  Coffee,
  CalendarDays,
  User,
  MapPin,
  ArrowRight,
  Radio,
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

interface SubjectStyle {
  bg: string;
  accent: string;
  title: string;
  meta: string;
}

const SUBJECT_PALETTE: Record<string, SubjectStyle> = {
  lavender: {
    bg: 'bg-[#F3EEFE]',
    accent: 'border-l-[#7C3AED]',
    title: 'text-[#2E1065]',
    meta: 'text-[#5B21B6]/75',
  },
  cyan: {
    bg: 'bg-[#E6F7FA]',
    accent: 'border-l-[#0891B2]',
    title: 'text-[#164E63]',
    meta: 'text-[#0E7490]/80',
  },
  mint: {
    bg: 'bg-[#E7F8EE]',
    accent: 'border-l-[#16A34A]',
    title: 'text-[#14532D]',
    meta: 'text-[#15803D]/80',
  },
  yellow: {
    bg: 'bg-[#FEF9DC]',
    accent: 'border-l-[#CA8A04]',
    title: 'text-[#713F12]',
    meta: 'text-[#854D0E]/80',
  },
  peach: {
    bg: 'bg-[#FFF1EB]',
    accent: 'border-l-[#EA580C]',
    title: 'text-[#7C2D12]',
    meta: 'text-[#9A3412]/80',
  },
  pink: {
    bg: 'bg-[#FFF0F3]',
    accent: 'border-l-[#E11D48]',
    title: 'text-[#881337]',
    meta: 'text-[#9F1239]/80',
  },
};

function getSubjectStyle(subjectName: string): SubjectStyle {
  const n = (subjectName || '').toLowerCase();
  if (n.includes('math') || n.includes('algebra') || n.includes('geom')) return SUBJECT_PALETTE.lavender;
  if (n.includes('eng') || n.includes('phonics') || n.includes('lit')) return SUBJECT_PALETTE.cyan;
  if (n.includes('sci') || n.includes('phys') || n.includes('chem') || n.includes('bio') || n.includes('evs'))
    return SUBJECT_PALETTE.mint;
  if (n.includes('soc') || n.includes('hist') || n.includes('geo') || n.includes('civ'))
    return SUBJECT_PALETTE.yellow;
  if (n.includes('tam') || n.includes('hin') || n.includes('lang') || n.includes('sans'))
    return SUBJECT_PALETTE.peach;
  if (n.includes('comp') || n.includes('art') || n.includes('music')) return SUBJECT_PALETTE.pink;

  const keys = Object.keys(SUBJECT_PALETTE);
  let hash = 0;
  for (let i = 0; i < n.length; i++) hash = (hash * 31 + n.charCodeAt(i)) % keys.length;
  return SUBJECT_PALETTE[keys[Math.abs(hash) % keys.length]];
}

function parseMinutes(t: string): number {
  if (!t) return 0;
  const [h, m] = t.split(':').map((n) => parseInt(n, 10));
  if (isNaN(h)) return 0;
  return h * 60 + (isNaN(m) ? 0 : m);
}

function formatTimeShort(t: string): string {
  if (!t) return '';
  const mins = parseMinutes(t);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')}`;
}

function formatTime12(t: string): string {
  if (!t) return '';
  const mins = parseMinutes(t);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function formatCountdown(diffMins: number): string {
  if (diffMins <= 0) return 'Starting now';
  if (diffMins < 60) return `Starts in ${diffMins} min`;
  const h = Math.floor(diffMins / 60);
  const m = diffMins % 60;
  return m > 0 ? `Starts in ${h}h ${m}m` : `Starts in ${h}h`;
}

export const TimetableGrid: React.FC<TimetableGridProps> = ({
  actionHref = '/dashboard/timetable',
  className = '',
}) => {
  const [viewMode, setViewMode] = useState<'day' | 'week'>('week');
  const [density, setDensity] = useState<'compact' | 'detailed'>('compact');
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<any>(null);

  // Admin selector states
  const [yearId, setYearId] = useState('');
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [teacherMode, setTeacherMode] = useState<'teaching' | 'advisor' | ''>('');

  // Auto-switch to Day view on narrow mobile screens (<640px)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      setViewMode('day');
    }
  }, []);

  // Live clock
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

        if (data.selectedAcademicYearId && !opts?.yearId) setYearId(data.selectedAcademicYearId);
        if (data.selectedClassId && !opts?.sectionId) setClassId(data.selectedClassId);
        if (data.selectedSectionId && !opts?.sectionId) setSectionId(data.selectedSectionId);
        if (data.teacherViewMode && !opts?.mode) setTeacherMode(data.teacherViewMode);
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

  const todayDayName = DAY_INDEX_TO_NAME[now.getDay()] || 'MONDAY';
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const formattedNow = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const timetable = payload?.timetable || null;
  const entries: any[] = timetable?.entries || [];

  // Show Mon–Fri; include Saturday ONLY if Saturday actually has scheduled periods
  const workingDays: string[] = useMemo(() => {
    const base: string[] = timetable?.workingDays || [
      'MONDAY',
      'TUESDAY',
      'WEDNESDAY',
      'THURSDAY',
      'FRIDAY',
    ];
    const hasSaturdayPeriods = entries.some((e) => e.dayOfWeek === 'SATURDAY');
    return base.filter((d) => d !== 'SATURDAY' || hasSaturdayPeriods);
  }, [timetable?.workingDays, entries]);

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

  const activeDayName = workingDays.includes(todayDayName)
    ? todayDayName
    : workingDays[0] || 'MONDAY';

  const weekDateMap = useMemo(() => {
    const map: Record<string, number> = {};
    const currentDayIdx = now.getDay();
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
      if (upcomingToday) {
        return {
          ...upcomingToday,
          isToday: true,
          diffMins: parseMinutes(upcomingToday.startTime) - nowMinutes,
        };
      }
    }
    if (todayEntries.length > 0) {
      return { ...todayEntries[0], isToday: false, diffMins: 0 };
    }
    return null;
  }, [todayEntries, activeDayName, todayDayName, nowMinutes]);

  // Show "Now" indicator ONLY during school hours on a working day
  const schoolWindow = useMemo(() => {
    const firstStart = displayPeriods[0] ? parseMinutes(displayPeriods[0].start) : 8 * 60 + 30;
    const lastEnd = displayPeriods[displayPeriods.length - 1]
      ? parseMinutes(displayPeriods[displayPeriods.length - 1].end)
      : 14 * 60;
    const inHours =
      workingDays.includes(todayDayName) && nowMinutes >= firstStart && nowMinutes <= lastEnd;
    const pct = Math.max(
      4,
      Math.min(94, Math.round(((nowMinutes - firstStart) / Math.max(60, lastEnd - firstStart)) * 100))
    );
    return { inHours, pct };
  }, [displayPeriods, workingDays, todayDayName, nowMinutes]);

  const classesList: any[] = payload?.classes || [];
  const selectedClassObj = classesList.find((c) => c.id === classId) || classesList[0] || null;

  const handleAdminYearChange = (newYearId: string) => {
    setYearId(newYearId);
    fetchPublished({ yearId: newYearId, sectionId });
  };

  const handleAdminClassChange = (newClassId: string) => {
    setClassId(newClassId);
    const cls = classesList.find((c) => c.id === newClassId);
    const firstSec = cls?.sections?.[0]?.id || '';
    setSectionId(firstSec);
    if (firstSec) fetchPublished({ yearId, sectionId: firstSec });
  };

  const handleAdminSectionChange = (newSectionId: string) => {
    setSectionId(newSectionId);
    fetchPublished({ yearId, sectionId: newSectionId });
  };

  const handleTeacherModeSwitch = (mode: 'teaching' | 'advisor') => {
    setTeacherMode(mode);
    fetchPublished({ yearId, mode });
  };

  const dayTimelineItems = useMemo(() => {
    const items: Array<
      | { kind: 'PERIOD'; entry: any }
      | { kind: 'BREAK'; label: string; startTime: string; endTime: string }
    > = [];
    todayEntries.forEach((entry) => {
      items.push({ kind: 'PERIOD', entry });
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

  const featuredBanner = ongoingEntry
    ? {
        mode: 'live' as const,
        entry: ongoingEntry,
        statusText: `In progress · ${Math.max(1, parseMinutes(ongoingEntry.endTime) - nowMinutes)} min left`,
        isToday: true,
      }
    : nextUpcomingEntry
    ? {
        mode: 'next' as const,
        entry: nextUpcomingEntry,
        statusText: nextUpcomingEntry.isToday
          ? formatCountdown(nextUpcomingEntry.diffMins)
          : `Next · ${DAY_SHORT[activeDayName]} ${formatTime12(nextUpcomingEntry.startTime)}`,
        isToday: nextUpcomingEntry.isToday,
      }
    : null;

  const subtitleText = [payload?.contextLabel, payload?.academicYearName]
    .filter(Boolean)
    .join(' | ');

  return (
    <Card className={`p-6 flex flex-col gap-3.5 h-full max-h-[500px] ${className}`}>
      {/* HEADER ROW 1: Title + Subtitle | Right: Density + Day/Week Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-[18px] font-semibold text-[#14142B] leading-tight tracking-tight">
            Timetable
          </h3>
          <p className="text-[12px] text-[#6B7280] font-medium truncate mt-0.5">
            {subtitleText || 'Official Finalized Schedule'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Teacher / Class Advisor mode switch */}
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

          {/* Compact / Detailed Toggle (hidden on narrow mobile) */}
          {viewMode === 'week' && (
            <div className="hidden sm:inline-flex items-center p-0.5 rounded-full bg-[#F5F6FA] border border-[#ECEEF4] text-[11px]">
              <button
                type="button"
                onClick={() => setDensity('compact')}
                className={`px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer ${
                  density === 'compact'
                    ? 'bg-white text-[#14142B] shadow-2xs'
                    : 'text-[#6B7280] hover:text-[#14142B]'
                }`}
              >
                Compact
              </button>
              <button
                type="button"
                onClick={() => setDensity('detailed')}
                className={`px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer ${
                  density === 'detailed'
                    ? 'bg-white text-[#14142B] shadow-2xs'
                    : 'text-[#6B7280] hover:text-[#14142B]'
                }`}
              >
                Detailed
              </button>
            </div>
          )}

          {/* Day / Week Segmented Toggle */}
          <div className="inline-flex items-center p-0.5 rounded-full bg-[#F5F6FA] border border-[#ECEEF4]">
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className={`px-3 py-1 rounded-full text-[12px] font-semibold transition-all cursor-pointer ${
                viewMode === 'day'
                  ? 'bg-[#14142B] text-white shadow-2xs'
                  : 'text-[#6B7280] hover:text-[#14142B]'
              }`}
            >
              Day
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`px-3 py-1 rounded-full text-[12px] font-semibold transition-all cursor-pointer ${
                viewMode === 'week'
                  ? 'bg-[#14142B] text-white shadow-2xs'
                  : 'text-[#6B7280] hover:text-[#14142B]'
              }`}
            >
              Week
            </button>
          </div>
        </div>
      </div>

      {/* HEADER ROW 2 (Admin/Principal ONLY): Compact Pill Filters + Published Chip */}
      {payload?.canSelectSection && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Academic Year"
            value={yearId}
            onChange={(e) => handleAdminYearChange(e.target.value)}
            className="h-9 px-3 rounded-full bg-[#F5F6FA] border border-[rgba(20,20,43,0.06)] text-[13px] font-medium text-[#14142B] focus:outline-none focus:ring-2 focus:ring-[#F2545B]/30 cursor-pointer"
          >
            {(payload.academicYears || []).map((y: any) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Class"
            value={classId}
            onChange={(e) => handleAdminClassChange(e.target.value)}
            className="h-9 px-3 rounded-full bg-[#F5F6FA] border border-[rgba(20,20,43,0.06)] text-[13px] font-medium text-[#14142B] focus:outline-none focus:ring-2 focus:ring-[#F2545B]/30 cursor-pointer"
          >
            {classesList.map((c: any) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Section"
            value={sectionId}
            onChange={(e) => handleAdminSectionChange(e.target.value)}
            className="h-9 px-3 rounded-full bg-[#F5F6FA] border border-[rgba(20,20,43,0.06)] text-[13px] font-medium text-[#14142B] focus:outline-none focus:ring-2 focus:ring-[#F2545B]/30 cursor-pointer"
          >
            {(selectedClassObj?.sections || []).map((s: any) => (
              <option key={s.id} value={s.id}>
                Section {s.name} {s.hasPublished ? '●' : ''}
              </option>
            ))}
          </select>

          {timetable && (
            <div className="ml-auto">
              <Badge variant="success" size="xs">
                Published v{timetable.version}
              </Badge>
            </div>
          )}
        </div>
      )}

      {/* HIGHLIGHTED NEXT CLASS / LIVE NOW BANNER STRIP */}
      {!loading && featuredBanner && (
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-[#FFF4F5] border border-[#F2545B]/15">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span className="w-7 h-7 rounded-xl bg-[#F2545B] text-white flex items-center justify-center shrink-0">
              {featuredBanner.mode === 'live' ? (
                <Radio className="w-3.5 h-3.5 animate-pulse" />
              ) : (
                <Clock className="w-3.5 h-3.5" />
              )}
            </span>
            <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
              <span className="font-bold text-[#14142B] truncate max-w-[200px]">
                {featuredBanner.entry.subjectName}
              </span>
              <span className="text-[#6B7280] truncate">
                {payload?.roleScope === 'TEACHER'
                  ? `${featuredBanner.entry.className} – Sec ${featuredBanner.entry.sectionName}`
                  : featuredBanner.entry.teacherName}
                {featuredBanner.entry.roomNumber ? ` · ${featuredBanner.entry.roomNumber}` : ''}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white text-[#F2545B] text-[11px] font-semibold border border-[#F2545B]/15 tabular-nums">
                {featuredBanner.statusText}
              </span>
            </div>
          </div>

          {featuredBanner.isToday && (
            <Link
              href={actionHref}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#14142B] hover:bg-[#232346] text-white text-[11px] font-semibold transition-colors shrink-0"
            >
              <span>Go to class</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          )}
        </div>
      )}

      {/* BODY (Internal Scroll Container so Card Height Stays Balanced) */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto pr-0.5">
        {loading ? (
          <div className="space-y-2 py-2">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-12 rounded-xl bg-[#F5F6FA] animate-pulse" />
            ))}
          </div>
        ) : !timetable || entries.length === 0 ? (
          <div className="h-full min-h-[210px] rounded-2xl bg-[#FAFBFD] border border-dashed border-[#E2E5EE] flex flex-col items-center justify-center text-center p-6 space-y-2">
            <div className="w-10 h-10 rounded-2xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center">
              <CalendarDays className="w-5 h-5" />
            </div>
            <p className="text-[14px] font-semibold text-[#14142B]">No Published Timetable</p>
            <p className="text-[12px] text-[#6B7280] max-w-sm">
              {payload?.message ||
                'An official timetable has not been published for this class and section yet.'}
            </p>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {viewMode === 'day' ? (
              /* DAY VIEW — Vertical Timeline (Default on Mobile) */
              <motion.div
                key={`day-${activeDayName}-${timetable.id}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.15 }}
                className="space-y-2"
              >
                <div className="flex items-center justify-between text-[12px] text-[#6B7280] pb-1.5 border-b border-[#F0F2F7]">
                  <span className="font-semibold text-[#14142B]">
                    {DAY_SHORT[activeDayName]} {weekDateMap[activeDayName]} —{' '}
                    {activeDayName === todayDayName ? "Today's Periods" : `${activeDayName} Schedule`}
                  </span>
                  <span className="text-[11px] font-medium text-[#8E93A6] tabular-nums">
                    {formattedNow}
                  </span>
                </div>

                {dayTimelineItems.length === 0 ? (
                  <p className="text-[12px] text-[#6B7280] py-8 text-center">
                    No classes scheduled for {activeDayName.toLowerCase()}.
                  </p>
                ) : (
                  dayTimelineItems.map((item, i) => {
                    if (item.kind === 'BREAK') {
                      return (
                        <div
                          key={`d-brk-${i}`}
                          className="h-6 px-3 rounded-full bg-[#FAF8EE] text-[#8C7A3E] text-[11px] font-medium flex items-center justify-center gap-1.5"
                        >
                          <Coffee className="w-3 h-3 shrink-0" />
                          <span>
                            {item.label} | {formatTimeShort(item.startTime)} –{' '}
                            {formatTimeShort(item.endTime)}
                          </span>
                        </div>
                      );
                    }

                    const e = item.entry;
                    const isNow = ongoingEntry?.id === e.id;
                    const style = getSubjectStyle(e.subjectName);
                    return (
                      <div
                        key={e.id}
                        className={`px-3.5 py-2.5 rounded-xl border-l-[3px] flex items-center justify-between gap-3 ${style.bg} ${style.accent} ${
                          isNow ? 'ring-1 ring-[#F2545B]' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-semibold text-[#6B7280] tabular-nums">
                              P{e.periodIndex} · {formatTimeShort(e.startTime)}–{formatTimeShort(e.endTime)}
                            </span>
                            {isNow && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#F2545B] text-white text-[10px] font-bold">
                                Live
                              </span>
                            )}
                          </div>
                          <p className={`text-[13px] font-semibold truncate mt-0.5 ${style.title}`}>
                            {e.subjectName}
                          </p>
                          <p className={`text-[11px] truncate flex items-center gap-2 mt-0.5 ${style.meta}`}>
                            <span className="inline-flex items-center gap-1 truncate">
                              <User className="w-3 h-3 shrink-0" />
                              {payload?.roleScope === 'TEACHER'
                                ? `${e.className} – Sec ${e.sectionName}`
                                : e.teacherName}
                            </span>
                            {e.roomNumber && (
                              <span className="inline-flex items-center gap-1 truncate">
                                <MapPin className="w-3 h-3 shrink-0" />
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
              /* WEEK VIEW — Compact Grid with Sticky Time Axis & Subject Pastels */
              <motion.div
                key={`week-${timetable.id}-${density}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.15 }}
                className="min-w-[580px]"
              >
                {/* Day Column Headers */}
                <div
                  className="grid items-center gap-1.5 mb-2 sticky top-0 bg-white z-20 pb-1"
                  style={{
                    gridTemplateColumns: `66px repeat(${workingDays.length}, minmax(0, 1fr))`,
                  }}
                >
                  <div className="text-[11px] font-medium text-[#94A3B8] text-right pr-2 sticky left-0 bg-white">
                    Time
                  </div>
                  {workingDays.map((day) => {
                    const isToday = day === todayDayName;
                    return (
                      <div
                        key={day}
                        className={`py-1.5 px-2 text-center rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                          isToday
                            ? 'bg-[#FFF4F5] ring-1 ring-[#F2545B]/30 text-[#14142B]'
                            : 'bg-[#F5F6FA] text-[#6B7280]'
                        }`}
                      >
                        <span className="text-[12px] font-semibold">
                          {DAY_SHORT[day] || day.slice(0, 3)} {weekDateMap[day] || ''}
                        </span>
                        {isToday && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[#F2545B] shrink-0"
                            title="Today"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Schedule Grid with Optional School-Hours "Now" Line */}
                <div className="relative space-y-1.5">
                  {schoolWindow.inHours && (
                    <div
                      className="absolute left-[66px] right-0 z-10 pointer-events-none flex items-center"
                      style={{ top: `${schoolWindow.pct}%` }}
                    >
                      <span className="w-2 h-2 rounded-full bg-[#F2545B] -ml-1 ring-2 ring-white shrink-0" />
                      <div className="flex-1 h-[1.5px] bg-[#F2545B]/55" />
                    </div>
                  )}

                  {displayPeriods.map((pDef) => {
                    const pIdx = pDef.index;
                    const brk = breaks.find((b) => b.afterPeriod === pIdx);
                    const rowEntries = workingDays.map((day) =>
                      entries.find((e) => e.dayOfWeek === day && e.periodIndex === pIdx)
                    );
                    const isRowEmpty = rowEntries.every((e) => !e);

                    return (
                      <React.Fragment key={`row-p-${pIdx}`}>
                        <div
                          className="grid gap-1.5 items-stretch"
                          style={{
                            gridTemplateColumns: `66px repeat(${workingDays.length}, minmax(0, 1fr))`,
                          }}
                        >
                          {/* Sticky Period & Time Range Axis */}
                          <div className="pr-2 text-right flex flex-col justify-center sticky left-0 bg-white z-10">
                            <span className="text-[11px] font-bold text-[#14142B] leading-tight tabular-nums">
                              {pDef.label.replace(/^Period\s+/i, 'P')}
                            </span>
                            {!isRowEmpty && (
                              <span className="text-[10px] text-[#94A3B8] leading-tight tabular-nums mt-0.5">
                                {formatTimeShort(pDef.start)}–{formatTimeShort(pDef.end)}
                              </span>
                            )}
                          </div>

                          {/* Day Cells */}
                          {workingDays.map((day, dIdx) => {
                            const entry = rowEntries[dIdx];
                            const isToday = day === todayDayName;
                            const isLive = entry && ongoingEntry?.id === entry.id;

                            if (!entry) {
                              return (
                                <div
                                  key={`${day}-${pIdx}`}
                                  className={`group rounded-xl border border-dashed transition-colors flex items-center justify-center ${
                                    isRowEmpty
                                      ? 'h-7'
                                      : density === 'compact'
                                      ? 'h-[54px]'
                                      : 'h-[66px]'
                                  } ${
                                    isToday
                                      ? 'border-[#F2545B]/20 bg-[#FFFBFB]'
                                      : 'border-[#ECEEF4] bg-[#FCFCFE]'
                                  }`}
                                >
                                  <span className="text-[11px] text-[#94A3B8] opacity-0 group-hover:opacity-100 transition-opacity select-none">
                                    Free
                                  </span>
                                </div>
                              );
                            }

                            const style = getSubjectStyle(entry.subjectName);
                            const metaLine = [
                              payload?.roleScope === 'TEACHER'
                                ? `${entry.className} ${entry.sectionName}`
                                : entry.teacherName,
                              entry.roomNumber,
                            ]
                              .filter(Boolean)
                              .join(' · ');

                            return (
                              <div
                                key={`${day}-${pIdx}`}
                                title={`${entry.subjectName} — ${metaLine}`}
                                className={`rounded-xl border-l-[3px] px-2.5 py-1.5 flex flex-col justify-center transition-all duration-150 ${
                                  density === 'compact' ? 'h-[54px]' : 'h-[66px]'
                                } ${style.bg} ${style.accent} ${
                                  isLive
                                    ? 'ring-2 ring-[#F2545B] shadow-xs'
                                    : isToday
                                    ? 'ring-1 ring-[#F2545B]/25'
                                    : 'hover:brightness-[0.98]'
                                }`}
                              >
                                <p
                                  className={`text-[13px] font-semibold truncate leading-tight ${style.title}`}
                                >
                                  {entry.subjectName}
                                </p>
                                <p className={`text-[11px] truncate leading-tight mt-0.5 ${style.meta}`}>
                                  {metaLine || 'Faculty'}
                                </p>
                                {density === 'detailed' && entry.subjectCode && (
                                  <p className="text-[10px] opacity-65 truncate mt-0.5">
                                    {entry.subjectCode}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {/* Slim 24px Centered Break Pill */}
                        {brk && (
                          <div className="h-6 px-3 rounded-full bg-[#FAF8EE] text-[#8C7A3E] text-[11px] font-medium flex items-center justify-center gap-1.5">
                            <Coffee className="w-3 h-3 shrink-0 opacity-75" />
                            <span>
                              {brk.label} | {formatTimeShort(brk.startTime)} –{' '}
                              {formatTimeShort(brk.endTime)}
                            </span>
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>
    </Card>
  );
};
