'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  MessageSquare,
  ShieldAlert,
  ClipboardList,
  Send,
  Plus,
  CheckCircle2,
  EyeOff,
  Star,
  Download,
  Flag,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Tabs } from '@/components/ui/Tabs';
import { DataTable, Column } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { showToast } from '@/components/ui/Toast';
import { exportToCSV } from '@/lib/export';
import { formatDate } from '@/lib/formatters';
import { FORM_STYLES } from '@/lib/designSystem';

export const GrievancesClient: React.FC = () => {
  const [activeTab, setActiveTab] = useState('chat');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>({
    isModerator: false,
    chatMessages: [],
    tickets: [],
    surveys: [],
  });

  // Chat composer
  const [chatForm, setChatForm] = useState({
    recipientName: 'Class Teacher (10-A)',
    studentContext: 'Aarav Sharma',
    messageBody: '',
  });

  // Modals
  const [ticketModal, setTicketModal] = useState(false);
  const [ticketForm, setTicketForm] = useState({
    category: 'ACADEMICS',
    subject: '',
    description: '',
    priority: 'NORMAL',
    isAnonymous: false,
  });

  const [resolveModal, setResolveModal] = useState<any | null>(null);
  const [resolveForm, setResolveForm] = useState({
    status: 'IN_PROGRESS',
    assignedTo: 'Vice Principal Office',
    resolutionNote: '',
  });

  const [surveyModal, setSurveyModal] = useState(false);
  const [surveyForm, setSurveyForm] = useState({
    title: '',
    description: '',
    audience: 'PARENTS',
    question1: 'How satisfied are you with parent-teacher communication?',
    question2: 'What campus improvement should we prioritize next term?',
  });

  const [respondSurvey, setRespondSurvey] = useState<any | null>(null);
  const [surveyRating, setSurveyRating] = useState(5);
  const [surveyAnswers, setSurveyAnswers] = useState<Record<string, string>>({});

  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/grievances');
      if (res.ok) {
        setData(await res.json());
      } else {
        showToast('Failed to load messaging & grievances', 'error');
      }
    } catch {
      showToast('Network error loading grievances', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const flaggedCount = (data.chatMessages || []).filter(
    (m: any) => m.moderationStatus === 'FLAGGED'
  ).length;
  const openTickets = (data.tickets || []).filter((t: any) => t.status === 'OPEN').length;
  const resolvedTickets = (data.tickets || []).filter((t: any) => t.status === 'RESOLVED').length;

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatForm.messageBody.trim()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/grievances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'SEND_CHAT', ...chatForm }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to send message');
      showToast(
        json.message.moderationStatus === 'FLAGGED'
          ? 'Message sent & flagged for moderator review'
          : 'Message delivered',
        json.message.moderationStatus === 'FLAGGED' ? 'warning' : 'success'
      );
      setChatForm((prev) => ({ ...prev, messageBody: '' }));
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleModerate = async (id: string, moderationStatus: 'APPROVED' | 'HIDDEN') => {
    try {
      const res = await fetch('/api/grievances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'MODERATE_CHAT',
          id,
          moderationStatus,
          moderationNote:
            moderationStatus === 'APPROVED' ? 'Cleared by School Moderator' : 'Hidden by Moderator',
        }),
      });
      if (!res.ok) throw new Error('Moderation failed');
      showToast(`Message marked ${moderationStatus}`, 'success');
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/grievances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CREATE_GRIEVANCE', ...ticketForm }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not log grievance');
      showToast(`Grievance ${json.ticket.ticketNo} submitted`, 'success');
      setTicketModal(false);
      setTicketForm({
        category: 'ACADEMICS',
        subject: '',
        description: '',
        priority: 'NORMAL',
        isAnonymous: false,
      });
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveModal) return;
    setSaving(true);
    try {
      const res = await fetch('/api/grievances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_GRIEVANCE',
          id: resolveModal.id,
          ...resolveForm,
        }),
      });
      if (!res.ok) throw new Error('Could not update grievance');
      showToast('Grievance ticket updated', 'success');
      setResolveModal(null);
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const questions = [surveyForm.question1, surveyForm.question2].filter((q) => q.trim());
      const res = await fetch('/api/grievances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_SURVEY',
          title: surveyForm.title,
          description: surveyForm.description,
          audience: surveyForm.audience,
          questions,
        }),
      });
      if (!res.ok) throw new Error('Survey creation failed');
      showToast('School survey published', 'success');
      setSurveyModal(false);
      setSurveyForm({
        title: '',
        description: '',
        audience: 'PARENTS',
        question1: 'How satisfied are you with parent-teacher communication?',
        question2: 'What campus improvement should we prioritize next term?',
      });
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitSurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!respondSurvey) return;
    setSaving(true);
    try {
      const res = await fetch('/api/grievances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SUBMIT_SURVEY',
          surveyId: respondSurvey.id,
          rating: surveyRating,
          answers: surveyAnswers,
        }),
      });
      if (!res.ok) throw new Error('Could not submit response');
      showToast('Thank you! Your survey response was recorded.', 'success');
      setRespondSurvey(null);
      setSurveyAnswers({});
      setSurveyRating(5);
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const ticketColumns: Column<any>[] = [
    {
      key: 'ticketNo',
      header: 'Ticket #',
      render: (t) => <span className="font-semibold text-[#14142B]">{t.ticketNo}</span>,
    },
    {
      key: 'category',
      header: 'Category',
      render: (t) => <Badge variant="purple">{t.category}</Badge>,
    },
    {
      key: 'subject',
      header: 'Subject',
      render: (t) => (
        <div>
          <p className="font-semibold text-[#14142B]">{t.subject}</p>
          <p className="text-xs text-[#6B7280] line-clamp-1">{t.description}</p>
        </div>
      ),
    },
    {
      key: 'submittedBy',
      header: 'Submitted By',
      render: (t) => (
        <span className="text-xs text-[#6B7280]">
          {t.isAnonymous ? 'Anonymous Stakeholder' : t.submittedBy}
        </span>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (t) => (
        <Badge
          variant={
            t.priority === 'HIGH' ? 'danger' : t.priority === 'LOW' ? 'slate' : 'amber'
          }
        >
          {t.priority}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (t) => (
        <Badge
          variant={
            t.status === 'RESOLVED' ? 'success' : t.status === 'IN_PROGRESS' ? 'info' : 'amber'
          }
        >
          {t.status}
        </Badge>
      ),
    },
    ...(data.isModerator
      ? [
          {
            key: 'action',
            header: 'Manage',
            render: (t: any) => (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setResolveModal(t);
                  setResolveForm({
                    status: t.status === 'OPEN' ? 'IN_PROGRESS' : 'RESOLVED',
                    assignedTo: t.assignedTo || 'Vice Principal Office',
                    resolutionNote: t.resolutionNote || '',
                  });
                }}
              >
                Update
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold text-[#14142B]">
            Parent-Teacher Chat, Grievances &amp; Surveys
          </h1>
          <p className="text-sm text-[#6B7280] mt-0.5">
            Moderated two-way messaging with rule-based keyword safety checks, anonymous grievance box &amp; feedback surveys.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {data.isModerator && (
            <Button variant="secondary" onClick={() => setSurveyModal(true)}>
              <Plus className="w-4 h-4 mr-1.5" />
              New Survey
            </Button>
          )}
          <Button variant="primary" onClick={() => setTicketModal(true)}>
            <ShieldAlert className="w-4 h-4 mr-1.5" />
            Log Grievance
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Chat Messages"
          value={String(data.chatMessages.length)}
          icon={<MessageSquare className="w-5 h-5" />}
          variant="sky"
          subtitle={`${flaggedCount} awaiting moderation`}
        />
        <StatCard
          title="Open Grievances"
          value={String(openTickets)}
          icon={<ShieldAlert className="w-5 h-5" />}
          variant="coral"
          subtitle="Tracked with SLA audit"
        />
        <StatCard
          title="Resolved Tickets"
          value={String(resolvedTickets)}
          icon={<CheckCircle2 className="w-5 h-5" />}
          variant="mint"
          subtitle="Closed with resolution note"
        />
        <StatCard
          title="Active Surveys"
          value={String(data.surveys.length)}
          icon={<ClipboardList className="w-5 h-5" />}
          variant="lavender"
          subtitle="Parent & faculty feedback"
        />
      </div>

      {/* Tabs */}
      <Tabs
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'chat', label: 'Moderated Chat', count: data.chatMessages.length },
          { id: 'grievances', label: 'Grievance & Feedback Box', count: data.tickets.length },
          { id: 'surveys', label: 'School Surveys', count: data.surveys.length },
        ]}
      />

      {loading ? (
        <TableSkeleton rows={5} columns={5} />
      ) : (
        <>
          {/* TAB 1: MODERATED TWO-WAY CHAT */}
          {activeTab === 'chat' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Composer */}
              <Card className="p-6 space-y-4">
                <h2 className="text-base font-bold text-[#14142B]">Send Two-Way Message</h2>
                <form onSubmit={handleSendChat} className="space-y-3">
                  <div>
                    <label className={FORM_STYLES.label}>Recipient</label>
                    <input
                      type="text"
                      required
                      value={chatForm.recipientName}
                      onChange={(e) => setChatForm({ ...chatForm, recipientName: e.target.value })}
                      className={FORM_STYLES.input}
                    />
                  </div>
                  <div>
                    <label className={FORM_STYLES.label}>Student Context</label>
                    <input
                      type="text"
                      value={chatForm.studentContext}
                      onChange={(e) => setChatForm({ ...chatForm, studentContext: e.target.value })}
                      className={FORM_STYLES.input}
                    />
                  </div>
                  <div>
                    <label className={FORM_STYLES.label}>Message</label>
                    <textarea
                      required
                      rows={4}
                      placeholder="Write a respectful message regarding academics, transport, or attendance..."
                      value={chatForm.messageBody}
                      onChange={(e) => setChatForm({ ...chatForm, messageBody: e.target.value })}
                      className={FORM_STYLES.input}
                    />
                  </div>
                  <p className="text-[11px] text-[#A0A4B0]">
                    Rule-based moderation automatically flags abusive keywords for Principal/Admin review.
                  </p>
                  <Button type="submit" variant="primary" className="w-full" disabled={saving}>
                    <Send className="w-4 h-4 mr-1.5" />
                    {saving ? 'Sending...' : 'Send Message'}
                  </Button>
                </form>
              </Card>

              {/* Thread List */}
              <Card className="p-6 space-y-4 lg:col-span-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#14142B]">Recent Parent-Teacher Messages</h2>
                  {data.isModerator && flaggedCount > 0 && (
                    <Badge variant="danger">{flaggedCount} Flagged</Badge>
                  )}
                </div>

                {data.chatMessages.length === 0 ? (
                  <EmptyState
                    icon={<MessageSquare className="w-8 h-8" />}
                    title="No messages yet"
                    description="Start a parent-teacher conversation using the composer on the left."
                  />
                ) : (
                  <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                    {data.chatMessages.map((msg: any) => (
                      <div
                        key={msg.id}
                        className={`p-4 rounded-2xl space-y-2 ${
                          msg.moderationStatus === 'FLAGGED'
                            ? 'bg-[#FFF0F1] border border-[#F2545B]/30'
                            : msg.moderationStatus === 'HIDDEN'
                            ? 'bg-[#F5F6FA] opacity-60'
                            : 'bg-[#F5F6FA]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[#14142B]">{msg.senderName}</span>
                            <Badge variant="slate">{msg.senderRole}</Badge>
                            <span className="text-xs text-[#6B7280]">→ {msg.recipientName}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge
                              variant={
                                msg.moderationStatus === 'FLAGGED'
                                  ? 'danger'
                                  : msg.moderationStatus === 'HIDDEN'
                                  ? 'slate'
                                  : 'success'
                              }
                            >
                              {msg.moderationStatus}
                            </Badge>
                            <span className="text-[11px] text-[#A0A4B0]">
                              {formatDate(msg.createdAt)}
                            </span>
                          </div>
                        </div>
                        <p className="text-sm text-[#14142B]">{msg.body}</p>
                        {msg.studentContext && (
                          <p className="text-xs text-[#6B7280]">Student: {msg.studentContext}</p>
                        )}
                        {msg.moderationNote && (
                          <p className="text-xs font-medium text-[#F2545B] flex items-center gap-1">
                            <Flag className="w-3.5 h-3.5" /> {msg.moderationNote}
                          </p>
                        )}
                        {data.isModerator && msg.moderationStatus !== 'APPROVED' && (
                          <div className="flex items-center gap-2 pt-1">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => handleModerate(msg.id, 'APPROVED')}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Approve
                            </Button>
                            {msg.moderationStatus !== 'HIDDEN' && (
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => handleModerate(msg.id, 'HIDDEN')}
                              >
                                <EyeOff className="w-3.5 h-3.5 mr-1" /> Hide
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* TAB 2: GRIEVANCE BOX */}
          {activeTab === 'grievances' && (
            <Card className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#14142B]">
                    Stakeholder Grievance &amp; Feedback Tracker
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Supports confidential anonymous submissions with Principal/Admin resolution notes.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      exportToCSV(
                        data.tickets.map((t: any) => ({
                          TicketNo: t.ticketNo,
                          Category: t.category,
                          Subject: t.subject,
                          Priority: t.priority,
                          Status: t.status,
                          SubmittedBy: t.isAnonymous ? 'Anonymous' : t.submittedBy,
                          Resolution: t.resolutionNote || '',
                        })),
                        'edvonest-grievances'
                      )
                    }
                  >
                    <Download className="w-3.5 h-3.5 mr-1" /> Export CSV
                  </Button>
                  <Button size="sm" variant="primary" onClick={() => setTicketModal(true)}>
                    <Plus className="w-4 h-4 mr-1" /> Submit Ticket
                  </Button>
                </div>
              </div>
              <DataTable
                data={data.tickets}
                columns={ticketColumns}
                searchKey={(t) => `${t.ticketNo} ${t.category} ${t.subject} ${t.status}`}
                searchPlaceholder="Search grievance tickets..."
                emptyMessage="No grievances recorded yet. Parents, students, and staff can raise feedback here."
              />
            </Card>
          )}

          {/* TAB 3: SURVEYS */}
          {activeTab === 'surveys' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {data.surveys.length === 0 ? (
                <Card className="p-6 md:col-span-2">
                  <EmptyState
                    icon={<ClipboardList className="w-8 h-8" />}
                    title="No active surveys"
                    description="Create a parent or teacher feedback survey to collect structured campus ratings."
                  />
                </Card>
              ) : (
                data.surveys.map((survey: any) => (
                  <Card key={survey.id} className="p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-bold text-[#14142B]">{survey.title}</h3>
                        <Badge variant="info">{survey.audience}</Badge>
                      </div>
                      {survey.description && (
                        <p className="text-xs text-[#6B7280]">{survey.description}</p>
                      )}
                      <div className="flex items-center gap-4 pt-2 text-xs text-[#6B7280]">
                        <span className="flex items-center gap-1 font-semibold text-[#14142B]">
                          <Star className="w-4 h-4 fill-[#F59E0B] text-[#F59E0B]" />
                          {survey.avgRating || '—'} / 5
                        </span>
                        <span>{survey.responseCount} response(s)</span>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-[#F5F6FA] flex justify-end">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          setRespondSurvey(survey);
                          setSurveyRating(5);
                          setSurveyAnswers({});
                        }}
                      >
                        Participate in Survey
                      </Button>
                    </div>
                  </Card>
                ))
              )}
            </div>
          )}
        </>
      )}

      {/* CREATE GRIEVANCE MODAL */}
      <Modal
        isOpen={ticketModal}
        onClose={() => setTicketModal(false)}
        title="Submit Grievance or Feedback"
      >
        <form onSubmit={handleCreateTicket} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Category</label>
              <select
                value={ticketForm.category}
                onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}
                className={FORM_STYLES.input}
              >
                <option value="ACADEMICS">Academics</option>
                <option value="TRANSPORT">School Transport</option>
                <option value="FEES">Fees &amp; Billing</option>
                <option value="SAFETY">Campus Safety &amp; Hygiene</option>
                <option value="FACILITIES">Facilities &amp; Labs</option>
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Priority</label>
              <select
                value={ticketForm.priority}
                onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}
                className={FORM_STYLES.input}
              >
                <option value="LOW">Low</option>
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High / Urgent</option>
              </select>
            </div>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Subject</label>
            <input
              type="text"
              required
              placeholder="Short summary of your concern or suggestion"
              value={ticketForm.subject}
              onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
              className={FORM_STYLES.input}
            />
          </div>
          <div>
            <label className={FORM_STYLES.label}>Details</label>
            <textarea
              required
              rows={3}
              value={ticketForm.description}
              onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
              className={FORM_STYLES.input}
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[#14142B] cursor-pointer">
            <input
              type="checkbox"
              checked={ticketForm.isAnonymous}
              onChange={(e) => setTicketForm({ ...ticketForm, isAnonymous: e.target.checked })}
              className="rounded accent-[#F2545B]"
            />
            Submit anonymously (hide my name from ticket table)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setTicketModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Submitting...' : 'Submit Ticket'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* UPDATE GRIEVANCE MODAL */}
      <Modal
        isOpen={Boolean(resolveModal)}
        onClose={() => setResolveModal(null)}
        title={`Update ${resolveModal?.ticketNo || ''}`}
      >
        <form onSubmit={handleUpdateTicket} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Status</label>
              <select
                value={resolveForm.status}
                onChange={(e) => setResolveForm({ ...resolveForm, status: e.target.value })}
                className={FORM_STYLES.input}
              >
                <option value="OPEN">Open</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="RESOLVED">Resolved</option>
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Assigned Owner</label>
              <input
                type="text"
                value={resolveForm.assignedTo}
                onChange={(e) => setResolveForm({ ...resolveForm, assignedTo: e.target.value })}
                className={FORM_STYLES.input}
              />
            </div>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Resolution Note</label>
            <textarea
              rows={3}
              placeholder="Document the corrective action taken..."
              value={resolveForm.resolutionNote}
              onChange={(e) => setResolveForm({ ...resolveForm, resolutionNote: e.target.value })}
              className={FORM_STYLES.input}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setResolveModal(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Update'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* CREATE SURVEY MODAL */}
      <Modal isOpen={surveyModal} onClose={() => setSurveyModal(false)} title="Create School Survey">
        <form onSubmit={handleCreateSurvey} className="space-y-4">
          <div>
            <label className={FORM_STYLES.label}>Survey Title</label>
            <input
              type="text"
              required
              placeholder="e.g., Term 2 Parent Satisfaction Survey"
              value={surveyForm.title}
              onChange={(e) => setSurveyForm({ ...surveyForm, title: e.target.value })}
              className={FORM_STYLES.input}
            />
          </div>
          <div>
            <label className={FORM_STYLES.label}>Target Audience</label>
            <select
              value={surveyForm.audience}
              onChange={(e) => setSurveyForm({ ...surveyForm, audience: e.target.value })}
              className={FORM_STYLES.input}
            >
              <option value="PARENTS">Parents</option>
              <option value="TEACHERS">Teachers</option>
              <option value="ALL">All Stakeholders</option>
            </select>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Description</label>
            <input
              type="text"
              value={surveyForm.description}
              onChange={(e) => setSurveyForm({ ...surveyForm, description: e.target.value })}
              className={FORM_STYLES.input}
            />
          </div>
          <div>
            <label className={FORM_STYLES.label}>Question 1</label>
            <input
              type="text"
              required
              value={surveyForm.question1}
              onChange={(e) => setSurveyForm({ ...surveyForm, question1: e.target.value })}
              className={FORM_STYLES.input}
            />
          </div>
          <div>
            <label className={FORM_STYLES.label}>Question 2</label>
            <input
              type="text"
              value={surveyForm.question2}
              onChange={(e) => setSurveyForm({ ...surveyForm, question2: e.target.value })}
              className={FORM_STYLES.input}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setSurveyModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Publishing...' : 'Publish Survey'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* RESPOND SURVEY MODAL */}
      <Modal
        isOpen={Boolean(respondSurvey)}
        onClose={() => setRespondSurvey(null)}
        title={respondSurvey?.title || 'Survey Response'}
      >
        {respondSurvey && (
          <form onSubmit={handleSubmitSurvey} className="space-y-4">
            <div>
              <label className={FORM_STYLES.label}>Overall Rating (1 to 5 Stars)</label>
              <div className="flex items-center gap-2 pt-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    type="button"
                    key={n}
                    onClick={() => setSurveyRating(n)}
                    className={`w-10 h-10 rounded-full font-bold text-sm transition-all cursor-pointer ${
                      surveyRating >= n
                        ? 'bg-[#FEF9C3] text-[#A16207]'
                        : 'bg-[#F5F6FA] text-[#6B7280]'
                    }`}
                  >
                    {n}★
                  </button>
                ))}
              </div>
            </div>

            {(respondSurvey.questions || []).map((q: any) => (
              <div key={q.id}>
                <label className={FORM_STYLES.label}>{q.prompt}</label>
                <textarea
                  rows={2}
                  value={surveyAnswers[q.id] || ''}
                  onChange={(e) =>
                    setSurveyAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                  }
                  className={FORM_STYLES.input}
                />
              </div>
            ))}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setRespondSurvey(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? 'Submitting...' : 'Submit Response'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
