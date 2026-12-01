'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { BookOpen, Calendar, Plus, CheckCircle2, Trash2, RefreshCw } from 'lucide-react';
import { Card, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { showToast } from '@/components/ui/Toast';
import { FORM_STYLES } from '@/lib/designSystem';
import { formatDate } from '@/lib/formatters';

export const SyllabusTrackerPanel: React.FC<{ subjects: any[] }> = ({ subjects }) => {
  const [data, setData] = useState<any>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    subjectId: subjects[0]?.id || '',
    name: '',
    chapterNumber: '1',
    totalPeriods: '6',
  });

  const load = useCallback(async () => {
    const res = await fetch('/api/v1/syllabus', { cache: 'no-store' });
    if (res.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/v1/syllabus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectId: form.subjectId,
          name: form.name,
          chapterNumber: Number(form.chapterNumber),
          totalPeriods: Number(form.totalPeriods),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not add syllabus unit');
      showToast(`Added syllabus unit "${json.chapter.name}"`, 'success');
      setModalOpen(false);
      setForm((p) => ({ ...p, name: '' }));
      await load();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleChapter = async (ch: any) => {
    const res = await fetch('/api/v1/syllabus', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: ch.id, isCompleted: !ch.isCompleted }),
    });
    if (res.ok) {
      showToast(`Unit marked ${!ch.isCompleted ? 'Completed' : 'In Progress'}`, 'success');
      await load();
    }
  };

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#F2545B]" />
            Syllabus Units &amp; Faculty Progress ({data?.summary?.overallCompletionPercent ?? 0}% Complete)
          </CardTitle>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Track board syllabus completion by subject and lesson plan delivery by faculty
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={load} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>Refresh</Button>
          <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setModalOpen(true)}>
            Add Syllabus Unit
          </Button>
        </div>
      </div>

      {data?.subjectProgress?.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {data.subjectProgress.map((sp: any) => (
            <div key={sp.subjectId} className="p-3.5 rounded-2xl border border-[#ECEEF4] bg-[#FAFBFD] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#14142B]">{sp.className} — {sp.subjectName}</span>
                <span className="font-black text-[#F2545B]">{sp.completionPercent}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[#ECEEF4] overflow-hidden">
                <div className="h-full bg-[#10B981] rounded-full" style={{ width: `${sp.completionPercent}%` }} />
              </div>
              <p className="text-[11px] text-[#6B7280]">{sp.completedChapters} of {sp.totalChapters} units completed</p>
            </div>
          ))}
        </div>
      )}

      {data?.chapters?.length > 0 && (
        <div className="space-y-1.5 text-xs max-h-[260px] overflow-y-auto">
          {data.chapters.map((ch: any) => (
            <div key={ch.id} className="p-2.5 rounded-xl border border-[#ECEEF4] flex items-center justify-between gap-2">
              <div>
                <span className="font-bold text-[#14142B]">Unit {ch.chapterNumber}: {ch.name}</span>
                <span className="text-[#6B7280] ml-2">
                  ({ch.subject?.class?.name || ''} {ch.subject?.name} • {ch.totalPeriods} periods • {ch._count?.lessonPlans || 0} plans)
                </span>
              </div>
              <Button
                size="sm"
                variant={ch.isCompleted ? 'outline' : 'primary'}
                leftIcon={<CheckCircle2 className="w-3 h-3" />}
                onClick={() => toggleChapter(ch)}
              >
                {ch.isCompleted ? 'Completed' : 'Mark Done'}
              </Button>
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Add Syllabus Unit / Chapter">
        <form onSubmit={handleAdd} className="space-y-3 text-xs">
          <div>
            <label className={FORM_STYLES.label}>Subject *</label>
            <select required value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })} className={FORM_STYLES.input}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.class?.name ? `${s.class.name} — ` : ''}{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Unit / Chapter Name *</label>
            <input required placeholder="e.g., Quadratic Equations" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Unit Number</label>
              <input type="number" min={1} value={form.chapterNumber} onChange={(e) => setForm({ ...form, chapterNumber: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Allocated Periods</label>
              <input type="number" min={1} value={form.totalPeriods} onChange={(e) => setForm({ ...form, totalPeriods: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Save Unit</Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
};

export const AcademicCalendarPanel: React.FC = () => {
  const [events, setEvents] = useState<any[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'ACADEMIC',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    venue: 'School Campus',
    description: '',
  });

  const load = useCallback(async () => {
    const res = await fetch('/api/v1/academic-calendar', { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      setEvents(json.events || []);
      setCanManage(Boolean(json.canManage));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/v1/academic-calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to add calendar event');
      showToast(`Added "${json.event.title}" to Academic Calendar`, 'success');
      setModalOpen(false);
      setForm((p) => ({ ...p, title: '', description: '' }));
      await load();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/v1/academic-calendar?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('Calendar entry removed', 'success');
      await load();
    }
  };

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#F2545B]" />
            Academic Calendar &amp; Working Days ({events.length})
          </CardTitle>
          <p className="text-xs text-[#6B7280] mt-0.5">School holidays, term exams, working Saturdays, and PTM schedules</p>
        </div>
        {canManage && (
          <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setModalOpen(true)}>
            Add Calendar Event
          </Button>
        )}
      </div>

      <div className="space-y-2 text-xs">
        {events.slice(0, 20).map((ev) => (
          <div key={ev.id} className="p-3 rounded-xl border border-[#ECEEF4] bg-[#FAFBFD] flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-[#14142B]">{ev.title}</span>
                <Badge variant={ev.category === 'HOLIDAY' ? 'danger' : ev.category === 'EXAM' ? 'amber' : 'info'} size="xs">
                  {ev.category}
                </Badge>
              </div>
              <p className="text-[11px] text-[#6B7280] mt-0.5">
                {formatDate(ev.startDate)}{ev.endDate && ev.endDate !== ev.startDate ? ` → ${formatDate(ev.endDate)}` : ''} • {ev.venue || 'Campus'}
              </p>
            </div>
            {canManage && (
              <Button size="sm" variant="danger" onClick={() => handleDelete(ev.id)} leftIcon={<Trash2 className="w-3 h-3" />}>
                Remove
              </Button>
            )}
          </div>
        ))}
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Add Academic Calendar Event">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div>
            <label className={FORM_STYLES.label}>Title *</label>
            <input required placeholder="e.g., Pongal Holidays / Term 1 Exams" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={FORM_STYLES.input}>
                <option value="ACADEMIC">Academic</option>
                <option value="HOLIDAY">Holiday</option>
                <option value="EXAM">Examination</option>
                <option value="WORKING_DAY">Working Saturday</option>
                <option value="PTM">PTM</option>
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Start Date *</label>
              <input type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>End Date</label>
              <input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Notes</label>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Publish Event</Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
};
