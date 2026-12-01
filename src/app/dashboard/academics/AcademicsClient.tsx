'use client';

import React, { useState } from 'react';
import {
  BookOpen,
  Calendar,
  Layers,
  FileText,
  Download,
  Plus,
  Lock,
  CheckCircle2,
  Building2,
  UserPlus,
  Trash2,
} from 'lucide-react';
import { Tabs, TabItem } from '@/components/ui/Tabs';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { showToast } from '@/components/ui/Toast';
import { ModuleHubBanner } from '@/components/ui/ModuleHubBanner';
import { formatDate } from '@/lib/formatters';
import { FORM_STYLES } from '@/lib/designSystem';
import { ClassSectionManagementStudio } from '@/components/academics/ClassSectionManagementStudio';
import { useModuleAction } from '@/lib/useModuleAction';

export const AcademicsClient: React.FC<{
  academicYears: any[];
  classes: any[];
  subjects: any[];
  studyMaterials: any[];
  teachers?: any[];
  initialClassrooms?: any[];
  userRole?: string;
}> = ({
  academicYears,
  classes,
  subjects: initialSubjects,
  studyMaterials,
  teachers = [],
  initialClassrooms = [],
  userRole = 'SCHOOL_ADMIN',
}) => {
  const [activeTab, setActiveTab] = useState('classes');
  const [subjects, setSubjects] = useState<any[]>(initialSubjects);
  const [classrooms, setClassrooms] = useState<any[]>(initialClassrooms);
  const [subjectClassFilter, setSubjectClassFilter] = useState('');

  const isAdmin = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'].includes(userRole);
  const currentYearId = academicYears.find((y) => y.isCurrent)?.id || academicYears[0]?.id || '';

  // Subject Modal
  const [subjectModal, setSubjectModal] = useState(false);
  const [subjectForm, setSubjectForm] = useState({
    name: '',
    code: '',
    classId: classes[0]?.id || '',
    type: 'CORE',
  });

  // Quick Teacher-Subject Allocation Modal
  const [allocModal, setAllocModal] = useState<any | null>(null);
  const [allocForm, setAllocForm] = useState({
    sectionId: '',
    teacherId: teachers[0]?.id || '',
    periodsPerWeek: 5,
  });

  // Classroom Modal
  const [roomModal, setRoomModal] = useState(false);
  const [roomForm, setRoomForm] = useState({
    name: '',
    roomNumber: '',
    roomType: 'CLASSROOM',
    building: 'Main Block',
    floor: 'Ground Floor',
    capacity: 40,
  });

  const [saving, setSaving] = useState(false);

  useModuleAction({
    onTab: (tab) => {
      if (tab === 'classes' || tab === 'sections' || tab === 'faculty' || tab === 'default') {
        setActiveTab('classes');
      }
      if (tab === 'subjects') setActiveTab('subjects');
      if (tab === 'classrooms') setActiveTab('classrooms');
      if (tab === 'materials' || tab === 'syllabus') setActiveTab('materials');
      if (tab === 'years') setActiveTab('years');
    },
  });

  const refreshSubjects = async () => {
    const res = await fetch('/api/subjects', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setSubjects(data.subjects || []);
    }
  };

  const refreshClassrooms = async () => {
    const res = await fetch('/api/classrooms', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setClassrooms(data.classrooms || []);
    }
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/subjects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subjectForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create subject');
      showToast(`Subject "${data.subject.name}" added to ${data.subject.class?.name}`, 'success');
      setSubjectModal(false);
      setSubjectForm({ name: '', code: '', classId: classes[0]?.id || '', type: 'CORE' });
      await refreshSubjects();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSubjectActive = async (sub: any) => {
    try {
      const res = await fetch('/api/subjects', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: sub.id, isActive: !sub.isActive }),
      });
      if (!res.ok) throw new Error('Update failed');
      showToast(`Subject ${!sub.isActive ? 'activated' : 'deactivated'}`, 'success');
      await refreshSubjects();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleAllocateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocModal) return;
    setSaving(true);
    try {
      const res = await fetch('/api/classes/teachers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          academicYearId: currentYearId,
          sectionId: allocForm.sectionId,
          subjectId: allocModal.id,
          teacherId: allocForm.teacherId,
          periodsPerWeek: Number(allocForm.periodsPerWeek) || 5,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Allocation failed');
      showToast(data.message || 'Teacher allocated', 'success');
      setAllocModal(null);
      await refreshSubjects();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/classrooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(roomForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to register classroom');
      showToast(`Registered "${data.classroom.name}" (${data.classroom.roomNumber})`, 'success');
      setRoomModal(false);
      setRoomForm({
        name: '',
        roomNumber: '',
        roomType: 'CLASSROOM',
        building: 'Main Block',
        floor: 'Ground Floor',
        capacity: 40,
      });
      await refreshClassrooms();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleClassroom = async (room: any) => {
    try {
      const res = await fetch('/api/classrooms', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: room.id, isActive: !room.isActive }),
      });
      if (!res.ok) throw new Error('Update failed');
      showToast(`Room "${room.name}" ${!room.isActive ? 'activated' : 'deactivated'}`, 'success');
      await refreshClassrooms();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteClassroom = async (room: any) => {
    try {
      const res = await fetch(`/api/classrooms?id=${encodeURIComponent(room.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cannot delete room');
      showToast(`Deleted "${room.name}"`, 'success');
      await refreshClassrooms();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const filteredSubjects = subjectClassFilter
    ? subjects.filter((s) => s.classId === subjectClassFilter)
    : subjects;

  const tabs: TabItem[] = [
    { id: 'classes', label: 'Classes & Sections', count: classes.length, icon: <Layers className="w-4 h-4" /> },
    { id: 'subjects', label: 'Subject Curriculum', count: subjects.length, icon: <BookOpen className="w-4 h-4" /> },
    { id: 'classrooms', label: 'Classrooms & Labs', count: classrooms.length, icon: <Building2 className="w-4 h-4" /> },
    { id: 'materials', label: 'Study Materials & Syllabus', count: studyMaterials.length, icon: <FileText className="w-4 h-4" /> },
    { id: 'years', label: 'Academic Sessions', count: academicYears.length, icon: <Calendar className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      <ModuleHubBanner moduleId="academics" userRole={userRole} />

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#14142B] tracking-tight flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-[#F2545B]" />
            <span>Academic Management &amp; Centralized Class Architecture</span>
          </h2>
          <p className="text-xs text-[#6B7280] mt-1">
            Configure classes, sections, subjects, teacher-subject allocations, and registered classrooms/labs used across EdvoNest timetables.
          </p>
        </div>
      </div>

      <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

      {/* TAB 1: CLASSES & SECTIONS */}
      {activeTab === 'classes' && (
        <ClassSectionManagementStudio
          initialClasses={classes}
          academicYears={academicYears}
          teachers={teachers}
          userRole={userRole}
        />
      )}

      {/* TAB 2: SUBJECT MANAGEMENT & TEACHER ALLOCATION */}
      {activeTab === 'subjects' && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#14142B]">
                Subject Management &amp; Class Curriculum
              </h3>
              <p className="text-xs text-[#6B7280]">
                Timetable assignment dropdowns load only active subjects mapped to the selected class and teachers allocated below.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={subjectClassFilter}
                onChange={(e) => setSubjectClassFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[#F5F6FA] border border-[#E2E5EE] text-xs font-semibold text-[#14142B]"
              >
                <option value="">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {isAdmin && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => setSubjectModal(true)}
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                >
                  Add Subject
                </Button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAFBFD] text-[#6B7280] font-semibold border-y border-[#ECEEF4]">
                <tr>
                  <th className="p-3">Subject Name</th>
                  <th className="p-3">Code</th>
                  <th className="p-3">Class</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Allocated Teachers</th>
                  <th className="p-3">Status</th>
                  {isAdmin && <th className="p-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F7]">
                {filteredSubjects.map((sub) => {
                  const allocs = sub.teacherAllocations || [];
                  const clsObj = classes.find((c) => c.id === sub.classId);
                  return (
                    <tr key={sub.id} className="hover:bg-[#FAFBFD]">
                      <td className="p-3 font-bold text-[#14142B]">{sub.name}</td>
                      <td className="p-3 font-mono text-[#6B7280]">{sub.code || '—'}</td>
                      <td className="p-3 font-semibold text-[#14142B]">{sub.class?.name || 'Unmapped'}</td>
                      <td className="p-3">
                        <Badge variant="info" size="xs">{sub.type || 'CORE'}</Badge>
                      </td>
                      <td className="p-3">
                        {allocs.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {allocs.map((a: any) => (
                              <Badge key={a.id} variant="purple" size="xs">
                                {a.teacher?.user?.firstName} {a.teacher?.user?.lastName} (Sec {a.section?.name})
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[#A0A4B0]">Not allocated yet</span>
                        )}
                      </td>
                      <td className="p-3">
                        <Badge variant={sub.isActive !== false ? 'success' : 'slate'} size="xs">
                          {sub.isActive !== false ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      {isAdmin && (
                        <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setAllocModal(sub);
                              setAllocForm({
                                sectionId: clsObj?.sections?.[0]?.id || '',
                                teacherId: teachers[0]?.id || '',
                                periodsPerWeek: 5,
                              });
                            }}
                            leftIcon={<UserPlus className="w-3 h-3" />}
                          >
                            Allocate
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleToggleSubjectActive(sub)}
                          >
                            {sub.isActive !== false ? 'Disable' : 'Enable'}
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 3: CLASSROOMS & LABORATORIES MASTER */}
      {activeTab === 'classrooms' && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#14142B]">
                Registered Classrooms &amp; Laboratories
              </h3>
              <p className="text-xs text-[#6B7280]">
                All classrooms and labs available in the Timetable Assignment modal are loaded exclusively from this registry.
              </p>
            </div>
            {isAdmin && (
              <Button
                size="sm"
                variant="primary"
                onClick={() => setRoomModal(true)}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                Register Classroom / Lab
              </Button>
            )}
          </div>

          {classrooms.length === 0 ? (
            <div className="py-10 text-center rounded-2xl bg-[#FAFBFD] border border-dashed border-[#E2E5EE] space-y-2">
              <Building2 className="w-7 h-7 text-[#F2545B] mx-auto" />
              <p className="text-sm font-bold text-[#14142B]">No classrooms registered yet</p>
              <p className="text-xs text-[#6B7280]">
                Register your school classrooms, science labs, computer labs, and activity rooms before scheduling timetables.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAFBFD] text-[#6B7280] font-semibold border-y border-[#ECEEF4]">
                  <tr>
                    <th className="p-3">Room Number</th>
                    <th className="p-3">Room / Lab Name</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Location</th>
                    <th className="p-3">Capacity</th>
                    <th className="p-3">Status</th>
                    {isAdmin && <th className="p-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F2F7]">
                  {classrooms.map((room) => (
                    <tr key={room.id} className="hover:bg-[#FAFBFD]">
                      <td className="p-3 font-mono font-bold text-[#14142B]">{room.roomNumber}</td>
                      <td className="p-3 font-semibold text-[#14142B]">{room.name}</td>
                      <td className="p-3">
                        <Badge variant="info" size="xs">{room.roomType.replace(/_/g, ' ')}</Badge>
                      </td>
                      <td className="p-3 text-[#6B7280]">
                        {room.building || 'Main Block'} · {room.floor || 'Ground Floor'}
                      </td>
                      <td className="p-3 font-semibold text-[#14142B]">{room.capacity} seats</td>
                      <td className="p-3">
                        <Badge variant={room.isActive ? 'success' : 'slate'} size="xs">
                          {room.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      {isAdmin && (
                        <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                          <Button size="sm" variant="outline" onClick={() => handleToggleClassroom(room)}>
                            {room.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => handleDeleteClassroom(room)}
                            leftIcon={<Trash2 className="w-3 h-3" />}
                          >
                            Delete
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 4: STUDY MATERIALS */}
      {activeTab === 'materials' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-[#E7F8EE] text-[#15803D] rounded-xl">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-[#14142B] text-xs">
                    NCERT Mathematics Class 10 — Heights &amp; Trigonometry
                  </h4>
                  <p className="text-xs text-[#6B7280]">Subject: Mathematics • PDF Format • 4.2 MB</p>
                </div>
              </div>
              <Button variant="outline" size="sm" leftIcon={<Download className="w-3.5 h-3.5" />}>
                Download
              </Button>
            </div>
            <p className="text-xs text-[#6B7280] leading-relaxed">
              Complete chapter notes, solved trigonometric formula derivations, and past 10-year CBSE board questions.
            </p>
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-[#E6F8FA] text-[#0E7490] rounded-xl">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-[#14142B] text-xs">
                    Physics Lab Manual &amp; Optics Ray Diagrams
                  </h4>
                  <p className="text-xs text-[#6B7280]">Subject: Science &amp; Tech • PDF Format • 6.8 MB</p>
                </div>
              </div>
              <Button variant="outline" size="sm" leftIcon={<Download className="w-3.5 h-3.5" />}>
                Download
              </Button>
            </div>
            <p className="text-xs text-[#6B7280] leading-relaxed">
              Step-by-step practical experiment procedures, lens formula verification, and circuit diagram guides.
            </p>
          </Card>
        </div>
      )}

      {/* TAB 5: ACADEMIC SESSIONS */}
      {activeTab === 'years' && (
        <Card className="p-5 space-y-4">
          <CardHeader className="p-0">
            <div>
              <CardTitle>Academic Sessions &amp; Year Isolation Ledger</CardTitle>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Past session records are securely locked to prevent accidental overwrite
              </p>
            </div>
          </CardHeader>
          <div className="space-y-3">
            {academicYears.map((ay) => (
              <div
                key={ay.id}
                className={`p-4 rounded-xl border flex items-center justify-between ${
                  ay.isCurrent ? 'bg-[#E7F8EE]/60 border-[#A7E6BE]' : 'bg-[#FAFBFD] border-[#ECEEF4]'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-[#14142B] text-sm">{ay.name.replace(/\?/g, '–')}</h4>
                    {ay.isCurrent && <Badge variant="success">Active Current Session</Badge>}
                    {ay.isLocked && <Badge variant="danger">Locked Historical Session</Badge>}
                  </div>
                  <p className="text-xs text-[#6B7280] mt-1">
                    Duration: {formatDate(ay.startDate)} to {formatDate(ay.endDate)}
                  </p>
                </div>
                <div className="text-right text-xs">
                  {ay.isLocked ? (
                    <span className="flex items-center gap-1 text-[#6B7280] font-medium">
                      <Lock className="w-3.5 h-3.5" /> Read-Only Historical
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-[#15803D] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Open for Enrollments
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* ADD SUBJECT MODAL */}
      <Modal isOpen={subjectModal} onClose={() => setSubjectModal(false)} title="Add Subject to Class Curriculum">
        <form onSubmit={handleCreateSubject} className="space-y-4 text-xs">
          <div>
            <label className={FORM_STYLES.label}>Class *</label>
            <select
              required
              value={subjectForm.classId}
              onChange={(e) => setSubjectForm({ ...subjectForm, classId: e.target.value })}
              className={FORM_STYLES.input}
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Subject Name *</label>
              <input
                type="text"
                required
                placeholder="e.g., Mathematics"
                value={subjectForm.name}
                onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                className={FORM_STYLES.input}
              />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Subject Code</label>
              <input
                type="text"
                placeholder="e.g., MATH-LKG"
                value={subjectForm.code}
                onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
                className={FORM_STYLES.input}
              />
            </div>
          </div>
          <div>
            <label className={FORM_STYLES.label}>Subject Type</label>
            <select
              value={subjectForm.type}
              onChange={(e) => setSubjectForm({ ...subjectForm, type: e.target.value })}
              className={FORM_STYLES.input}
            >
              <option value="CORE">Core Subject</option>
              <option value="LANGUAGE">Language</option>
              <option value="LAB">Practical / Lab</option>
              <option value="ACTIVITY">Co-Curricular / Activity</option>
              <option value="ELECTIVE">Elective</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setSubjectModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Save Subject</Button>
          </div>
        </form>
      </Modal>

      {/* ALLOCATE TEACHER TO SUBJECT & SECTION MODAL */}
      <Modal
        isOpen={Boolean(allocModal)}
        onClose={() => setAllocModal(null)}
        title={`Allocate Teacher — ${allocModal?.name || ''} (${allocModal?.class?.name || ''})`}
      >
        {allocModal && (
          <form onSubmit={handleAllocateTeacher} className="space-y-4 text-xs">
            <div>
              <label className={FORM_STYLES.label}>Section *</label>
              <select
                required
                value={allocForm.sectionId}
                onChange={(e) => setAllocForm({ ...allocForm, sectionId: e.target.value })}
                className={FORM_STYLES.input}
              >
                {(classes.find((c) => c.id === allocModal.classId)?.sections || []).map((s: any) => (
                  <option key={s.id} value={s.id}>Section {s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Active Teacher *</label>
              <select
                required
                value={allocForm.teacherId}
                onChange={(e) => setAllocForm({ ...allocForm, teacherId: e.target.value })}
                className={FORM_STYLES.input}
              >
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.user?.firstName} {t.user?.lastName} ({t.specialization || 'Faculty'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Periods / Week</label>
              <input
                type="number"
                min={1}
                max={15}
                value={allocForm.periodsPerWeek}
                onChange={(e) => setAllocForm({ ...allocForm, periodsPerWeek: Number(e.target.value) })}
                className={FORM_STYLES.input}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setAllocModal(null)}>Cancel</Button>
              <Button type="submit" variant="primary" size="sm" isLoading={saving}>Save Allocation</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* REGISTER CLASSROOM / LAB MODAL */}
      <Modal isOpen={roomModal} onClose={() => setRoomModal(false)} title="Register Classroom / Laboratory">
        <form onSubmit={handleCreateClassroom} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Room Number *</label>
              <input
                type="text"
                required
                placeholder="e.g., R-101 or LAB-PHY-1"
                value={roomForm.roomNumber}
                onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })}
                className={FORM_STYLES.input}
              />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Classroom / Lab Name *</label>
              <input
                type="text"
                required
                placeholder="e.g., Physics Laboratory"
                value={roomForm.name}
                onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                className={FORM_STYLES.input}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Room Type *</label>
              <select
                value={roomForm.roomType}
                onChange={(e) => setRoomForm({ ...roomForm, roomType: e.target.value })}
                className={FORM_STYLES.input}
              >
                <option value="CLASSROOM">Classroom</option>
                <option value="SCIENCE_LAB">Science Laboratory</option>
                <option value="COMPUTER_LAB">Computer Laboratory</option>
                <option value="ACTIVITY_HALL">Activity Room / Hall</option>
                <option value="LIBRARY">Library</option>
                <option value="AUDITORIUM">Auditorium</option>
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Seating Capacity</label>
              <input
                type="number"
                min={5}
                max={300}
                value={roomForm.capacity}
                onChange={(e) => setRoomForm({ ...roomForm, capacity: Number(e.target.value) })}
                className={FORM_STYLES.input}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Building / Block</label>
              <input
                type="text"
                value={roomForm.building}
                onChange={(e) => setRoomForm({ ...roomForm, building: e.target.value })}
                className={FORM_STYLES.input}
              />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Floor</label>
              <input
                type="text"
                value={roomForm.floor}
                onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })}
                className={FORM_STYLES.input}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setRoomModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Register Room</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
