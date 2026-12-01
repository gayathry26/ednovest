'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Trophy, Plus, RefreshCw } from 'lucide-react';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { showToast } from '@/components/ui/Toast';
import { FORM_STYLES } from '@/lib/designSystem';
import { formatDate } from '@/lib/formatters';

const HOUSE_STYLES: Record<string, string> = {
  Emerald: 'bg-[#E7F8EE] border-[#A7E6BE] text-[#15803D]',
  Ruby: 'bg-[#FFF0F1] border-[#FBC4C7] text-[#C81E1E]',
  Sapphire: 'bg-[#E6F8FA] border-[#99E1EC] text-[#0E7490]',
  Topaz: 'bg-[#FEF9C3] border-[#FDE047] text-[#A16207]',
};

export const HousePointsPanel: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    studentId: '',
    house: 'Emerald',
    points: '10',
    category: 'ACADEMIC',
    reason: '',
    alsoAddAchievement: false,
  });

  const load = useCallback(async () => {
    const res = await fetch('/api/v1/house-points', { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      setData(json);
      if (!form.studentId && json.students?.[0]?.id) {
        setForm((p) => ({
          ...p,
          studentId: json.students[0].id,
          house: json.students[0].house || 'Emerald',
        }));
      }
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAward = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/v1/house-points', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, points: Number(form.points) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to award house points');
      showToast(`Awarded ${form.points} pts to ${form.house} House!`, 'success');
      setModalOpen(false);
      setForm((p) => ({ ...p, reason: '', alsoAddAchievement: false }));
      await load();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#F2545B]" />
            Inter-House Points Championship &amp; Merit Ledger
          </CardTitle>
          <p className="text-xs text-[#6B7280] mt-0.5">Live house standings aggregated from student achievements, co-curricular awards, and conduct</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={load} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>Refresh</Button>
          {data?.canAward && (
            <Button size="sm" variant="primary" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setModalOpen(true)}>
              Award House Points
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(data?.leaderboard || []).map((h: any, idx: number) => (
          <div key={h.house} className={`p-4 rounded-2xl border ${HOUSE_STYLES[h.house] || 'bg-[#FAFBFD] border-[#ECEEF4]'}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">{h.house} House</span>
              <span className="text-[11px] font-bold">#{idx + 1}</span>
            </div>
            <p className="text-2xl font-black mt-1">{h.totalPoints} pts</p>
            <p className="text-[11px] opacity-80 mt-0.5">{h.entriesCount} awards • {h.memberCount} students</p>
          </div>
        ))}
      </div>

      {data?.records?.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#ECEEF4] text-[#6B7280]">
                <th className="p-2.5 font-semibold">Date</th>
                <th className="p-2.5 font-semibold">Student</th>
                <th className="p-2.5 font-semibold">House</th>
                <th className="p-2.5 font-semibold">Category &amp; Reason</th>
                <th className="p-2.5 font-semibold text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F6FA]">
              {data.records.slice(0, 12).map((r: any) => (
                <tr key={r.id}>
                  <td className="p-2.5 text-[#6B7280]">{formatDate(r.awardedDate)}</td>
                  <td className="p-2.5 font-bold text-[#14142B]">{r.student?.user?.firstName} {r.student?.user?.lastName}</td>
                  <td className="p-2.5"><Badge variant="slate" size="xs">{r.house}</Badge></td>
                  <td className="p-2.5 text-[#14142B]">{r.category}: {r.reason}</td>
                  <td className={`p-2.5 text-right font-black ${r.points >= 0 ? 'text-[#15803D]' : 'text-[#D93D44]'}`}>
                    {r.points >= 0 ? `+${r.points}` : r.points}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Award House Points">
        <form onSubmit={handleAward} className="space-y-3 text-xs">
          <div>
            <label className={FORM_STYLES.label}>Student *</label>
            <select
              required
              value={form.studentId}
              onChange={(e) => {
                const st = (data?.students || []).find((s: any) => s.id === e.target.value);
                setForm({ ...form, studentId: e.target.value, house: st?.house || form.house });
              }}
              className={FORM_STYLES.input}
            >
              {(data?.students || []).map((s: any) => (
                <option key={s.id} value={s.id}>{s.name} ({s.admissionNumber} · {s.house})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={FORM_STYLES.label}>House</label>
              <select value={form.house} onChange={(e) => setForm({ ...form, house: e.target.value })} className={FORM_STYLES.input}>
                {['Emerald', 'Ruby', 'Sapphire', 'Topaz'].map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={FORM_STYLES.input}>
                <option value="ACADEMIC">Academic</option>
                <option value="SPORTS">Sports</option>
                <option value="CULTURAL">Cultural</option>
                <option value="LEADERSHIP">Leadership</option>
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Points</label>
              <input type="number" required value={form.points} onChange={(e) => setForm({ ...form, points: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Reason / Award Title *</label>
            <input required placeholder="e.g., Inter-School Science Quiz Winner" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <label className="flex items-center gap-2 font-semibold text-[#14142B]">
            <input type="checkbox" checked={form.alsoAddAchievement} onChange={(e) => setForm({ ...form, alsoAddAchievement: e.target.checked })} className="accent-[#F2545B]" />
            Also log on Student Digital Achievement Portfolio
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Award Points</Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
};
