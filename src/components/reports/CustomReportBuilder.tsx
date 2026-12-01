'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Play,
  Save,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Download,
  Mail,
  SlidersHorizontal,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { DataTable, Column } from '@/components/ui/DataTable';
import { showToast } from '@/components/ui/Toast';
import { exportToCSV } from '@/lib/export';
import { FORM_STYLES } from '@/lib/designSystem';

export const CustomReportBuilder: React.FC<{ mode?: 'builder' | 'alerts' }> = ({ mode = 'builder' }) => {
  const [modules, setModules] = useState<Record<string, { label: string; fields: string[] }>>({});
  const [savedReports, setSavedReports] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);

  const [selectedModule, setSelectedModule] = useState('STUDENTS');
  const [selectedFields, setSelectedFields] = useState<string[]>(['admissionNumber', 'name', 'class', 'gender', 'house']);
  const [filterValue, setFilterValue] = useState('');
  const [groupBy, setGroupBy] = useState('NONE');
  const [reportName, setReportName] = useState('');
  const [scheduleCron, setScheduleCron] = useState('NONE');
  const [scheduleEmail, setScheduleEmail] = useState('');

  const [resultRows, setResultRows] = useState<Record<string, any>[]>([]);
  const [groupedRows, setGroupedRows] = useState<Array<{ group: string; count: number }>>([]);
  const [running, setRunning] = useState(false);

  const loadMeta = useCallback(async () => {
    try {
      const res = await fetch('/api/reports/custom');
      const data = await res.json();
      if (res.ok) {
        setModules(data.modules || {});
        setSavedReports(data.savedReports || []);
        setAlerts(data.alerts || []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const handleModuleChange = (mod: string) => {
    setSelectedModule(mod);
    const modFields = modules[mod]?.fields || [];
    setSelectedFields(modFields.slice(0, 5));
    setGroupBy('NONE');
    setResultRows([]);
    setGroupedRows([]);
  };

  const toggleField = (field: string) => {
    setSelectedFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field]
    );
  };

  const handleRun = async (override?: { module: string; fields: string[]; filterValue?: string; groupBy?: string }) => {
    setRunning(true);
    try {
      const payload = override || {
        module: selectedModule,
        fields: selectedFields,
        filterValue,
        groupBy,
      };
      const res = await fetch('/api/reports/custom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'RUN_REPORT', ...payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to run report');
      setResultRows(data.rows || []);
      setGroupedRows(data.grouped || []);
      showToast(`Generated ${data.totalCount} row(s)`, 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleSave = async () => {
    if (!reportName.trim()) {
      showToast('Enter a report name before saving', 'warning');
      return;
    }
    try {
      const res = await fetch('/api/reports/custom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_REPORT',
          name: reportName,
          module: selectedModule,
          fields: selectedFields,
          filterValue,
          groupBy,
          scheduleCron,
          scheduleEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed');
      showToast(
        scheduleCron !== 'NONE'
          ? `Report saved & scheduled (${scheduleCron}) via email adapter`
          : 'Custom report saved',
        'success'
      );
      setReportName('');
      loadMeta();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await fetch('/api/reports/custom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'DELETE_REPORT', id }),
      });
      showToast('Saved report removed', 'info');
      loadMeta();
    } catch {}
  };

  if (mode === 'alerts') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {alerts.map((al) => (
            <Card key={al.id} hoverEffect className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      al.severity === 'HIGH'
                        ? 'bg-[#FFF0F1] text-[#F2545B]'
                        : al.severity === 'MEDIUM'
                          ? 'bg-[#FEF9C3] text-[#A16207]'
                          : 'bg-[#E7F8EE] text-[#15803D]'
                    }`}
                  >
                    {al.severity === 'LOW' ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <AlertTriangle className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <Badge
                      variant={
                        al.severity === 'HIGH' ? 'danger' : al.severity === 'MEDIUM' ? 'pending' : 'success'
                      }
                      size="xs"
                    >
                      {al.module} • {al.severity}
                    </Badge>
                    <p className="text-[11px] text-[#A0A4B0] font-mono mt-0.5">{al.rule}</p>
                  </div>
                </div>
                <span className="text-sm font-bold text-[#F2545B] shrink-0">{al.metric}</span>
              </div>
              <h4 className="text-sm font-bold text-[#14142B] leading-snug">{al.title}</h4>
              <p className="text-xs text-[#6B7280] leading-relaxed">{al.detail}</p>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  const availableFields = modules[selectedModule]?.fields || [];
  const dynamicCols: Column<any>[] =
    resultRows.length > 0
      ? Object.keys(resultRows[0]).map((k) => ({ key: k, header: k }))
      : [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Builder Controls */}
        <Card className="lg:col-span-8 space-y-5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#F2545B]" />
            <h3 className="text-base font-bold text-[#14142B]">Build Custom Report</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Module</label>
              <select
                value={selectedModule}
                onChange={(e) => handleModuleChange(e.target.value)}
                className={FORM_STYLES.select}
              >
                {Object.entries(modules).map(([key, cfg]) => (
                  <option key={key} value={key}>{cfg.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Filter Keyword</label>
              <input
                value={filterValue}
                onChange={(e) => setFilterValue(e.target.value)}
                placeholder="e.g. Class 10, PAID, Chennai"
                className={FORM_STYLES.input}
              />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Group By</label>
              <select
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value)}
                className={FORM_STYLES.select}
              >
                <option value="NONE">No Grouping</option>
                {availableFields.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Field Picker */}
          <div>
            <label className={FORM_STYLES.label}>Fields to Include</label>
            <div className="flex flex-wrap gap-2">
              {availableFields.map((field) => {
                const active = selectedFields.includes(field);
                return (
                  <button
                    key={field}
                    type="button"
                    onClick={() => toggleField(field)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-all ${
                      active ? 'bg-[#F2545B] text-white' : 'bg-[#F5F6FA] text-[#6B7280] hover:text-[#14142B]'
                    }`}
                  >
                    {field}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Save & Schedule */}
          <div className="pt-4 border-t border-[#F0F2F7] grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              value={reportName}
              onChange={(e) => setReportName(e.target.value)}
              placeholder="Report name to save..."
              className={FORM_STYLES.input}
            />
            <select
              value={scheduleCron}
              onChange={(e) => setScheduleCron(e.target.value)}
              className={FORM_STYLES.select}
            >
              <option value="NONE">Schedule: Manual only</option>
              <option value="DAILY">Schedule: Daily Email</option>
              <option value="WEEKLY">Schedule: Weekly Email</option>
              <option value="MONTHLY">Schedule: Monthly Email</option>
            </select>
            <input
              value={scheduleEmail}
              onChange={(e) => setScheduleEmail(e.target.value)}
              placeholder="Recipient email (optional)"
              className={FORM_STYLES.input}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button isLoading={running} onClick={() => handleRun()} leftIcon={<Play className="w-3.5 h-3.5" />}>
              Run Report
            </Button>
            <Button variant="outline" onClick={handleSave} leftIcon={<Save className="w-3.5 h-3.5 text-[#F2545B]" />}>
              Save &amp; Schedule
            </Button>
            {resultRows.length > 0 && (
              <Button
                variant="soft"
                onClick={() => {
                  exportToCSV(resultRows, `EDVONEST_Custom_${selectedModule}`);
                  showToast('Exported custom report CSV', 'success');
                }}
                leftIcon={<Download className="w-3.5 h-3.5" />}
              >
                Export CSV ({resultRows.length})
              </Button>
            )}
          </div>
        </Card>

        {/* Saved Reports Library */}
        <Card className="lg:col-span-4 space-y-3">
          <h3 className="text-base font-bold text-[#14142B]">Saved Reports ({savedReports.length})</h3>
          {savedReports.length === 0 ? (
            <p className="text-xs text-[#A0A4B0] py-6 text-center">No saved custom reports yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {savedReports.map((rep) => (
                <div key={rep.id} className="p-3 rounded-2xl bg-[#FAFBFD] space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#14142B] truncate">{rep.name}</p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <Badge variant="cyan" size="xs">{rep.module}</Badge>
                        {rep.scheduleCron && rep.scheduleCron !== 'NONE' && (
                          <Badge variant="lavender" size="xs">
                            <Mail className="w-2.5 h-2.5 mr-1" /> {rep.scheduleCron}
                          </Badge>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(rep.id)}
                      className="text-[#A0A4B0] hover:text-[#F2545B] p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      const fields = JSON.parse(rep.fieldsJson || '[]');
                      const filters = JSON.parse(rep.filtersJson || '{}');
                      setSelectedModule(rep.module);
                      setSelectedFields(fields);
                      setFilterValue(filters.filterValue || '');
                      setGroupBy(rep.groupBy || 'NONE');
                      handleRun({ module: rep.module, fields, filterValue: filters.filterValue, groupBy: rep.groupBy });
                    }}
                  >
                    Run Saved Report
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Group By Summary */}
      {groupedRows.length > 0 && (
        <Card className="space-y-3">
          <h4 className="text-sm font-bold text-[#14142B]">Grouped Summary ({groupBy})</h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {groupedRows.map((g) => (
              <div key={g.group} className="p-3.5 rounded-2xl bg-[#F5F6FA]">
                <p className="text-xs text-[#6B7280] truncate">{g.group}</p>
                <p className="text-xl font-bold text-[#F2545B] mt-0.5 tabular-nums">{g.count}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Results DataTable */}
      {resultRows.length > 0 && (
        <DataTable
          columns={dynamicCols}
          data={resultRows}
          searchPlaceholder="Filter output rows..."
          exportFilename={`custom_report_${selectedModule.toLowerCase()}`}
        />
      )}
    </div>
  );
};
