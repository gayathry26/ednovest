import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import {
  ApiError,
  apiOk,
  getInstitutionScope,
  handleApiError,
  requireAuth,
  validateRequiredString,
} from '@/lib/api/foundation';

const REQUEST_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'CLASS_TEACHER', 'TEACHER'];
const APPROVE_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'];
const VALID_STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'LEAVE'];

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (!REQUEST_ROLES.includes(user.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'Insufficient privileges to view attendance correction requests.');
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status') || undefined;
    const isApprover = APPROVE_ROLES.includes(user.role);

    const requests = await prisma.attendanceCorrectionRequest.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(!isApprover ? { requestedById: user.id } : {}),
      },
      include: {
        attendanceRecord: {
          include: {
            student: { include: { user: { select: { firstName: true, lastName: true } } } },
            section: { include: { class: { select: { name: true } } } },
          },
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 100,
    });

    return apiOk({
      requests: requests.map((r) => ({
        id: r.id,
        attendanceRecordId: r.attendanceRecordId,
        studentId: r.studentId,
        studentName: `${r.attendanceRecord.student.user.firstName} ${r.attendanceRecord.student.user.lastName}`,
        admissionNumber: r.attendanceRecord.student.admissionNumber,
        classSection: `${r.attendanceRecord.section.class.name}-${r.attendanceRecord.section.name}`,
        date: r.date.toISOString().slice(0, 10),
        periodIndex: r.attendanceRecord.periodIndex,
        previousStatus: r.previousStatus,
        requestedStatus: r.requestedStatus,
        reason: r.reason,
        status: r.status,
        reviewRemarks: r.reviewRemarks,
        createdAt: r.createdAt,
        reviewedAt: r.reviewedAt,
      })),
      canApprove: isApprover,
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/attendance/corrections');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (!REQUEST_ROLES.includes(user.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'Only faculty or admins can request attendance corrections.');
    }

    const { schoolId } = getInstitutionScope(user);
    const body = await req.json();
    const attendanceRecordId = validateRequiredString(body.attendanceRecordId, 'Attendance record');
    const requestedStatus = String(body.requestedStatus || '').toUpperCase();
    const reason = validateRequiredString(body.reason, 'Correction reason', 5, 1000);

    if (!VALID_STATUSES.includes(requestedStatus)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid requested attendance status.');
    }

    const record = await prisma.attendanceRecord.findUnique({ where: { id: attendanceRecordId } });
    if (!record) throw new ApiError(404, 'NOT_FOUND', 'Attendance record not found.');

    if (record.status === requestedStatus) {
      throw new ApiError(400, 'VALIDATION_ERROR', `Attendance is already marked ${requestedStatus}.`);
    }

    const pendingDup = await prisma.attendanceCorrectionRequest.findFirst({
      where: { attendanceRecordId, status: 'PENDING' },
    });
    if (pendingDup) {
      throw new ApiError(409, 'CONFLICT', 'A pending correction request already exists for this attendance entry.');
    }

    const created = await prisma.attendanceCorrectionRequest.create({
      data: {
        attendanceRecordId,
        studentId: record.studentId,
        sectionId: record.sectionId,
        date: record.date,
        previousStatus: record.status,
        requestedStatus,
        reason,
        requestedById: user.id,
        status: 'PENDING',
      },
    });

    await logAudit({
      schoolId,
      userId: user.id,
      action: 'REQUEST_ATTENDANCE_CORRECTION',
      module: 'ATTENDANCE',
      recordId: created.id,
      previousValue: record.status,
      newValue: `${requestedStatus} (Reason: ${reason.slice(0, 120)})`,
    });

    return apiOk({ request: created }, 201);
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/attendance/corrections');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const approver = await requireAuth();
    if (!APPROVE_ROLES.includes(approver.role)) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'Only Principal, Vice Principal, or Admin can authorize attendance corrections.'
      );
    }

    const { schoolId } = getInstitutionScope(approver);
    const body = await req.json();
    const id = validateRequiredString(body.id, 'Correction request ID');
    const decision = String(body.decision || body.status || '').toUpperCase();
    const reviewRemarks = body.reviewRemarks ? String(body.reviewRemarks).trim() : null;

    if (!['APPROVED', 'REJECTED'].includes(decision)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Decision must be APPROVED or REJECTED.');
    }

    const result = await prisma.$transaction(async (tx) => {
      const reqRow = await tx.attendanceCorrectionRequest.findUnique({ where: { id } });
      if (!reqRow) throw new ApiError(404, 'NOT_FOUND', 'Correction request not found.');
      if (reqRow.status !== 'PENDING') {
        throw new ApiError(409, 'CONFLICT', `Correction request is already ${reqRow.status}.`);
      }

      const updatedReq = await tx.attendanceCorrectionRequest.update({
        where: { id },
        data: {
          status: decision,
          reviewedById: approver.id,
          reviewRemarks: reviewRemarks || `${decision} by ${approver.firstName} ${approver.lastName}`,
          reviewedAt: new Date(),
        },
      });

      let updatedAttendance = null;
      if (decision === 'APPROVED') {
        updatedAttendance = await tx.attendanceRecord.update({
          where: { id: reqRow.attendanceRecordId },
          data: {
            status: reqRow.requestedStatus,
            remarks: `Corrected ${reqRow.previousStatus}→${reqRow.requestedStatus} (Authorized by ${approver.firstName} ${approver.lastName})`,
          },
        });
      }

      return { request: updatedReq, attendanceRecord: updatedAttendance };
    });

    await logAudit({
      schoolId,
      userId: approver.id,
      action: `ATTENDANCE_CORRECTION_${decision}`,
      module: 'ATTENDANCE',
      recordId: id,
      newValue: JSON.stringify({
        decision,
        attendanceRecordId: result.request.attendanceRecordId,
        newStatus: decision === 'APPROVED' ? result.request.requestedStatus : result.request.previousStatus,
      }),
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error, 'PATCH /api/v1/attendance/corrections');
  }
}
