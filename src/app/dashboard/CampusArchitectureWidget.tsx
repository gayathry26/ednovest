'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  BrainCircuit,
  ShieldCheck,
  Building2,
  Users2,
  DollarSign,
  Bus,
  HeartPulse,
  Sparkles,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Compass,
  FileCheck2,
} from 'lucide-react';

interface EcosystemNode {
  title: string;
  category: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
  metric: string;
  status: string;
  link: string;
  description: string;
}

const NODES: EcosystemNode[] = [
  {
    title: 'Academic Intelligence',
    category: 'Academics • AI',
    icon: BrainCircuit,
    iconClass: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/40',
    metric: '94.2% Class Average',
    status: 'Active',
    link: '/dashboard/academic-intelligence',
    description: 'Subject-wise performance tracking, weak student alerts, and exam trend analytics.',
  },
  {
    title: 'Adaptive Learning Assistant',
    category: 'Academics • AI',
    icon: Sparkles,
    iconClass: 'bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 border-teal-100 dark:border-teal-900/40',
    metric: '18 Chapters Generated',
    status: 'Ready',
    link: '/dashboard/ai-learning',
    description: 'Personalized practice questions, revision plans, and automated doubt solving.',
  },
  {
    title: 'Smart Campus Safety',
    category: 'Security • Operations',
    icon: ShieldCheck,
    iconClass: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/40',
    metric: '98.4% QR Scanned',
    status: 'Active',
    link: '/dashboard/campus-safety',
    description: 'QR student entry/exit tracking, visitor security approval, and parent pickup alerts.',
  },
  {
    title: 'Live Transport GPS',
    category: 'Fleet • Operations',
    icon: Bus,
    iconClass: 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-900/40',
    metric: '12 / 12 Buses Live',
    status: 'Active',
    link: '/dashboard/transport',
    description: 'Real-time telemetry, geofence deviation detection, and bus stop ETA calculations.',
  },
  {
    title: 'Campus Health Infirmary',
    category: 'Security • Medical',
    icon: HeartPulse,
    iconClass: 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border-rose-100 dark:border-rose-900/40',
    metric: '0 Critical Cases',
    status: 'Ready',
    link: '/dashboard/health',
    description: 'Daily sick bay logs, student immunization tracking, and emergency clinic passes.',
  },
  {
    title: 'Question Bank & Mocks',
    category: 'Academics',
    icon: FileCheck2,
    iconClass: 'bg-violet-50 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400 border-violet-100 dark:border-violet-900/40',
    metric: '420 Questions Indexed',
    status: 'Active',
    link: '/dashboard/question-bank',
    description: 'Curriculum-aligned question paper drafting and automated periodic mocks.',
  },
  {
    title: 'Fee Counter & POS',
    category: 'Admin • Finance',
    icon: DollarSign,
    iconClass: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/40',
    metric: '₹5.60L Realized',
    status: 'Active',
    link: '/dashboard/fees',
    description: 'Counter POS collection supporting Cash, UPI, Cards, and Net Banking.',
  },
  {
    title: 'Multi-Campus Network',
    category: 'Admin • Governance',
    icon: Building2,
    iconClass: 'bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 border-sky-100 dark:border-sky-900/40',
    metric: '2 Branches Linked',
    status: 'Synced',
    link: '/dashboard/multi-campus',
    description: 'Central management dashboard, branch-level academic benchmarks, and tenant isolation.',
  },
];

export const CampusArchitectureWidget: React.FC = () => {
  const [filter, setFilter] = useState<'all' | 'academics' | 'operations' | 'admin'>('all');

  const filteredNodes = NODES.filter((n) => {
    if (filter === 'academics') return n.category.includes('Academics') || n.category.includes('AI');
    if (filter === 'operations') return n.category.includes('Operations') || n.category.includes('Security') || n.category.includes('Fleet') || n.category.includes('Medical');
    if (filter === 'admin') return n.category.includes('Admin') || n.category.includes('Finance') || n.category.includes('Governance');
    return true;
  });

  return (
    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 shadow-soft space-y-4">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white font-heading">
              Smart Operating Ecosystem
            </h3>
            <span className="text-xs bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 font-medium px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              16 Modules Active
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time operational status across academic, safety, finance, and logistics services.
          </p>
        </div>

        {/* Filter Segmented Control */}
        <div className="flex items-center gap-1 self-start sm:self-auto bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg border border-slate-200/80 dark:border-slate-700">
          {(['all', 'academics', 'operations', 'admin'] as const).map((cat) => (
            <button
              key={cat}
              onClick={() => setFilter(cat)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-all cursor-pointer capitalize ${
                filter === cat
                  ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {cat === 'all' ? 'All Hubs' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Grid of Interactive Hub Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {filteredNodes.map((node) => {
          const Icon = node.icon;
          return (
            <Link
              key={node.title}
              href={node.link}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-emerald-300 dark:hover:border-emerald-700/60 transition-all duration-180 group flex flex-col justify-between hover-lift shadow-soft"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center border ${node.iconClass}`}>
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    {node.status}
                  </span>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-500 transition-colors leading-snug font-heading">
                    {node.title}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                    {node.description}
                  </p>
                </div>
              </div>

              <div className="mt-3.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                  {node.metric}
                </span>
                <span className="font-medium text-emerald-700 dark:text-emerald-400 group-hover:translate-x-1 transition-transform flex items-center gap-1">
                  Open <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
};
