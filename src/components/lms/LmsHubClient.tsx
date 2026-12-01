'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  BookOpen,
  MonitorCheck,
  Video,
  Sparkles,
  Plus,
  ExternalLink,
  CheckCircle2,
  Play,
  Users,
  RefreshCw,
} from 'lucide-react';
import { Card, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';
import { FORM_STYLES } from '@/lib/designSystem';
import { formatDate } from '@/lib/formatters';

export const LmsHubClient: React.FC<{ userRole: string }> = ({ userRole }) => {
  const [tab, setTab] = useState<'courses' | 'cbt' | 'live' | 'skills'>('courses');
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState<any[]>([]);
  const [cbtExams, setCbtExams] = useState<any[]>([]);
  const [liveData, setLiveData] = useState<any>({ sessions: [], classes: [], subjects: [] });
  const [skillData, setSkillData] = useState<any>({ programs: [], students: [] });
  const [saving, setSaving] = useState(false);

  const canManage = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'CLASS_TEACHER', 'TEACHER'].includes(userRole);

  // Modals
  const [courseModal, setCourseModal] = useState(false);
  const [courseForm, setCourseForm] = useState({ title: '', code: '', description: '', moduleTitle: 'Module 1: Core Concepts', lessonTitle: 'Lesson 1: Introduction' });

  const [cbtModal, setCbtModal] = useState(false);
  const [cbtForm, setCbtForm] = useState({ title: '', subjectId: '', classId: '', durationMinutes: '30', questionCount: '5' });

  const [liveModal, setLiveModal] = useState(false);
  const [liveForm, setLiveForm] = useState({
    title: '',
    classId: '',
    sectionId: '',
    subjectId: '',
    provider: 'GOOGLE_MEET',
    meetingUrl: 'https://meet.google.com/edv-live-room',
    scheduledStart: new Date(Date.now() + 3600000).toISOString().slice(0, 16),
    durationMinutes: '45',
  });

  const [skillModal, setSkillModal] = useState(false);
  const [skillForm, setSkillForm] = useState({ name: '', category: 'ROBOTICS', instructorName: '', scheduleText: 'Fridays, 3:00 PM', maxCapacity: '35', description: '' });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, eRes, lRes, sRes] = await Promise.all([
        fetch('/api/v1/lms', { cache: 'no-store' }),
        fetch('/api/v1/online-exams', { cache: 'no-store' }),
        fetch('/api/v1/live-classes', { cache: 'no-store' }),
        fetch('/api/v1/skill-programs', { cache: 'no-store' }),
      ]);
      if (cRes.ok) setCourses((await cRes.json()).courses || []);
      if (eRes.ok) setCbtExams((await eRes.json()).exams || []);
      if (lRes.ok) {
        const lj = await lRes.json();
        setLiveData(lj);
        if (!liveForm.classId && lj.classes?.[0]) {
          setLiveForm((p) => ({
            ...p,
            classId: lj.classes[0].id,
            sectionId: lj.classes[0].sections?.[0]?.id || '',
            subjectId: lj.subjects?.[0]?.id || '',
          }));
          setCbtForm((p) => ({
            ...p,
            classId: lj.classes[0].id,
            subjectId: lj.subjects?.[0]?.id || '',
          }));
        }
      }
      if (sRes.ok) setSkillData(await sRes.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/v1/lms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_COURSE',
          title: courseForm.title,
          code: courseForm.code || undefined,
          description: courseForm.description,
          modules: [
            {
              title: courseForm.moduleTitle,
              lessons: [{ title: courseForm.lessonTitle, contentType: 'VIDEO', durationMinutes: 20 }],
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not create course');
      showToast(`Published course "${json.course.title}"`, 'success');
      setCourseModal(false);
      setCourseForm({ title: '', code: '', description: '', moduleTitle: 'Module 1: Core Concepts', lessonTitle: 'Lesson 1: Introduction' });
      await loadAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCbt = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/v1/online-exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_CBT',
          ...cbtForm,
          durationMinutes: Number(cbtForm.durationMinutes),
          questionCount: Number(cbtForm.questionCount),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to create online exam');
      showToast(`Published Online CBT Exam "${json.exam.title}"`, 'success');
      setCbtModal(false);
      setCbtForm((p) => ({ ...p, title: '' }));
      await loadAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleScheduleLive = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/v1/live-classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'SCHEDULE_SESSION', ...liveForm }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to schedule live class');
      showToast(`Scheduled Live Class "${json.session.title}"`, 'success');
      setLiveModal(false);
      setLiveForm((p) => ({ ...p, title: '' }));
      await loadAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/v1/skill-programs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CREATE_PROGRAM', ...skillForm }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to create program');
      showToast(`Created Skill Program "${json.program.name}"`, 'success');
      setSkillModal(false);
      setSkillForm({ name: '', category: 'ROBOTICS', instructorName: '', scheduleText: 'Fridays, 3:00 PM', maxCapacity: '35', description: '' });
      await loadAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[22px] font-bold text-[#14142B] tracking-tight flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </span>
            <span>LMS, Online CBT Exams, Live Classes &amp; Skill Programs</span>
          </h2>
          <p className="text-xs text-[#6B7280] mt-1">
            Structured online courses, randomized CBT assessments with auto-evaluation, live virtual classrooms, and co-curricular skill clubs
          </p>
        </div>

        <Button size="sm" variant="outline" onClick={loadAll} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
          Refresh
        </Button>
      </div>

      {/* 4 Module Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'courses', label: `Online Courses (${courses.length})`, icon: BookOpen },
          { id: 'cbt', label: `Online CBT Exams (${cbtExams.length})`, icon: MonitorCheck },
          { id: 'live', label: `Live Classes (${liveData.sessions?.length || 0})`, icon: Video },
          { id: 'skills', label: `Skill Programs & Clubs (${skillData.programs?.length || 0})`, icon: Sparkles },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.25)]'
                  : 'bg-white text-[#6B7280] border border-[#ECEEF4] hover:text-[#14142B]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <TableSkeleton columns={4} rows={5} />
      ) : (
        <>
          {/* TAB 1: LMS COURSES */}
          {tab === 'courses' && (
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <CardTitle>Structured LMS Courses &amp; Learning Progress</CardTitle>
                {canManage && (
                  <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setCourseModal(true)}>
                    Create Course
                  </Button>
                )}
              </div>
              {courses.length === 0 ? (
                <div className="p-8 text-center rounded-2xl border border-dashed border-[#ECEEF4] text-xs text-[#6B7280]">
                  No LMS courses published yet. Click <strong>Create Course</strong> to launch a structured course.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {courses.map((c) => (
                    <div key={c.id} className="p-4 rounded-2xl border border-[#ECEEF4] bg-[#FAFBFD] space-y-2.5">
                      <div className="flex items-center justify-between">
                        <Badge variant="slate" size="xs">{c.code}</Badge>
                        <Badge variant="success" size="xs">{c.status}</Badge>
                      </div>
                      <h4 className="font-bold text-sm text-[#14142B]">{c.title}</h4>
                      {c.description && <p className="text-[#6B7280]">{c.description}</p>}
                      <p className="text-[11px] text-[#6B7280]">
                        {c.modules?.length || 0} module(s) • {c._count?.enrollments || 0} enrolled student(s)
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* TAB 2: CBT ONLINE EXAMS */}
          {tab === 'cbt' && (
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <CardTitle>Online Examination (CBT) &amp; Auto-Evaluation</CardTitle>
                {canManage && (
                  <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setCbtModal(true)}>
                    Create CBT Exam
                  </Button>
                )}
              </div>
              {cbtExams.length === 0 ? (
                <div className="p-8 text-center rounded-2xl border border-dashed border-[#ECEEF4] text-xs text-[#6B7280]">
                  No online CBT exams scheduled yet. Click <strong>Create CBT Exam</strong> to select questions from the Question Bank.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {cbtExams.map((ex) => (
                    <div key={ex.id} className="p-4 rounded-2xl border border-[#ECEEF4] bg-[#FAFBFD] space-y-2">
                      <div className="flex items-center justify-between">
                        <Badge variant="info" size="xs">{ex.class?.name} • {ex.subject?.name}</Badge>
                        <Badge variant={ex.isPublished ? 'success' : 'amber'} size="xs">
                          {ex.isPublished ? 'Published' : 'Draft'}
                        </Badge>
                      </div>
                      <h4 className="font-bold text-sm text-[#14142B]">{ex.title}</h4>
                      <p className="text-[11px] text-[#6B7280]">
                        {ex.durationMinutes} mins • Max {ex.totalMarks} marks • Tab-switch limit: {ex.allowTabSwitchLimit} • {ex._count?.submissions || 0} submissions
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* TAB 3: LIVE CLASSES */}
          {tab === 'live' && (
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <CardTitle>Live Virtual Classrooms &amp; Recordings</CardTitle>
                {canManage && (
                  <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setLiveModal(true)}>
                    Schedule Live Class
                  </Button>
                )}
              </div>
              {!liveData.sessions?.length ? (
                <div className="p-8 text-center rounded-2xl border border-dashed border-[#ECEEF4] text-xs text-[#6B7280]">
                  No live sessions scheduled yet. Schedule a Zoom, Google Meet, MS Teams, or Jitsi classroom.
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  {liveData.sessions.map((s: any) => (
                    <div key={s.id} className="p-4 rounded-2xl border border-[#ECEEF4] bg-[#FAFBFD] flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-[#14142B]">{s.title}</span>
                          <Badge variant="info" size="xs">{s.provider.replace('_', ' ')}</Badge>
                          <Badge variant={s.status === 'LIVE' ? 'danger' : s.status === 'COMPLETED' ? 'success' : 'amber'} size="xs">{s.status}</Badge>
                        </div>
                        <p className="text-[11px] text-[#6B7280] mt-0.5">
                          {formatDate(s.scheduledStart)} • {s.durationMinutes} mins • {s._count?.attendances || 0} joined
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <a
                          href={s.meetingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F2545B] text-white font-semibold text-xs hover:bg-[#D93D44]"
                        >
                          <Play className="w-3 h-3" /> Join Class <ExternalLink className="w-3 h-3" />
                        </a>
                        {s.recordingUrl && (
                          <a href={s.recordingUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold text-[#0E7490] hover:underline">
                            Recording
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* TAB 4: SKILL PROGRAMS & CLUBS */}
          {tab === 'skills' && (
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <CardTitle>Skill-Based Programs, Clubs &amp; Assessments</CardTitle>
                {canManage && (
                  <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setSkillModal(true)}>
                    Add Skill Program
                  </Button>
                )}
              </div>
              {!skillData.programs?.length ? (
                <div className="p-8 text-center rounded-2xl border border-dashed border-[#ECEEF4] text-xs text-[#6B7280]">
                  No clubs or skill programs configured yet. Add Robotics, Debate, Music, or Sports programs.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {skillData.programs.map((p: any) => (
                    <div key={p.id} className="p-4 rounded-2xl border border-[#ECEEF4] bg-[#FAFBFD] space-y-2">
                      <div className="flex items-center justify-between">
                        <Badge variant="info" size="xs">{p.category}</Badge>
                        <span className="text-[11px] font-semibold text-[#6B7280] flex items-center gap-1">
                          <Users className="w-3 h-3" /> {p._count?.enrollments || 0}/{p.maxCapacity}
                        </span>
                      </div>
                      <h4 className="font-bold text-sm text-[#14142B]">{p.name}</h4>
                      <p className="text-[11px] text-[#6B7280]">
                        Instructor: <strong>{p.instructorName}</strong> • {p.scheduleText} • {p._count?.sessions || 0} sessions held
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </>
      )}

      {/* Modals */}
      <Modal isOpen={courseModal} onClose={() => setCourseModal(false)} title="Create LMS Course">
        <form onSubmit={handleCreateCourse} className="space-y-3 text-xs">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className={FORM_STYLES.label}>Course Title *</label>
              <input required value={courseForm.title} onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Code</label>
              <input placeholder="PY-101" value={courseForm.code} onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Description</label>
            <textarea rows={2} value={courseForm.description} onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>First Module</label>
              <input value={courseForm.moduleTitle} onChange={(e) => setCourseForm({ ...courseForm, moduleTitle: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>First Lesson</label>
              <input value={courseForm.lessonTitle} onChange={(e) => setCourseForm({ ...courseForm, lessonTitle: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setCourseModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Publish Course</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={cbtModal} onClose={() => setCbtModal(false)} title="Create Online CBT Examination">
        <form onSubmit={handleCreateCbt} className="space-y-3 text-xs">
          <div>
            <label className={FORM_STYLES.label}>Exam Title *</label>
            <input required placeholder="e.g., Unit 3 Mathematics Online Quiz" value={cbtForm.title} onChange={(e) => setCbtForm({ ...cbtForm, title: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Class *</label>
              <select required value={cbtForm.classId} onChange={(e) => setCbtForm({ ...cbtForm, classId: e.target.value })} className={FORM_STYLES.input}>
                {(liveData.classes || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Subject *</label>
              <select required value={cbtForm.subjectId} onChange={(e) => setCbtForm({ ...cbtForm, subjectId: e.target.value })} className={FORM_STYLES.input}>
                {(liveData.subjects || []).map((s: any) => <option key={s.id} value={s.id}>{s.className ? `${s.className} — ` : ''}{s.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Duration (Mins)</label>
              <input type="number" min={5} value={cbtForm.durationMinutes} onChange={(e) => setCbtForm({ ...cbtForm, durationMinutes: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Auto-Pick Questions</label>
              <input type="number" min={1} value={cbtForm.questionCount} onChange={(e) => setCbtForm({ ...cbtForm, questionCount: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setCbtModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Publish CBT</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={liveModal} onClose={() => setLiveModal(false)} title="Schedule Live Virtual Class">
        <form onSubmit={handleScheduleLive} className="space-y-3 text-xs">
          <div>
            <label className={FORM_STYLES.label}>Session Title *</label>
            <input required value={liveForm.title} onChange={(e) => setLiveForm({ ...liveForm, title: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Class</label>
              <select
                value={liveForm.classId}
                onChange={(e) => {
                  const cls = (liveData.classes || []).find((c: any) => c.id === e.target.value);
                  setLiveForm({ ...liveForm, classId: e.target.value, sectionId: cls?.sections?.[0]?.id || '' });
                }}
                className={FORM_STYLES.input}
              >
                {(liveData.classes || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Section</label>
              <select value={liveForm.sectionId} onChange={(e) => setLiveForm({ ...liveForm, sectionId: e.target.value })} className={FORM_STYLES.input}>
                {((liveData.classes || []).find((c: any) => c.id === liveForm.classId)?.sections || []).map((s: any) => (
                  <option key={s.id} value={s.id}>Section {s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Provider</label>
              <select value={liveForm.provider} onChange={(e) => setLiveForm({ ...liveForm, provider: e.target.value })} className={FORM_STYLES.input}>
                <option value="GOOGLE_MEET">Google Meet</option>
                <option value="ZOOM">Zoom</option>
                <option value="MS_TEAMS">MS Teams</option>
                <option value="JITSI">Jitsi</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Meeting Link *</label>
              <input required value={liveForm.meetingUrl} onChange={(e) => setLiveForm({ ...liveForm, meetingUrl: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Start Date &amp; Time *</label>
              <input type="datetime-local" required value={liveForm.scheduledStart} onChange={(e) => setLiveForm({ ...liveForm, scheduledStart: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setLiveModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Schedule Session</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={skillModal} onClose={() => setSkillModal(false)} title="Create Skill Program / Club">
        <form onSubmit={handleCreateSkill} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Program Name *</label>
              <input required placeholder="e.g., Robotics & IoT Club" value={skillForm.name} onChange={(e) => setSkillForm({ ...skillForm, name: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Category</label>
              <select value={skillForm.category} onChange={(e) => setSkillForm({ ...skillForm, category: e.target.value })} className={FORM_STYLES.input}>
                <option value="ROBOTICS">Robotics &amp; STEM</option>
                <option value="CLUB">Academic Club</option>
                <option value="SPORTS">Sports Academy</option>
                <option value="ARTS">Music &amp; Fine Arts</option>
                <option value="VOCATIONAL">Vocational Skill</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Instructor / Coach *</label>
              <input required value={skillForm.instructorName} onChange={(e) => setSkillForm({ ...skillForm, instructorName: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Schedule</label>
              <input value={skillForm.scheduleText} onChange={(e) => setSkillForm({ ...skillForm, scheduleText: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setSkillModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Save Program</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
