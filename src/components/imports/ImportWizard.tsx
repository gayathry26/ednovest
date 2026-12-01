'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Papa from 'papaparse';
import {
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Play,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { DataTable, Column } from '@/components/ui/DataTable';
import { showToast } from '@/components/ui/Toast';
import { formatDate } from '@/lib/formatters';

const MASTERS = [
  { key: 'STUDENTS', label: 'Students', desc: 'Bulk student roster enrollment' },
  { key: 'STAFF', label: 'Teachers & Staff', desc: 'Faculty & employee onboarding' },
  { key: 'FEES', label: 'Fee Categories', desc: 'Tuition & fee head setup' },
  { key: 'MARKS', label: 'Exam Marks', desc: 'Subject-wise mark sheet import' },
  { key: 'BOOKS', label: 'Library Books', desc: 'ISBN book catalog & copies' },
  { key: 'ROUTES', label: 'Transport Routes', desc: 'School bus routes & endpoints' },
] as const;

export const ImportWizard: React.FC<{ defaultMaster?: string }> = ({ defaultMaster = 'STUDENTS' }) => {
  const [masterType, setMasterType] = useState(defaultMaster);
  const [templates, setTemplates] = useState<Record<string, any>>({});
  const [jobs, setJobs] = useState<any[]>([]);
  const [fileName, setFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<Record<string, any>[]>([]);
  const [preview, setPreview] = useState<any | null>(null);
  const [working, setWorking] = useState(false);

  const loadJobs = useCallback(async () => {
    try {
      const res = await fetch('/api/imports');
      const data = await res.json();
      if (res.ok) {
        setJobs(data.jobs || []);
        setTemplates(data.templates || {});
      }
    } catch {}
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const handleDownloadSample = () => {
    const spec = templates[masterType];
    if (!spec) return;
    const csv = Papa.unparse([spec.sampleRow]);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edvonest_${masterType.toLowerCase()}_template.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${masterType} sample CSV template`, 'info');
  };

  const handleLoadDemoRows = () => {
    const spec = templates[masterType];
    if (!spec) return;
    const rows = [spec.sampleRow];
    setFileName(`sample_${masterType.toLowerCase()}.csv`);
    setParsedRows(rows);
    runPreview(rows, `sample_${masterType.toLowerCase()}.csv`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const rows = (results.data || []) as Record<string, any>[];
        setParsedRows(rows);
        runPreview(rows, file.name);
      },
      error: () => showToast('Failed to parse CSV file', 'error'),
    });
  };

  const runPreview = async (rows: Record<string, any>[], name: string) => {
    if (rows.length === 0) {
      showToast('CSV file contains no data rows', 'warning');
      return;
    }
    setWorking(true);
    try {
      const res = await fetch('/api/imports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masterType, mode: 'PREVIEW', fileName: name, rows }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Validation failed');
      setPreview(data);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setWorking(false);
    }
  };

  const handleCommit = async () => {
    if (parsedRows.length === 0) return;
    setWorking(true);
    try {
      const res = await fetch('/api/imports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masterType, mode: 'COMMIT', fileName, rows: parsedRows }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Import commit failed');
      showToast(`Imported ${data.successCount} record(s) into ${masterType}`, 'success');
      setPreview(null);
      setParsedRows([]);
      setFileName('');
      loadJobs();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setWorking(false);
    }
  };

  const jobColumns: Column<any>[] = [
    {
      key: 'createdAt',
      header: 'Imported On',
      render: (r) => <span className="text-xs text-[#6B7280]">{formatDate(r.createdAt, 'dd MMM yyyy, hh:mm a')}</span>,
    },
    {
      key: 'masterType',
      header: 'Master',
      render: (r) => <Badge variant="cyan" size="xs">{r.masterType}</Badge>,
    },
    { key: 'fileName', header: 'File Name' },
    {
      key: 'successCount',
      header: 'Result',
      render: (r) => (
        <div className="flex items-center gap-2">
          <Badge variant="success" size="xs">{r.successCount} Imported</Badge>
          {r.errorCount > 0 && <Badge variant="danger" size="xs">{r.errorCount} Errors</Badge>}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#14142B] tracking-tight">Bulk CSV Import Wizard</h1>
          <p className="text-sm text-[#6B7280] mt-1">
            Upload CSV spreadsheets for any school master with instant validation preview and per-row error reporting.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          leftIcon={<Download className="w-4 h-4 text-[#F2545B]" />}
          onClick={handleDownloadSample}
        >
          Download {masterType} Template
        </Button>
      </div>

      {/* Step 1: Select Master */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {MASTERS.map((m) => {
          const active = masterType === m.key;
          return (
            <button
              key={m.key}
              type="button"
              onClick={() => {
                setMasterType(m.key);
                setPreview(null);
                setParsedRows([]);
              }}
              className={`p-4 rounded-[18px] text-left transition-all cursor-pointer ${
                active
                  ? 'bg-[#F2545B] text-white shadow-[0_6px_16px_rgba(242,84,91,0.28)]'
                  : 'bg-white text-[#14142B] shadow-[0_4px_20px_rgba(20,20,43,0.06)] hover-lift'
              }`}
            >
              <FileSpreadsheet className={`w-5 h-5 mb-2 ${active ? 'text-white' : 'text-[#F2545B]'}`} />
              <p className="text-xs font-bold">{m.label}</p>
              <p className={`text-[11px] mt-0.5 line-clamp-1 ${active ? 'text-white/80' : 'text-[#6B7280]'}`}>
                {m.desc}
              </p>
            </button>
          );
        })}
      </div>

      {/* Step 2: Upload & Preview */}
      <Card className="space-y-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-[#14142B]">
              Upload {masterType} CSV File
            </h3>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Required columns: <strong>{templates[masterType]?.required?.join(', ') || '...'}</strong>
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <Button variant="soft" size="sm" onClick={handleLoadDemoRows}>
              Load Sample Row
            </Button>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F2545B] hover:bg-[#E0434A] text-white text-xs font-semibold cursor-pointer shadow-[0_4px_14px_rgba(242,84,91,0.28)] transition-all">
              <Upload className="w-3.5 h-3.5" />
              <span>Choose CSV File</span>
              <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>
        </div>

        {preview && (
          <div className="space-y-4 pt-4 border-t border-[#F0F2F7]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Badge variant="cyan" size="sm">File: {fileName}</Badge>
                <Badge variant="success" size="sm">
                  <CheckCircle2 className="w-3 h-3 mr-1" /> {preview.validCount} Valid
                </Badge>
                {preview.errorCount > 0 && (
                  <Badge variant="danger" size="sm">
                    <AlertCircle className="w-3 h-3 mr-1" /> {preview.errorCount} Errors
                  </Badge>
                )}
              </div>
              <Button
                variant="primary"
                size="sm"
                disabled={preview.validCount === 0}
                isLoading={working}
                onClick={handleCommit}
                leftIcon={<Play className="w-3.5 h-3.5" />}
              >
                Commit {preview.validCount} Valid Row(s)
              </Button>
            </div>

            {preview.errors?.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-[#FFF0F1] text-xs text-[#BE123C] space-y-1">
                <p className="font-bold">Validation Error Report:</p>
                {preview.errors.map((err: any, i: number) => (
                  <p key={i}>Row {err.row}: {err.reason}</p>
                ))}
              </div>
            )}

            {preview.previewRows?.length > 0 && (
              <div className="overflow-x-auto rounded-2xl border border-[#ECEEF4]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAFBFD] text-[#6B7280] uppercase">
                    <tr>
                      {Object.keys(preview.previewRows[0]).map((col) => (
                        <th key={col} className="px-4 py-2.5">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F8]">
                    {preview.previewRows.map((row: any, rIdx: number) => (
                      <tr key={rIdx}>
                        {Object.values(row).map((val: any, cIdx: number) => (
                          <td key={cIdx} className="px-4 py-2.5 text-[#14142B]">{String(val ?? '')}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Step 3: Import History */}
      <DataTable
        columns={jobColumns}
        data={jobs}
        searchPlaceholder="Search import history..."
        exportFilename="import_jobs_log"
        emptyMessage="No bulk import jobs recorded yet."
      />
    </div>
  );
};
