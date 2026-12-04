import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireParentAccess, verifyParentStudentAccess } from '@/lib/parent-guard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/parent/dashboard?studentId=<optional>
 * Returns complete Parent Dashboard overview strictly scoped to the selected linked child.
 * If the parent has 0 linked children, returns linkedChildren: [] with unlinked: true (NEVER leaks unrelated students).
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireParentAccess(req, 'parent.dashboard.view');
    if (auth.error) return auth.error;
    const { ctx } = auth;

    if (ctx.linkedChildren.length === 0) {
      return NextResponse.json({
        unlinked: true,
        parent: {
          name: `${ctx.user.firstName} ${ctx.user.lastName}`.trim(),
          email: ctx.user.email,
          phone: ctx.parentProfile.phone,
        },
        linkedChildren: [],
        selectedChild: null,
        dashboard: null,
      });
    }

    const { searchParams } = new URL(req.url);
    const requestedStudentId = searchParams.get('studentId');
    let selectedChild = ctx.linkedChildren[0];

    if (requestedStudentId) {
      const check = await verifyParentStudentAccess(ctx, requestedStudentId);
      if (check.error) return check.error;
      selectedChild = check.child;
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    const [
      attendanceRecords,
      upcomingExams,
      recentMarks,
      publishedReportCards,
      homeworks,
      invoices,
      announcements,
      transport,
      notifications,
      events,
      leaveApplications,
      grievances,
    ] = await Promise.all([
      prisma.attendanceRecord.findMany({
        where: { studentId: selectedChild.id },
        orderBy: { date: 'desc' },
        take: 60,
        select: { id: true, date: true, status: true, remarks: true, periodIndex: true },
      }),
      prisma.exam.findMany({
        where: {
          endDate: { gte: todayStart },
          ...(selectedChild.academicYearId
            ? { OR: [{ academicYearId: selectedChild.academicYearId }, { academicYearId: null }] }
            : {}),
        },
        orderBy: { startDate: 'asc' },
        take: 5,
        select: { id: true, name: true, term: true, startDate: true, endDate: true, status: true },
      }),
      prisma.studentExamMark.findMany({
        where: {
          studentId: selectedChild.id,
          status: { in: ['PUBLISHED', 'FINALIZED'] },
        },
        include: {
          exam: { select: { id: true, name: true, term: true } },
          subject: { select: { id: true, name: true, code: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 8,
      }),
      prisma.reportCardPublication.findMany({
        where: { studentId: selectedChild.id, isRevoked: false, parentVisible: true },
        include: {
          exam: { select: { id: true, name: true, term: true } },
          reportCard: {
            select: {
              id: true,
              board: true,
              percentage: true,
              overallGrade: true,
              resultStatus: true,
              totalObtainedMarks: true,
              totalMaxMarks: true,
            },
          },
        },
        orderBy: { publishedAt: 'desc' },
        take: 5,
      }),
      selectedChild.sectionId
        ? prisma.homework.findMany({
            where: { sectionId: selectedChild.sectionId },
            include: {
              subject: { select: { name: true, code: true } },
              submissions: {
                where: { studentId: selectedChild.id },
                select: { id: true, status: true, submittedDate: true },
              },
            },
            orderBy: { dueDate: 'desc' },
            take: 8,
          })
        : Promise.resolve([]),
      prisma.studentFeeInvoice.findMany({
        where: { studentId: selectedChild.id, schoolId: ctx.schoolId },
        include: {
          payments: {
            orderBy: { paidAt: 'desc' },
            select: { id: true, receiptNumber: true, amountPaid: true, paymentMode: true, paidAt: true, status: true },
          },
        },
        orderBy: { dueDate: 'asc' },
      }),
      prisma.announcement.findMany({
        where: {
          OR: [{ schoolId: ctx.schoolId }, { targetAudience: { in: ['ALL', 'PARENTS'] } }],
        },
        orderBy: { publishedAt: 'desc' },
        take: 6,
      }),
      prisma.studentTransportAssignment.findUnique({
        where: { studentId: selectedChild.id },
        include: {
          route: {
            include: {
              vehicle: {
                include: {
                  driverStaff: {
                    include: { user: { select: { firstName: true, lastName: true, phone: true } } },
                  },
                },
              },
            },
          },
          stop: true,
        },
      }),
      prisma.notification.findMany({
        where: { userId: ctx.user.id },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      prisma.schoolEvent.findMany({
        where: { startDate: { gte: todayStart } },
        orderBy: { startDate: 'asc' },
        take: 5,
      }),
      prisma.leaveRequest.findMany({
        where: { studentId: selectedChild.id, parentId: ctx.parentProfile.id },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      prisma.grievanceTicket.findMany({
        where: { submittedById: ctx.user.id },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
    ]);

    const todayRec = attendanceRecords.find((r) => r.date >= todayStart && r.date <= todayEnd);
    const presentCount = attendanceRecords.filter((r) => r.status === 'PRESENT').length;
    const absentCount = attendanceRecords.filter((r) => r.status === 'ABSENT').length;
    const leaveCount = attendanceRecords.filter((r) => r.status === 'LEAVE').length;
    const attendancePercentage =
      attendanceRecords.length > 0 ? Math.round((presentCount / attendanceRecords.length) * 100) : 0;

    const totalFees = invoices.reduce((s, inv) => s + Number(inv.totalAmount || 0) + Number(inv.lateFeeAmount || 0), 0);
    const totalPaid = invoices.reduce((s, inv) => s + Number(inv.paidAmount || 0), 0);
    const outstandingFeeBalance = Math.max(0, totalFees - totalPaid);

    const pendingHomework = homeworks.filter((h) => !h.submissions || h.submissions.length === 0);

    return NextResponse.json({
      unlinked: false,
      parent: {
        id: ctx.parentProfile.id,
        name: `${ctx.user.firstName} ${ctx.user.lastName}`.trim(),
        email: ctx.user.email,
        phone: ctx.parentProfile.phone,
        relation: ctx.parentProfile.relation,
      },
      linkedChildren: ctx.linkedChildren,
      selectedChild,
      dashboard: {
        attendance: {
          todayStatus: todayRec?.status || 'NOT_MARKED',
          percentage: attendancePercentage,
          presentCount,
          absentCount,
          leaveCount,
          totalDays: attendanceRecords.length,
        },
        upcomingExams,
        recentResults: recentMarks.map((m) => ({
          id: m.id,
          examName: m.exam.name,
          term: m.exam.term,
          subjectName: m.subject.name,
          totalMarks: m.totalMarks,
          maxMarks: m.maxMarks,
          percentage: m.percentage,
          grade: m.grade,
          isPassed: m.isPassed,
        })),
        publishedReportCards: publishedReportCards.map((p) => ({
          publicationId: p.id,
          reportCardId: p.reportCardId,
          examId: p.examId,
          examName: p.exam.name,
          term: p.exam.term,
          board: p.reportCard.board,
          percentage: p.reportCard.percentage,
          overallGrade: p.reportCard.overallGrade,
          resultStatus: p.reportCard.resultStatus,
          publishedAt: p.publishedAt.toISOString(),
        })),
        homeworkSummary: {
          totalCount: homeworks.length,
          pendingCount: pendingHomework.length,
          pendingList: pendingHomework.slice(0, 5).map((h) => ({
            id: h.id,
            title: h.title,
            subject: h.subject?.name || 'General',
            dueDate: h.dueDate.toISOString(),
            maxMarks: h.maxMarks,
          })),
        },
        fees: {
          totalFees,
          totalPaid,
          outstandingBalance: outstandingFeeBalance,
          openInvoicesCount: invoices.filter((i) => i.status !== 'PAID').length,
          nextDueDate: invoices.find((i) => i.status !== 'PAID')?.dueDate?.toISOString() || null,
        },
        transport: transport
          ? {
              assigned: true,
              routeName: transport.route.routeName,
              stopName: transport.stop?.stopName || null,
              pickupTime: transport.stop?.pickupTime || null,
              dropTime: transport.stop?.dropTime || null,
              vehicleNumber: transport.route.vehicle?.vehicleNumber || null,
              gpsEnabled: Boolean(transport.route.vehicle?.gpsDeviceId),
              driverName: transport.route.vehicle?.driverStaff?.user
                ? `${transport.route.vehicle.driverStaff.user.firstName} ${transport.route.vehicle.driverStaff.user.lastName}`
                : null,
              driverPhone: transport.route.vehicle?.driverStaff?.user?.phone || null,
            }
          : { assigned: false, gpsEnabled: false },
        announcements,
        notifications,
        upcomingEvents: events,
        recentLeaveApplications: leaveApplications,
        recentGrievances: grievances,
      },
    });
  } catch (error: any) {
    console.error('[GET /api/parent/dashboard]', error);
    return NextResponse.json({ error: error.message || 'Failed to load Parent Dashboard' }, { status: 500 });
  }
}
