'use client';

import React from 'react';
import Link from 'next/link';
import {
  DollarSign,
  Receipt,
  CreditCard,
  Download,
  PlusCircle,
  Clock,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency, formatDate } from '@/lib/formatters';

export interface AccountantDashboardProps {
  totalCollected: number;
  totalPending: number;
  totalExpenses: number;
  recentInvoices: any[];
  overdueInvoices?: any[];
  paymentModeBreakdown?: Array<{ mode: string; amount: number; count: number; share: number }>;
}

const MODE_COLORS = ['bg-[#F2545B]', 'bg-[#4DC9D6]', 'bg-[#7C3AED]', 'bg-[#F59E0B]', 'bg-[#16A34A]'];

export const AccountantDashboardView: React.FC<AccountantDashboardProps> = ({
  totalCollected,
  totalPending,
  totalExpenses,
  recentInvoices,
  overdueInvoices = [],
  paymentModeBreakdown = [],
}) => {
  const netOperatingSurplus = totalCollected - totalExpenses;
  const totalExpected = totalCollected + totalPending;
  const collectionPct = totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Row 1: 3 Live Financial KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard
          compact
          title="Total Collections (YTD)"
          value={formatCurrency(totalCollected)}
          subtitle={`${collectionPct}% of billed invoices collected`}
          icon={<Receipt className="w-6 h-6" strokeWidth={1.75} />}
          variant="cyan"
        />
        <StatCard
          compact
          title="Outstanding Dues"
          value={formatCurrency(totalPending)}
          subtitle={`${overdueInvoices.length} open invoice account(s)`}
          icon={<Clock className="w-6 h-6" strokeWidth={1.75} />}
          variant="coral"
        />
        <StatCard
          compact
          title="Campus Expenses"
          value={formatCurrency(totalExpenses)}
          subtitle={`Net surplus: ${formatCurrency(netOperatingSurplus)}`}
          icon={<CreditCard className="w-6 h-6" strokeWidth={1.75} />}
          variant="lavender"
        />
      </div>

      {/* Fast Operations Strip */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[16px] font-semibold text-[#14142B]">Finance &amp; Counter Operations</h3>
          <p className="text-[12px] text-[#6B7280]">Quick links for fee desk, vouchers &amp; Tally exports</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/dashboard/student-accounts">
            <Button variant="primary" size="sm" leftIcon={<Receipt className="w-3.5 h-3.5" />}>
              Student Accounts
            </Button>
          </Link>
          <Link href="/dashboard/fees-v2">
            <Button variant="secondary" size="sm" leftIcon={<DollarSign className="w-3.5 h-3.5" />}>
              Collect Fee (Fees 2.0)
            </Button>
          </Link>
          <Link href="/dashboard/fees">
            <Button variant="secondary" size="sm" leftIcon={<PlusCircle className="w-3.5 h-3.5" />}>
              Finance &amp; Fees
            </Button>
          </Link>
          <Link href="/dashboard/fees?tab=analytics">
            <Button variant="outline" size="sm" leftIcon={<Download className="w-3.5 h-3.5" />}>
              Fee Reports
            </Button>
          </Link>
        </div>
      </Card>

      {/* Row 2: Live DB Payment Modes & Live Open/Overdue Dues */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <Card hoverEffect className="lg:col-span-6 p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[18px] font-semibold text-[#14142B]">Payment Mode Breakdown</h3>
              <p className="text-[12px] text-[#6B7280] mt-0.5">Live receipt totals by payment channel</p>
            </div>
            <Badge variant="info" size="xs">Live DB</Badge>
          </div>
          {paymentModeBreakdown.length === 0 ? (
            <p className="text-xs text-[#8E93A6] py-8 text-center">
              No payment receipts recorded yet.
            </p>
          ) : (
            <div className="space-y-3">
              {paymentModeBreakdown.map((item, idx) => (
                <div key={item.mode} className="p-3 rounded-2xl bg-[#F8F9FC] space-y-1.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-[#14142B]">
                      {item.mode.replace(/_/g, ' ')} ({item.count} receipt{item.count === 1 ? '' : 's'})
                    </span>
                    <span className="font-bold text-[#14142B] tabular-nums">
                      {formatCurrency(item.amount)} ({item.share}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#ECEEF4] overflow-hidden">
                    <div
                      className={`${MODE_COLORS[idx % MODE_COLORS.length]} h-full rounded-full`}
                      style={{ width: `${item.share}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card hoverEffect className="lg:col-span-6 p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[18px] font-semibold text-[#14142B] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#F59E0B]" />
                <span>Pending &amp; Overdue Fee Dues</span>
              </h3>
              <p className="text-[12px] text-[#6B7280] mt-0.5">Live unpaid student invoices</p>
            </div>
            <Link
              href="/dashboard/fees"
              className="px-3 py-1 rounded-full bg-[#F5F6FA] hover:bg-[#FFF0F1] text-[12px] font-semibold text-[#6B7280] hover:text-[#F2545B]"
            >
              View ledger
            </Link>
          </div>

          {overdueInvoices.length === 0 ? (
            <div className="py-8 text-center space-y-1">
              <CheckCircle2 className="w-6 h-6 text-[#16A34A] mx-auto" />
              <p className="text-xs font-semibold text-[#14142B]">All student invoices are paid in full</p>
            </div>
          ) : (
            <div className="divide-y divide-[#F0F2F7]">
              {overdueInvoices.map((inv) => {
                const balance = Math.max(0, (inv.totalAmount || 0) - (inv.paidAmount || 0));
                const enr = inv.student?.enrollments?.[0];
                const classLabel = enr ? `${enr.class?.name}-${enr.section?.name}` : 'Student';
                return (
                  <div key={inv.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/dashboard/student-accounts?studentId=${inv.studentId}`}
                        className="text-[13.5px] font-semibold text-[#14142B] hover:text-[#F2545B] truncate block"
                      >
                        {inv.student?.user?.firstName} {inv.student?.user?.lastName}
                      </Link>
                      <p className="text-[11px] text-[#6B7280] mt-0.5">
                        {classLabel} · Due {formatDate(inv.dueDate, 'dd MMM yyyy')}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-bold text-[#F2545B] text-[14px] tabular-nums">
                        {formatCurrency(balance)}
                      </span>
                      <Link href={`/dashboard/student-accounts?studentId=${inv.studentId}`}>
                        <Button variant="outline" size="sm">Collect</Button>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Invoices Ledger */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-[18px] font-semibold text-[#14142B]">Recent Invoices &amp; Receipts</h3>
            <p className="text-[12px] text-[#6B7280] mt-0.5">Latest recorded billing entries</p>
          </div>
          <Link
            href="/dashboard/fees"
            className="px-3.5 py-1.5 rounded-full bg-[#F5F6FA] hover:bg-[#FFF0F1] text-xs font-semibold text-[#6B7280] hover:text-[#F2545B]"
          >
            Complete Ledger
          </Link>
        </div>
        <div className="divide-y divide-[#F0F2F7]">
          {recentInvoices.length === 0 ? (
            <p className="text-sm text-[#6B7280] py-6 text-center">No fee invoices recorded yet.</p>
          ) : (
            recentInvoices.map((inv) => (
              <div key={inv.id} className="py-3 flex items-center justify-between text-sm gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-[#14142B] truncate">
                      {inv.student?.user?.firstName} {inv.student?.user?.lastName}
                    </p>
                    <span className="text-xs text-[#8E93A6] font-mono">
                      #{inv.invoiceNumber || inv.id.slice(0, 8)}
                    </span>
                  </div>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Created {formatDate(inv.createdAt)} · Due {formatDate(inv.dueDate)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-bold text-[#14142B] tabular-nums">
                    {formatCurrency(inv.totalAmount)}
                  </p>
                  <Badge variant={inv.status === 'PAID' ? 'success' : 'pending'} size="xs">
                    {inv.status}
                  </Badge>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
};
