'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ShieldCheck,
  GraduationCap,
  BookOpen,
  DollarSign,
  HeartHandshake,
  User,
  Lock,
  ArrowRight,
  Eye,
  EyeOff,
  Layers,
  FileCheck2,
  CalendarCheck,
  AlertCircle,
} from 'lucide-react';
import { EdvoNestLogo } from '@/components/ui/EdvoNestLogo';

interface DemoAccount {
  role: string;
  roleKey: string;
  email: string;
  pass: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    role: 'Admin',
    roleKey: 'SCHOOL_ADMIN',
    email: 'admin@edvonest.com',
    pass: 'password123',
    icon: ShieldCheck,
  },
  {
    role: 'Principal',
    roleKey: 'PRINCIPAL',
    email: 'principal@edvonest.com',
    pass: 'password123',
    icon: GraduationCap,
  },
  {
    role: 'Faculty',
    roleKey: 'TEACHER',
    email: 'teacher.math@edvonest.com',
    pass: 'password123',
    icon: BookOpen,
  },
  {
    role: 'Accountant',
    roleKey: 'ACCOUNTANT',
    email: 'accountant@edvonest.com',
    pass: 'password123',
    icon: DollarSign,
  },
  {
    role: 'Parent',
    roleKey: 'PARENT',
    email: 'parent1@edvonest.com',
    pass: 'password123',
    icon: HeartHandshake,
  },
];

export default function LoginPage() {
  const [email, setEmail] = useState('admin@edvonest.com');
  const [password, setPassword] = useState('password123');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRole, setSelectedRole] = useState('Admin');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const performLogin = async (loginEmail: string, loginPass: string) => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPass }),
      });

      let data: any = null;
      try {
        const text = await res.text();
        if (text && text.trim().length > 0) {
          data = JSON.parse(text);
        }
      } catch (parseErr) {
        console.warn('Response parsing warning:', parseErr);
      }

      if (!res.ok) {
        const rawMsg = String(data?.error || '');
        const cleanMsg =
          rawMsg.includes("Can't reach database server") || rawMsg.includes('__TURBOPACK__')
            ? 'Database server is offline (localhost:3306). Please start MySQL and try again.'
            : rawMsg || `Unable to sign in (${res.status}). Please check credentials.`;
        throw new Error(cleanMsg);
      }

      router.push('/dashboard');
      router.refresh();
    } catch (err: any) {
      if (err.name === 'TypeError' || err.message?.includes('fetch') || err.message?.includes('network')) {
        setError('Server is reconnecting. Please wait a moment and try again.');
      } else {
        setError(err.message || 'Login failed. Please verify your credentials.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    performLogin(email, password);
  };

  const selectDemoAccount = (acc: DemoAccount, autoSubmit = false) => {
    setSelectedRole(acc.role);
    setEmail(acc.email);
    setPassword(acc.pass);
    setError(null);
    if (autoSubmit) {
      performLogin(acc.email, acc.pass);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F6FA] flex items-center justify-center p-4 sm:p-8 font-sans">
      <div className="w-full max-w-5xl bg-white rounded-[28px] shadow-[0_12px_40px_rgba(20,20,43,0.08)] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left Presentation Panel: Light Soft Pastel School Overview */}
        <div className="lg:col-span-5 bg-[#FAFBFD] p-8 sm:p-10 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#ECEEF4]">
          <div className="space-y-2">
            <EdvoNestLogo variant="full" size="md" showTagline={true} />
            <p className="text-xs text-[#6B7280] pt-1">
              CBSE Affiliation #89410 • Session 2026–2027
            </p>
          </div>

          <div className="my-8 lg:my-0 space-y-5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF0F1] text-[#F2545B] text-xs font-semibold">
              School Management Platform
            </span>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14142B] leading-tight tracking-tight">
              Simple, organized campus management for every role.
            </h1>

            <p className="text-sm text-[#6B7280] leading-relaxed">
              Manage students, daily attendance, timetables, homework, examinations, fees, and parent communication from one clean workspace.
            </p>

            <div className="space-y-2.5 pt-2">
              <div className="p-3.5 rounded-2xl bg-white shadow-[0_2px_12px_rgba(20,20,43,0.04)] flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#E6F8FA] text-[#0E7490] flex items-center justify-center shrink-0">
                  <CalendarCheck className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#14142B]">Timetable &amp; Attendance</p>
                  <p className="text-[11px] text-[#6B7280]">Live daily schedules &amp; roll call</p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white shadow-[0_2px_12px_rgba(20,20,43,0.04)] flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#F3EEFE] text-[#6D28D9] flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#14142B]">Examinations &amp; Report Cards</p>
                  <p className="text-[11px] text-[#6B7280]">CBSE &amp; ICSE grading registers</p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white shadow-[0_2px_12px_rgba(20,20,43,0.04)] flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#E7F8EE] text-[#15803D] flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#14142B]">All School Modules Unified</p>
                  <p className="text-[11px] text-[#6B7280]">Fees, HR, Transport, Library &amp; Hostel</p>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#ECEEF4] flex items-center justify-between text-xs text-[#A0A4B0]">
            <span className="flex items-center gap-1.5 text-[#6B7280] font-medium">
              <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
              <span>Secure School Portal</span>
            </span>
            <span>EdvoNest v2.4</span>
          </div>
        </div>

        {/* Right Sign-In Form */}
        <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-center">
          <div className="w-full max-w-md mx-auto space-y-6">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-[#F2545B] bg-[#FFF0F1]">
                <ShieldCheck className="w-3.5 h-3.5" />
                Official School Login
              </span>
              <span className="text-xs text-[#A0A4B0] font-medium">2026–2027</span>
            </div>

            {/* Role Selector */}
            <div>
              <label className="block text-[11px] font-semibold text-[#A0A4B0] uppercase tracking-wider mb-2">
                Select Portal Role
              </label>
              <div className="bg-[#F5F6FA] p-1.5 rounded-2xl grid grid-cols-3 sm:grid-cols-5 gap-1">
                {DEMO_ACCOUNTS.map((acc) => {
                  const Icon = acc.icon;
                  const isActive = selectedRole === acc.role;
                  return (
                    <button
                      key={acc.role}
                      type="button"
                      onClick={() => selectDemoAccount(acc, false)}
                      className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-xl text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-[#F2545B] text-white shadow-[0_4px_12px_rgba(242,84,91,0.28)]'
                          : 'text-[#6B7280] hover:text-[#14142B] hover:bg-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{acc.role}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h2 className="text-2xl font-bold text-[#14142B] tracking-tight">
                Sign in to EdvoNest
              </h2>
              <p className="text-sm text-[#6B7280] mt-1">
                Enter your school email and password to continue.
              </p>
            </div>

            {error && (
              <div className="p-3.5 bg-[#FFF0F1] rounded-2xl text-[#BE123C] text-xs sm:text-sm flex items-start gap-2.5 overflow-hidden">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F2545B]" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold break-words">{error}</p>
                  <p className="text-xs text-[#F2545B] mt-0.5 break-words">
                    Click any role button above to reset to verified credentials.
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#14142B] mb-1.5">
                  Email or Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#A0A4B0] absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-12 pl-11 pr-4 rounded-xl border border-[#E2E5EE] bg-white text-sm text-[#14142B] placeholder:text-[#A0A4B0] font-medium focus:border-[#F2545B] focus:ring-2 focus:ring-[#F2545B]/15 focus:outline-none transition-all"
                    placeholder="admin@edvonest.com"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#14142B] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#A0A4B0] absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-12 pl-11 pr-11 rounded-xl border border-[#E2E5EE] bg-white text-sm text-[#14142B] placeholder:text-[#A0A4B0] font-medium focus:border-[#F2545B] focus:ring-2 focus:ring-[#F2545B]/15 focus:outline-none transition-all"
                    placeholder="••••••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#A0A4B0] hover:text-[#14142B] cursor-pointer p-0.5"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-1">
                <label className="flex items-center gap-2 cursor-pointer select-none text-[#6B7280] font-medium">
                  <input
                    type="checkbox"
                    defaultChecked
                    className="w-4 h-4 rounded border-[#D5D9E5] accent-[#F2545B] cursor-pointer"
                  />
                  <span>Remember me</span>
                </label>

                <button
                  type="button"
                  onClick={() => {
                    setEmail('admin@edvonest.com');
                    setPassword('password123');
                    setSelectedRole('Admin');
                  }}
                  className="font-semibold text-[#6B7280] hover:text-[#F2545B] hover:underline cursor-pointer"
                >
                  Reset demo credentials
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 bg-[#F2545B] hover:bg-[#E0434A] text-white font-semibold text-sm rounded-full flex items-center justify-center gap-2 cursor-pointer shadow-[0_6px_16px_rgba(242,84,91,0.28)] transition-all disabled:opacity-70 disabled:cursor-not-allowed mt-2"
              >
                {loading ? (
                  <span className="inline-flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Signing In...</span>
                  </span>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
