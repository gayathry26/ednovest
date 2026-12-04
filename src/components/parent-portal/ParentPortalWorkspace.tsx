'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  Users,
  CalendarCheck,
  CalendarDays,
  BookOpen,
  ClipboardList,
  Award,
  FileCheck2,
  Wallet,
  CreditCard,
  Receipt,
  Download,
  BellRing,
  MessageSquare,
  Bus,
  ShieldCheck,
  UserCheck,
  Lock,
  CheckCircle2,
  Clock,
  AlertCircle,
  Send,
  Phone,
  Sparkles,
  FileText,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';
import { formatCurrency, formatDate } from '@/lib/formatters';

interface LinkedChild {
  id: string;
  admissionNumber: string;
  rollNumber: string;
  firstName: string;
  lastName: string;
  fullName: string;
  avatarUrl: string | null;
  relationship: string;
  isPrimaryContact: boolean;
  classId: string | null;
  className: string;
  sectionId: string | null;
  sectionName: string;
  academicYearName: string;
}

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const ParentPortalWorkspace: React.FC<{
  parentName: string;
  parentEmail: string;
}> = ({ parentName, parentEmail }) => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const activeView = searchParams?.get('view') || 'dashboard';

  const [loading, setLoading] = useState(true);
  const [unlinked, setUnlinked] = useState(false);
  const [linkedChildren, setLinkedChildren] = useState<LinkedChild[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string>('');
  const [dashboardData, setDashboardData] = useState<any>(null);

  // Module-specific live data (all fetched strictly from /api/parent/*)
  const [moduleLoading, setModuleLoading] = useState(false);
  const [attendanceData, setAttendanceData] = useState<any>(null);
  const [timetableData, setTimetableData] = useState<any>(null);
  const [homeworkData, setHomeworkData] = useState<any>(null);
  const [examsData, setExamsData] = useState<any>(null);
  const [resultsData, setResultsData] = useState<any>(null);
  const [reportCardsData, setReportCardsData] = useState<any>(null);
  const [feesData, setFeesData] = useState<any>(null);
  const [transportData, setTransportData] = useState<any>(null);
  const [announcementsData, setAnnouncementsData] = useState<any>(null);
  const [notificationsData, setNotificationsData] = useState<any>(null);
  const [grievancesData, setGrievancesData] = useState<any[]>([]);
  const [profileData, setProfileData] = useState<any>(null);

  // Forms
  const [busy, setBusy] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    leaveType: 'MEDICAL',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });
  const [grievanceForm, setGrievanceForm] = useState({
    category: 'ACADEMICS',
    subject: '',
    description: '',
    priority: 'NORMAL',
  });
  const [payForm, setPayForm] = useState({ invoiceId: '', amount: '', paymentMode: 'UPI' });
  const [profileForm, setProfileForm] = useState({ phone: '', address: '', occupation: '' });
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [prefsForm, setPrefsForm] = useState({
    emailAlerts: true,
    smsAlerts: true,
    whatsappAlerts: true,
    attendanceAlerts: true,
    feeDueAlerts: true,
    examResultAlerts: true,
    transportAlerts: true,
  });

  const navigateView = (view: string) => {
    router.push(view === 'dashboard' ? '/dashboard/parent' : `/dashboard/parent?view=${view}`);
  };

  // Load Parent Dashboard + Linked Children
  const loadDashboard = useCallback(async (childId?: string) => {
    setLoading(true);
    try {
      const url = childId
        ? `/api/parent/dashboard?studentId=${encodeURIComponent(childId)}`
        : '/api/parent/dashboard';
      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load Parent Portal');
      setUnlinked(Boolean(data.unlinked));
      setLinkedChildren(data.linkedChildren || []);
      if (data.selectedChild?.id) {
        setSelectedChildId(data.selectedChild.id);
      }
      setDashboardData(data.dashboard || null);
    } catch (err: any) {
      showToast(err.message || 'Failed to load Parent Portal', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(selectedChildId || undefined);
  }, [selectedChildId, loadDashboard]);

  // Load active module data whenever view or selected child changes
  const loadActiveViewData = useCallback(async () => {
    if (activeView === 'dashboard' || activeView === 'children') return;
    setModuleLoading(true);
    try {
      if (activeView === 'attendance' && selectedChildId) {
        const res = await fetch(`/api/parent/children/${selectedChildId}/attendance`, { cache: 'no-store' });
        if (res.ok) setAttendanceData(await res.json());
      } else if (activeView === 'timetable' && selectedChildId) {
        const res = await fetch(`/api/parent/children/${selectedChildId}/timetable`, { cache: 'no-store' });
        if (res.ok) setTimetableData(await res.json());
      } else if ((activeView === 'homework' || activeView === 'activities') && selectedChildId) {
        const res = await fetch(`/api/parent/children/${selectedChildId}/homework`, { cache: 'no-store' });
        if (res.ok) setHomeworkData(await res.json());
      } else if (activeView === 'examinations' && selectedChildId) {
        const res = await fetch(`/api/parent/children/${selectedChildId}/examinations`, { cache: 'no-store' });
        if (res.ok) setExamsData(await res.json());
      } else if ((activeView === 'results' || activeView === 'progress') && selectedChildId) {
        const res = await fetch(`/api/parent/children/${selectedChildId}/results`, { cache: 'no-store' });
        if (res.ok) setResultsData(await res.json());
      } else if (activeView === 'report-cards' && selectedChildId) {
        const res = await fetch(`/api/parent/children/${selectedChildId}/report-cards`, { cache: 'no-store' });
        if (res.ok) setReportCardsData(await res.json());
      } else if (
        ['fees', 'pay', 'payment-history', 'receipts'].includes(activeView) &&
        selectedChildId
      ) {
        const res = await fetch(`/api/parent/children/${selectedChildId}/fees`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          setFeesData(data);
          const openInv = (data.invoices || []).find((i: any) => i.balanceDue > 0);
          if (openInv) {
            setPayForm((p) => ({
              ...p,
              invoiceId: openInv.id,
              amount: String(openInv.balanceDue),
            }));
          }
        }
      } else if (
        ['transport', 'bus-tracking', 'route-details'].includes(activeView) &&
        selectedChildId
      ) {
        const res = await fetch(`/api/parent/children/${selectedChildId}/transport`, { cache: 'no-store' });
        if (res.ok) setTransportData(await res.json());
      } else if (['announcements', 'circulars', 'events'].includes(activeView)) {
        const res = await fetch('/api/parent/announcements', { cache: 'no-store' });
        if (res.ok) setAnnouncementsData(await res.json());
      } else if (activeView === 'communication' && selectedChildId) {
        const [attRes, grvRes] = await Promise.all([
          fetch(`/api/parent/children/${selectedChildId}/attendance`, { cache: 'no-store' }),
          fetch('/api/parent/grievances', { cache: 'no-store' }),
        ]);
        if (attRes.ok) setAttendanceData(await attRes.json());
        if (grvRes.ok) setGrievancesData((await grvRes.json()).grievances || []);
      } else if (activeView === 'grievances') {
        const res = await fetch('/api/parent/grievances', { cache: 'no-store' });
        if (res.ok) setGrievancesData((await res.json()).grievances || []);
      } else if (activeView === 'notifications') {
        const res = await fetch('/api/parent/notifications', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          setNotificationsData(data);
          if (data.preferences) setPrefsForm(data.preferences);
        }
      } else if (activeView === 'profile' || activeView === 'password') {
        const res = await fetch('/api/parent/profile', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          setProfileData(data.profile);
          setProfileForm({
            phone: data.profile?.phone || '',
            address: data.profile?.address || '',
            occupation: data.profile?.occupation || '',
          });
        }
      }
    } catch {
      showToast('Failed to load section data', 'error');
    } finally {
      setModuleLoading(false);
    }
  }, [activeView, selectedChildId]);

  useEffect(() => {
    loadActiveViewData();
  }, [loadActiveViewData]);

  const selectedChild = linkedChildren.find((c) => c.id === selectedChildId) || linkedChildren[0] || null;

  // Handlers
  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChild) return;
    setBusy(true);
    try {
      const res = await fetch('/api/parent/leave-applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: selectedChild.id, ...leaveForm }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit leave application');
      showToast('Leave application submitted to class teacher.', 'success');
      setLeaveForm((f) => ({ ...f, reason: '' }));
      loadActiveViewData();
      loadDashboard(selectedChild.id);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitGrievance = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/parent/grievances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: selectedChild?.id || undefined,
          ...grievanceForm,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit grievance');
      showToast(`Ticket ${data.grievance?.ticketNo} submitted successfully.`, 'success');
      setGrievanceForm({ category: 'ACADEMICS', subject: '', description: '', priority: 'NORMAL' });
      loadActiveViewData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePayOnline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChild || !payForm.invoiceId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/parent/children/${selectedChild.id}/fees`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceId: payForm.invoiceId,
          amount: Number(payForm.amount),
          paymentMode: payForm.paymentMode,
          idempotencyKey: `PARENT-${payForm.invoiceId}-${Date.now()}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Online payment failed');
      showToast(`Payment successful! Receipt ${data.receipt?.receiptNumber} generated.`, 'success');
      loadActiveViewData();
      loadDashboard(selectedChild.id);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/parent/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profileForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save profile');
      showToast('Guardian profile updated.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/parent/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prefsForm),
      });
      if (!res.ok) throw new Error('Could not save preferences');
      showToast('Notification preferences saved.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      showToast('New passwords do not match.', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/parent/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CHANGE_PASSWORD',
          currentPassword: pwdForm.currentPassword,
          newPassword: pwdForm.newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not change password');
      showToast('Password changed successfully.', 'success');
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !dashboardData && !unlinked) {
    return <TableSkeleton rows={6} columns={4} />;
  }

  // Unlinked Parent Guard State — NEVER displays unrelated student records
  if (unlinked || linkedChildren.length === 0) {
    return (
      <div data-testid="parent-unlinked-state" className="max-w-xl mx-auto py-12">
        <Card className="p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center mx-auto">
            <Users className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold text-[#14142B]">No Linked Student Found</h2>
          <p className="text-sm text-[#6B7280] leading-relaxed">
            Your guardian account (<strong>{parentEmail}</strong>) is currently not linked to any active student enrollment.
            For student privacy and security, please contact the School Administration office to link your child&apos;s Admission Number to your Parent account.
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <Button variant="primary" size="sm" onClick={() => navigateView('grievances')}>
              Contact School Helpdesk
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigateView('profile')}>
              Verify My Profile
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div data-testid="dedicated-parent-portal" className="space-y-6">
      {/* Persistent Parent Portal Child Switcher & Active Child Strip */}
      <div className="bg-white border border-[#ECEEF4] rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <Avatar
            name={selectedChild?.fullName || parentName}
            size="md"
            shape="rounded"
            status="online"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-[#14142B] truncate">
                {selectedChild?.fullName}
              </h2>
              <Badge variant="rose" size="xs">
                {selectedChild?.className} – Section {selectedChild?.sectionName}
              </Badge>
            </div>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Adm #: <strong className="font-mono text-[#14142B]">{selectedChild?.admissionNumber}</strong> · Roll #{selectedChild?.rollNumber} · {selectedChild?.academicYearName}
            </p>
          </div>
        </div>

        {/* Multi-Child Selector */}
        {linkedChildren.length > 1 ? (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-[#6B7280]">Viewing Child:</span>
            <select
              data-testid="parent-child-selector"
              value={selectedChildId}
              onChange={(e) => setSelectedChildId(e.target.value)}
              className="px-3.5 py-2 rounded-xl bg-[#F5F6FA] border border-[#ECEEF4] text-xs font-bold text-[#14142B] focus:outline-none focus:border-[#F2545B]"
            >
              {linkedChildren.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.fullName} ({ch.className}-{ch.sectionName})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <Badge variant="slate" size="sm">
            Guardian: {parentName} ({selectedChild?.relationship})
          </Badge>
        )}
      </div>

      {/* ================================================================= */}
      {/* VIEW 1: PARENT DASHBOARD (ALL 11 REQUIRED WIDGETS) */}
      {/* ================================================================= */}
      {activeView === 'dashboard' && dashboardData && (
        <div className="space-y-6">
          {/* Top KPI Row: Today's Attendance, Attendance %, Pending Homework, Outstanding Fees */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              compact
              title="Today's Attendance"
              value={dashboardData.attendance.todayStatus.replace(/_/g, ' ')}
              subtitle={`${dashboardData.attendance.percentage}% overall (${dashboardData.attendance.presentCount}/${dashboardData.attendance.totalDays} days)`}
              icon={<CalendarCheck className="w-5 h-5" />}
              variant="cyan"
            />
            <StatCard
              compact
              title="Outstanding Fee Balance"
              value={formatCurrency(dashboardData.fees.outstandingBalance)}
              subtitle={
                dashboardData.fees.openInvoicesCount > 0
                  ? `${dashboardData.fees.openInvoicesCount} open invoice(s)`
                  : 'All dues settled'
              }
              icon={<Wallet className="w-5 h-5" />}
              variant="coral"
            />
            <StatCard
              compact
              title="Pending Homework"
              value={dashboardData.homeworkSummary.pendingCount}
              subtitle={`${dashboardData.homeworkSummary.totalCount} recent assignments`}
              icon={<BookOpen className="w-5 h-5" />}
              variant="lavender"
            />
            <StatCard
              compact
              title="School Transport"
              value={dashboardData.transport.assigned ? dashboardData.transport.routeName : 'Not Enrolled'}
              subtitle={
                dashboardData.transport.assigned
                  ? `Stop: ${dashboardData.transport.stopName || 'Assigned'} · ${dashboardData.transport.vehicleNumber || 'Bus'}`
                  : 'Self Drop / Pickup'
              }
              icon={<Bus className="w-5 h-5" />}
              variant="cyan"
            />
          </div>

          {/* Row 2: Upcoming Exams + Recent Results + Pending Homework */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-[#F2545B]" />
                  <span>Upcoming Examinations</span>
                </h3>
                <button
                  onClick={() => navigateView('examinations')}
                  className="text-xs font-semibold text-[#F2545B] hover:underline cursor-pointer"
                >
                  Schedule →
                </button>
              </div>
              {dashboardData.upcomingExams.length === 0 ? (
                <p className="text-xs text-[#6B7280] py-4">No upcoming examinations scheduled.</p>
              ) : (
                <div className="space-y-2">
                  {dashboardData.upcomingExams.map((ex: any) => (
                    <div key={ex.id} className="p-3 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] text-xs">
                      <p className="font-bold text-[#14142B]">{ex.name}</p>
                      <p className="text-[#6B7280] mt-0.5">
                        {ex.term} · {formatDate(ex.startDate, 'dd MMM')} – {formatDate(ex.endDate, 'dd MMM yyyy')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#F2545B]" />
                  <span>Recent Results &amp; Report Cards</span>
                </h3>
                <button
                  onClick={() => navigateView('report-cards')}
                  className="text-xs font-semibold text-[#F2545B] hover:underline cursor-pointer"
                >
                  Report Cards →
                </button>
              </div>
              {dashboardData.recentResults.length === 0 ? (
                <p className="text-xs text-[#6B7280] py-4">No published examination results yet.</p>
              ) : (
                <div className="space-y-2">
                  {dashboardData.recentResults.slice(0, 4).map((r: any) => (
                    <div key={r.id} className="p-2.5 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold text-[#14142B]">{r.subjectName}</p>
                        <p className="text-[11px] text-[#6B7280]">{r.examName}</p>
                      </div>
                      <div className="text-right">
                        <span className="font-mono font-bold text-[#14142B]">
                          {r.totalMarks ?? '-'}/{r.maxMarks}
                        </span>
                        <Badge variant={r.isPassed === false ? 'rose' : 'green'} size="xs" className="ml-2">
                          {r.grade || '-'}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#F2545B]" />
                  <span>Pending Homework</span>
                </h3>
                <button
                  onClick={() => navigateView('homework')}
                  className="text-xs font-semibold text-[#F2545B] hover:underline cursor-pointer"
                >
                  View All →
                </button>
              </div>
              {dashboardData.homeworkSummary.pendingList.length === 0 ? (
                <p className="text-xs text-[#16A34A] font-medium py-4 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> All assigned homework submitted!
                </p>
              ) : (
                <div className="space-y-2">
                  {dashboardData.homeworkSummary.pendingList.map((hw: any) => (
                    <div key={hw.id} className="p-2.5 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] text-xs">
                      <p className="font-bold text-[#14142B] truncate">{hw.title}</p>
                      <p className="text-[11px] text-[#6B7280] mt-0.5">
                        {hw.subject} · Due {formatDate(hw.dueDate, 'dd MMM yyyy')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Row 3: School Announcements + Recent Notifications + Quick Actions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-[#F2545B]" />
                  <span>Recent School Announcements</span>
                </h3>
                <button
                  onClick={() => navigateView('announcements')}
                  className="text-xs font-semibold text-[#F2545B] hover:underline cursor-pointer"
                >
                  All Notices →
                </button>
              </div>
              {dashboardData.announcements.length === 0 ? (
                <p className="text-xs text-[#6B7280] py-4">No recent announcements.</p>
              ) : (
                <div className="space-y-2">
                  {dashboardData.announcements.slice(0, 4).map((a: any) => (
                    <div key={a.id} className="p-3 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-[#14142B]">{a.title}</p>
                        <span className="text-[10.5px] text-[#6B7280] shrink-0">
                          {formatDate(a.publishedAt, 'dd MMM')}
                        </span>
                      </div>
                      <p className="text-[#6B7280] mt-1 line-clamp-2">{a.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#F2545B]" />
                  <span>Recent Notifications &amp; Quick Actions</span>
                </h3>
                <button
                  onClick={() => navigateView('notifications')}
                  className="text-xs font-semibold text-[#F2545B] hover:underline cursor-pointer"
                >
                  Preferences →
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {dashboardData.fees.outstandingBalance > 0 && (
                  <Button size="xs" variant="primary" onClick={() => navigateView('pay')}>
                    Pay Fees ({formatCurrency(dashboardData.fees.outstandingBalance)})
                  </Button>
                )}
                <Button size="xs" variant="outline" onClick={() => navigateView('report-cards')}>
                  Download Report Card
                </Button>
                <Button size="xs" variant="outline" onClick={() => navigateView('attendance')}>
                  Apply for Leave
                </Button>
                <Button size="xs" variant="outline" onClick={() => navigateView('grievances')}>
                  Submit Grievance
                </Button>
              </div>

              <div className="divide-y divide-[#F0F2F7]">
                {dashboardData.notifications.length === 0 ? (
                  <p className="text-xs text-[#6B7280] py-4">You are all caught up on notifications.</p>
                ) : (
                  dashboardData.notifications.slice(0, 4).map((n: any) => (
                    <div key={n.id} className="py-2 text-xs">
                      <p className="font-semibold text-[#14142B]">{n.title}</p>
                      <p className="text-[11px] text-[#6B7280]">{n.message}</p>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 2: MY CHILDREN */}
      {/* ================================================================= */}
      {activeView === 'children' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {linkedChildren.map((ch) => (
            <Card key={ch.id} className="p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <Avatar name={ch.fullName} size="md" shape="rounded" />
                <div>
                  <h3 className="text-sm font-bold text-[#14142B]">{ch.fullName}</h3>
                  <p className="text-xs text-[#6B7280]">
                    {ch.className} – Section {ch.sectionName} · Roll #{ch.rollNumber}
                  </p>
                  <p className="text-[11px] font-mono text-[#F2545B] mt-0.5">
                    Adm #: {ch.admissionNumber} · {ch.relationship}
                  </p>
                </div>
              </div>
              <Button
                size="xs"
                variant={ch.id === selectedChildId ? 'primary' : 'outline'}
                onClick={() => {
                  setSelectedChildId(ch.id);
                  navigateView('dashboard');
                }}
              >
                {ch.id === selectedChildId ? 'Active' : 'Select'}
              </Button>
            </Card>
          ))}
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 3: DAILY ATTENDANCE + LEAVE APPLICATION */}
      {/* ================================================================= */}
      {activeView === 'attendance' && (
        <div className="space-y-6">
          {moduleLoading || !attendanceData ? (
            <TableSkeleton rows={5} columns={4} />
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <StatCard compact title="Attendance %" value={`${attendanceData.summary.percentage}%`} icon={<CalendarCheck className="w-5 h-5" />} variant="cyan" />
                <StatCard compact title="Present Days" value={attendanceData.summary.present} icon={<CheckCircle2 className="w-5 h-5" />} variant="cyan" />
                <StatCard compact title="Absent Days" value={attendanceData.summary.absent} icon={<AlertCircle className="w-5 h-5" />} variant="coral" />
                <StatCard compact title="On Leave" value={attendanceData.summary.leave} icon={<Clock className="w-5 h-5" />} variant="lavender" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <Card className="lg:col-span-7 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#14142B]">Daily Attendance Register (View Only)</h3>
                  {attendanceData.records.length === 0 ? (
                    <p className="text-xs text-[#6B7280]">No attendance records logged yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F5F6FA] text-[#6B7280] font-bold">
                          <tr>
                            <th className="py-2.5 px-3">Date</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3">Remarks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0F2F7]">
                          {attendanceData.records.slice(0, 30).map((r: any) => (
                            <tr key={r.id}>
                              <td className="py-2.5 px-3 font-mono font-semibold">{formatDate(r.date, 'dd MMM yyyy')}</td>
                              <td className="py-2.5 px-3">
                                <Badge variant={r.status === 'PRESENT' ? 'green' : r.status === 'ABSENT' ? 'rose' : 'amber'} size="xs">
                                  {r.status}
                                </Badge>
                              </td>
                              <td className="py-2.5 px-3 text-[#6B7280]">{r.remarks || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>

                <Card className="lg:col-span-5 p-5 space-y-4">
                  <h3 className="text-sm font-bold text-[#14142B]">Submit Leave Application</h3>
                  <form onSubmit={handleSubmitLeave} className="space-y-3 text-xs">
                    <div>
                      <label className="block font-semibold text-[#14142B] mb-1">Leave Type</label>
                      <select
                        value={leaveForm.leaveType}
                        onChange={(e) => setLeaveForm((f) => ({ ...f, leaveType: e.target.value }))}
                        className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl"
                      >
                        <option value="MEDICAL">Medical Leave</option>
                        <option value="FAMILY">Family / Personal</option>
                        <option value="CASUAL">Casual Leave</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-semibold text-[#14142B] mb-1">From Date</label>
                        <input
                          type="date"
                          required
                          value={leaveForm.startDate}
                          onChange={(e) => setLeaveForm((f) => ({ ...f, startDate: e.target.value }))}
                          className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#14142B] mb-1">To Date</label>
                        <input
                          type="date"
                          required
                          value={leaveForm.endDate}
                          onChange={(e) => setLeaveForm((f) => ({ ...f, endDate: e.target.value }))}
                          className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#14142B] mb-1">Reason *</label>
                      <textarea
                        rows={3}
                        required
                        placeholder="Describe reason for absence..."
                        value={leaveForm.reason}
                        onChange={(e) => setLeaveForm((f) => ({ ...f, reason: e.target.value }))}
                        className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl"
                      />
                    </div>
                    <Button type="submit" variant="primary" size="sm" isLoading={busy} leftIcon={<Send className="w-3.5 h-3.5" />}>
                      Submit Leave Request
                    </Button>
                  </form>

                  {(attendanceData.leaveApplications || []).length > 0 && (
                    <div className="pt-3 border-t border-[#F0F2F7] space-y-2">
                      <p className="text-[11px] font-bold uppercase text-[#6B7280]">Submitted Requests</p>
                      {attendanceData.leaveApplications.map((l: any) => (
                        <div key={l.id} className="p-2.5 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] text-xs flex items-center justify-between">
                          <div>
                            <p className="font-semibold text-[#14142B]">{l.leaveType} ({l.daysCount}d)</p>
                            <p className="text-[11px] text-[#6B7280]">{l.reason}</p>
                          </div>
                          <Badge variant={l.status === 'APPROVED' ? 'green' : l.status === 'REJECTED' ? 'rose' : 'amber'} size="xs">
                            {l.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 4: TIMETABLE */}
      {/* ================================================================= */}
      {activeView === 'timetable' && (
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#14142B]">
              Weekly Class Timetable · {selectedChild?.className} – Section {selectedChild?.sectionName}
            </h3>
            <Badge variant="slate" size="xs">View Only</Badge>
          </div>
          {moduleLoading ? (
            <TableSkeleton rows={5} columns={5} />
          ) : !timetableData?.entries?.length ? (
            <p className="text-xs text-[#6B7280] py-6 text-center">No published timetable available for this class yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {DAY_NAMES.map((day, idx) => {
                const dayNum = idx + 1;
                const dayEntries = timetableData.entries.filter((e: any) => e.dayOfWeek === dayNum);
                if (dayEntries.length === 0) return null;
                return (
                  <div key={day} className="p-3.5 rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4] space-y-2">
                    <h4 className="text-xs font-bold text-[#F2545B] uppercase tracking-wider">{day}</h4>
                    {dayEntries.map((slot: any) => (
                      <div key={slot.id} className="p-2.5 rounded-xl bg-white border border-[#ECEEF4] text-xs flex items-center justify-between">
                        <div>
                          <p className="font-bold text-[#14142B]">{slot.subjectName}</p>
                          <p className="text-[11px] text-[#6B7280]">{slot.teacherName || 'Faculty'}</p>
                        </div>
                        <span className="font-mono text-[11px] text-[#6B7280]">
                          {slot.startTime}–{slot.endTime}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* ================================================================= */}
      {/* VIEW 5 & 6: HOMEWORK & CLASS ACTIVITIES */}
      {/* ================================================================= */}
      {(activeView === 'homework' || activeView === 'activities') && (
        <div className="space-y-5">
          {moduleLoading || !homeworkData ? (
            <TableSkeleton rows={5} columns={4} />
          ) : activeView === 'homework' ? (
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#14142B]">Homework &amp; Assignments</h3>
              {homeworkData.homeworks.length === 0 ? (
                <p className="text-xs text-[#6B7280]">No homework assigned for this class yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {homeworkData.homeworks.map((h: any) => (
                    <div key={h.id} className="p-3.5 rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge variant="slate" size="xs">{h.subjectName}</Badge>
                          <span className="font-bold text-[#14142B]">{h.title}</span>
                        </div>
                        {h.description && <p className="text-[#6B7280] mt-1">{h.description}</p>}
                        <p className="text-[11px] text-[#6B7280] mt-1">Due {formatDate(h.dueDate, 'dd MMM yyyy')}</p>
                      </div>
                      <Badge variant={h.submission ? 'green' : 'amber'} size="xs">
                        {h.submission ? h.submission.status : 'Pending'}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#14142B]">Study Materials &amp; Syllabus Notes</h3>
                {homeworkData.studyMaterials.length === 0 ? (
                  <p className="text-xs text-[#6B7280]">No study materials shared yet.</p>
                ) : (
                  homeworkData.studyMaterials.map((m: any) => (
                    <div key={m.id} className="p-3 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] text-xs flex items-center justify-between">
                      <div>
                        <p className="font-bold text-[#14142B]">{m.title}</p>
                        <p className="text-[11px] text-[#6B7280]">{m.subjectName} · {m.chapterName || m.fileType}</p>
                      </div>
                      {m.fileUrl && (
                        <a href={m.fileUrl} target="_blank" rel="noreferrer" className="text-[#F2545B] font-semibold hover:underline">
                          Open →
                        </a>
                      )}
                    </div>
                  ))
                )}
              </Card>
              <Card className="p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#14142B]">Student Achievements &amp; Activities</h3>
                {homeworkData.achievements.length === 0 ? (
                  <p className="text-xs text-[#6B7280]">No recorded achievements yet.</p>
                ) : (
                  homeworkData.achievements.map((ach: any) => (
                    <div key={ach.id} className="p-3 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] text-xs">
                      <p className="font-bold text-[#14142B]">{ach.title}</p>
                      <p className="text-[#6B7280] mt-0.5">{ach.category} · {ach.description}</p>
                    </div>
                  ))
                )}
              </Card>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 7, 8, 9, 10: ACADEMICS (EXAMS, RESULTS, REPORT CARDS, PROGRESS) */}
      {/* ================================================================= */}
      {activeView === 'examinations' && (
        <Card className="p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#14142B]">Examination Schedule</h3>
          {moduleLoading ? (
            <TableSkeleton rows={4} columns={4} />
          ) : !examsData?.examinations?.length ? (
            <p className="text-xs text-[#6B7280]">No examinations scheduled yet.</p>
          ) : (
            <div className="space-y-4">
              {examsData.examinations.map((ex: any) => (
                <div key={ex.id} className="p-4 rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4] space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-[#14142B] text-sm">{ex.name}</h4>
                      <p className="text-[#6B7280]">
                        {ex.term} · {formatDate(ex.startDate, 'dd MMM')} – {formatDate(ex.endDate, 'dd MMM yyyy')}
                      </p>
                    </div>
                    <Badge variant={ex.isPublished ? 'green' : 'slate'} size="xs">{ex.status}</Badge>
                  </div>
                  {ex.schedules.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {ex.schedules.map((s: any) => (
                        <div key={s.id} className="p-2.5 rounded-xl bg-white border border-[#ECEEF4]">
                          <p className="font-bold text-[#14142B]">{s.subjectName}</p>
                          <p className="text-[11px] text-[#6B7280]">{formatDate(s.examDate, 'dd MMM yyyy')} · Max {s.maxMarks}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {(activeView === 'results' || activeView === 'progress') && (
        <Card className="p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#14142B]">
            {activeView === 'progress' ? 'Academic Progress Overview' : 'Published Exam Results'}
          </h3>
          {moduleLoading ? (
            <TableSkeleton rows={4} columns={5} />
          ) : !resultsData?.examResults?.length ? (
            <p className="text-xs text-[#6B7280]">No published examination results available yet.</p>
          ) : (
            <div className="space-y-4">
              {resultsData.examResults.map((er: any) => (
                <div key={er.examId} className="p-4 rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4] space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-[#14142B] text-sm">{er.examName} ({er.term})</h4>
                      <p className="text-[#6B7280]">Total: {er.obtainedTotal} / {er.maxTotal}</p>
                    </div>
                    <Badge variant="rose" size="sm">{er.overallPercentage}%</Badge>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#ECEEF4] overflow-hidden">
                    <div className="h-full bg-[#F2545B] rounded-full" style={{ width: `${Math.min(100, er.overallPercentage)}%` }} />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="text-[#6B7280] border-b border-[#ECEEF4]">
                        <tr>
                          <th className="py-1.5">Subject</th>
                          <th className="py-1.5 text-right">Marks</th>
                          <th className="py-1.5 text-right">%</th>
                          <th className="py-1.5 text-right">Grade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0F2F7]">
                        {er.subjects.map((sub: any, idx: number) => (
                          <tr key={idx}>
                            <td className="py-2 font-semibold text-[#14142B]">{sub.subjectName}</td>
                            <td className="py-2 text-right font-mono">{sub.totalMarks ?? '-'} / {sub.maxMarks}</td>
                            <td className="py-2 text-right font-mono">{sub.percentage ?? '-'}%</td>
                            <td className="py-2 text-right font-bold text-[#F2545B]">{sub.grade}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {activeView === 'report-cards' && (
        <Card className="p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[#F2545B]" />
            <span>Published Report Cards</span>
          </h3>
          {moduleLoading ? (
            <TableSkeleton rows={4} columns={4} />
          ) : !reportCardsData?.reportCards?.length ? (
            <p className="text-xs text-[#6B7280] py-6 text-center">No published report cards available for {selectedChild?.fullName} yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {reportCardsData.reportCards.map((rc: any) => (
                <div key={rc.reportCardId} className="p-4 rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4] space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-[#14142B] text-sm">{rc.examName}</h4>
                      <p className="text-[#6B7280]">{rc.academicYear} · {rc.board} · v{rc.version}</p>
                    </div>
                    <Badge variant={rc.resultStatus === 'PASS' ? 'green' : 'amber'} size="xs">
                      {rc.overallGrade} · {rc.percentage}%
                    </Badge>
                  </div>
                  <p className="text-[#6B7280]">
                    Total: <strong>{rc.totalObtainedMarks}/{rc.totalMaxMarks}</strong> · Status: <strong>{rc.resultStatus}</strong>
                  </p>
                  <a
                    href={rc.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white font-semibold text-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Official PDF</span>
                  </a>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* ================================================================= */}
      {/* VIEW 11, 12, 13, 14: FINANCE (FEES, PAY, PAYMENT HISTORY, RECEIPTS) */}
      {/* ================================================================= */}
      {['fees', 'pay', 'payment-history', 'receipts'].includes(activeView) && (
        <div className="space-y-5">
          {moduleLoading || !feesData ? (
            <TableSkeleton rows={5} columns={4} />
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard compact title="Total Fees" value={formatCurrency(feesData.summary.totalFees)} icon={<Wallet className="w-5 h-5" />} variant="lavender" />
                <StatCard compact title="Total Paid" value={formatCurrency(feesData.summary.totalPaid)} icon={<CheckCircle2 className="w-5 h-5" />} variant="cyan" />
                <StatCard compact title="Pending Balance" value={formatCurrency(feesData.summary.pendingBalance)} icon={<AlertCircle className="w-5 h-5" />} variant="coral" />
              </div>

              {activeView === 'pay' && (
                <Card className="p-5 space-y-4">
                  <h3 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#F2545B]" />
                    <span>Pay Fee Dues Online</span>
                  </h3>
                  {feesData.invoices.filter((i: any) => i.balanceDue > 0).length === 0 ? (
                    <p className="text-xs text-[#16A34A] font-semibold">All invoices for {selectedChild?.fullName} are paid in full!</p>
                  ) : (
                    <form onSubmit={handlePayOnline} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-end">
                      <div>
                        <label className="block font-semibold text-[#14142B] mb-1">Select Invoice</label>
                        <select
                          value={payForm.invoiceId}
                          onChange={(e) => {
                            const inv = feesData.invoices.find((x: any) => x.id === e.target.value);
                            setPayForm((p) => ({ ...p, invoiceId: e.target.value, amount: String(inv?.balanceDue || '') }));
                          }}
                          className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl"
                        >
                          {feesData.invoices
                            .filter((i: any) => i.balanceDue > 0)
                            .map((i: any) => (
                              <option key={i.id} value={i.id}>
                                {i.invoiceNumber} · {i.title} (Due {formatCurrency(i.balanceDue)})
                              </option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-[#14142B] mb-1">Amount (INR)</label>
                        <input
                          type="number"
                          required
                          min={1}
                          value={payForm.amount}
                          onChange={(e) => setPayForm((p) => ({ ...p, amount: e.target.value }))}
                          className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#14142B] mb-1">Payment Mode</label>
                        <select
                          value={payForm.paymentMode}
                          onChange={(e) => setPayForm((p) => ({ ...p, paymentMode: e.target.value }))}
                          className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl"
                        >
                          <option value="UPI">UPI</option>
                          <option value="CARD">Debit / Credit Card</option>
                          <option value="NETBANKING">Net Banking</option>
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <Button type="submit" variant="primary" size="sm" isLoading={busy}>
                          Pay Now &amp; Generate Receipt
                        </Button>
                      </div>
                    </form>
                  )}
                </Card>
              )}

              {(activeView === 'fees' || activeView === 'pay') && (
                <Card className="p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#14142B]">Child Fee Invoices</h3>
                  {feesData.invoices.length === 0 ? (
                    <p className="text-xs text-[#6B7280]">No fee invoices generated yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {feesData.invoices.map((inv: any) => (
                        <div key={inv.id} className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-mono font-bold text-[#14142B]">{inv.invoiceNumber}</span>
                            <span className="ml-2 font-semibold">{inv.title}</span>
                            <p className="text-[#6B7280] mt-0.5">
                              Due {formatDate(inv.dueDate, 'dd MMM yyyy')} · Total {formatCurrency(inv.totalAmount)} · Paid {formatCurrency(inv.paidAmount)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant={inv.status === 'PAID' ? 'green' : inv.status === 'OVERDUE' ? 'rose' : 'amber'} size="xs">
                              {inv.status}
                            </Badge>
                            {inv.balanceDue > 0 && activeView !== 'pay' && (
                              <Button size="xs" variant="primary" onClick={() => navigateView('pay')}>
                                Pay {formatCurrency(inv.balanceDue)}
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              )}

              {(activeView === 'payment-history' || activeView === 'receipts' || activeView === 'fees') && (
                <Card className="p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-[#16A34A]" />
                    <span>Payment History &amp; Official Fee Receipts</span>
                  </h3>
                  {feesData.receipts.length === 0 ? (
                    <p className="text-xs text-[#6B7280]">No payment receipts recorded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {feesData.receipts.map((r: any) => (
                        <div key={r.id} className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-mono font-bold text-[#14142B]">{r.receiptNumber}</span>
                            <span className="ml-2 text-[#6B7280]">{r.invoiceTitle} · {r.paymentMode}</span>
                            <p className="text-[11px] text-[#6B7280]">{formatDate(r.paidAt, 'dd MMM yyyy')}</p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono font-bold text-[#16A34A]">{formatCurrency(r.amountPaid)}</span>
                            <a
                              href={`/api/parent/children/${selectedChild?.id}/fees?receiptId=${r.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-[#ECEEF4] hover:border-[#F2545B] text-[#14142B] font-semibold"
                            >
                              <Download className="w-3 h-3 text-[#F2545B]" />
                              <span>PDF Receipt</span>
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              )}
            </>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 15-19: CAMPUS (ANNOUNCEMENTS, CIRCULARS, EVENTS, COMM, GRIEVANCES) */}
      {/* ================================================================= */}
      {['announcements', 'circulars', 'events'].includes(activeView) && (
        <Card className="p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#14142B]">
            {activeView === 'events'
              ? 'School Events & Holidays'
              : activeView === 'circulars'
                ? 'Official Circulars & Notices'
                : 'School Announcements'}
          </h3>
          {moduleLoading || !announcementsData ? (
            <TableSkeleton rows={4} columns={3} />
          ) : activeView === 'events' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {(announcementsData.events || []).length === 0 ? (
                <p className="text-[#6B7280]">No upcoming school events or holidays listed.</p>
              ) : (
                announcementsData.events.map((ev: any) => (
                  <div key={ev.id} className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4]">
                    <p className="font-bold text-[#14142B]">{ev.title}</p>
                    <p className="text-[#6B7280] mt-0.5">{formatDate(ev.startDate, 'dd MMM yyyy')} · {ev.venue}</p>
                    {ev.description && <p className="text-[#6B7280] mt-1">{ev.description}</p>}
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-2.5 text-xs">
              {(announcementsData.announcements || []).map((a: any) => (
                <div key={a.id} className="p-4 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4]">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-[#14142B] text-sm">{a.title}</h4>
                    <Badge variant="slate" size="xs">{formatDate(a.publishedAt, 'dd MMM yyyy')}</Badge>
                  </div>
                  <p className="text-[#6B7280] mt-1.5 leading-relaxed">{a.content}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {(activeView === 'communication' || activeView === 'grievances') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-5 p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#F2545B]" />
              <span>{activeView === 'communication' ? 'Message / Request to School' : 'Submit Grievance or Request'}</span>
            </h3>
            <form onSubmit={handleSubmitGrievance} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-[#14142B] mb-1">Category</label>
                  <select
                    value={grievanceForm.category}
                    onChange={(e) => setGrievanceForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl"
                  >
                    <option value="ACADEMICS">Academics</option>
                    <option value="FEES">Fees &amp; Billing</option>
                    <option value="TRANSPORT">Transport</option>
                    <option value="SAFETY">Safety</option>
                    <option value="OTHER">General Request</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#14142B] mb-1">Priority</label>
                  <select
                    value={grievanceForm.priority}
                    onChange={(e) => setGrievanceForm((f) => ({ ...f, priority: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl"
                  >
                    <option value="NORMAL">Normal</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#14142B] mb-1">Subject *</label>
                <input
                  type="text"
                  required
                  placeholder="Short summary..."
                  value={grievanceForm.subject}
                  onChange={(e) => setGrievanceForm((f) => ({ ...f, subject: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#14142B] mb-1">Details *</label>
                <textarea
                  rows={4}
                  required
                  placeholder="Provide details for the school office..."
                  value={grievanceForm.description}
                  onChange={(e) => setGrievanceForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl"
                />
              </div>
              <Button type="submit" variant="primary" size="sm" isLoading={busy} leftIcon={<Send className="w-3.5 h-3.5" />}>
                Submit Ticket
              </Button>
            </form>
          </Card>

          <Card className="lg:col-span-7 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#14142B]">My Submitted Grievances &amp; Requests</h3>
            {grievancesData.length === 0 ? (
              <p className="text-xs text-[#6B7280]">No tickets submitted yet.</p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {grievancesData.map((g: any) => (
                  <div key={g.id} className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[#F2545B]">{g.ticketNo}</span>
                      <Badge variant={g.status === 'RESOLVED' || g.status === 'CLOSED' ? 'green' : 'amber'} size="xs">
                        {g.status}
                      </Badge>
                    </div>
                    <p className="font-bold text-[#14142B]">{g.subject}</p>
                    <p className="text-[#6B7280]">{g.description}</p>
                    {g.resolutionNote && (
                      <p className="text-[#16A34A] font-medium pt-1">School Response: {g.resolutionNote}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 20-22: TRANSPORT */}
      {/* ================================================================= */}
      {['transport', 'bus-tracking', 'route-details'].includes(activeView) && (
        <Card className="p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
            <Bus className="w-4 h-4 text-[#F2545B]" />
            <span>School Transport &amp; Assigned Bus Route</span>
          </h3>
          {moduleLoading ? (
            <TableSkeleton rows={3} columns={3} />
          ) : !transportData?.assigned ? (
            <p className="text-xs text-[#6B7280] py-4">
              {selectedChild?.fullName} is not currently enrolled in School Transport. Contact the school office to opt in.
            </p>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4]">
                  <span className="text-[#6B7280] block">Assigned Route</span>
                  <strong className="text-sm text-[#14142B]">{transportData.transport.routeName}</strong>
                  <p className="text-[11px] text-[#6B7280] mt-0.5">
                    {transportData.transport.startPoint} → {transportData.transport.endPoint}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4]">
                  <span className="text-[#6B7280] block">Bus &amp; Stop</span>
                  <strong className="text-sm text-[#14142B]">
                    {transportData.transport.vehicle?.vehicleNumber || 'Assigned Bus'}
                  </strong>
                  <p className="text-[11px] text-[#6B7280] mt-0.5">
                    Stop: {transportData.transport.assignedStop?.stopName || 'Main Stop'} ({transportData.transport.assignedStop?.pickupTime || '07:30 AM'})
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4]">
                  <span className="text-[#6B7280] block">Driver Contact</span>
                  <strong className="text-sm text-[#14142B]">
                    {transportData.transport.driver?.name || 'Assigned Driver'}
                  </strong>
                  <p className="text-[11px] text-[#6B7280] mt-0.5 inline-flex items-center gap-1">
                    <Phone className="w-3 h-3 text-[#F2545B]" />
                    {transportData.transport.driver?.phone || 'Available via school office'}
                  </p>
                </div>
              </div>

              {transportData.transport.liveTracking?.enabled && (
                <div className="p-4 rounded-2xl bg-[#ECFDF5] border border-[#BBF7D0] flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-5 h-5 text-[#16A34A]" />
                    <div>
                      <p className="font-bold text-[#14142B]">GPS Bus Tracking Active ({transportData.transport.vehicle?.gpsDeviceId})</p>
                      <p className="text-[#15803D]">
                        Trip Status: {transportData.transport.liveTracking.tripStatus} ({transportData.transport.liveTracking.tripType})
                      </p>
                    </div>
                  </div>
                  <Badge variant="green" size="xs">Live GPS</Badge>
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {/* ================================================================= */}
      {/* VIEW 23-25: ACCOUNT (PROFILE, NOTIFICATION PREFS, CHANGE PASSWORD) */}
      {/* ================================================================= */}
      {activeView === 'profile' && (
        <Card className="p-5 max-w-xl space-y-4">
          <h3 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#F2545B]" />
            <span>My Guardian Profile</span>
          </h3>
          <form onSubmit={handleSaveProfile} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#6B7280] mb-1">Full Name</label>
                <input type="text" disabled value={parentName} className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl text-[#6B7280]" />
              </div>
              <div>
                <label className="block font-semibold text-[#6B7280] mb-1">Email</label>
                <input type="email" disabled value={parentEmail} className="w-full px-3 py-2 bg-[#F5F6FA] border border-[#ECEEF4] rounded-xl text-[#6B7280]" />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-[#14142B] mb-1">Phone Number</label>
              <input
                type="text"
                value={profileForm.phone}
                onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full px-3 py-2 bg-white border border-[#ECEEF4] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#14142B] mb-1">Address</label>
              <input
                type="text"
                value={profileForm.address}
                onChange={(e) => setProfileForm((f) => ({ ...f, address: e.target.value }))}
                className="w-full px-3 py-2 bg-white border border-[#ECEEF4] rounded-xl"
              />
            </div>
            <Button type="submit" variant="primary" size="sm" isLoading={busy}>
              Save Guardian Profile
            </Button>
          </form>
        </Card>
      )}

      {activeView === 'notifications' && (
        <Card className="p-5 max-w-xl space-y-4">
          <h3 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
            <BellRing className="w-4 h-4 text-[#F2545B]" />
            <span>Notification Preferences</span>
          </h3>
          <form onSubmit={handleSavePreferences} className="space-y-3 text-xs">
            {(
              [
                ['emailAlerts', 'Email Alerts'],
                ['smsAlerts', 'SMS Alerts'],
                ['whatsappAlerts', 'WhatsApp Updates'],
                ['attendanceAlerts', 'Daily Attendance & Absence Alerts'],
                ['feeDueAlerts', 'Fee Due Date & Receipt Alerts'],
                ['examResultAlerts', 'Exam Schedule & Report Card Alerts'],
                ['transportAlerts', 'School Bus & Transport Alerts'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between p-3 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] cursor-pointer">
                <span className="font-semibold text-[#14142B]">{label}</span>
                <input
                  type="checkbox"
                  checked={prefsForm[key]}
                  onChange={(e) => setPrefsForm((p) => ({ ...p, [key]: e.target.checked }))}
                  className="accent-[#F2545B] w-4 h-4"
                />
              </label>
            ))}
            <Button type="submit" variant="primary" size="sm" isLoading={busy}>
              Save Preferences
            </Button>
          </form>
        </Card>
      )}

      {activeView === 'password' && (
        <Card className="p-5 max-w-md space-y-4">
          <h3 className="text-sm font-bold text-[#14142B] flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#F2545B]" />
            <span>Change Password</span>
          </h3>
          <form onSubmit={handleChangePassword} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-[#14142B] mb-1">Current Password *</label>
              <input
                type="password"
                required
                value={pwdForm.currentPassword}
                onChange={(e) => setPwdForm((f) => ({ ...f, currentPassword: e.target.value }))}
                className="w-full px-3 py-2 bg-white border border-[#ECEEF4] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#14142B] mb-1">New Password (min 6 chars) *</label>
              <input
                type="password"
                required
                minLength={6}
                value={pwdForm.newPassword}
                onChange={(e) => setPwdForm((f) => ({ ...f, newPassword: e.target.value }))}
                className="w-full px-3 py-2 bg-white border border-[#ECEEF4] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#14142B] mb-1">Confirm New Password *</label>
              <input
                type="password"
                required
                minLength={6}
                value={pwdForm.confirmPassword}
                onChange={(e) => setPwdForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                className="w-full px-3 py-2 bg-white border border-[#ECEEF4] rounded-xl"
              />
            </div>
            <Button type="submit" variant="primary" size="sm" isLoading={busy}>
              Update Password
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
};
