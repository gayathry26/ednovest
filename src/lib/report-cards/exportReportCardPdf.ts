'use client';

import { jsPDF } from 'jspdf';

export interface PrintableReportCardData {
  id?: string | null;
  version: number;
  status: string;
  board: string;
  issueDate: string;
  school: {
    name: string;
    affiliationNo: string;
    board: string;
    address: string;
    phone: string;
    email: string;
    logoUrl?: string | null;
  };
  template?: {
    name?: string;
    board?: string;
    layoutType?: string;
    headerTitle?: string;
    showLogo?: boolean;
    showStudentPhoto?: boolean;
    showClassRank?: boolean;
    showAttendance?: boolean;
    showCoScholastic?: boolean;
    showComponentBreakdown?: boolean;
    showTeacherRemarks?: boolean;
    showSchoolSeal?: boolean;
    footerNote?: string;
  } | null;
  academicYear: string;
  exam: { id: string; name: string; term: string; category?: string };
  student: {
    id: string;
    name: string;
    admissionNumber: string;
    rollNumber: string;
    className: string;
    sectionName: string;
    dob: string;
    gender: string;
    parentName: string;
  };
  subjects: Array<{
    subjectName: string;
    subjectCode?: string;
    maxMarks: number;
    passingMarks: number;
    obtainedMarks: number | null;
    percentage: number | null;
    grade: string;
    isPassed: boolean | null;
    attendanceStatus: string;
    components?: Array<{ componentName: string; maxMarks: number; obtainedMarks: number | null }>;
    remarks?: string;
  }>;
  overall: {
    totalMaxMarks: number;
    totalObtainedMarks: number;
    percentage: number;
    overallGrade: string;
    resultStatus: string;
    classRank: number | null;
  };
  attendance: {
    workingDays: number;
    daysPresent: number;
    daysAbsent: number;
    attendancePercent: number;
  };
  coScholastic: Array<{ category: string; grade: string; remarks?: string }>;
  remarks: {
    classTeacherRemark: string;
    improvementSuggestions: string;
    strengthsAchievements: string;
    principalRemark?: string;
  };
  signatures: {
    classTeacherName: string;
    principalApprovedAt?: string | null;
    publishedAt?: string | null;
  };
}

let cachedFontRegular: string | null = null;
let cachedFontBold: string | null = null;

async function fetchFontBase64(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
    }
    return btoa(binary);
  } catch {
    return null;
  }
}

async function ensureFonts(doc: jsPDF): Promise<string> {
  if (!cachedFontRegular) cachedFontRegular = await fetchFontBase64('/fonts/PlusJakartaSans-Regular.ttf');
  if (!cachedFontBold) cachedFontBold = await fetchFontBase64('/fonts/PlusJakartaSans-Bold.ttf');

  if (cachedFontRegular && cachedFontBold) {
    doc.addFileToVFS('PlusJakartaSans-Regular.ttf', cachedFontRegular);
    doc.addFont('PlusJakartaSans-Regular.ttf', 'PlusJakartaSans', 'normal');
    doc.addFileToVFS('PlusJakartaSans-Bold.ttf', cachedFontBold);
    doc.addFont('PlusJakartaSans-Bold.ttf', 'PlusJakartaSans', 'bold');
    doc.setFont('PlusJakartaSans', 'normal');
    return 'PlusJakartaSans';
  }
  doc.setFont('helvetica', 'normal');
  return 'helvetica';
}

function safeFilePart(str: string): string {
  return String(str || 'Report')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

function drawReportCardPage(doc: jsPDF, data: PrintableReportCardData, fontFamily: string) {
  const pageW = doc.internal.pageSize.getWidth(); // 210mm A4 Portrait
  const pageH = doc.internal.pageSize.getHeight(); // 297mm
  const margin = 12;
  const contentW = pageW - margin * 2;
  const tpl = data.template || {};

  // Clean outer official border
  doc.setDrawColor(236, 238, 244);
  doc.setLineWidth(0.5);
  doc.roundedRect(margin - 3, margin - 3, contentW + 6, pageH - (margin - 3) * 2, 4, 4, 'S');

  // 1. SCHOOL HEADER BANNER
  const headerAccent: [number, number, number] =
    data.board === 'ICSE' ? [30, 58, 138] : data.board === 'STATE_BOARD' ? [20, 20, 43] : [242, 84, 91];
  doc.setFillColor(...headerAccent);
  doc.roundedRect(margin, margin, contentW, 27, 3, 3, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(14);
  doc.text(data.school.name.toUpperCase(), pageW / 2, margin + 8.5, { align: 'center' });

  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(8);
  const addrLine = [data.school.address, data.school.phone, data.school.email].filter(Boolean).join('  •  ');
  doc.text(addrLine.slice(0, 110), pageW / 2, margin + 14, { align: 'center' });

  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(9.5);
  const titleText = tpl.headerTitle || `ACADEMIC PROGRESS REPORT CARD (${data.board})`;
  doc.text(titleText, pageW / 2, margin + 20.5, { align: 'center' });

  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(7.5);
  doc.text(
    `Academic Session: ${data.academicYear}   |   Affiliation: ${data.school.affiliationNo}   |   Exam: ${data.exam.name} (${data.exam.term})`,
    pageW / 2,
    margin + 25,
    { align: 'center' }
  );

  // 2. STUDENT INFORMATION CARD
  let y = margin + 31;
  doc.setFillColor(248, 249, 252);
  doc.setDrawColor(230, 233, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, 24, 2.5, 2.5, 'FD');

  const photoBoxW = tpl.showStudentPhoto !== false ? 20 : 0;
  if (photoBoxW > 0) {
    doc.setFillColor(255, 240, 241);
    doc.setDrawColor(242, 84, 91);
    doc.roundedRect(margin + 3, y + 3, 18, 18, 2, 2, 'FD');
    const initials = data.student.name
      .split(' ')
      .map((n) => n[0] || '')
      .join('')
      .toUpperCase()
      .slice(0, 2);
    doc.setTextColor(242, 84, 91);
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(11);
    doc.text(initials || 'ST', margin + 12, y + 13.5, { align: 'center' });
  }

  const infoX = margin + (photoBoxW > 0 ? 25 : 4);
  const col2X = infoX + 60;
  const col3X = infoX + 118;

  const drawField = (label: string, val: string, x: number, fy: number) => {
    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(7);
    doc.setTextColor(107, 114, 128);
    doc.text(label, x, fy);
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(20, 20, 43);
    doc.text(String(val || '-').slice(0, 28), x, fy + 4.2);
  };

  drawField('STUDENT NAME', data.student.name, infoX, y + 6.5);
  drawField('CLASS & SECTION', `${data.student.className} – Section ${data.student.sectionName}`, col2X, y + 6.5);
  drawField('ADMISSION NO.', data.student.admissionNumber, col3X, y + 6.5);

  drawField('PARENT / GUARDIAN', data.student.parentName, infoX, y + 16);
  drawField('DATE OF BIRTH', data.student.dob, col2X, y + 16);
  drawField('ROLL NUMBER', data.student.rollNumber, col3X, y + 16);

  // 3. ACADEMIC PERFORMANCE TABLE
  y += 28;
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(9);
  doc.setTextColor(20, 20, 43);
  doc.text('SCHOLASTIC PERFORMANCE', margin, y);
  y += 2.5;

  const showBreakdown = tpl.showComponentBreakdown !== false;
  const cols = showBreakdown
    ? [
        { label: 'Subject', w: 46, align: 'left' as const },
        { label: 'Components (Th/Pr/Int)', w: 44, align: 'left' as const },
        { label: 'Max', w: 16, align: 'center' as const },
        { label: 'Obtained', w: 20, align: 'center' as const },
        { label: 'Grade', w: 18, align: 'center' as const },
        { label: 'Status', w: 18, align: 'center' as const },
        { label: 'Remarks', w: 24, align: 'left' as const },
      ]
    : [
        { label: 'Subject', w: 66, align: 'left' as const },
        { label: 'Max Marks', w: 24, align: 'center' as const },
        { label: 'Obtained', w: 24, align: 'center' as const },
        { label: 'Grade', w: 22, align: 'center' as const },
        { label: 'Status', w: 22, align: 'center' as const },
        { label: 'Remarks', w: 28, align: 'left' as const },
      ];

  // Table header
  doc.setFillColor(20, 20, 43);
  doc.rect(margin, y, contentW, 7.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(7.5);
  let cx = margin;
  for (const col of cols) {
    const tx = col.align === 'center' ? cx + col.w / 2 : cx + 2;
    doc.text(col.label, tx, y + 5, { align: col.align });
    cx += col.w;
  }
  y += 7.5;

  const rowH = 7.2;
  const subjectsToRender = data.subjects.slice(0, 12);
  subjectsToRender.forEach((sub, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(250, 251, 253);
      doc.rect(margin, y, contentW, rowH, 'F');
    }
    doc.setDrawColor(236, 238, 244);
    doc.setLineWidth(0.2);
    doc.line(margin, y + rowH, margin + contentW, y + rowH);

    const compSummary =
      sub.components && sub.components.length > 0
        ? sub.components
            .map((c) => `${c.componentName.slice(0, 3)}:${c.obtainedMarks ?? '-'}/${c.maxMarks}`)
            .join(' ')
            .slice(0, 30)
        : '-';
    const statusText =
      sub.obtainedMarks === null
        ? 'Pending'
        : sub.attendanceStatus === 'ABSENT'
        ? 'Absent'
        : sub.isPassed
        ? 'Pass'
        : 'Fail';

    const rowValues = showBreakdown
      ? [
          sub.subjectName.slice(0, 28),
          compSummary,
          String(sub.maxMarks),
          sub.obtainedMarks !== null ? String(sub.obtainedMarks) : '-',
          sub.grade || '-',
          statusText,
          (sub.remarks || '-').slice(0, 15),
        ]
      : [
          sub.subjectName.slice(0, 36),
          String(sub.maxMarks),
          sub.obtainedMarks !== null ? String(sub.obtainedMarks) : '-',
          sub.grade || '-',
          statusText,
          (sub.remarks || '-').slice(0, 18),
        ];

    cx = margin;
    cols.forEach((col, cIdx) => {
      const tx = col.align === 'center' ? cx + col.w / 2 : cx + 2;
      doc.setFont(fontFamily, cIdx === 0 || cIdx === 3 || cIdx === 4 ? 'bold' : 'normal');
      doc.setFontSize(7.5);
      if (col.label === 'Status') {
        doc.setTextColor(statusText === 'Pass' ? 21 : 220, statusText === 'Pass' ? 128 : 38, statusText === 'Pass' ? 61 : 38);
      } else {
        doc.setTextColor(20, 20, 43);
      }
      doc.text(rowValues[cIdx], tx, y + 4.9, { align: col.align });
      cx += col.w;
    });
    y += rowH;
  });

  // 4. OVERALL PERFORMANCE STRIP
  y += 4;
  const showRank = tpl.showClassRank !== false && data.overall.classRank !== null;
  const kpiItems = [
    { label: 'TOTAL MARKS', value: `${data.overall.totalObtainedMarks} / ${data.overall.totalMaxMarks}` },
    { label: 'PERCENTAGE', value: `${data.overall.percentage}%` },
    { label: 'OVERALL GRADE', value: data.overall.overallGrade },
    { label: 'RESULT STATUS', value: data.overall.resultStatus },
    ...(showRank ? [{ label: 'CLASS RANK', value: `#${data.overall.classRank}` }] : []),
  ];
  const kpiW = contentW / kpiItems.length;
  kpiItems.forEach((k, idx) => {
    const kx = margin + idx * kpiW;
    doc.setFillColor(idx === 3 ? 255 : 248, idx === 3 ? 240 : 249, idx === 3 ? 241 : 252);
    doc.setDrawColor(230, 233, 240);
    doc.roundedRect(kx + (idx > 0 ? 1.5 : 0), y, kpiW - (idx > 0 ? 1.5 : 0), 15, 2, 2, 'FD');
    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(107, 114, 128);
    doc.text(k.label, kx + kpiW / 2, y + 5, { align: 'center' });
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(10);
    doc.setTextColor(idx === 3 ? 242 : 20, idx === 3 ? 84 : 20, idx === 3 ? 91 : 43);
    doc.text(k.value, kx + kpiW / 2, y + 11.5, { align: 'center' });
  });
  y += 19;

  // 5 & 6. ATTENDANCE + CO-SCHOLASTIC SIDE-BY-SIDE
  const showAtt = tpl.showAttendance !== false;
  const showCo = tpl.showCoScholastic !== false && data.coScholastic.length > 0;
  if (showAtt || showCo) {
    const leftW = showCo ? 66 : contentW;
    const rightX = margin + leftW + 4;
    const rightW = contentW - leftW - 4;
    const blockH = 34;

    if (showAtt) {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(230, 233, 240);
      doc.roundedRect(margin, y, leftW, blockH, 2.5, 2.5, 'FD');
      doc.setFont(fontFamily, 'bold');
      doc.setFontSize(8);
      doc.setTextColor(20, 20, 43);
      doc.text('ATTENDANCE SUMMARY', margin + 3.5, y + 6);

      const attRows = [
        ['Total Working Days', String(data.attendance.workingDays)],
        ['Days Present', String(data.attendance.daysPresent)],
        ['Days Absent', String(data.attendance.daysAbsent)],
        ['Attendance Percentage', `${data.attendance.attendancePercent}%`],
      ];
      let ay = y + 12.5;
      attRows.forEach(([lbl, val]) => {
        doc.setFont(fontFamily, 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(107, 114, 128);
        doc.text(lbl, margin + 3.5, ay);
        doc.setFont(fontFamily, 'bold');
        doc.setTextColor(20, 20, 43);
        doc.text(val, margin + leftW - 3.5, ay, { align: 'right' });
        ay += 5.5;
      });
    }

    if (showCo) {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(230, 233, 240);
      doc.roundedRect(rightX, y, rightW, blockH, 2.5, 2.5, 'FD');
      doc.setFont(fontFamily, 'bold');
      doc.setFontSize(8);
      doc.setTextColor(20, 20, 43);
      doc.text('CO-SCHOLASTIC ASSESSMENT', rightX + 3.5, y + 6);

      const cats = data.coScholastic.slice(0, 6);
      const half = Math.ceil(cats.length / 2);
      const colW = (rightW - 8) / 2;
      cats.forEach((c, idx) => {
        const isRight = idx >= half;
        const rIdx = isRight ? idx - half : idx;
        const cxPos = rightX + 3.5 + (isRight ? colW + 3 : 0);
        const cyPos = y + 12.5 + rIdx * 6.5;
        doc.setFont(fontFamily, 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(75, 85, 99);
        doc.text(c.category.slice(0, 20), cxPos, cyPos);
        doc.setFont(fontFamily, 'bold');
        doc.setTextColor(242, 84, 91);
        doc.text(c.grade || 'A', cxPos + colW - 2, cyPos, { align: 'right' });
      });
    }

    y += blockH + 4;
  }

  // 7. TEACHER REMARKS
  if (tpl.showTeacherRemarks !== false) {
    doc.setFillColor(250, 251, 253);
    doc.setDrawColor(230, 233, 240);
    doc.roundedRect(margin, y, contentW, 25, 2.5, 2.5, 'FD');
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(8);
    doc.setTextColor(20, 20, 43);
    doc.text('TEACHER REMARKS & ACHIEVEMENTS', margin + 3.5, y + 5.5);

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(55, 65, 81);
    const remarkLines = [
      `Class Teacher: ${data.remarks.classTeacherRemark || 'Consistent effort demonstrated throughout the term.'}`,
      data.remarks.strengthsAchievements ? `Strengths: ${data.remarks.strengthsAchievements}` : null,
      data.remarks.improvementSuggestions ? `Suggestions: ${data.remarks.improvementSuggestions}` : null,
    ].filter(Boolean) as string[];

    let ry = y + 11;
    for (const line of remarkLines.slice(0, 3)) {
      const wrapped = doc.splitTextToSize(line, contentW - 8);
      doc.text(wrapped[0], margin + 3.5, ry);
      ry += 5.2;
    }
    y += 29;
  }

  // 8. SIGNATURES, ISSUE DATE & OFFICIAL SEAL (Anchored cleanly near bottom)
  const sigY = Math.max(y + 10, pageH - 34);
  doc.setDrawColor(156, 163, 175);
  doc.setLineWidth(0.35);

  // Class Teacher Signature
  doc.line(margin + 4, sigY, margin + 54, sigY);
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(8);
  doc.setTextColor(20, 20, 43);
  doc.text('Class Teacher Signature', margin + 29, sigY + 4.5, { align: 'center' });
  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(107, 114, 128);
  doc.text(data.signatures.classTeacherName || 'Class Teacher', margin + 29, sigY + 8.5, { align: 'center' });

  // Official School Seal + Date of Issue
  if (tpl.showSchoolSeal !== false) {
    doc.setDrawColor(242, 84, 91);
    doc.setLineWidth(0.5);
    doc.circle(pageW / 2, sigY - 4, 9.5, 'S');
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(6);
    doc.setTextColor(242, 84, 91);
    doc.text('OFFICIAL', pageW / 2, sigY - 5.2, { align: 'center' });
    doc.text('SEAL', pageW / 2, sigY - 2, { align: 'center' });
  }
  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(107, 114, 128);
  doc.text(`Date of Issue: ${data.issueDate}`, pageW / 2, sigY + 8.5, { align: 'center' });

  // Principal Signature
  doc.setDrawColor(156, 163, 175);
  doc.setLineWidth(0.35);
  doc.line(pageW - margin - 54, sigY, pageW - margin - 4, sigY);
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(8);
  doc.setTextColor(20, 20, 43);
  doc.text('Principal Signature', pageW - margin - 29, sigY + 4.5, { align: 'center' });
  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(107, 114, 128);
  doc.text(data.status === 'PUBLISHED' ? 'Approved & Published' : `Status: ${data.status}`, pageW - margin - 29, sigY + 8.5, { align: 'center' });

  if (tpl.footerNote) {
    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(148, 163, 184);
    doc.text(tpl.footerNote.slice(0, 120), pageW / 2, pageH - 12, { align: 'center' });
  }
}

export async function buildIndividualReportCardPdfBytes(data: PrintableReportCardData): Promise<Uint8Array> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const fontFamily = await ensureFonts(doc);
  drawReportCardPage(doc, data, fontFamily);
  const ab = doc.output('arraybuffer');
  return new Uint8Array(ab);
}

export async function downloadIndividualReportCardPdf(data: PrintableReportCardData): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const fontFamily = await ensureFonts(doc);
  drawReportCardPage(doc, data, fontFamily);
  const filename = `EdvoNest_ReportCard_${safeFilePart(data.student.admissionNumber)}_${safeFilePart(data.student.name)}_${safeFilePart(data.exam.name)}.pdf`;
  doc.save(filename);
}

export async function printCombinedReportCardsPdf(items: PrintableReportCardData[]): Promise<void> {
  if (items.length === 0) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const fontFamily = await ensureFonts(doc);
  items.forEach((item, idx) => {
    if (idx > 0) doc.addPage();
    drawReportCardPage(doc, item, fontFamily);
  });
  const blobUrl = doc.output('bloburl');
  window.open(String(blobUrl), '_blank', 'noopener,noreferrer');
}

// =====================================================================
// ZERO-DEPENDENCY STORE-MODE ZIP ARCHIVE BUILDER (RFC 1951 / PKZIP)
// =====================================================================

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC32_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipArchive(files: Array<{ name: string; bytes: Uint8Array }>): Blob {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = enc.encode(file.name);
    const data = file.bytes;
    const crc = crc32(data);

    // Local File Header (30 bytes + name)
    const lfh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lfh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0, true); // flags
    lv.setUint16(8, 0, true); // compression: 0 = STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lfh.set(nameBytes, 30);

    localParts.push(lfh, data);

    // Central Directory Header (46 bytes + name)
    const cdh = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdh.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cdh.set(nameBytes, 46);

    centralParts.push(cdh);
    offset += lfh.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const allParts: BlobPart[] = [
    ...localParts.map((u) => new Uint8Array(u)),
    ...centralParts.map((u) => new Uint8Array(u)),
    new Uint8Array(eocd),
  ];
  return new Blob(allParts, { type: 'application/zip' });
}

export async function downloadBulkReportCardsZip(
  items: PrintableReportCardData[],
  zipLabel = 'EdvoNest_ReportCards'
): Promise<void> {
  if (items.length === 0) return;
  const files: Array<{ name: string; bytes: Uint8Array }> = [];
  for (const item of items) {
    const bytes = await buildIndividualReportCardPdfBytes(item);
    const filename = `${safeFilePart(item.student.rollNumber)}_${safeFilePart(item.student.admissionNumber)}_${safeFilePart(item.student.name)}.pdf`;
    files.push({ name: filename, bytes });
  }
  const blob = buildZipArchive(files);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeFilePart(zipLabel)}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
