'use client';

import React, { useEffect, useState } from 'react';
import { FolderOpen, FileText, Plus, ExternalLink, Loader2, CheckCircle2 } from 'lucide-react';
import { useRbac } from '@/components/rbac/RbacProvider';

interface MaterialRow {
  id: string;
  title: string;
  chapterName: string | null;
  description: string | null;
  fileUrl: string | null;
  fileType: string;
  createdAt: string;
  subject?: {
    id: string;
    name: string;
    code: string;
    class?: { id: string; name: string };
  };
}

interface SubjectOption {
  id: string;
  name: string;
  code: string;
}

export const StudyMaterialsClient: React.FC = () => {
  const { can } = useRbac();
  const [materials, setMaterials] = useState<MaterialRow[]>([]);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    subjectId: '',
    title: '',
    chapterName: '',
    fileType: 'PDF',
    fileUrl: '',
    description: '',
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [matRes, subRes] = await Promise.all([
        fetch('/api/study-materials', { cache: 'no-store' }),
        fetch('/api/teachers/my-subjects', { cache: 'no-store' }),
      ]);
      const matJson = await matRes.json();
      if (matRes.ok) setMaterials(matJson.materials || []);
      if (subRes.ok) {
        const subJson = await subRes.json();
        const list = (subJson.subjects || []).map((s: any) => ({
          id: s.id,
          name: s.name,
          code: s.code,
        }));
        setSubjects(list);
        if (list.length > 0 && !form.subjectId) {
          setForm((prev) => ({ ...prev, subjectId: list[0].id }));
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch('/api/study-materials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to add study material');
      setMessage('Study material published successfully.');
      setForm((prev) => ({ ...prev, title: '', chapterName: '', fileUrl: '', description: '' }));
      setShowForm(false);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save material');
    } finally {
      setSaving(false);
    }
  };

  const canCreate = can(['study_materials.create', 'academics.create']);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-[24px] p-6 shadow-[0_6px_24px_rgba(20,20,43,0.04)] border border-[#F0F2F7] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#FFF0F1] text-[#F2545B]">
            <FolderOpen className="w-3.5 h-3.5" />
            Learning Resources
          </span>
          <h1 className="text-2xl font-bold text-[#14142B] tracking-tight">Study Materials & Notes</h1>
          <p className="text-sm text-[#6B7280]">
            Share revision sheets, chapter notes, worksheets, and reference links with your students.
          </p>
        </div>

        {canCreate && (
          <button
            onClick={() => setShowForm((s) => !s)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold shadow-[0_6px_16px_rgba(242,84,91,0.28)] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {showForm ? 'Close Form' : 'Upload Study Material'}
          </button>
        )}
      </div>

      {message && (
        <div className="bg-[#DCFCE7] text-[#15803D] rounded-2xl px-4 py-3 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {message}
        </div>
      )}
      {error && (
        <div className="bg-[#FFF0F1] text-[#E0434A] rounded-2xl px-4 py-3 text-xs font-semibold">
          {error}
        </div>
      )}

      {showForm && canCreate && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-[24px] p-6 border border-[#F0F2F7] shadow-[0_6px_24px_rgba(20,20,43,0.04)] space-y-4"
        >
          <h3 className="text-base font-bold text-[#14142B]">Add Study Material</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#6B7280] mb-1">Subject</label>
              <select
                required
                value={form.subjectId}
                onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F6FA] text-xs font-medium text-[#14142B] outline-none focus:ring-2 focus:ring-[#F2545B]"
              >
                <option value="">Select Subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280] mb-1">Title</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Chapter 3 Revision Worksheet"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F6FA] text-xs text-[#14142B] outline-none focus:ring-2 focus:ring-[#F2545B]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280] mb-1">Type</label>
              <select
                value={form.fileType}
                onChange={(e) => setForm({ ...form, fileType: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F6FA] text-xs font-medium text-[#14142B] outline-none focus:ring-2 focus:ring-[#F2545B]"
              >
                {['PDF', 'WORKSHEET', 'DOCX', 'PPTX', 'VIDEO', 'LINK'].map((ft) => (
                  <option key={ft} value={ft}>
                    {ft}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#6B7280] mb-1">Chapter / Unit</label>
              <input
                value={form.chapterName}
                onChange={(e) => setForm({ ...form, chapterName: e.target.value })}
                placeholder="Optional unit name"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F6FA] text-xs text-[#14142B] outline-none focus:ring-2 focus:ring-[#F2545B]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280] mb-1">Resource Link / URL</label>
              <input
                value={form.fileUrl}
                onChange={(e) => setForm({ ...form, fileUrl: e.target.value })}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F6FA] text-xs text-[#14142B] outline-none focus:ring-2 focus:ring-[#F2545B]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-full bg-[#F5F6FA] text-xs font-semibold text-[#6B7280] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-full bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Publishing...' : 'Publish Material'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="bg-white rounded-[24px] p-12 flex items-center justify-center gap-3 text-sm text-[#6B7280]">
          <Loader2 className="w-5 h-5 animate-spin text-[#F2545B]" />
          Loading study materials...
        </div>
      ) : materials.length === 0 ? (
        <div className="bg-white rounded-[24px] p-12 text-center border border-[#F0F2F7] space-y-2">
          <FileText className="w-10 h-10 text-[#A0A4B0] mx-auto" />
          <h3 className="text-base font-bold text-[#14142B]">No Study Materials Yet</h3>
          <p className="text-sm text-[#6B7280]">Upload revision notes or worksheets to share with students.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {materials.map((m) => (
            <div
              key={m.id}
              className="bg-white rounded-[22px] p-5 border border-[#F0F2F7] shadow-[0_4px_18px_rgba(20,20,43,0.03)] space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-[#FFF0F1] text-[#F2545B]">
                  {m.fileType}
                </span>
                {m.subject && (
                  <span className="text-[11px] font-semibold text-[#6B7280]">
                    {m.subject.class?.name ? `${m.subject.class.name} • ` : ''}
                    {m.subject.name}
                  </span>
                )}
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#14142B]">{m.title}</h3>
                {m.chapterName && (
                  <p className="text-xs text-[#6B7280] mt-0.5">{m.chapterName}</p>
                )}
              </div>
              {m.fileUrl && (
                <a
                  href={m.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F2545B] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Resource
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
