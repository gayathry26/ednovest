export const DOCUMENT_CATEGORIES = [
  { key: 'LETTERHEAD', label: 'Official Letterhead' },
  { key: 'CERTIFICATE', label: 'Student Certificate (TC / Bonafide)' },
  { key: 'RECEIPT', label: 'Fee Payment Receipt' },
  { key: 'REPORT_CARD', label: 'Academic Report Card' },
] as const;

export const SCHOOL_BOARDS = [
  { key: 'CBSE', label: 'CBSE (Central Board)' },
  { key: 'ICSE', label: 'ICSE / ISC Council' },
  { key: 'TN_STATE', label: 'Tamil Nadu State Board / Matriculation' },
  { key: 'ALL', label: 'Universal (All Boards)' },
] as const;

export const SAMPLE_DOC_VARIABLES: Record<string, string> = {
  schoolName: 'EdvoNest Public Academy',
  schoolAddress: '42 Anna Salai, Guindy, Chennai - 600032, Tamil Nadu',
  affiliationNo: 'CBSE/AFF/89410 • UDISE: 33020104512',
  studentName: 'Aarav Sharma',
  admissionNo: 'EDV-2025-0101',
  className: 'Class 10 - Section A',
  academicYear: '2026–2027',
  issueDate: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
  receiptNo: 'REC-2026-8841',
  amountPaid: '₹ 18,500',
  paymentMode: 'UPI / Online',
  gradeSummary: '91.4% (Grade A1 — Distinction)',
  principalName: 'Dr. Sunita Mehra',
};

export function renderDocumentHtml(
  template: { headerHtml: string; bodyHtml: string; footerHtml: string },
  variables: Record<string, string> = SAMPLE_DOC_VARIABLES
): string {
  const replaceVars = (str: string) =>
    str.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => variables[k] ?? `{{${k}}}`);

  return `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #14142B; max-width: 780px; margin: 0 auto; padding: 32px; background: #ffffff; border: 1px solid #ECEEF4; border-radius: 16px;">
      <div style="border-bottom: 2px solid #F2545B; padding-bottom: 16px; margin-bottom: 24px;">
        ${replaceVars(template.headerHtml)}
      </div>
      <div style="line-height: 1.75; font-size: 14px; min-height: 220px;">
        ${replaceVars(template.bodyHtml)}
      </div>
      <div style="border-top: 1px solid #ECEEF4; margin-top: 32px; padding-top: 16px; font-size: 12px; color: #6B7280;">
        ${replaceVars(template.footerHtml)}
      </div>
    </div>
  `;
}
