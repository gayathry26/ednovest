'use client';

import React, { useState } from 'react';
import {
  Users,
  School,
  Trophy,
  ShieldAlert,
  HeartPulse,
  GraduationCap,
  Plus,
} from 'lucide-react';
import { Card, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { showToast } from '@/components/ui/Toast';
import { FORM_STYLES } from '@/lib/designSystem';
import { formatDate } from '@/lib/formatters';

export const StudentLifecycle360Section: React.FC<{
  student: any;
  canEdit: boolean;
}> = ({ student, canEdit }) => {
  const [guardians, setGuardians] = useState<any[]>(student.parents || []);
  const [prevSchools, setPrevSchools] = useState<any[]>(student.previousSchools || []);
  const [guardianModal, setGuardianModal] = useState(false);
  const [schoolModal, setSchoolModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [gForm, setGForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    relation: 'Father',
    occupation: 'Professional',
  });

  const [sForm, setSForm] = useState({
    schoolName: '',
    board: 'CBSE',
    lastClassAttended: '',
    yearOfLeaving: '',
    tcNumber: '',
    percentageOrGrade: '',
  });

  const housePointsTotal = (student.housePoints || []).reduce(
    (sum: number, p: any) => sum + (p.points || 0),
    0
  );

  const handleLinkGuardian = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/students/${student.id}/lifecycle-records`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'LINK_GUARDIAN', ...gForm }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not link guardian');
      setGuardians((prev) => {
        const exists = prev.some((p) => p.id === data.guardianLink.id);
        return exists ? prev : [...prev, data.guardianLink];
      });
      showToast('Guardian linked to student profile!', 'success');
      setGuardianModal(false);
      setGForm({ firstName: '', lastName: '', email: '', phone: '', relation: 'Father', occupation: 'Professional' });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPrevSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/students/${student.id}/lifecycle-records`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ADD_PREVIOUS_SCHOOL', ...sForm }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save previous school');
      setPrevSchools((prev) => [data.previousSchool, ...prev]);
      showToast('Previous school record added!', 'success');
      setSchoolModal(false);
      setSForm({ schoolName: '', board: 'CBSE', lastClassAttended: '', yearOfLeaving: '', tcNumber: '', percentageOrGrade: '' });
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Guardians & Family Linking */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Users className="w-4 h-4 text-[#F2545B]" />
              Linked Guardians ({guardians.length})
            </CardTitle>
            {canEdit && (
              <Button size="sm" variant="outline" leftIcon={<Plus className="w-3 h-3" />} onClick={() => setGuardianModal(true)}>
                Link Guardian
              </Button>
            )}
          </div>
          {guardians.length === 0 ? (
            <p className="text-xs text-[#6B7280]">No portal guardian accounts linked yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {guardians.map((g: any) => (
                <div key={g.id} className="p-3 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] flex items-center justify-between">
                  <div>
                    <p className="font-bold text-[#14142B]">
                      {g.parent?.user?.firstName} {g.parent?.user?.lastName}
                    </p>
                    <p className="text-[11px] text-[#6B7280]">
                      {g.parent?.relation || 'Guardian'} • {g.parent?.user?.email} • {g.parent?.phone || g.parent?.user?.phone || '-'}
                    </p>
                  </div>
                  {g.isPrimary && <Badge variant="success" size="xs">Primary</Badge>}
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Previous School & Academic History */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-sm">
              <School className="w-4 h-4 text-[#F2545B]" />
              Previous School Records ({prevSchools.length})
            </CardTitle>
            {canEdit && (
              <Button size="sm" variant="outline" leftIcon={<Plus className="w-3 h-3" />} onClick={() => setSchoolModal(true)}>
                Add Record
              </Button>
            )}
          </div>
          {prevSchools.length === 0 ? (
            <p className="text-xs text-[#6B7280]">
              {student.previousSchool ? `Prior institution: ${student.previousSchool}` : 'No previous school records logged.'}
            </p>
          ) : (
            <div className="space-y-2 text-xs">
              {prevSchools.map((ps: any) => (
                <div key={ps.id} className="p-3 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4]">
                  <p className="font-bold text-[#14142B]">{ps.schoolName} ({ps.board})</p>
                  <p className="text-[11px] text-[#6B7280]">
                    {ps.lastClassAttended ? `Last Class: ${ps.lastClassAttended} • ` : ''}
                    {ps.yearOfLeaving ? `Year: ${ps.yearOfLeaving} • ` : ''}
                    {ps.tcNumber ? `TC #${ps.tcNumber}` : ''}
                    {ps.percentageOrGrade ? ` • Score: ${ps.percentageOrGrade}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Connected Lifecycle Summary Strip: House Points, Discipline, Health, Alumni */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <Card className="p-4 space-y-1.5">
          <div className="flex items-center gap-2 font-bold text-[#14142B]">
            <Trophy className="w-4 h-4 text-[#F2545B]" />
            House Points ({student.house || 'Emerald'})
          </div>
          <p className="text-xl font-black text-[#14142B]">{housePointsTotal} pts</p>
          <p className="text-[11px] text-[#6B7280]">{(student.achievements || []).length} achievements • {(student.housePoints || []).length} point entries</p>
        </Card>

        <Card className="p-4 space-y-1.5">
          <div className="flex items-center gap-2 font-bold text-[#14142B]">
            <ShieldAlert className="w-4 h-4 text-[#F2545B]" />
            Discipline &amp; Behaviour
          </div>
          <p className="text-xl font-black text-[#14142B]">{(student.disciplineIncidents || []).length}</p>
          <p className="text-[11px] text-[#6B7280]">
            {(student.disciplineIncidents || []).filter((d: any) => d.status !== 'RESOLVED').length} open case(s)
          </p>
        </Card>

        <Card className="p-4 space-y-1.5">
          <div className="flex items-center gap-2 font-bold text-[#14142B]">
            <HeartPulse className="w-4 h-4 text-[#F2545B]" />
            Health &amp; Medical Room
          </div>
          <p className="text-sm font-bold text-[#14142B]">
            Blood Group: {student.healthProfile?.bloodGroup || student.bloodGroup || 'O+'}
          </p>
          <p className="text-[11px] text-[#6B7280]">
            {(student.clinicVisits || []).length} clinic visit(s) • Allergies: {student.healthProfile?.allergies || 'None'}
          </p>
        </Card>

        <Card className="p-4 space-y-1.5">
          <div className="flex items-center gap-2 font-bold text-[#14142B]">
            <GraduationCap className="w-4 h-4 text-[#F2545B]" />
            Lifecycle / Alumni Status
          </div>
          <Badge variant={student.alumniRecord ? 'info' : 'success'} size="xs">
            {student.alumniRecord ? `ALUMNI (Batch ${student.alumniRecord.graduationYear})` : student.lifecycleStage || 'ACTIVE_ENROLLMENT'}
          </Badge>
          {student.alumniRecord?.currentPursuit && (
            <p className="text-[11px] text-[#6B7280] mt-1">{student.alumniRecord.currentPursuit}</p>
          )}
          {!student.alumniRecord && student.admissionDate && (
            <p className="text-[11px] text-[#6B7280] mt-1">Admitted {formatDate(student.admissionDate)}</p>
          )}
        </Card>
      </div>

      {/* Link Guardian Modal */}
      <Modal isOpen={guardianModal} onClose={() => setGuardianModal(false)} title="Link Guardian Account">
        <form onSubmit={handleLinkGuardian} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>First Name *</label>
              <input required value={gForm.firstName} onChange={(e) => setGForm({ ...gForm, firstName: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Last Name</label>
              <input value={gForm.lastName} onChange={(e) => setGForm({ ...gForm, lastName: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Email * (links existing parent if found)</label>
              <input type="email" required value={gForm.email} onChange={(e) => setGForm({ ...gForm, email: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Phone</label>
              <input value={gForm.phone} onChange={(e) => setGForm({ ...gForm, phone: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Relation</label>
              <select value={gForm.relation} onChange={(e) => setGForm({ ...gForm, relation: e.target.value })} className={FORM_STYLES.input}>
                <option value="Father">Father</option>
                <option value="Mother">Mother</option>
                <option value="Guardian">Legal Guardian</option>
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Occupation</label>
              <input value={gForm.occupation} onChange={(e) => setGForm({ ...gForm, occupation: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setGuardianModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Link Guardian</Button>
          </div>
        </form>
      </Modal>

      {/* Previous School Modal */}
      <Modal isOpen={schoolModal} onClose={() => setSchoolModal(false)} title="Add Previous School Record">
        <form onSubmit={handleAddPrevSchool} className="space-y-3 text-xs">
          <div>
            <label className={FORM_STYLES.label}>School Name *</label>
            <input required value={sForm.schoolName} onChange={(e) => setSForm({ ...sForm, schoolName: e.target.value })} className={FORM_STYLES.input} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Board</label>
              <input value={sForm.board} onChange={(e) => setSForm({ ...sForm, board: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Last Class</label>
              <input placeholder="Class 9" value={sForm.lastClassAttended} onChange={(e) => setSForm({ ...sForm, lastClassAttended: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Year Left</label>
              <input placeholder="2025" value={sForm.yearOfLeaving} onChange={(e) => setSForm({ ...sForm, yearOfLeaving: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>TC Number</label>
              <input value={sForm.tcNumber} onChange={(e) => setSForm({ ...sForm, tcNumber: e.target.value })} className={FORM_STYLES.input} />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Percentage / Grade</label>
              <input placeholder="88% / A2" value={sForm.percentageOrGrade} onChange={(e) => setSForm({ ...sForm, percentageOrGrade: e.target.value })} className={FORM_STYLES.input} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setSchoolModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Save Record</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
