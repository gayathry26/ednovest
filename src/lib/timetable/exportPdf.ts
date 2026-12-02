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

function formatTime12(time24: string): string {
  if (!time24) return '';
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr, 10);
  if (isNaN(h)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr || '00'} ${suffix}`;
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

export function downloadTimetablePdf(opts: ExportTimetablePdfOptions): string {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = doc.internal.pageSize.getWidth(); // 297
  const pageH = doc.internal.pageSize.getHeight(); // 210
  const margin = 10;
  const usableW = pageW - margin * 2;

  // 1. Top Coral Brand Header Banner
  doc.setFillColor(242, 84, 91); // #F2545B EdvoNest Coral
  doc.roundedRect(margin, margin, usableW, 20, 3, 3, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('EDVONEST SCHOOL ERP', margin + 6, margin + 8.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `Weekly Class Timetable  |  ${opts.className} - Section ${opts.sectionName}`,
    margin + 6,
    margin + 15
  );

  // Right-aligned metadata inside header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`Academic Session: ${opts.academicYearName}`, pageW - margin - 6, margin + 8.5, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const periodCols = opts.columns.filter((c) => c.type === 'PERIOD');
  doc.text(
    `${opts.statusLabel}  |  ${opts.entries.length} Assigned Slots  |  ${periodCols.length} Periods/Day`,
    pageW - margin - 6,
    margin + 15,
    { align: 'right' }
  );

  // 2. Grid Dimensions Calculation
  const tableTop = margin + 25;
  const footerReserve = 20;
  const maxTableH = pageH - tableTop - footerReserve;

  const dayColW = 24;
  const breakCount = opts.columns.filter((c) => c.type === 'BREAK').length;
  const periodCount = Math.max(1, periodCols.length);
  const breakColW = breakCount > 0 ? Math.min(16, Math.max(11, 22 - periodCount)) : 0;
  const remainingW = usableW - dayColW - breakColW * breakCount;
  const periodColW = remainingW / periodCount;

  const headerH = 15;
  const rowCount = Math.max(1, opts.days.length);
  const rowH = Math.min(24, Math.max(15, (maxTableH - headerH) / rowCount));

  const compact = periodCount >= 9;
  const titleFontSize = compact ? 7 : 8.5;
  const subFontSize = compact ? 6 : 7.2;
  const metaFontSize = compact ? 5.5 : 6.5;

  // 3. Draw Table Header Row
  let cursorX = margin;
  doc.setDrawColor(218, 222, 232);
  doc.setLineWidth(0.25);

  // Day/Period Corner Header
  doc.setFillColor(20, 20, 43); // #14142B
  doc.rect(cursorX, tableTop, dayColW, headerH, 'FD');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('DAY / PERIOD', cursorX + dayColW / 2, tableTop + headerH / 2 + 1, {
    align: 'center',
  });
  cursorX += dayColW;

  for (const col of opts.columns) {
    const colW = col.type === 'BREAK' ? breakColW : periodColW;
    if (col.type === 'BREAK') {
      doc.setFillColor(254, 249, 195); // #FEF9C3 soft amber
      doc.rect(cursorX, tableTop, colW, headerH, 'FD');
      doc.setTextColor(133, 77, 14);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      const shortBreak = col.label.split(' ')[0].toUpperCase();
      doc.text(fitText(doc, shortBreak, colW - 2), cursorX + colW / 2, tableTop + 6.5, {
        align: 'center',
      });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.5);
      doc.text(fitText(doc, formatTime12(col.start), colW - 2), cursorX + colW / 2, tableTop + 11.5, {
        align: 'center',
      });
    } else {
      doc.setFillColor(245, 246, 250); // #F5F6FA
      doc.rect(cursorX, tableTop, colW, headerH, 'FD');
      doc.setTextColor(20, 20, 43);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(compact ? 7 : 8);
      doc.text(fitText(doc, col.label, colW - 3), cursorX + colW / 2, tableTop + 6.5, {
        align: 'center',
      });
      doc.setTextColor(107, 114, 128);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(compact ? 5.6 : 6.4);
      const timeRange = `${formatTime12(col.start)} - ${formatTime12(col.end)}`;
      doc.text(fitText(doc, timeRange, colW - 2.5), cursorX + colW / 2, tableTop + 11.8, {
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
    doc.setFillColor(250, 251, 253);
    doc.setDrawColor(218, 222, 232);
    doc.rect(x, rowY, dayColW, rowH, 'FD');
    doc.setTextColor(20, 20, 43);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(day.slice(0, 3) + day.slice(3).toLowerCase(), x + dayColW / 2, rowY + rowH / 2 + 1, {
      align: 'center',
    });
    x += dayColW;

    for (const col of opts.columns) {
      const colW = col.type === 'BREAK' ? breakColW : periodColW;

      if (col.type === 'BREAK') {
        doc.setFillColor(254, 252, 232);
        doc.setDrawColor(235, 226, 170);
        doc.rect(x, rowY, colW, rowH, 'FD');
        doc.setTextColor(161, 98, 7);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6);
        doc.text(
          fitText(doc, col.label.split(' ')[0], colW - 2),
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
        doc.setDrawColor(242, 180, 184);
        doc.rect(x, rowY, colW, rowH, 'FD');

        // Small coral left accent bar inside assigned cell
        doc.setFillColor(242, 84, 91);
        doc.rect(x, rowY, 1.3, rowH, 'F');

        const padX = 2.6;
        const maxTextW = colW - padX - 1.5;

        const subjectName = slot.subject?.name || 'Subject';
        const teacherName = slot.teacher?.user
          ? `${slot.teacher.user.firstName || ''} ${slot.teacher.user.lastName || ''}`.trim()
          : 'Faculty';
        const roomLabel = slot.roomNumber || 'Room TBA';

        doc.setTextColor(20, 20, 43);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(titleFontSize);
        doc.text(fitText(doc, subjectName, maxTextW), x + padX, rowY + rowH * 0.32);

        doc.setTextColor(55, 65, 81);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(subFontSize);
        doc.text(fitText(doc, teacherName, maxTextW), x + padX, rowY + rowH * 0.58);

        doc.setTextColor(107, 114, 128);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(metaFontSize);
        doc.text(fitText(doc, roomLabel, maxTextW), x + padX, rowY + rowH * 0.82);
      } else {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(228, 231, 239);
        doc.rect(x, rowY, colW, rowH, 'FD');
        doc.setTextColor(180, 185, 198);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.text('-', x + colW / 2, rowY + rowH / 2 + 1, { align: 'center' });
      }

      x += colW;
    }
  });

  // 5. Footer & Signature Strip
  const footerY = pageH - 12;
  doc.setDrawColor(230, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(margin, footerY - 5, pageW - margin, footerY - 5);

  doc.setTextColor(107, 114, 128);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const generatedStr = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  doc.text(`Generated by EdvoNest Enterprise School ERP  |  ${generatedStr}`, margin, footerY);

  doc.setTextColor(20, 20, 43);
  doc.setFont('helvetica', 'bold');
  doc.text('Class Teacher Signature: ___________________', pageW - margin - 115, footerY);
  doc.text('Principal Signature: ___________________', pageW - margin - 52, footerY);

  const fileName = `EdvoNest_Timetable_${sanitizeFileSegment(opts.className)}_Section_${sanitizeFileSegment(
    opts.sectionName
  )}_${sanitizeFileSegment(opts.academicYearName)}.pdf`;

  doc.save(fileName);
  return fileName;
}
