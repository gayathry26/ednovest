'use client';

import React from 'react';
import Link from 'next/link';
import {
  DollarSign,
  Receipt,
  CreditCard,
  TrendingUp,
  Download,
  PlusCircle,
  FileCheck2,
  CalendarCheck,
  Building,
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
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
  const todayCollection = 48500;
  const netOperatingSurplus = totalCollected - totalExpenses;

  return (
    <div className="space-y-6">
      {/* 4 Financial KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Today's Counter Inflow"
          value={formatCurrency(todayCollection)}
          subtitle="14 Transactions recorded"
          icon={<DollarSign className="w-5 h-5" />}
          variant="green"
        />
        <StatCard
          title="Total Fee Collections (YTD)"
          value={formatCurrency(totalCollected)}
          subtitle="84% of expected collection"
          icon={<Receipt className="w-5 h-5" />}
          variant="blue"
        />
        <StatCard
          title="Outstanding Fee Dues"
          value={formatCurrency(totalPending)}
          subtitle="28 student accounts overdue"
          icon={<Clock className="w-5 h-5" />}
          variant="amber"
        />
        <StatCard
          title="Campus Operational Expenses"
          value={formatCurrency(totalExpenses)}
          subtitle={`Surplus: ${formatCurrency(netOperatingSurplus)}`}
          icon={<CreditCard className="w-5 h-5" />}
          variant="teal"
        />
      </div>

      {/* Accountant Fast Operations Bar */}
      <div className="bg-white border border-[#E5E5E5] rounded-2xl p-4 sm:p-5 shadow-2xs">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-[#171717]">
            Finance &amp; Counter Operations
          </h3>
          <span className="text-xs text-[#737373]">Accounting Fast Bar</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Link href="/dashboard/fees">
            <Button variant="primary" size="md" className="w-full text-sm font-semibold" leftIcon={<DollarSign className="w-4 h-4" />}>
              Collect Student Fee
            </Button>
          </Link>
          <Link href="/dashboard/finance">
            <Button variant="outline" size="md" className="w-full text-sm font-semibold" leftIcon={<Receipt className="w-4 h-4" />}>
              Record Expense Voucher
            </Button>
          </Link>
          <Link href="/dashboard/fees">
            <Button variant="outline" size="md" className="w-full text-sm font-semibold" leftIcon={<PlusCircle className="w-4 h-4" />}>
              Create Fee Invoice
            </Button>
          </Link>
          <Link href="/dashboard/reports">
            <Button variant="outline" size="md" className="w-full text-sm font-semibold" leftIcon={<Download className="w-4 h-4" />}>
              Financial Statement
            </Button>
          </Link>
        </div>
      </div>

      {/* Payment Modes & Collection Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Payment Mode Distribution */}
        <div className="lg:col-span-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>Payment Mode Breakdown</span>
              </CardTitle>
              <Badge variant="blue" size="sm">This Month</Badge>
            </CardHeader>
            <div className="space-y-3 text-sm">
              {[
                { mode: 'UPI & QR Terminal', amount: 285000, share: 51, color: 'bg-[#F2545B]' },
                { mode: 'Net Banking / NEFT / IMPS', amount: 142000, share: 25, color: 'bg-teal-600' },
                { mode: 'Credit / Debit Cards', amount: 80000, share: 14, color: 'bg-sky-600' },
                { mode: 'Cash Counter Deposits', amount: 53000, share: 10, color: 'bg-amber-500' },
              ].map((item, idx) => (
                <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-lg space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{item.mode}</span>
                    <span className="font-semibold text-slate-900 dark:text-white tabular-nums">{formatCurrency(item.amount)} ({item.share}%)</span>
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                    <div className={`${item.color} h-full rounded-full`} style={{ width: `${item.share}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Overdue Accounts & Collection Reminders */}
        <div className="lg:col-span-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <span>High-Value Pending Fee Dues</span>
              </CardTitle>
              <Link href="/dashboard/fees">
                <Button variant="ghost" size="sm">Send Reminders</Button>
              </Link>
            </CardHeader>
            <div className="space-y-3 text-sm">
              {[
                { student: 'Vivaan Saxena', class: 'Class 10-A', amount: 24500, days: '25 Days Overdue' },
                { student: 'Tanvi Joshi', class: 'Class 12-Science', amount: 28000, days: '18 Days Overdue' },
                { student: 'Kabir Malhotra', class: 'Class 8-B', amount: 16500, days: '12 Days Overdue' },
                { student: 'Ananya Sharma', class: 'Class 9-A', amount: 18500, days: '8 Days Overdue' },
              ].map((item, idx) => (
                <div key={idx} className="p-3.5 bg-amber-50/40 border border-amber-100 rounded-xl flex items-center justify-between">
                  <div>
                    <p className="font-bold text-[#171717] text-sm">{item.student}</p>
                    <p className="text-xs text-[#737373] mt-0.5">{item.class} • <span className="text-amber-800 font-semibold">{item.days}</span></p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-[#171717] text-base">{formatCurrency(item.amount)}</p>
                    <Link href="/dashboard/fees">
                      <Button variant="outline" size="sm">Collect</Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* Recent Invoices Ledger */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>Recent Invoices &amp; Receipts Ledger</span>
          </CardTitle>
          <Link href="/dashboard/fees">
            <Button variant="ghost" size="sm">Complete Ledger</Button>
          </Link>
        </CardHeader>
        <div className="divide-y divide-[#E5E5E5]">
          {recentInvoices.length === 0 ? (
            <p className="text-sm text-[#737373] py-6 text-center">No fee invoices recorded yet.</p>
          ) : (
            recentInvoices.map((inv) => (
              <div key={inv.id} className="py-3.5 flex items-center justify-between text-sm">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-[#171717] text-sm">
                      {inv.student.user.firstName} {inv.student.user.lastName}
                    </p>
                    <span className="text-xs text-[#737373]">#{inv.invoiceNumber}</span>
                  </div>
                  <p className="text-xs text-[#737373] mt-0.5">
                    Created: {formatDate(inv.createdAt)} • Due: {formatDate(inv.dueDate)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-[#171717] text-base">{formatCurrency(inv.totalAmount)}</p>
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full inline-block mt-0.5 ${inv.status === 'PAID'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                      }`}
                  >
                    {inv.status}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
};

