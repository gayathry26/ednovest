import { jsPDF } from 'jspdf';

export interface PdfMatrixColumn {
  type: 'PERIOD' | 'BREAK';
  index?: number;
  label: string;
  start: string;
  end: string;
}

export interface PdfTimetableEntry {
  dayOfWeek: string;
  periodIndex: number;
  startTime: string;
  endTime: string;
  roomNumber?: string | null;
  subject?: { name?: string | null; code?: string | null } | null;
  teacher?: {
    user?: { firstName?: string | null; lastName?: string | null } | null;
  } | null;
}

export interface ExportTimetablePdfOptions {
  className: string;
  sectionName: string;
  academicYearName: string;
  statusLabel: string;
  days: string[];
  columns: PdfMatrixColumn[];
  entries: PdfTimetableEntry[];
}

// Cache fetched TTF base64 fonts in memory so repeat exports are instant
let cachedFontsPromise: Promise<{ regular: string; bold: string } | null> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function loadEmbeddedFonts(): Promise<{ regular: string; bold: string } | null> {
  if (typeof window === 'undefined') return null;
  if (!cachedFontsPromise) {
    cachedFontsPromise = Promise.all([
      fetch('/fonts/PlusJakartaSans-Regular.ttf').then((r) => (r.ok ? r.arrayBuffer() : null)),
      fetch('/fonts/PlusJakartaSans-Bold.ttf').then((r) => (r.ok ? r.arrayBuffer() : null)),
    ])
      .then(([regBuf, boldBuf]) => {
        if (!regBuf || !boldBuf) return null;
        return {
          regular: arrayBufferToBase64(regBuf),
          bold: arrayBufferToBase64(boldBuf),
        };
      })
      .catch(() => null);
  }
  return cachedFontsPromise;
}

function formatTime12(time24: string): string {
  if (!time24) return '';
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr, 10);
  if (isNaN(h)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr || '00'} ${suffix}`;
}

function formatDayName(day: string): string {
  const clean = (day || '').trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}

function formatSubjectTitle(name: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'Subject';
  // If user entered all lowercase (e.g. "english"), title-case cleanly; preserve mixed case/acronyms
  if (clean === clean.toLowerCase()) {
    return clean.replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return clean;
}

function sanitizeFileSegment(val: string): string {
  return (val || 'Timetable')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function fitText(doc: jsPDF, text: string, maxWidth: number): string {
  const clean = (text || '').trim();
  if (!clean) return '';
  if (doc.getTextWidth(clean) <= maxWidth) return clean;
  let truncated = clean;
  while (truncated.length > 1 && doc.getTextWidth(`${truncated}...`) > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}...`;
}

export async function downloadTimetablePdf(opts: ExportTimetablePdfOptions): Promise<string> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  // Register embedded Plus Jakarta Sans TTF font so PDF viewers render crisp vector text
  let fontFamily = 'helvetica';
  const embedded = await loadEmbeddedFonts();
  if (embedded) {
    doc.addFileToVFS('PlusJakartaSans-Regular.ttf', embedded.regular);
    doc.addFont('PlusJakartaSans-Regular.ttf', 'PlusJakartaSans', 'normal');
    doc.addFileToVFS('PlusJakartaSans-Bold.ttf', embedded.bold);
    doc.addFont('PlusJakartaSans-Bold.ttf', 'PlusJakartaSans', 'bold');
    fontFamily = 'PlusJakartaSans';
  }

  const pageW = doc.internal.pageSize.getWidth(); // 297mm
  const pageH = doc.internal.pageSize.getHeight(); // 210mm
  const margin = 11;
  const usableW = pageW - margin * 2;

  // 1. Top Coral Brand Header Banner
  const bannerH = 22;
  doc.setFillColor(242, 84, 91); // #F2545B EdvoNest Coral
  doc.roundedRect(margin, margin, usableW, bannerH, 3.5, 3.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(15);
  doc.text('EDVONEST SCHOOL ERP', margin + 7, margin + 9.5);

  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(10);
  doc.text(
    `Weekly Class Timetable  |  ${opts.className} - Section ${opts.sectionName}`,
    margin + 7,
    margin + 16.5
  );

  // Right-aligned metadata inside header
  const periodCols = opts.columns.filter((c) => c.type === 'PERIOD');
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(10);
  doc.text(`Academic Session: ${opts.academicYearName}`, pageW - margin - 7, margin + 9.5, {
    align: 'right',
  });
  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(9);
  doc.text(
    `${opts.statusLabel}  |  ${opts.entries.length} Assigned Slots  |  ${periodCols.length} Periods/Day`,
    pageW - margin - 7,
    margin + 16.5,
    { align: 'right' }
  );

  // 2. Grid Dimensions Calculation
  const tableTop = margin + bannerH + 6;
  const footerReserve = 24;
  const maxTableH = pageH - tableTop - footerReserve;

  const dayColW = 28;
  const breakCount = opts.columns.filter((c) => c.type === 'BREAK').length;
  const periodCount = Math.max(1, periodCols.length);
  const breakColW = breakCount > 0 ? Math.min(18, Math.max(12, 24 - periodCount)) : 0;
  const remainingW = usableW - dayColW - breakColW * breakCount;
  const periodColW = remainingW / periodCount;

  const headerH = 16;
  const rowCount = Math.max(1, opts.days.length);
  const rowH = Math.min(25, Math.max(17, (maxTableH - headerH) / rowCount));

  const compact = periodCount >= 9;
  const subjectFontSize = compact ? 8 : 10;
  const teacherFontSize = compact ? 7 : 8.5;
  const roomFontSize = compact ? 6.3 : 7.5;

  // 3. Draw Table Header Row
  let cursorX = margin;
  doc.setDrawColor(218, 222, 232);
  doc.setLineWidth(0.3);

  // Day/Period Corner Header
  doc.setFillColor(20, 20, 43); // #14142B
  doc.rect(cursorX, tableTop, dayColW, headerH, 'FD');
  doc.setTextColor(255, 255, 255);
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(8.5);
  doc.text('DAY / PERIOD', cursorX + dayColW / 2, tableTop + headerH / 2 + 1.2, {
    align: 'center',
  });
  cursorX += dayColW;

  for (const col of opts.columns) {
    const colW = col.type === 'BREAK' ? breakColW : periodColW;
    if (col.type === 'BREAK') {
      doc.setFillColor(254, 249, 195); // #FEF9C3 soft amber
      doc.setDrawColor(235, 224, 150);
      doc.rect(cursorX, tableTop, colW, headerH, 'FD');
      doc.setTextColor(133, 77, 14);
      doc.setFont(fontFamily, 'bold');
      doc.setFontSize(7.2);
      const shortBreak = col.label.split(' ')[0].toUpperCase();
      doc.text(fitText(doc, shortBreak, colW - 2.5), cursorX + colW / 2, tableTop + 6.8, {
        align: 'center',
      });
      doc.setFont(fontFamily, 'normal');
      doc.setFontSize(6.5);
      doc.text(fitText(doc, formatTime12(col.start), colW - 2), cursorX + colW / 2, tableTop + 12.2, {
        align: 'center',
      });
    } else {
      doc.setFillColor(245, 246, 250); // #F5F6FA
      doc.setDrawColor(218, 222, 232);
      doc.rect(cursorX, tableTop, colW, headerH, 'FD');
      doc.setTextColor(20, 20, 43);
      doc.setFont(fontFamily, 'bold');
      doc.setFontSize(compact ? 8 : 9.5);
      doc.text(fitText(doc, col.label, colW - 3), cursorX + colW / 2, tableTop + 6.8, {
        align: 'center',
      });
      doc.setTextColor(92, 99, 114);
      doc.setFont(fontFamily, 'normal');
      doc.setFontSize(compact ? 6.2 : 7.3);
      const timeRange = `${formatTime12(col.start)} - ${formatTime12(col.end)}`;
      doc.text(fitText(doc, timeRange, colW - 2.5), cursorX + colW / 2, tableTop + 12.4, {
        align: 'center',
      });
    }
    cursorX += colW;
  }

  // 4. Draw Day Rows
  opts.days.forEach((day, rowIdx) => {
    const rowY = tableTop + headerH + rowIdx * rowH;
    let x = margin;

    // Day cell
    doc.setFillColor(248, 249, 252);
    doc.setDrawColor(218, 222, 232);
    doc.rect(x, rowY, dayColW, rowH, 'FD');
    doc.setTextColor(20, 20, 43);
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(9);
    doc.text(formatDayName(day), x + dayColW / 2, rowY + rowH / 2 + 1.2, {
      align: 'center',
    });
    x += dayColW;

    for (const col of opts.columns) {
      const colW = col.type === 'BREAK' ? breakColW : periodColW;

      if (col.type === 'BREAK') {
        doc.setFillColor(254, 252, 232);
        doc.setDrawColor(235, 224, 150);
        doc.rect(x, rowY, colW, rowH, 'FD');
        doc.setTextColor(146, 84, 14);
        doc.setFont(fontFamily, 'bold');
        doc.setFontSize(7.2);
        doc.text(
          fitText(doc, formatDayName(col.label.split(' ')[0]), colW - 2),
          x + colW / 2,
          rowY + rowH / 2 + 1,
          { align: 'center' }
        );
        x += colW;
        continue;
      }

      const slot = opts.entries.find(
        (e) => e.dayOfWeek === day && e.periodIndex === col.index
      );

      if (slot) {
        doc.setFillColor(255, 245, 246); // soft coral-white tint
        doc.setDrawColor(242, 178, 182);
        doc.rect(x, rowY, colW, rowH, 'FD');

        // Crisp coral left accent stripe
        doc.setFillColor(242, 84, 91);
        doc.rect(x, rowY, 1.6, rowH, 'F');

        const padX = 3.4;
        const maxTextW = colW - padX - 2;

        const subjectName = formatSubjectTitle(slot.subject?.name || 'Subject');
        const teacherName = slot.teacher?.user
          ? `${slot.teacher.user.firstName || ''} ${slot.teacher.user.lastName || ''}`.trim()
          : 'Faculty';
        const roomLabel = slot.roomNumber || 'Room TBA';

        doc.setTextColor(20, 20, 43);
        doc.setFont(fontFamily, 'bold');
        doc.setFontSize(subjectFontSize);
        doc.text(fitText(doc, subjectName, maxTextW), x + padX, rowY + rowH * 0.31);

        doc.setTextColor(55, 65, 81);
        doc.setFont(fontFamily, 'normal');
        doc.setFontSize(teacherFontSize);
        doc.text(fitText(doc, teacherName, maxTextW), x + padX, rowY + rowH * 0.58);

        doc.setTextColor(107, 114, 128);
        doc.setFont(fontFamily, 'normal');
        doc.setFontSize(roomFontSize);
        doc.text(fitText(doc, roomLabel, maxTextW), x + padX, rowY + rowH * 0.82);
      } else {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 229, 238);
        doc.rect(x, rowY, colW, rowH, 'FD');
        doc.setTextColor(186, 191, 204);
        doc.setFont(fontFamily, 'normal');
        doc.setFontSize(9);
        doc.text('-', x + colW / 2, rowY + rowH / 2 + 1, { align: 'center' });
      }

      x += colW;
    }
  });

  // 5. Clean Footer & Properly Aligned Vector Signature Strip (no left-corner timestamp/generated text)
  const dividerY = pageH - 20;
  const sigLineY = pageH - 12.5;
  const sigLabelY = pageH - 8;

  doc.setDrawColor(226, 229, 238);
  doc.setLineWidth(0.3);
  doc.line(margin, dividerY, pageW - margin, dividerY);

  // Two clean right-aligned signature blocks well within page margins
  const sigW = 46;
  const principalX2 = pageW - margin;
  const principalX1 = principalX2 - sigW;
  const teacherX2 = principalX1 - 14;
  const teacherX1 = teacherX2 - sigW;

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.line(teacherX1, sigLineY, teacherX2, sigLineY);
  doc.line(principalX1, sigLineY, principalX2, sigLineY);

  doc.setTextColor(20, 20, 43);
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(8);
  doc.text('Class Teacher Signature', (teacherX1 + teacherX2) / 2, sigLabelY, {
    align: 'center',
  });
  doc.text('Principal Signature', (principalX1 + principalX2) / 2, sigLabelY, {
    align: 'center',
  });

  const fileName = `EdvoNest_Timetable_${sanitizeFileSegment(opts.className)}_Section_${sanitizeFileSegment(
    opts.sectionName
  )}_${sanitizeFileSegment(opts.academicYearName)}.pdf`;

  doc.save(fileName);
  return fileName;
}

export interface TeacherPdfSlotEntry {
  dayOfWeek: string;
  periodIndex: number;
  startTime: string;
  endTime: string;
  subjectName: string;
  className: string;
  sectionName: string;
  roomNumber: string;
  isSubstituteDuty?: boolean;
  originalTeacherName?: string | null;
}

export interface ExportTeacherTimetablePdfOptions {
  teacherName: string;
  employeeCode?: string | null;
  academicYearName: string;
  weekRangeLabel: string;
  days: string[];
  columns: PdfMatrixColumn[];
  entries: TeacherPdfSlotEntry[];
}

export async function downloadTeacherTimetablePdf(
  opts: ExportTeacherTimetablePdfOptions
): Promise<string> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  let fontFamily = 'helvetica';
  const embedded = await loadEmbeddedFonts();
  if (embedded) {
    doc.addFileToVFS('PlusJakartaSans-Regular.ttf', embedded.regular);
    doc.addFont('PlusJakartaSans-Regular.ttf', 'PlusJakartaSans', 'normal');
    doc.addFileToVFS('PlusJakartaSans-Bold.ttf', embedded.bold);
    doc.addFont('PlusJakartaSans-Bold.ttf', 'PlusJakartaSans', 'bold');
    fontFamily = 'PlusJakartaSans';
  }

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 11;
  const usableW = pageW - margin * 2;

  // 1. Coral Brand Banner
  const bannerH = 22;
  doc.setFillColor(242, 84, 91);
  doc.roundedRect(margin, margin, usableW, bannerH, 3.5, 3.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(15);
  doc.text('EDVONEST SCHOOL ERP', margin + 7, margin + 9.5);

  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(10);
  const facultyLabel = opts.employeeCode
    ? `${opts.teacherName} (${opts.employeeCode})`
    : opts.teacherName;
  doc.text(`Personal Teaching Timetable  |  ${facultyLabel}`, margin + 7, margin + 16.5);

  const periodCols = opts.columns.filter((c) => c.type === 'PERIOD');
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(10);
  doc.text(`Academic Session: ${opts.academicYearName}`, pageW - margin - 7, margin + 9.5, {
    align: 'right',
  });
  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(9);
  doc.text(
    `${opts.weekRangeLabel}  |  ${opts.entries.length} Classes  |  ${periodCols.length} Periods/Day`,
    pageW - margin - 7,
    margin + 16.5,
    { align: 'right' }
  );

  // 2. Grid Dimensions
  const tableTop = margin + bannerH + 6;
  const footerReserve = 24;
  const maxTableH = pageH - tableTop - footerReserve;

  const dayColW = 28;
  const breakCount = opts.columns.filter((c) => c.type === 'BREAK').length;
  const periodCount = Math.max(1, periodCols.length);
  const breakColW = breakCount > 0 ? Math.min(18, Math.max(12, 24 - periodCount)) : 0;
  const remainingW = usableW - dayColW - breakColW * breakCount;
  const periodColW = remainingW / periodCount;

  const headerH = 16;
  const rowCount = Math.max(1, opts.days.length);
  const rowH = Math.min(24, Math.max(16, (maxTableH - headerH) / rowCount));

  const compact = periodCount >= 9;
  const subjectFontSize = compact ? 7.8 : 9.5;
  const classFontSize = compact ? 6.8 : 8.2;
  const roomFontSize = compact ? 6.2 : 7.2;

  // 3. Header Row
  let cursorX = margin;
  doc.setDrawColor(218, 222, 232);
  doc.setLineWidth(0.3);

  doc.setFillColor(20, 20, 43);
  doc.rect(cursorX, tableTop, dayColW, headerH, 'FD');
  doc.setTextColor(255, 255, 255);
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(8.5);
  doc.text('DAY / PERIOD', cursorX + dayColW / 2, tableTop + headerH / 2 + 1.2, {
    align: 'center',
  });
  cursorX += dayColW;

  for (const col of opts.columns) {
    const colW = col.type === 'BREAK' ? breakColW : periodColW;
    if (col.type === 'BREAK') {
      doc.setFillColor(254, 249, 195);
      doc.setDrawColor(235, 224, 150);
      doc.rect(cursorX, tableTop, colW, headerH, 'FD');
      doc.setTextColor(133, 77, 14);
      doc.setFont(fontFamily, 'bold');
      doc.setFontSize(7.2);
      doc.text(
        fitText(doc, col.label.split(' ')[0].toUpperCase(), colW - 2.5),
        cursorX + colW / 2,
        tableTop + 6.8,
        { align: 'center' }
      );
      doc.setFont(fontFamily, 'normal');
      doc.setFontSize(6.5);
      doc.text(fitText(doc, formatTime12(col.start), colW - 2), cursorX + colW / 2, tableTop + 12.2, {
        align: 'center',
      });
    } else {
      doc.setFillColor(245, 246, 250);
      doc.setDrawColor(218, 222, 232);
      doc.rect(cursorX, tableTop, colW, headerH, 'FD');
      doc.setTextColor(20, 20, 43);
      doc.setFont(fontFamily, 'bold');
      doc.setFontSize(compact ? 8 : 9.5);
      doc.text(fitText(doc, col.label, colW - 3), cursorX + colW / 2, tableTop + 6.8, {
        align: 'center',
      });
      doc.setTextColor(92, 99, 114);
      doc.setFont(fontFamily, 'normal');
      doc.setFontSize(compact ? 6.2 : 7.3);
      doc.text(
        fitText(doc, `${formatTime12(col.start)} - ${formatTime12(col.end)}`, colW - 2.5),
        cursorX + colW / 2,
        tableTop + 12.4,
        { align: 'center' }
      );
    }
    cursorX += colW;
  }

  // 4. Day Rows
  opts.days.forEach((day, rowIdx) => {
    const rowY = tableTop + headerH + rowIdx * rowH;
    let x = margin;

    doc.setFillColor(248, 249, 252);
    doc.setDrawColor(218, 222, 232);
    doc.rect(x, rowY, dayColW, rowH, 'FD');
    doc.setTextColor(20, 20, 43);
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(9);
    doc.text(formatDayName(day), x + dayColW / 2, rowY + rowH / 2 + 1.2, {
      align: 'center',
    });
    x += dayColW;

    for (const col of opts.columns) {
      const colW = col.type === 'BREAK' ? breakColW : periodColW;
      if (col.type === 'BREAK') {
        doc.setFillColor(254, 252, 232);
        doc.setDrawColor(235, 224, 150);
        doc.rect(x, rowY, colW, rowH, 'FD');
        doc.setTextColor(146, 84, 14);
        doc.setFont(fontFamily, 'bold');
        doc.setFontSize(7.2);
        doc.text(
          fitText(doc, formatDayName(col.label.split(' ')[0]), colW - 2),
          x + colW / 2,
          rowY + rowH / 2 + 1,
          { align: 'center' }
        );
        x += colW;
        continue;
      }

      const slot = opts.entries.find(
        (e) => e.dayOfWeek === day && e.periodIndex === col.index
      );

      if (slot) {
        const isSub = Boolean(slot.isSubstituteDuty);
        if (isSub) {
          doc.setFillColor(255, 251, 235); // amber tint for Substitute Duty
          doc.setDrawColor(245, 188, 92);
        } else {
          doc.setFillColor(255, 245, 246);
          doc.setDrawColor(242, 178, 182);
        }
        doc.rect(x, rowY, colW, rowH, 'FD');

        doc.setFillColor(isSub ? 217 : 242, isSub ? 119 : 84, isSub ? 6 : 91);
        doc.rect(x, rowY, 1.6, rowH, 'F');

        const padX = 3.4;
        const maxTextW = colW - padX - 2;

        const subjectLabel = isSub
          ? `[SUB] ${formatSubjectTitle(slot.subjectName)}`
          : formatSubjectTitle(slot.subjectName);
        const classLabel = `${slot.className} - Sec ${slot.sectionName}`;
        const roomLabel = slot.roomNumber || 'Room TBA';

        doc.setTextColor(20, 20, 43);
        doc.setFont(fontFamily, 'bold');
        doc.setFontSize(subjectFontSize);
        doc.text(fitText(doc, subjectLabel, maxTextW), x + padX, rowY + rowH * 0.31);

        doc.setTextColor(isSub ? 146 : 55, isSub ? 64 : 65, isSub ? 14 : 81);
        doc.setFont(fontFamily, 'bold');
        doc.setFontSize(classFontSize);
        doc.text(fitText(doc, classLabel, maxTextW), x + padX, rowY + rowH * 0.58);

        doc.setTextColor(107, 114, 128);
        doc.setFont(fontFamily, 'normal');
        doc.setFontSize(roomFontSize);
        doc.text(fitText(doc, roomLabel, maxTextW), x + padX, rowY + rowH * 0.82);
      } else {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 229, 238);
        doc.rect(x, rowY, colW, rowH, 'FD');
        doc.setTextColor(186, 191, 204);
        doc.setFont(fontFamily, 'normal');
        doc.setFontSize(8);
        doc.text('Free', x + colW / 2, rowY + rowH / 2 + 1, { align: 'center' });
      }

      x += colW;
    }
  });

  // 5. Clean Footer Signatures Only (No left-corner generated/date/time clutter)
  const dividerY = pageH - 20;
  const sigLineY = pageH - 12.5;
  const sigLabelY = pageH - 8;

  doc.setDrawColor(226, 229, 238);
  doc.setLineWidth(0.3);
  doc.line(margin, dividerY, pageW - margin, dividerY);

  const sigW = 46;
  const principalX2 = pageW - margin;
  const principalX1 = principalX2 - sigW;
  const teacherX2 = principalX1 - 14;
  const teacherX1 = teacherX2 - sigW;

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.line(teacherX1, sigLineY, teacherX2, sigLineY);
  doc.line(principalX1, sigLineY, principalX2, sigLineY);

  doc.setTextColor(20, 20, 43);
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(8);
  doc.text('Faculty Signature', (teacherX1 + teacherX2) / 2, sigLabelY, {
    align: 'center',
  });
  doc.text('Principal Signature', (principalX1 + principalX2) / 2, sigLabelY, {
    align: 'center',
  });

  const fileName = `EdvoNest_My_Timetable_${sanitizeFileSegment(opts.teacherName)}_${sanitizeFileSegment(
    opts.academicYearName
  )}.pdf`;

  doc.save(fileName);
  return fileName;
}
