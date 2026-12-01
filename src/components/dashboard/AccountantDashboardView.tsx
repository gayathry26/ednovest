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
}

export const AccountantDashboardView: React.FC<AccountantDashboardProps> = ({
  totalCollected,
  totalPending,
  totalExpenses,
  recentInvoices,
}) => {
  const netOperatingSurplus = totalCollected - totalExpenses;

  return (
    <div className="space-y-6">
      {/* Row 1: 3 Clean Financial KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard
          compact
          title="Total Collections (YTD)"
          value={formatCurrency(totalCollected)}
          subtitle="84% of term target collected"
          trend={{ value: '+12%', isPositive: true }}
          sparkline={[22, 30, 35, 41, 48, 56]}
          icon={<Receipt className="w-6 h-6" strokeWidth={1.75} />}
          variant="cyan"
        />
        <StatCard
          compact
          title="Outstanding Dues"
          value={formatCurrency(totalPending)}
          subtitle="Open student fee accounts"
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
          <Link href="/dashboard/fees-v2">
            <Button variant="primary" size="sm" leftIcon={<DollarSign className="w-3.5 h-3.5" />}>
              Collect Fee (Fees 2.0)
            </Button>
          </Link>
          <Link href="/dashboard/finance">
            <Button variant="secondary" size="sm" leftIcon={<Receipt className="w-3.5 h-3.5" />}>
              Expense Voucher
            </Button>
          </Link>
          <Link href="/dashboard/fees">
            <Button variant="secondary" size="sm" leftIcon={<PlusCircle className="w-3.5 h-3.5" />}>
              Fee Invoices
            </Button>
          </Link>
          <Link href="/dashboard/reports">
            <Button variant="outline" size="sm" leftIcon={<Download className="w-3.5 h-3.5" />}>
              Statements
            </Button>
          </Link>
        </div>
      </Card>

      {/* Row 2: Payment Modes & High-Value Dues */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <Card hoverEffect className="lg:col-span-6 p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[18px] font-semibold text-[#14142B]">Payment Mode Breakdown</h3>
              <p className="text-[12px] text-[#6B7280] mt-0.5">Distribution across collection channels</p>
            </div>
            <Badge variant="info" size="xs">This Month</Badge>
          </div>
          <div className="space-y-3">
            {[
              { mode: 'UPI & QR Terminal', amount: 285000, share: 51, color: 'bg-[#F2545B]' },
              { mode: 'Net Banking / NEFT / IMPS', amount: 142000, share: 25, color: 'bg-[#4DC9D6]' },
              { mode: 'Credit / Debit Cards', amount: 80000, share: 14, color: 'bg-[#7C3AED]' },
              { mode: 'Cash Counter Deposits', amount: 53000, share: 10, color: 'bg-[#F59E0B]' },
            ].map((item) => (
              <div key={item.mode} className="p-3 rounded-2xl bg-[#F8F9FC] space-y-1.5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-[#14142B]">{item.mode}</span>
                  <span className="font-bold text-[#14142B] tabular-nums">
                    {formatCurrency(item.amount)} ({item.share}%)
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#ECEEF4] overflow-hidden">
                  <div className={`${item.color} h-full rounded-full`} style={{ width: `${item.share}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card hoverEffect className="lg:col-span-6 p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[18px] font-semibold text-[#14142B] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#F59E0B]" />
                <span>High-Value Pending Dues</span>
              </h3>
              <p className="text-[12px] text-[#6B7280] mt-0.5">Priority overdue follow-ups</p>
            </div>
            <Link
              href="/dashboard/fees"
              className="px-3 py-1 rounded-full bg-[#F5F6FA] hover:bg-[#FFF0F1] text-[12px] font-semibold text-[#6B7280] hover:text-[#F2545B]"
            >
              Send reminders
            </Link>
          </div>

          <div className="divide-y divide-[#F0F2F7]">
            {[
              { student: 'Vivaan Saxena', class: 'Class 10-A', amount: 24500, days: '25 Days Overdue' },
              { student: 'Tanvi Joshi', class: 'Class 12-Science', amount: 28000, days: '18 Days Overdue' },
              { student: 'Kabir Malhotra', class: 'Class 8-B', amount: 16500, days: '12 Days Overdue' },
              { student: 'Ananya Sharma', class: 'Class 9-A', amount: 18500, days: '8 Days Overdue' },
            ].map((item) => (
              <div key={item.student} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-[#14142B] truncate">{item.student}</p>
                  <p className="text-[11px] text-[#6B7280] mt-0.5">
                    {item.class} · <span className="text-[#F2545B] font-semibold">{item.days}</span>
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-bold text-[#14142B] text-[14px] tabular-nums">
                    {formatCurrency(item.amount)}
                  </span>
                  <Link href="/dashboard/fees-v2">
                    <Button variant="outline" size="sm">Collect</Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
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
