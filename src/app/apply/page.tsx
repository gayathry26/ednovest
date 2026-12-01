'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { CheckCircle2, FileUp, CreditCard, ArrowLeft } from 'lucide-react';
import { EdvoNestLogo } from '@/components/ui/EdvoNestLogo';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { FORM_STYLES } from '@/lib/designSystem';

export default function PublicApplyPage() {
  const [seats, setSeats] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<{ applicationNo: string; feePaymentRef?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    studentName: '',
    dob: '2016-06-15',
    gender: 'FEMALE',
    applyingClass: 'Class 1',
    boardPreference: 'CBSE',
    quotaCategory: 'GENERAL',
    parentName: '',
    parentPhone: '',
    parentEmail: '',
    leadSource: 'WEBSITE',
    documents: ['Birth Certificate', 'Passport Photo'],
    payApplicationFee: true,
    paymentMethod: 'UPI',
  });

  useEffect(() => {
    fetch('/api/public/apply')
      .then((r) => r.json())
      .then((d) => {
        if (d.seats?.length) {
          setSeats(d.seats);
          setForm((prev) => ({ ...prev, applyingClass: d.seats[0].className }));
        }
      })
      .catch(() => {});
  }, []);

  const selectedSeat = seats.find((s) => s.className === form.applyingClass);
  const appFee = selectedSeat?.applicationFee ?? 500;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/public/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Submission failed');
      setSubmitted({ applicationNo: json.applicationNo, feePaymentRef: json.feePaymentRef });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F6FA] py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <EdvoNestLogo variant="full" size="md" showTagline={true} />
          <Link href="/login" className="text-xs font-semibold text-[#6B7280] hover:text-[#F2545B] inline-flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Staff &amp; Parent Login
          </Link>
        </div>

        {submitted ? (
          <Card className="p-8 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-[#DCFCE7] text-[#15803D] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-bold text-[#14142B]">Application Submitted!</h1>
            <p className="text-sm text-[#6B7280] max-w-md mx-auto">
              Thank you for applying to EdvoNest Academy (Session 2026–2027). Your application has been received and logged in our Admissions office.
            </p>
            <div className="inline-flex flex-col sm:flex-row items-center gap-3 p-4 rounded-2xl bg-[#F5F6FA] text-sm">
              <span>Application No: <strong className="text-[#F2545B] font-mono">{submitted.applicationNo}</strong></span>
              {submitted.feePaymentRef && (
                <span>Fee Receipt Ref: <strong className="text-[#15803D] font-mono">{submitted.feePaymentRef}</strong></span>
              )}
            </div>
            <div className="pt-2">
              <Button onClick={() => setSubmitted(null)}>Submit Another Application</Button>
            </div>
          </Card>
        ) : (
          <Card className="p-6 sm:p-8 space-y-6">
            <div>
              <Badge variant="coral" size="sm">Online Admissions 2026–2027</Badge>
              <h1 className="text-2xl font-bold text-[#14142B] mt-2">
                Online Admission Enquiry &amp; Application Form
              </h1>
              <p className="text-sm text-[#6B7280] mt-1">
                Apply for LKG to Class 12 (CBSE, ICSE &amp; Tamil Nadu State Board / Matriculation).
              </p>
            </div>

            {error && (
              <div className="p-3.5 rounded-2xl bg-[#FFF0F1] text-xs font-semibold text-[#BE123C]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={FORM_STYLES.label}>Student Full Name *</label>
                  <input value={form.studentName} onChange={(e) => setForm({ ...form, studentName: e.target.value })} className={FORM_STYLES.input} required />
                </div>
                <div>
                  <label className={FORM_STYLES.label}>Date of Birth *</label>
                  <input type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} className={FORM_STYLES.input} required />
                </div>
                <div>
                  <label className={FORM_STYLES.label}>Applying for Class *</label>
                  <select value={form.applyingClass} onChange={(e) => setForm({ ...form, applyingClass: e.target.value })} className={FORM_STYLES.select}>
                    {(seats.length > 0 ? seats.map((s) => s.className) : ['LKG', 'UKG', 'Class 1', 'Class 6', 'Class 9', 'Class 11']).map((cls) => (
                      <option key={cls} value={cls}>{cls}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={FORM_STYLES.label}>Board Stream</label>
                  <select value={form.boardPreference} onChange={(e) => setForm({ ...form, boardPreference: e.target.value })} className={FORM_STYLES.select}>
                    <option value="CBSE">CBSE</option>
                    <option value="ICSE">ICSE</option>
                    <option value="TN_STATE">Tamil Nadu State Board / Matriculation</option>
                  </select>
                </div>
                <div>
                  <label className={FORM_STYLES.label}>Gender</label>
                  <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className={FORM_STYLES.select}>
                    <option value="FEMALE">Female</option>
                    <option value="MALE">Male</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label className={FORM_STYLES.label}>Quota / Category</label>
                  <select value={form.quotaCategory} onChange={(e) => setForm({ ...form, quotaCategory: e.target.value })} className={FORM_STYLES.select}>
                    <option value="GENERAL">General Merit</option>
                    <option value="RTE">RTE 25% Quota</option>
                    <option value="SIBLING">Sibling Priority</option>
                    <option value="STAFF_WARD">Staff Ward</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-[#F0F2F7] grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className={FORM_STYLES.label}>Parent / Guardian Name *</label>
                  <input value={form.parentName} onChange={(e) => setForm({ ...form, parentName: e.target.value })} className={FORM_STYLES.input} required />
                </div>
                <div>
                  <label className={FORM_STYLES.label}>Mobile Number *</label>
                  <input value={form.parentPhone} onChange={(e) => setForm({ ...form, parentPhone: e.target.value })} placeholder="+91 98401 00000" className={FORM_STYLES.input} required />
                </div>
                <div>
                  <label className={FORM_STYLES.label}>Email Address *</label>
                  <input type="email" value={form.parentEmail} onChange={(e) => setForm({ ...form, parentEmail: e.target.value })} className={FORM_STYLES.input} required />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#FAFBFD] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs text-[#6B7280]">
                  <FileUp className="w-4 h-4 text-[#F2545B]" />
                  <span>Documents checklist attached: Birth Certificate, Previous Report Card, Address Proof</span>
                </div>
                <select value={form.leadSource} onChange={(e) => setForm({ ...form, leadSource: e.target.value })} className="px-3 py-1.5 rounded-xl bg-white border border-[#E2E5EE] text-xs font-semibold">
                  <option value="WEBSITE">Heard via: School Website</option>
                  <option value="REFERRAL">Parent Referral</option>
                  <option value="SOCIAL">Social Media</option>
                  <option value="WALK_IN">Campus Walk-in</option>
                </select>
              </div>

              <div className="p-4 rounded-2xl bg-[#FFF0F1]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <label className="flex items-center gap-2.5 text-sm font-semibold text-[#14142B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.payApplicationFee}
                    onChange={(e) => setForm({ ...form, payApplicationFee: e.target.checked })}
                    className="accent-[#F2545B] w-4 h-4"
                  />
                  <span>Pay Application Fee now (₹{appFee} via Sandbox {form.paymentMethod})</span>
                </label>
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#F2545B]" />
                  <select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })} className="px-3 py-1.5 rounded-xl bg-white border border-[#E2E5EE] text-xs font-semibold">
                    <option value="UPI">UPI</option>
                    <option value="QR">UPI QR</option>
                    <option value="CARD">Debit / Credit Card</option>
                    <option value="NETBANKING">NetBanking</option>
                  </select>
                </div>
              </div>

              <Button type="submit" size="lg" className="w-full" isLoading={submitting}>
                {form.payApplicationFee ? `Pay ₹${appFee} & Submit Application` : 'Submit Admission Enquiry'}
              </Button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
