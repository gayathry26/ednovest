'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Fingerprint,
  Upload,
  AlertTriangle,
  Bell,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { showToast } from '@/components/ui/Toast';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { FORM_STYLES } from '@/lib/designSystem';

export const BiometricPunchPanel: React.FC<{
  students: Array<{ admissionNumber: string; name: string; className?: string; sectionName?: string }>;
}> = ({ students }) => {
  const [deviceId, setDeviceId] = useState('GATE-BIO-01');
  const [source, setSource] = useState<'BIOMETRIC' | 'RFID'>('BIOMETRIC');
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [lateCutoffTime, setLateCutoffTime] = useState('08:45');
  const [singleIdentifier, setSingleIdentifier] = useState(students[0]?.admissionNumber || '');
  const [singleTime, setSingleTime] = useState('08:25');
  const [bulkLines, setBulkLines] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);

  const fetchLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await fetch('/api/attendance/biometric?limit=25', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
      }
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const submitPunches = async (punches: Array<{ identifier: string; punchTime: string }>) => {
    if (punches.length === 0) {
      showToast('Enter at least one student Admission No. or Employee ID.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/attendance/biometric', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId,
          source,
          dateStr,
          lateCutoffTime,
          punches,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Punch sync failed');
      setLastResult(data);
      showToast(
        `Synced ${data.matchedCount}/${data.processed} punch(es) from ${deviceId}`,
        data.unmatchedCount > 0 ? 'warning' : 'success'
      );
      await fetchLogs();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkSubmit = () => {
    const lines = bulkLines
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const punches = lines.map((line) => {
      const [idPart, timePart] = line.split(',').map((p) => p.trim());
      return {
        identifier: idPart,
        punchTime: timePart ? (timePart.length <= 5 ? `${dateStr} ${timePart}` : timePart) : `${dateStr} 08:20`,
      };
    });
    submitPunches(punches);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Single Device Punch */}
        <Card className="p-5 space-y-4">
          <CardHeader className="p-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Fingerprint className="w-5 h-5 text-[#F2545B]" />
                Biometric / RFID Gate Punch Adapter
              </CardTitle>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Auto-classifies PRESENT vs LATE against the school cutoff time for students, teachers &amp; staff
              </p>
            </div>
          </CardHeader>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className={FORM_STYLES.label}>Terminal / Device ID</label>
              <input
                type="text"
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                className={FORM_STYLES.input}
              />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Capture Mode</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as 'BIOMETRIC' | 'RFID')}
                className={FORM_STYLES.input}
              >
                <option value="BIOMETRIC">Biometric Fingerprint / Face</option>
                <option value="RFID">RFID Smart Card Gate</option>
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Attendance Date</label>
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className={FORM_STYLES.input}
              />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Late Cutoff (HH:MM)</label>
              <input
                type="time"
                value={lateCutoffTime}
                onChange={(e) => setLateCutoffTime(e.target.value)}
                className={FORM_STYLES.input}
              />
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FAFBFD] border border-[#ECEEF4] space-y-3 text-xs">
            <p className="font-bold text-[#14142B]">Record Single Gate Punch</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="sm:col-span-2">
                <select
                  value={singleIdentifier}
                  onChange={(e) => setSingleIdentifier(e.target.value)}
                  className={FORM_STYLES.input}
                >
                  {students.map((s) => (
                    <option key={s.admissionNumber} value={s.admissionNumber}>
                      {s.admissionNumber} — {s.name} ({s.className}-{s.sectionName})
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="time"
                value={singleTime}
                onChange={(e) => setSingleTime(e.target.value)}
                className={FORM_STYLES.input}
              />
            </div>
            <Button
              size="sm"
              variant="primary"
              isLoading={submitting}
              leftIcon={<Fingerprint className="w-4 h-4" />}
              onClick={() =>
                submitPunches([
                  { identifier: singleIdentifier, punchTime: `${dateStr} ${singleTime}` },
                ])
              }
            >
              Ingest Single Punch
            </Button>
          </div>
        </Card>

        {/* Bulk CSV Punch Importer */}
        <Card className="p-5 space-y-4">
          <CardHeader className="p-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Upload className="w-5 h-5 text-[#F2545B]" />
                Batch Device Log Sync (CSV)
              </CardTitle>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Paste terminal export lines: <code>AdmissionNo_or_EmpId, HH:MM</code> (one per line)
              </p>
            </div>
          </CardHeader>

          <textarea
            rows={5}
            value={bulkLines}
            onChange={(e) => setBulkLines(e.target.value)}
            placeholder={`EDV-2026-001, 08:20\nEDV-2026-002, 08:55\nEMP-TCH-01, 08:10`}
            className={`${FORM_STYLES.input} font-mono text-xs`}
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#6B7280]">
              Matches Students by Admission No &amp; Faculty/Staff by Employee ID
            </span>
            <Button
              size="sm"
              variant="primary"
              isLoading={submitting}
              leftIcon={<Upload className="w-3.5 h-3.5" />}
              onClick={handleBulkSubmit}
            >
              Sync Batch Punches
            </Button>
          </div>

          {lastResult?.results?.length > 0 && (
            <div className="p-3 rounded-xl bg-[#FAFBFD] border border-[#ECEEF4] space-y-1.5 max-h-[160px] overflow-y-auto text-xs">
              {lastResult.results.map((r: any, idx: number) => (
                <div key={idx} className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#14142B]">
                    {r.identifier} {r.name ? `(${r.name})` : ''}
                  </span>
                  <Badge
                    variant={r.matchedType === 'UNMATCHED' ? 'danger' : 'success'}
                    size="xs"
                  >
                    {r.message}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Device Logs */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <CardTitle>Recent Biometric &amp; RFID Attendance Logs</CardTitle>
          <Button
            size="sm"
            variant="outline"
            onClick={fetchLogs}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>
        </div>

        {loadingLogs ? (
          <TableSkeleton columns={5} rows={4} />
        ) : logs.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-[#ECEEF4] text-xs text-[#6B7280]">
            No biometric or RFID punches synced yet. Use the adapter above to record a gate punch.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#ECEEF4] text-[#6B7280]">
                  <th className="p-2.5 font-semibold">Date</th>
                  <th className="p-2.5 font-semibold">Student</th>
                  <th className="p-2.5 font-semibold">Class</th>
                  <th className="p-2.5 font-semibold">Mode / Device</th>
                  <th className="p-2.5 font-semibold">Status</th>
                  <th className="p-2.5 font-semibold">Log Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F6FA]">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="p-2.5 font-medium text-[#14142B]">{l.date}</td>
                    <td className="p-2.5">
                      <span className="font-bold text-[#14142B]">{l.studentName}</span>{' '}
                      <span className="text-[#6B7280]">({l.admissionNumber})</span>
                    </td>
                    <td className="p-2.5 text-[#6B7280]">{l.classSection}</td>
                    <td className="p-2.5">
                      <Badge variant="slate" size="xs">
                        {l.source} • {l.deviceId}
                      </Badge>
                    </td>
                    <td className="p-2.5">
                      <Badge
                        variant={l.status === 'PRESENT' ? 'success' : l.status === 'LATE' ? 'amber' : 'danger'}
                        size="xs"
                      >
                        {l.status}
                      </Badge>
                    </td>
                    <td className="p-2.5 text-[#6B7280]">{l.remarks || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

export const ShortageReportPanel: React.FC<{
  classes: Array<{ id: string; name: string; sections: Array<{ id: string; name: string }> }>;
}> = ({ classes }) => {
  const [classId, setClassId] = useState('');
  const [threshold, setThreshold] = useState(75);
  const [periodFilter, setPeriodFilter] = useState<'DAILY' | 'ALL'>('DAILY');
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<any>(null);
  const [sending, setSending] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        threshold: String(threshold),
        periodFilter,
      });
      if (classId) qs.set('classId', classId);
      const res = await fetch(`/api/attendance/shortage?${qs.toString()}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to compute shortage report');
      setReport(json);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [classId, threshold, periodFilter]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleNotifyAllShortage = async () => {
    const flaggedIds = (report?.students || [])
      .filter((s: any) => s.isShortage)
      .map((s: any) => s.studentId);
    if (flaggedIds.length === 0) {
      showToast('No students are currently below the threshold.', 'info');
      return;
    }
    setSending(true);
    try {
      const res = await fetch('/api/attendance/shortage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentIds: flaggedIds, thresholdPercent: threshold }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not dispatch notices');
      showToast(`Dispatched attendance shortage warning to ${json.sent} parent(s).`, 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] font-semibold text-[#14142B]"
          >
            <option value="">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] font-semibold text-[#14142B]"
          >
            <option value={75}>CBSE Norm: 75% Min</option>
            <option value={80}>Strict Norm: 80% Min</option>
            <option value={70}>Relaxed: 70% Min</option>
          </select>

          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value as 'DAILY' | 'ALL')}
            className="h-9 px-3 rounded-xl border border-[#ECEEF4] bg-[#F5F6FA] font-semibold text-[#14142B]"
          >
            <option value="DAILY">Daily Roll Call Only</option>
            <option value="ALL">All Daily + Period Logs</option>
          </select>
        </div>

        <Button
          size="sm"
          variant="primary"
          isLoading={sending}
          disabled={!report?.summary?.shortageCount}
          leftIcon={<Bell className="w-3.5 h-3.5" />}
          onClick={handleNotifyAllShortage}
        >
          Notify All Shortage Parents ({report?.summary?.shortageCount ?? 0})
        </Button>
      </Card>

      {loading ? (
        <TableSkeleton columns={7} rows={5} />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Students Monitored"
              value={report?.summary?.totalStudents ?? 0}
              subtitle={report?.academicYear?.name || 'Active Session'}
              variant="coral"
              icon={<Users className="w-5 h-5" />}
            />
            <StatCard
              title={`Below ${threshold}%`}
              value={report?.summary?.shortageCount ?? 0}
              subtitle="Board compliance risk"
              variant="rose"
              icon={<AlertTriangle className="w-5 h-5" />}
            />
            <StatCard
              title="Critical (<65%)"
              value={report?.summary?.criticalCount ?? 0}
              subtitle="Immediate parent counselling"
              variant="amber"
              icon={<ShieldAlert className="w-5 h-5" />}
            />
            <StatCard
              title={`Compliant (>=${threshold}%)`}
              value={report?.summary?.safeCount ?? 0}
              subtitle="Meeting board norm"
              variant="emerald"
              icon={<CheckCircle2 className="w-5 h-5" />}
            />
          </div>

          <Card className="p-5">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#ECEEF4] text-[#6B7280]">
                    <th className="p-3 font-semibold">Student</th>
                    <th className="p-3 font-semibold">Class</th>
                    <th className="p-3 font-semibold text-center">Present / Total</th>
                    <th className="p-3 font-semibold text-center">Absent / Leave</th>
                    <th className="p-3 font-semibold text-center">Attendance %</th>
                    <th className="p-3 font-semibold text-center">Recovery Needed</th>
                    <th className="p-3 font-semibold">Compliance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5F6FA]">
                  {(report?.students || []).map((s: any) => (
                    <tr
                      key={s.studentId}
                      className={s.isShortage ? 'bg-[#FFF0F1]/40' : 'hover:bg-[#FAFBFD]'}
                    >
                      <td className="p-3">
                        <p className="font-bold text-[#14142B]">{s.name}</p>
                        <p className="text-[11px] text-[#6B7280]">{s.admissionNumber}</p>
                      </td>
                      <td className="p-3 text-[#6B7280]">
                        {s.className}-{s.sectionName}
                      </td>
                      <td className="p-3 text-center font-semibold text-[#14142B]">
                        {s.presentDays + s.lateDays} / {s.totalDays}
                      </td>
                      <td className="p-3 text-center text-[#6B7280]">
                        {s.absentDays}A / {s.leaveDays}L
                      </td>
                      <td className="p-3 text-center">
                        <span
                          className={`font-bold ${
                            s.isShortage ? 'text-[#D93D44]' : 'text-[#15803D]'
                          }`}
                        >
                          {s.totalDays > 0 ? `${s.attendancePercent}%` : '—'}
                        </span>
                      </td>
                      <td className="p-3 text-center text-[#6B7280]">
                        {s.isShortage ? `${s.daysNeeded} present day(s)` : 'On track'}
                      </td>
                      <td className="p-3">
                        <Badge
                          variant={
                            s.riskLevel === 'CRITICAL'
                              ? 'danger'
                              : s.riskLevel === 'WARNING'
                              ? 'amber'
                              : s.riskLevel === 'SAFE'
                              ? 'success'
                              : 'slate'
                          }
                          size="xs"
                        >
                          {s.riskLevel}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
};
