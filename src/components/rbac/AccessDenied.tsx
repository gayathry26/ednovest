'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldAlert, ArrowLeft, BookOpen, CalendarDays, GraduationCap } from 'lucide-react';
import { useRbac } from './RbacProvider';

interface AccessDeniedProps {
  title?: string;
  message?: string;
  requiredPermission?: string | string[];
  currentRole?: string;
}

export const AccessDenied: React.FC<AccessDeniedProps> = ({
  title = 'Access Restricted',
  message = 'You do not have the required permissions to view this module or perform this action.',
  requiredPermission,
  currentRole,
}) => {
  const { rbac } = useRbac();
  const displayRole = currentRole || rbac?.roleLabels?.join(', ') || rbac?.primaryRole || 'Authenticated User';
  const reqList = requiredPermission
    ? Array.isArray(requiredPermission)
      ? requiredPermission
      : [requiredPermission]
    : [];

  return (
    <div
      data-testid="rbac-access-denied"
      className="min-h-[60vh] flex items-center justify-center p-4"
    >
      <div className="max-w-lg w-full bg-white rounded-[24px] border border-[#F0F2F7] shadow-[0_14px_40px_rgba(20,20,43,0.06)] p-8 text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center">
          <ShieldAlert className="w-8 h-8" strokeWidth={1.85} />
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#FFF0F1] text-[#F2545B]">
            403 • Access Denied
          </span>
          <h2 className="text-2xl font-bold text-[#14142B] tracking-tight">{title}</h2>
          <p className="text-sm text-[#6B7280] leading-relaxed">{message}</p>
        </div>

        <div className="bg-[#F5F6FA] rounded-2xl p-4 text-left space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#6B7280] font-medium">Active Role</span>
            <span className="font-bold text-[#14142B] px-2.5 py-0.5 rounded-full bg-white border border-[#ECEEF4]">
              {displayRole}
            </span>
          </div>
          {reqList.length > 0 && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#6B7280] font-medium">Required Permission</span>
              <code className="font-mono text-[11px] font-semibold text-[#F2545B] bg-white px-2.5 py-0.5 rounded-full border border-[#FFE0E3]">
                {reqList.join(' / ')}
              </code>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-sm font-semibold shadow-[0_6px_16px_rgba(242,84,91,0.28)] transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to Dashboard
          </Link>

          {rbac?.isTeacherLike && (
            <>
              <Link
                href="/dashboard/my-classes"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#14142B] text-xs font-semibold transition-colors"
              >
                <GraduationCap className="w-4 h-4 text-[#F2545B]" />
                My Classes
              </Link>
              <Link
                href="/dashboard/my-timetable"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#14142B] text-xs font-semibold transition-colors"
              >
                <CalendarDays className="w-4 h-4 text-[#F2545B]" />
                My Timetable
              </Link>
              <Link
                href="/dashboard/my-subjects"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#14142B] text-xs font-semibold transition-colors"
              >
                <BookOpen className="w-4 h-4 text-[#F2545B]" />
                My Subjects
              </Link>
            </>
          )}
        </div>

        <p className="text-[11px] text-[#94A3B8]">
          If you believe you need access to this module, please contact your School Administrator.
        </p>
      </div>
    </div>
  );
};
