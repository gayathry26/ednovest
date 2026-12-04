import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { redirect } from 'next/navigation';
import { AdminDashboardView } from '@/components/dashboard/AdminDashboardView';
import { PrincipalDashboardView } from '@/components/dashboard/PrincipalDashboardView';
import { TeacherDashboardView } from '@/components/dashboard/TeacherDashboardView';
import { StudentDashboardView } from '@/components/dashboard/StudentDashboardView';
import { ParentDashboardView } from '@/components/dashboard/ParentDashboardView';
import { AccountantDashboardView } from '@/components/dashboard/AccountantDashboardView';

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  // STRICT DATABASE SCOPING: Accountant queries ONLY financial & fee tables (zero academic/attendance/HR queries)
  if (user.role === 'ACCOUNTANT') {
    const [
      recentInvoices,
      overdueInvoices,
      paymentModeGroups,
      pendingFeesAggregate,
      collectedFeesAggregate,
      expensesAggregate,
    ] = await Promise.all([
      prisma.studentFeeInvoice.findMany({
        take: 6,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          studentId: true,
          invoiceNumber: true,
          totalAmount: true,
          paidAmount: true,
          status: true,
          dueDate: true,
          createdAt: true,
          student: {
            select: {
              id: true,
              admissionNumber: true,
              user: { select: { firstName: true, lastName: true } },
            },
          },
        },
      }),
      prisma.studentFeeInvoice.findMany({
        where: { status: { in: ['OVERDUE', 'PENDING', 'PARTIALLY_PAID'] } },
        orderBy: { dueDate: 'asc' },
        take: 5,
        select: {
          id: true,
          studentId: true,
          totalAmount: true,
          paidAmount: true,
          dueDate: true,
          status: true,
          student: {
            select: {
              id: true,
              user: { select: { firstName: true, lastName: true } },
              enrollments: {
                where: { status: 'ACTIVE' },
                take: 1,
                select: {
                  class: { select: { name: true } },
                  section: { select: { name: true } },
                },
              },
            },
          },
        },
      }),
      prisma.feePaymentReceipt.groupBy({
        by: ['paymentMode'],
        _sum: { amountPaid: true },
        _count: true,
      }),
      prisma.studentFeeInvoice.aggregate({
        _sum: { totalAmount: true, paidAmount: true },
        where: { status: { in: ['PENDING', 'PARTIALLY_PAID', 'OVERDUE'] } },
      }),
      prisma.feePaymentReceipt.aggregate({ _sum: { amountPaid: true } }),
      prisma.expenseVoucher.aggregate({ _sum: { amount: true } }),
    ]);

    const totalCollected = collectedFeesAggregate._sum.amountPaid ?? 0;
    const totalPending = Math.max(
      0,
      (pendingFeesAggregate._sum.totalAmount ?? 0) - (pendingFeesAggregate._sum.paidAmount ?? 0)
    );
    const totalExpenses = expensesAggregate._sum.amount ?? 0;
    const totalReceiptsAmt = paymentModeGroups.reduce((sum, g) => sum + (g._sum.amountPaid || 0), 0);
    const paymentModeBreakdown = paymentModeGroups
      .map((g) => ({
        mode: g.paymentMode || 'OTHER',
        amount: g._sum.amountPaid || 0,
        count: g._count,
        share: totalReceiptsAmt > 0 ? Math.round(((g._sum.amountPaid || 0) / totalReceiptsAmt) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    return (
      <div className="space-y-6">
        <AccountantDashboardView
          totalCollected={totalCollected}
          totalPending={totalPending}
          totalExpenses={totalExpenses}
          recentInvoices={recentInvoices}
          overdueInvoices={overdueInvoices}
          paymentModeBreakdown={paymentModeBreakdown}
        />
      </div>
    );
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [
    totalStudents,
    totalStaff,
    totalTeachers,
    totalSubjects,
    totalHomeworks,
    totalSubmissions,
    gradedSubmissions,
    studyMaterialCount,
    recentHomeworks,
    recentInvoices,
    overdueInvoices,
    paymentModeGroups,
    pendingFeesAggregate,
    collectedFeesAggregate,
    expensesAggregate,
    recentExams,
    upcomingEvents,
    announcements,
    todayAttendance,
  ] = await Promise.all([
    prisma.studentProfile.count({ where: { isArchived: false } }),
    prisma.staffProfile.count(),
    prisma.teacherProfile.count({ where: { status: 'ACTIVE' } }),
    prisma.subject.count({ where: { isActive: true } }),
    prisma.homework.count(),
    prisma.homeworkSubmission.count(),
    prisma.homeworkSubmission.count({ where: { status: { in: ['SUBMITTED', 'GRADED', 'EVALUATED'] } } }),
    prisma.studyMaterial.count(),
    prisma.homework.findMany({
      take: 6,
      orderBy: { createdAt: 'desc' },
      include: { subject: true, submissions: true },
    }),
    prisma.studentFeeInvoice.findMany({
      take: 6,
      orderBy: { createdAt: 'desc' },
      include: { student: { include: { user: true } } },
    }),
    prisma.studentFeeInvoice.findMany({
      where: { status: { in: ['OVERDUE', 'PENDING', 'PARTIALLY_PAID'] } },
      orderBy: { dueDate: 'asc' },
      take: 5,
      include: {
        student: {
          include: {
            user: true,
            enrollments: { include: { class: true, section: true }, take: 1 },
          },
        },
      },
    }),
    prisma.feePaymentReceipt.groupBy({
      by: ['paymentMode'],
      _sum: { amountPaid: true },
      _count: true,
    }),
    prisma.studentFeeInvoice.aggregate({
      _sum: { totalAmount: true, paidAmount: true },
      where: { status: { in: ['PENDING', 'PARTIALLY_PAID', 'OVERDUE'] } },
    }),
    prisma.feePaymentReceipt.aggregate({
      _sum: { amountPaid: true },
    }),
    prisma.expenseVoucher.aggregate({
      _sum: { amount: true },
    }),
    prisma.exam.findMany({
      take: 4,
      orderBy: { startDate: 'desc' },
      include: { schedules: { include: { subject: true } } },
    }),
    prisma.schoolEvent.findMany({
      take: 4,
      orderBy: { startDate: 'asc' },
    }),
    prisma.announcement.findMany({
      take: 4,
      orderBy: { publishedAt: 'desc' },
    }),
    prisma.attendanceRecord.findMany({
      where: { date: { gte: todayStart } },
      include: { student: { include: { user: true } } },
    }),
  ]);

  const totalCollected = collectedFeesAggregate._sum.amountPaid ?? 0;
  const totalPending = Math.max(
    0,
    (pendingFeesAggregate._sum.totalAmount ?? 0) - (pendingFeesAggregate._sum.paidAmount ?? 0)
  );
  const totalExpenses = expensesAggregate._sum.amount ?? 0;

  // Fallback to latest attendance date if today's roll call hasn't been marked yet
  let presentCount = todayAttendance.filter((a) => a.status === 'PRESENT').length;
  let absentCount = todayAttendance.filter((a) => a.status === 'ABSENT').length;
  let leaveCount = todayAttendance.filter((a) => a.status === 'LEAVE').length;

  if (todayAttendance.length === 0) {
    const recentAtt = await prisma.attendanceRecord.findMany({
      orderBy: { date: 'desc' },
      take: 50,
    });
    presentCount = recentAtt.filter((a) => a.status === 'PRESENT').length;
    absentCount = recentAtt.filter((a) => a.status === 'ABSENT').length;
    leaveCount = recentAtt.filter((a) => a.status === 'LEAVE').length;
  }

  const assignmentStats = {
    totalHomeworks,
    totalSubmissions,
    completedSubmissions: gradedSubmissions,
    pendingSubmissions: Math.max(0, totalHomeworks * Math.max(1, totalStudents) - gradedSubmissions),
  };

  // Real payment mode breakdown from DB
  const totalReceiptsAmt = paymentModeGroups.reduce((sum, g) => sum + (g._sum.amountPaid || 0), 0);
  const paymentModeBreakdown = paymentModeGroups
    .map((g) => ({
      mode: g.paymentMode || 'OTHER',
      amount: g._sum.amountPaid || 0,
      count: g._count,
      share: totalReceiptsAmt > 0 ? Math.round(((g._sum.amountPaid || 0) / totalReceiptsAmt) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // Role-specific live queries
  let studentData: any = null;
  if (user.role === 'STUDENT' || user.role === 'PARENT') {
    studentData = await prisma.studentProfile.findFirst({
      where: user.role === 'STUDENT' ? { userId: user.id } : { isArchived: false },
      include: {
        user: true,
        enrollments: {
          include: { class: true, section: true, academicYear: true },
          orderBy: { createdAt: 'desc' },
        },
        invoices: { include: { payments: true } },
        attendance: { take: 30, orderBy: { date: 'desc' } },
        markEntries: { include: { examSchedule: { include: { subject: true, exam: true } } } },
        transportAssign: {
          include: {
            route: { include: { vehicle: { include: { driverStaff: { include: { user: true } } } } } },
            stop: true,
          },
        },
      },
    });
  }

  let teacherDashboardData: any = null;
  if (user.role === 'TEACHER' || user.role === 'CLASS_TEACHER') {
    const teacherProfile = await prisma.teacherProfile.findUnique({
      where: { userId: user.id },
      include: {
        sections: { where: { isActive: true }, include: { class: true } },
        teacherAllocations: { include: { class: true, section: true, subject: true } },
        lessonPlans: {
          include: { class: true, section: true, subject: true },
          orderBy: { scheduledDate: 'desc' },
          take: 4,
        },
      },
    });

    const uniqueSectionIds = Array.from(
      new Set<string>([
        ...(teacherProfile?.sections.map((s) => s.id) || []),
        ...(teacherProfile?.teacherAllocations.map((a) => a.sectionId) || []),
      ])
    );

    // Strictly scope absent watchlist & attendance to faculty's assigned sections ONLY
    const absentRecs =
      uniqueSectionIds.length > 0
        ? await prisma.attendanceRecord.findMany({
          where: { status: 'ABSENT', sectionId: { in: uniqueSectionIds } },
          include: {
            student: {
              include: {
                user: true,
                enrollments: { include: { class: true, section: true }, take: 1 },
              },
            },
          },
          orderBy: { date: 'desc' },
          take: 12,
        })
        : [];

    const absentByStudent = new Map<string, { name: string; roll: string; className: string; absences: number }>();
    for (const r of absentRecs) {
      const cur = absentByStudent.get(r.studentId);
      const enr = r.student.enrollments[0];
      if (cur) {
        cur.absences++;
      } else {
        absentByStudent.set(r.studentId, {
          name: `${r.student.user.firstName} ${r.student.user.lastName}`,
          roll: r.student.rollNumber || r.student.admissionNumber,
          className: enr ? `${enr.class.name}-${enr.section.name}` : 'Active',
          absences: 1,
        });
      }
    }

    const scopedTodayAtt =
      uniqueSectionIds.length > 0
        ? todayAttendance.filter((a) => uniqueSectionIds.includes(a.sectionId))
        : [];
    const scopedPresent = scopedTodayAtt.filter((a) => a.status === 'PRESENT').length;
    const scopedAbsent = scopedTodayAtt.filter((a) => a.status === 'ABSENT').length;

    teacherDashboardData = {
      assignedClassesCount: uniqueSectionIds.length,
      lessonPlans: teacherProfile?.lessonPlans || [],
      presentCount: scopedPresent,
      absentCount: scopedAbsent,
      pendingSubmissions: uniqueSectionIds.length > 0 ? Math.max(0, totalSubmissions - gradedSubmissions) : 0,
      activeHomeworksCount: uniqueSectionIds.length > 0 ? totalHomeworks : 0,
      watchlist: Array.from(absentByStudent.values())
        .sort((a, b) => b.absences - a.absences)
        .slice(0, 3),
    };
  }

  return (
    <div className="space-y-6">
      {user.role === 'PRINCIPAL' || user.role === 'VICE_PRINCIPAL' ? (
        <PrincipalDashboardView
          totalStudents={totalStudents}
          totalTeachers={totalTeachers}
          totalSubjects={totalSubjects}
          presentCount={presentCount}
          absentCount={absentCount}
          totalCollected={totalCollected}
          totalPending={totalPending}
          recentExams={recentExams}
          upcomingEvents={upcomingEvents}
          announcements={announcements}
          recentHomeworks={recentHomeworks}
          assignmentStats={assignmentStats}
        />
      ) : user.role === 'TEACHER' || user.role === 'CLASS_TEACHER' ? (
        <TeacherDashboardView
          recentExams={recentExams}
          announcements={announcements}
          teacherData={teacherDashboardData}
        />
      ) : user.role === 'STUDENT' ? (
        <StudentDashboardView
          studentData={studentData}
          announcements={announcements}
          recentHomeworks={recentHomeworks}
          assignmentStats={assignmentStats}
          studyMaterialCount={studyMaterialCount}
        />
      ) : user.role === 'PARENT' ? (
        <ParentDashboardView
          studentData={studentData}
          announcements={announcements}
          recentHomeworks={recentHomeworks}
          assignmentStats={assignmentStats}
        />
      ) : (
        <AdminDashboardView
          totalStudents={totalStudents}
          totalStaff={totalStaff}
          totalTeachers={totalTeachers}
          totalSubjects={totalSubjects}
          recentHomeworks={recentHomeworks}
          assignmentStats={assignmentStats}
          totalCollected={totalCollected}
          totalPending={totalPending}
          totalExpenses={totalExpenses}
          presentCount={presentCount}
          absentCount={absentCount}
          leaveCount={leaveCount}
          recentInvoices={recentInvoices}
          recentExams={recentExams}
          upcomingEvents={upcomingEvents}
          announcements={announcements}
          todayAttendance={todayAttendance}
        />
      )}
    </div>
  );
}
