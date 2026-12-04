import React from 'react';
import Link from 'next/link';
import { ShieldAlert, ArrowLeft, Wallet } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function UnauthorizedPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const isAccountant = user.role === 'ACCOUNTANT';
  const isParent = user.role === 'PARENT';

  return (
    <div className="min-h-[65vh] flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white border border-[#ECEEF4] rounded-3xl p-8 shadow-sm text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center mx-auto">
          <ShieldAlert className="w-8 h-8" strokeWidth={1.75} />
        </div>

        <div className="space-y-2">
          <span className="inline-block px-3 py-1 rounded-full bg-[#FFF0F1] text-[#F2545B] text-[11px] font-bold uppercase tracking-wider">
            Access Denied · 403
          </span>
          <h1 className="text-2xl font-bold text-[#14142B] tracking-tight">
            Module Restricted for Your Role
          </h1>
          <p className="text-sm text-[#6B7280] leading-relaxed">
            Your current role (
            <strong className="text-[#14142B]">{user.role.replace(/_/g, ' ')}</strong>) is not
            authorized to open this module.
            {isAccountant
              ? ' Accountants have dedicated access to Student Accounts, Finance & Fees, Fees 2.0, Payment History, Receipts, and Fee Reports.'
              : isParent
                ? ' Parents and Guardians can access their linked children’s records exclusively through the dedicated Parent Portal.'
                : ' Please return to your authorized workspace or contact your School Administrator.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href={isParent ? '/dashboard/parent' : '/dashboard'}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F5F6FA] hover:bg-[#ECEEF4] text-[#14142B] text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isParent ? 'Back to Parent Portal' : 'Back to Dashboard'}</span>
          </Link>

          {isAccountant && (
            <Link
              href="/dashboard/student-accounts"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold shadow-[0_6px_16px_rgba(242,84,91,0.28)] transition-colors"
            >
              <Wallet className="w-4 h-4" />
              <span>Open Student Accounts</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
