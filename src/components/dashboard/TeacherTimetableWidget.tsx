'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  Clock,
  MapPin,
  ArrowRight,
  Radio,
  CheckCircle2,
  Coffee,
  Bell,
  Repeat,
  BookOpen,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

function formatTime12(time24: string): string {
  if (!time24) return '';
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr, 10);
  if (isNaN(h)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr || '00'} ${suffix}`;
}

function formatDayTitle(day: string): string {
  if (!day) return '';
  return day.charAt(0).toUpperCase() + day.slice(1).toLowerCase();
}

export const TeacherTimetableWidget: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch('/api/timetable/teacher', { cache: 'no-store' });
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(json.error || 'Could not load your teaching schedule');
        } else {
          setData(json);
        }
      } catch {
        if (active) setError('Network error loading timetable');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <Card className="p-6 h-full space-y-4">
        <div className="h-6 w-52 bg-[#F0F2F7] rounded-lg animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 bg-[#F5F6FA] rounded-2xl animate-pulse" />
          ))}
        </div>
        <div className="h-36 bg-[#F5F6FA] rounded-2xl animate-pulse" />
      </Card>
    );
  }

  if (error || !data) {
    return (
      <Card className="p-6 h-full flex flex-col justify-between gap-4">
        <div>
          <h3 className="text-[18px] font-semibold text-[#14142B] flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-[#F2545B]" />
            <span>Today&apos;s Teaching Schedule</span>
          </h3>
          <p className="text-xs text-[#6B7280] mt-1">{error || 'Timetable not available yet.'}</p>
        </div>
        <Link href="/dashboard/my-timetable">
          <Button variant="primary" size="sm" rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
            View Full Timetable
          </Button>
        </Link>
      </Card>
    );
  }

  const today = data.today || {};
  const timeline: any[] = today.timeline || [];
  const nextClass = today.nextUpcomingClass?.entry || null;
  const currentPeriod = today.currentPeriod || null;
  const todayClassrooms: string[] = today.todayClassrooms || [];
  const notifications: any[] = data.notifications || [];

  return (
    <Card hoverEffect className="p-6 h-full flex flex-col justify-between gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-[18px] font-semibold text-[#14142B] leading-tight flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center">
                <CalendarDays className="w-4 h-4" />
              </span>
              <span>Today&apos;s Teaching Schedule</span>
            </h3>
            <Badge variant="info" size="xs">
              {formatDayTitle(today.dayOfWeek || 'MONDAY')}
            </Badge>
          </div>
          <p className="text-[12px] text-[#6B7280] mt-1">
            Auto-synced from published Admin timetables · Session {data.academicYearName}
          </p>
        </div>

        <Link href="/dashboard/my-timetable">
          <Button
            variant="primary"
            size="sm"
            rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
          >
            View Full Timetable
          </Button>
        </Link>
      </div>

      {/* 4 Today KPI Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3 rounded-2xl bg-[#FFF0F1] border border-[#F2545B]/20">
          <span className="text-[11px] font-semibold text-[#8F1F26] block">Total Classes Today</span>
          <span className="text-[22px] font-bold text-[#F2545B] tabular-nums leading-tight">
            {today.totalClassesToday ?? 0}
          </span>
        </div>
        <div className="p-3 rounded-2xl bg-[#E7F8EE] border border-[#A7E6BE]">
          <span className="text-[11px] font-semibold text-[#15803D] block">Completed Periods</span>
          <span className="text-[22px] font-bold text-[#14532D] tabular-nums leading-tight">
            {today.completedPeriodsCount ?? 0}
          </span>
        </div>
        <div className="p-3 rounded-2xl bg-[#E6F7FA] border border-[#99E1EC]">
          <span className="text-[11px] font-semibold text-[#0E7490] block">Remaining Periods</span>
          <span className="text-[22px] font-bold text-[#164E63] tabular-nums leading-tight">
            {today.remainingPeriodsCount ?? 0}
          </span>
        </div>
        <div className="p-3 rounded-2xl bg-[#F5F6FA] border border-[#E2E5EE]">
          <span className="text-[11px] font-semibold text-[#6B7280] block">Free Periods</span>
          <span className="text-[22px] font-bold text-[#14142B] tabular-nums leading-tight">
            {today.freePeriodsCount ?? 0}
          </span>
        </div>
      </div>

      {/* Current Period + Highlighted Next Upcoming Class */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Current Period Box */}
        <div className="p-3.5 rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280] flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-[#16A34A]" />
              Current Period
            </span>
            {currentPeriod && (
              <span className="text-[11px] font-semibold text-[#6B7280]">
                {formatTime12(currentPeriod.startTime)} – {formatTime12(currentPeriod.endTime)}
              </span>
            )}
          </div>
          {currentPeriod ? (
            currentPeriod.entry ? (
              <div>
                <p className="text-[14px] font-bold text-[#14142B] flex items-center gap-1.5 flex-wrap">
                  <span>{currentPeriod.entry.subjectName}</span>
                  {currentPeriod.entry.isSubstituteDuty && (
                    <Badge variant="amber" size="xs">Substitute Duty</Badge>
                  )}
                </p>
                <p className="text-[12px] text-[#4B5563] mt-0.5">
                  {currentPeriod.entry.className} – Section {currentPeriod.entry.sectionName} ·{' '}
                  <span className="font-semibold text-[#14142B]">{currentPeriod.entry.roomNumber}</span>
                </p>
              </div>
            ) : (
              <p className="text-[13px] font-semibold text-[#16A34A] flex items-center gap-1.5">
                <Coffee className="w-4 h-4" />
                <span>{currentPeriod.periodLabel} · Free Period</span>
              </p>
            )
          ) : (
            <p className="text-[12px] text-[#8E93A6]">No class currently in session right now.</p>
          )}
        </div>

        {/* Highlighted Next Upcoming Class */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#FFF0F1] to-white border-2 border-[#F2545B]/50 shadow-[0_6px_20px_rgba(242,84,91,0.10)] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#F2545B] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Next Upcoming Class
            </span>
            {nextClass && (
              <Badge variant="danger" size="xs">
                Period {nextClass.periodIndex}
              </Badge>
            )}
          </div>
          {nextClass ? (
            <div>
              <p className="text-[14px] font-bold text-[#14142B] flex items-center gap-1.5 flex-wrap">
                <span>{nextClass.subjectName}</span>
                {nextClass.isSubstituteDuty && (
                  <Badge variant="amber" size="xs">Substitute Duty</Badge>
                )}
              </p>
              <p className="text-[12px] text-[#4B5563] mt-0.5">
                {nextClass.className} – Section {nextClass.sectionName} ·{' '}
                {formatTime12(nextClass.startTime)} – {formatTime12(nextClass.endTime)}
              </p>
              <p className="text-[11.5px] font-semibold text-[#F2545B] mt-1 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                <span>{nextClass.roomNumber}</span>
              </p>
            </div>
          ) : (
            <p className="text-[12px] text-[#6B7280] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
              <span>No more upcoming classes remaining today.</span>
            </p>
          )}
        </div>
      </div>

      {/* Today's Period-by-Period Schedule List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-bold text-[#14142B] flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-[#F2545B]" />
            <span>Today&apos;s Period Schedule ({timeline.length} Periods)</span>
          </span>
          {todayClassrooms.length > 0 && (
            <span className="text-[11px] text-[#6B7280] flex items-center gap-1 truncate max-w-[60%]">
              <MapPin className="w-3 h-3 text-[#F2545B] shrink-0" />
              <span className="truncate">Rooms: {todayClassrooms.join(', ')}</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[220px] overflow-y-auto pr-1">
          {timeline.map((slot) => {
            const entry = slot.entry;
            const isNext = nextClass && entry && entry.id === nextClass.id;
            const isCurrent = slot.state === 'CURRENT';
            return (
              <div
                key={slot.periodIndex}
                className={`p-3 rounded-xl border text-xs transition-all ${
                  isNext
                    ? 'bg-[#FFF0F1] border-[#F2545B] ring-1 ring-[#F2545B]/30'
                    : isCurrent
                    ? 'bg-[#E7F8EE] border-[#16A34A]/50'
                    : entry?.isSubstituteDuty
                    ? 'bg-[#FFFBEB] border-[#F59E0B]/50'
                    : entry
                    ? 'bg-white border-[#ECEEF4]'
                    : 'bg-[#FAFBFD] border-dashed border-[#E2E5EE]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#14142B]">{slot.periodLabel}</span>
                  <span className="text-[10.5px] font-semibold text-[#6B7280]">
                    {formatTime12(slot.startTime)} – {formatTime12(slot.endTime)}
                  </span>
                </div>
                {entry ? (
                  <div className="mt-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-[#14142B] truncate">{entry.subjectName}</span>
                      {entry.isSubstituteDuty ? (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] shrink-0">
                          <Repeat className="w-2.5 h-2.5" /> Sub Duty
                        </span>
                      ) : isNext ? (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#F2545B] text-white shrink-0">
                          Next
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-[#4B5563]">
                      {entry.className} – Section {entry.sectionName} · {entry.roomNumber}
                    </p>
                    {entry.isSubstituteDuty && entry.originalTeacherName && (
                      <p className="text-[10.5px] text-[#92400E]">
                        Covering for {entry.originalTeacherName}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#9CA3AF] mt-1">Free Period</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Timetable Notifications Strip */}
      {notifications.length > 0 && (
        <div className="pt-3 border-t border-[#F0F2F7] space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280] flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5 text-[#F2545B]" />
            <span>Recent Timetable Updates</span>
          </span>
          <div className="space-y-1.5">
            {notifications.slice(0, 2).map((n) => (
              <div
                key={n.id}
                className="px-3 py-2 rounded-xl bg-[#FFF8F8] border border-[#F2545B]/20 text-[11.5px] flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <span className="font-bold text-[#14142B] block truncate">{n.title}</span>
                  <span className="text-[#4B5563] line-clamp-1">{n.message}</span>
                </div>
                <Badge variant={n.type === 'SUBSTITUTE_ALERT' ? 'amber' : 'info'} size="xs">
                  {n.type === 'SUBSTITUTE_ALERT' ? 'Sub' : 'Sync'}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
};
