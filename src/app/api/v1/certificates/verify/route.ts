import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { ApiError, apiOk, handleApiError, requireAuth, validateRequiredString } from '@/lib/api/foundation';

export async function GET(req: NextRequest) {
  try {
    await requireAuth();
    const { searchParams } = new URL(req.url);
    const code = validateRequiredString(searchParams.get('code'), 'Certificate or Admission code');

    const cert = await prisma.issuedCertificate.findUnique({
      where: { certificateNo: code },
      include: {
        student: {
          include: {
            user: { select: { firstName: true, lastName: true } },
            enrollments: { where: { status: 'ACTIVE' }, include: { class: true, section: true }, take: 1 },
          },
        },
      },
    });

    if (cert) {
      return apiOk({
        verified: true,
        recordType: 'CERTIFICATE',
        certificateNo: cert.certificateNo,
        certificateType: cert.certificateType,
        studentName: `${cert.student.user.firstName} ${cert.student.user.lastName}`,
        admissionNumber: cert.student.admissionNumber,
        issueDate: cert.issueDate,
        purpose: cert.purpose,
        generatedBy: cert.generatedBy,
      });
    }

    const student = await prisma.studentProfile.findUnique({
      where: { admissionNumber: code },
      include: {
        user: { select: { firstName: true, lastName: true } },
        enrollments: { where: { status: 'ACTIVE' }, include: { class: true, section: true }, take: 1 },
      },
    });

    if (student) {
      return apiOk({
        verified: true,
        recordType: 'STUDENT_ID_CARD',
        admissionNumber: student.admissionNumber,
        studentName: `${student.user.firstName} ${student.user.lastName}`,
        classSection: student.enrollments[0]
          ? `${student.enrollments[0].class.name}-${student.enrollments[0].section.name}`
          : 'Unassigned',
        lifecycleStage: student.lifecycleStage,
        bloodGroup: student.bloodGroup,
      });
    }

    throw new ApiError(404, 'NOT_FOUND', `No verified certificate or ID card found for "${code}".`);
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/certificates/verify');
  }
}
