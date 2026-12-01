'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { FileText, Printer, Plus, Trash2, Eye } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';
import { FORM_STYLES } from '@/lib/designSystem';
import {
  DOCUMENT_CATEGORIES,
  SCHOOL_BOARDS,
  renderDocumentHtml,
  SAMPLE_DOC_VARIABLES,
} from '@/lib/documents/templateEngine';

export const DocumentTemplatesClient: React.FC = () => {
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [boardFilter, setBoardFilter] = useState('ALL');
  const [selected, setSelected] = useState<any | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    id: '',
    code: '',
    name: '',
    category: 'CERTIFICATE',
    board: 'CBSE',
    headerHtml: '<h2 style="margin:0;color:#14142B;">{{schoolName}}</h2><p style="margin:4px 0 0;font-size:12px;color:#6B7280;">{{schoolAddress}} • {{affiliationNo}}</p>',
    bodyHtml: '<p>This is to certify that <strong>{{studentName}}</strong> (Admission No: <strong>{{admissionNo}}</strong>) is a bonafide student of <strong>{{className}}</strong> for academic year <strong>{{academicYear}}</strong>.</p>',
    footerHtml: 'Issued on {{issueDate}} • Principal: {{principalName}}',
    isDefault: false,
  });

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/documents/templates?category=${categoryFilter}&board=${boardFilter}`);
      const data = await res.json();
      if (res.ok) {
        setTemplates(data.templates || []);
        if (!selected && data.templates?.[0]) {
          setSelected(data.templates[0]);
        }
      }
    } catch {
      showToast('Failed to load document templates', 'error');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, boardFilter, selected]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/documents/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save template');
      showToast('Document template saved', 'success');
      setEditModalOpen(false);
      setSelected(data.template);
      loadTemplates();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/documents/templates?id=${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      showToast('Template deleted', 'info');
      setSelected(null);
      loadTemplates();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handlePrintPdf = (tpl: any) => {
    const html = renderDocumentHtml(tpl, SAMPLE_DOC_VARIABLES);
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) {
      showToast('Please allow pop-ups to print or save as PDF', 'warning');
      return;
    }
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${tpl.name} — EdvoNest</title>
          <style>@media print { body { margin: 0; } }</style>
        </head>
        <body style="background:#F5F6FA;padding:24px;">
          ${html}
          <script>window.onload = function(){ window.print(); }</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#14142B] tracking-tight">Document Template Engine</h1>
          <p className="text-sm text-[#6B7280] mt-1">
            Board-wise letterheads, certificates, fee receipts, and report cards (CBSE, ICSE, Tamil Nadu State/Matriculation) with instant Print / PDF export.
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={() => {
            setForm({
              id: '',
              code: '',
              name: '',
              category: 'CERTIFICATE',
              board: 'CBSE',
              headerHtml: '<h2 style="margin:0;color:#14142B;">{{schoolName}}</h2><p style="margin:4px 0 0;font-size:12px;color:#6B7280;">{{schoolAddress}} • {{affiliationNo}}</p>',
              bodyHtml: '<p>This is to certify that <strong>{{studentName}}</strong> ({{admissionNo}}) of <strong>{{className}}</strong>...</p>',
              footerHtml: 'Issued on {{issueDate}} • {{principalName}}',
              isDefault: false,
            });
            setEditModalOpen(true);
          }}
        >
          New Template
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2 rounded-full bg-white shadow-[0_2px_10px_rgba(20,20,43,0.05)] text-xs font-semibold text-[#14142B] border border-[#ECEEF4]"
        >
          <option value="ALL">All Categories</option>
          {DOCUMENT_CATEGORIES.map((c) => (
            <option key={c.key} value={c.key}>{c.label}</option>
          ))}
        </select>

        <select
          value={boardFilter}
          onChange={(e) => setBoardFilter(e.target.value)}
          className="px-3.5 py-2 rounded-full bg-white shadow-[0_2px_10px_rgba(20,20,43,0.05)] text-xs font-semibold text-[#14142B] border border-[#ECEEF4]"
        >
          <option value="ALL">All Boards</option>
          {SCHOOL_BOARDS.map((b) => (
            <option key={b.key} value={b.key}>{b.label}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={4} columns={3} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Template List */}
          <div className="lg:col-span-5 space-y-3">
            {templates.map((tpl) => {
              const isSelected = selected?.id === tpl.id;
              return (
                <Card
                  key={tpl.id}
                  hoverEffect
                  onClick={() => setSelected(tpl)}
                  className={`p-4 cursor-pointer border-2 transition-all ${
                    isSelected ? 'border-[#F2545B]' : 'border-transparent'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-[#FFF0F1] text-[#F2545B] flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-[#14142B]">{tpl.name}</p>
                        <p className="text-[11px] text-[#6B7280] font-mono">{tpl.code}</p>
                      </div>
                    </div>
                    <Badge variant="cyan" size="xs">{tpl.board}</Badge>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <Badge variant="lavender" size="xs">{tpl.category}</Badge>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          setForm({
                            id: tpl.id,
                            code: tpl.code,
                            name: tpl.name,
                            category: tpl.category,
                            board: tpl.board,
                            headerHtml: tpl.headerHtml,
                            bodyHtml: tpl.bodyHtml,
                            footerHtml: tpl.footerHtml,
                            isDefault: tpl.isDefault,
                          });
                          setEditModalOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(tpl.id);
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5 text-[#F2545B]" />
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Live Rendered Preview */}
          <Card className="lg:col-span-7 space-y-4">
            {selected ? (
              <>
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#F0F2F7]">
                  <div className="flex items-center gap-2">
                    <Eye className="w-4 h-4 text-[#F2545B]" />
                    <h3 className="text-sm font-bold text-[#14142B]">
                      Live Preview — {selected.name}
                    </h3>
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<Printer className="w-4 h-4" />}
                    onClick={() => handlePrintPdf(selected)}
                  >
                    Print / Save PDF
                  </Button>
                </div>

                <div
                  className="bg-[#F5F6FA] p-4 rounded-2xl overflow-auto"
                  dangerouslySetInnerHTML={{
                    __html: renderDocumentHtml(selected, SAMPLE_DOC_VARIABLES),
                  }}
                />
              </>
            ) : (
              <p className="text-sm text-[#6B7280] py-12 text-center">
                Select a template on the left to preview and print.
              </p>
            )}
          </Card>
        </div>
      )}

      {/* Template Editor Modal */}
      <Modal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title={form.id ? 'Edit Document Template' : 'Create Document Template'}
        subtitle="Variables: {{schoolName}}, {{studentName}}, {{admissionNo}}, {{className}}, {{amountPaid}}, {{gradeSummary}}"
        maxWidth="2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Template Code *</label>
              <input
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="e.g. TN_BONAFIDE_01"
                className={FORM_STYLES.input}
                required
              />
            </div>
            <div>
              <label className={FORM_STYLES.label}>Template Name *</label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="TN Matriculation Bonafide Certificate"
                className={FORM_STYLES.input}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={FORM_STYLES.label}>Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={FORM_STYLES.select}
              >
                {DOCUMENT_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={FORM_STYLES.label}>Board Layout</label>
              <select
                value={form.board}
                onChange={(e) => setForm({ ...form, board: e.target.value })}
                className={FORM_STYLES.select}
              >
                {SCHOOL_BOARDS.map((b) => (
                  <option key={b.key} value={b.key}>{b.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={FORM_STYLES.label}>Header HTML</label>
            <textarea
              rows={2}
              value={form.headerHtml}
              onChange={(e) => setForm({ ...form, headerHtml: e.target.value })}
              className={FORM_STYLES.input}
            />
          </div>
          <div>
            <label className={FORM_STYLES.label}>Body HTML *</label>
            <textarea
              rows={4}
              value={form.bodyHtml}
              onChange={(e) => setForm({ ...form, bodyHtml: e.target.value })}
              className={FORM_STYLES.input}
              required
            />
          </div>
          <div>
            <label className={FORM_STYLES.label}>Footer HTML</label>
            <textarea
              rows={2}
              value={form.footerHtml}
              onChange={(e) => setForm({ ...form, footerHtml: e.target.value })}
              className={FORM_STYLES.input}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditModalOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Save Template</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
