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
import { assertStudentAccess, getScopedStudentWhere } from '@/services/studentAccess.service';

const HEALTH_WRITE_ROLES = [
  'SUPER_ADMIN',
  'SCHOOL_ADMIN',
  'PRINCIPAL',
  'VICE_PRINCIPAL',
  'NURSE',
  'COUNSELLOR',
];

export async function GET() {
  try {
    const user = await requireAuth();
    const studentWhere = await getScopedStudentWhere(user);

    const [profiles, visits, schedules, students] = await Promise.all([
      prisma.studentHealthProfile.findMany({
        where: { student: studentWhere },
        include: {
          student: {
            include: {
              user: { select: { firstName: true, lastName: true } },
              enrollments: {
                where: { status: 'ACTIVE' },
                include: { class: true, section: true },
                take: 1,
              },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.clinicVisit.findMany({
        where: { student: studentWhere },
        include: {
          student: {
            include: {
              user: { select: { firstName: true, lastName: true } },
              enrollments: {
                where: { status: 'ACTIVE' },
                include: { class: true, section: true },
                take: 1,
              },
            },
          },
        },
        orderBy: { visitDate: 'desc' },
        take: 100,
      }),
      prisma.healthCheckupSchedule.findMany({
        orderBy: { scheduledDate: 'asc' },
      }),
      prisma.studentProfile.findMany({
        where: { ...studentWhere, isArchived: false },
        include: {
          user: { select: { firstName: true, lastName: true } },
          enrollments: {
            where: { status: 'ACTIVE' },
            include: { class: true, section: true },
            take: 1,
          },
        },
        take: 200,
      }),
    ]);

    return apiOk({
      profiles,
      visits,
      schedules,
      students: students.map((s) => ({
        id: s.id,
        admissionNumber: s.admissionNumber,
        name: `${s.user.firstName} ${s.user.lastName}`,
        classSection: s.enrollments[0]
          ? `${s.enrollments[0].class.name}-${s.enrollments[0].section.name}`
          : 'Unassigned',
      })),
      canManage: HEALTH_WRITE_ROLES.includes(user.role),
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/health-clinic');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (!HEALTH_WRITE_ROLES.includes(user.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'Only Nurse, Counsellor, Principal, or Admin can record health/medical visits.');
    }

    const { schoolId } = getInstitutionScope(user);
    const body = await req.json();
    const { action } = body;

    if (action === 'UPSERT_HEALTH_PROFILE') {
      const studentId = validateRequiredString(body.studentId, 'Student');
      await assertStudentAccess(user, studentId);

      const saved = await prisma.studentHealthProfile.upsert({
        where: { studentId },
        update: {
          bloodGroup: body.bloodGroup || undefined,
          heightCm: body.heightCm !== undefined ? Number(body.heightCm) : undefined,
          weightKg: body.weightKg !== undefined ? Number(body.weightKg) : undefined,
          visionLeft: body.visionLeft || undefined,
          visionRight: body.visionRight || undefined,
          allergies: body.allergies !== undefined ? String(body.allergies) : undefined,
          chronicConditions: body.chronicConditions !== undefined ? String(body.chronicConditions) : undefined,
          emergencyMedicalNotes: body.emergencyMedicalNotes !== undefined ? String(body.emergencyMedicalNotes) : undefined,
          immunizationsJson: body.immunizations ? JSON.stringify(body.immunizations) : undefined,
          doctorName: body.doctorName !== undefined ? String(body.doctorName) : undefined,
          doctorPhone: body.doctorPhone !== undefined ? String(body.doctorPhone) : undefined,
          lastCheckupDate: new Date(),
        },
        create: {
          studentId,
          bloodGroup: body.bloodGroup || 'O+',
          heightCm: Number(body.heightCm || 150),
          weightKg: Number(body.weightKg || 45),
          visionLeft: body.visionLeft || '6/6',
          visionRight: body.visionRight || '6/6',
          allergies: body.allergies || 'None',
          chronicConditions: body.chronicConditions || null,
          emergencyMedicalNotes: body.emergencyMedicalNotes || null,
          immunizationsJson: body.immunizations ? JSON.stringify(body.immunizations) : null,
          doctorName: body.doctorName || null,
          doctorPhone: body.doctorPhone || null,
          lastCheckupDate: new Date(),
        },
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'UPSERT_HEALTH_PROFILE',
        module: 'HEALTH_CLINIC',
        recordId: saved.id,
        newValue: JSON.stringify({ studentId, bloodGroup: saved.bloodGroup }),
      });

      return apiOk({ profile: saved });
    }

    if (action === 'LOG_CLINIC_VISIT') {
      const studentId = validateRequiredString(body.studentId, 'Student');
      const symptoms = validateRequiredString(body.symptoms, 'Symptoms', 2, 500);
      const treatmentGiven = validateRequiredString(body.treatmentGiven, 'Treatment given', 2, 500);
      await assertStudentAccess(user, studentId);

      const referredToHospital = Boolean(body.referredToHospital);

      const visit = await prisma.$transaction(async (tx) => {
        const v = await tx.clinicVisit.create({
          data: {
            studentId,
            visitDate: body.visitDate ? new Date(body.visitDate) : new Date(),
            symptoms,
            treatmentGiven,
            medicineAdministered: body.medicineAdministered ? String(body.medicineAdministered).trim() : null,
            referredToHospital,
            attendedByNurse: body.attendedByNurse || `${user.firstName} ${user.lastName}`,
          },
        });

        // Notify parent on medical room visit (always if referred or notifyParent=true)
        if (referredToHospital || body.notifyParent !== false) {
          const st = await tx.studentProfile.findUnique({
            where: { id: studentId },
            include: {
              user: true,
              parents: { include: { parent: { include: { user: true } } }, take: 1 },
            },
          });
          if (st?.parents[0]?.parent?.user) {
            await tx.notification.create({
              data: {
                userId: st.parents[0].parent.user.id,
                title: referredToHospital
                  ? `URGENT Medical Referral: ${st.user.firstName}`
                  : `Medical Room Visit: ${st.user.firstName}`,
                message: `${st.user.firstName} ${st.user.lastName} visited the school medical room (${symptoms}). Treatment: ${treatmentGiven}.${referredToHospital ? ' Referred for hospital follow-up — please contact school immediately.' : ''}`,
                type: 'HEALTH',
                link: `/dashboard/students/${studentId}`,
              },
            });
          }
        }
        return v;
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'LOG_CLINIC_VISIT',
        module: 'HEALTH_CLINIC',
        recordId: visit.id,
        newValue: JSON.stringify({ studentId, symptoms, referredToHospital }),
      });

      return apiOk({ visit }, 201);
    }

    if (action === 'SCHEDULE_CHECKUP') {
      const title = validateRequiredString(body.title, 'Checkup title');
      const scheduledDate = new Date(String(body.scheduledDate || ''));
      if (isNaN(scheduledDate.getTime())) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'Valid scheduledDate is required.');
      }

      const schedule = await prisma.healthCheckupSchedule.create({
        data: {
          title,
          targetClassId: body.targetClassId || null,
          scheduledDate,
          doctorName: body.doctorName || 'Dr. S. K. Joshi (Visiting Paediatrician)',
          checkupType: body.checkupType || 'General Physical & Vision Screening',
          status: 'SCHEDULED',
        },
      });

      return apiOk({ schedule }, 201);
    }

    throw new ApiError(400, 'VALIDATION_ERROR', 'Unknown health clinic action.');
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/health-clinic');
  }
}
