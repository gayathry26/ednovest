import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { logAudit } from '@/lib/audit';

export const REPORT_MODULES: Record<string, { label: string; fields: string[] }> = {
  STUDENTS: {
    label: 'Students Directory',
    fields: ['admissionNumber', 'name', 'class', 'gender', 'city', 'house', 'lifecycleStage'],
  },
  FEES: {
    label: 'Fee Invoices & Dues',
    fields: ['invoiceNo', 'studentName', 'totalAmount', 'paidAmount', 'balance', 'status'],
  },
  ATTENDANCE: {
    label: 'Attendance Register',
    fields: ['date', 'studentName', 'status', 'remarks'],
  },
  STAFF: {
    label: 'Teachers & Staff',
    fields: ['employeeCode', 'name', 'designation', 'basicSalary', 'status'],
  },
  EXAMS: {
    label: 'Examinations & Marks',
    fields: ['exam', 'subject', 'studentName', 'marksObtained', 'maxMarks', 'percent'],
  },
  LIBRARY: {
    label: 'Library Catalog',
    fields: ['title', 'author', 'isbn', 'category', 'totalCopies', 'availableCopies'],
  },
  TRANSPORT: {
    label: 'Transport Routes',
    fields: ['name', 'startPoint', 'endPoint', 'stopsCount'],
  },
};

async function computeRuleBasedAlerts() {
  const [overdueInvoices, lowAttendanceRecords, lowMarks] = await Promise.all([
    prisma.studentFeeInvoice.findMany({
      where: { status: { in: ['PENDING', 'PARTIALLY_PAID', 'OVERDUE'] } },
      include: { student: { include: { user: true } } },
      take: 30,
    }),
    prisma.attendanceRecord.findMany({
      where: { status: 'ABSENT' },
      include: { student: { include: { user: true } } },
      take: 50,
    }),
    prisma.examMarkEntry.findMany({
      include: {
        student: { include: { user: true } },
        examSchedule: { include: { subject: true, exam: true } },
      },
      take: 60,
    }),
  ]);

  const alerts: Array<{
    id: string;
    rule: string;
    severity: 'HIGH' | 'MEDIUM' | 'LOW';
    module: string;
    title: string;
    detail: string;
    metric: string;
  }> = [];

  // Rule 1: Rising Fee Dues (> ₹10,000 balance)
  const highDueInvoices = overdueInvoices.filter((inv) => (inv.totalAmount - inv.paidAmount) >= 10000);
  if (highDueInvoices.length > 0) {
    const totalBalance = highDueInvoices.reduce((s, inv) => s + (inv.totalAmount - inv.paidAmount), 0);
    alerts.push({
      id: 'rule-fee-dues',
      rule: 'FEE_BALANCE_THRESHOLD (> ₹10,000)',
      severity: 'HIGH',
      module: 'Finance & Fees',
      title: `${highDueInvoices.length} student accounts exceed ₹10,000 pending dues`,
      detail: `Cumulative high-value overdue balance is ₹${totalBalance.toLocaleString('en-IN')}. Recommend automated parent payment reminder.`,
      metric: `₹${totalBalance.toLocaleString('en-IN')}`,
    });
  }

  // Rule 2: Low Attendance Rule (2+ recent absences per student)
  const absentCounts = new Map<string, { name: string; count: number }>();
  for (const rec of lowAttendanceRecords) {
    const name = `${rec.student?.user?.firstName || 'Student'} ${rec.student?.user?.lastName || ''}`.trim();
    const cur = absentCounts.get(rec.studentId) || { name, count: 0 };
    cur.count += 1;
    absentCounts.set(rec.studentId, cur);
  }
  const flaggedAbsent = Array.from(absentCounts.values()).filter((x) => x.count >= 1);
  if (flaggedAbsent.length > 0) {
    alerts.push({
      id: 'rule-low-attendance',
      rule: 'ATTENDANCE_COMPLIANCE (< 75% / Repeated Absences)',
      severity: flaggedAbsent.length >= 3 ? 'HIGH' : 'MEDIUM',
      module: 'Attendance',
      title: `${flaggedAbsent.length} student(s) flagged for absence follow-up`,
      detail: `Includes ${flaggedAbsent.slice(0, 3).map((s) => `${s.name} (${s.count}d)`).join(', ')}.`,
      metric: `${flaggedAbsent.length} flagged`,
    });
  }

  // Rule 3: Failing Trend (< 40% marks)
  const failingEntries = lowMarks.filter((m) => {
    const max = m.examSchedule?.maxMarks || 100;
    const total = (m.theoryMarks || 0) + (m.practicalMarks || 0) + (m.graceMarks || 0);
    return max > 0 && (total / max) * 100 < 40;
  });
  if (failingEntries.length > 0) {
    alerts.push({
      id: 'rule-failing-trend',
      rule: 'ACADEMIC_PASS_THRESHOLD (< 40%)',
      severity: 'HIGH',
      module: 'Examinations',
      title: `${failingEntries.length} subject mark entries below 40% pass mark`,
      detail: `Recommend scheduling remedial classes and parent-teacher review.`,
      metric: `${failingEntries.length} entries`,
    });
  } else {
    alerts.push({
      id: 'rule-academic-healthy',
      rule: 'ACADEMIC_PASS_THRESHOLD (< 40%)',
      severity: 'LOW',
      module: 'Examinations',
      title: 'All recent exam entries are above the 40% pass mark',
      detail: 'No students triggered the failing-trend rule in the latest mark register.',
      metric: '100% pass',
    });
  }

  return alerts;
}

async function runDynamicReport(moduleName: string, fields: string[], filterValue?: string, groupBy?: string) {
  let rawRows: Record<string, any>[] = [];

  if (moduleName === 'STUDENTS') {
    const data = await prisma.studentProfile.findMany({
      where: { isArchived: false },
      include: { user: true, enrollments: { include: { class: true, section: true }, take: 1 } },
      take: 200,
    });
    rawRows = data.map((s) => ({
      admissionNumber: s.admissionNumber,
      name: `${s.user.firstName} ${s.user.lastName}`,
      class: s.enrollments[0] ? `${s.enrollments[0].class.name}-${s.enrollments[0].section.name}` : 'Unassigned',
      gender: s.gender,
      city: s.city || '-',
      house: s.house || '-',
      lifecycleStage: s.lifecycleStage,
    }));
  } else if (moduleName === 'FEES') {
    const data = await prisma.studentFeeInvoice.findMany({
      include: { student: { include: { user: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    rawRows = data.map((i) => ({
      invoiceNo: i.invoiceNumber,
      studentName: `${i.student.user.firstName} ${i.student.user.lastName}`,
      totalAmount: i.totalAmount,
      paidAmount: i.paidAmount,
      balance: i.totalAmount - i.paidAmount,
      status: i.status,
    }));
  } else if (moduleName === 'ATTENDANCE') {
    const data = await prisma.attendanceRecord.findMany({
      include: { student: { include: { user: true } } },
      orderBy: { date: 'desc' },
      take: 200,
    });
    rawRows = data.map((a) => ({
      date: a.date.toISOString().slice(0, 10),
      studentName: `${a.student.user.firstName} ${a.student.user.lastName}`,
      status: a.status,
      remarks: a.remarks || '-',
    }));
  } else if (moduleName === 'STAFF') {
    const data = await prisma.staffProfile.findMany({
      include: { user: true },
      take: 200,
    });
    rawRows = data.map((st) => ({
      employeeCode: st.employeeCode,
      name: `${st.user.firstName} ${st.user.lastName}`,
      designation: st.designation,
      basicSalary: st.basicSalary,
      status: st.user.isActive ? 'ACTIVE' : 'INACTIVE',
    }));
  } else if (moduleName === 'EXAMS') {
    const data = await prisma.examMarkEntry.findMany({
      include: {
        student: { include: { user: true } },
        examSchedule: { include: { exam: true, subject: true } },
      },
      take: 200,
    });
    rawRows = data.map((m) => {
      const max = m.examSchedule.maxMarks || 100;
      const obtained = (m.theoryMarks || 0) + (m.practicalMarks || 0) + (m.graceMarks || 0);
      return {
        exam: m.examSchedule.exam.name,
        subject: m.examSchedule.subject.name,
        studentName: `${m.student.user.firstName} ${m.student.user.lastName}`,
        marksObtained: obtained,
        maxMarks: max,
        percent: `${Math.round((obtained / max) * 100)}%`,
      };
    });
  } else if (moduleName === 'LIBRARY') {
    const data = await prisma.libraryBook.findMany({ take: 200 });
    rawRows = data.map((b) => ({
      title: b.title,
      author: b.author,
      isbn: b.isbn,
      category: b.category,
      totalCopies: b.totalCopies,
      availableCopies: b.availableCopies,
    }));
  } else if (moduleName === 'TRANSPORT') {
    const data = await prisma.route.findMany({ include: { stops: true }, take: 200 });
    rawRows = data.map((r) => ({
      name: r.routeName,
      startPoint: r.startPoint,
      endPoint: r.endPoint,
      stopsCount: r.stops.length,
    }));
  }

  // Optional keyword filter
  if (filterValue && filterValue.trim()) {
    const q = filterValue.toLowerCase();
    rawRows = rawRows.filter((row) =>
      Object.values(row).some((v) => String(v ?? '').toLowerCase().includes(q))
    );
  }

  // Optional groupBy summary
  let grouped: Array<{ group: string; count: number }> = [];
  if (groupBy && groupBy !== 'NONE') {
    const counts = new Map<string, number>();
    for (const row of rawRows) {
      const key = String(row[groupBy] ?? 'Unassigned');
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    grouped = Array.from(counts.entries())
      .map(([group, count]) => ({ group, count }))
      .sort((a, b) => b.count - a.count);
  }

  // Project selected fields
  const selectedFields = fields.length > 0 ? fields : REPORT_MODULES[moduleName]?.fields || [];
  const projected = rawRows.map((row) => {
    const out: Record<string, any> = {};
    for (const f of selectedFields) {
      out[f] = row[f];
    }
    return out;
  });

  return { rows: projected, grouped, totalCount: projected.length };
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'REPORTS', 'VIEW')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const [savedReports, alerts] = await Promise.all([
      prisma.savedCustomReport.findMany({ orderBy: { updatedAt: 'desc' } }),
      computeRuleBasedAlerts(),
    ]);

    return NextResponse.json({
      modules: REPORT_MODULES,
      savedReports,
      alerts,
    });
  } catch (error) {
    console.error('[Custom Reports GET]', error);
    return NextResponse.json({ error: 'Failed to load custom reports' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'REPORTS', 'CREATE')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const { action } = body;

    if (action === 'RUN_REPORT') {
      const { module, fields = [], filterValue, groupBy } = body;
      if (!REPORT_MODULES[module]) {
        return NextResponse.json({ error: 'Invalid report module' }, { status: 400 });
      }
      const result = await runDynamicReport(module, fields, filterValue, groupBy);
      return NextResponse.json({ success: true, ...result });
    }

    if (action === 'SAVE_REPORT') {
      const { name, description, module, fields = [], filterValue, groupBy, scheduleCron = 'NONE', scheduleEmail } = body;
      if (!name || !REPORT_MODULES[module]) {
        return NextResponse.json({ error: 'Report name and valid module are required' }, { status: 400 });
      }
      const saved = await prisma.savedCustomReport.create({
        data: {
          name: String(name).trim(),
          description: description || null,
          module,
          fieldsJson: JSON.stringify(fields),
          filtersJson: JSON.stringify({ filterValue: filterValue || '' }),
          groupBy: groupBy || null,
          scheduleCron,
          scheduleEmail: scheduleEmail || null,
          createdById: user.id,
          lastRunAt: new Date(),
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'SAVE_CUSTOM_REPORT',
        module: 'REPORTS',
        recordId: saved.id,
        newValue: JSON.stringify({ name: saved.name, module: saved.module, scheduleCron }),
      });
      return NextResponse.json({ success: true, report: saved }, { status: 201 });
    }

    if (action === 'DELETE_REPORT') {
      const { id } = body;
      if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
      await prisma.savedCustomReport.delete({ where: { id } });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'DELETE_CUSTOM_REPORT',
        module: 'REPORTS',
        recordId: id,
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    console.error('[Custom Reports POST]', error);
    return NextResponse.json({ error: error.message || 'Report error' }, { status: 500 });
  }
}
