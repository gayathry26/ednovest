import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser, hashPassword } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { logAudit } from '@/lib/audit';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'ADMISSIONS', 'VIEW')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const [leads, seatMatrix] = await Promise.all([
      prisma.onlineAdmissionLead.findMany({ orderBy: [{ meritRank: 'asc' }, { createdAt: 'desc' }] }),
      prisma.classSeatMatrix.findMany({ orderBy: { className: 'asc' } }),
    ]);

    // Source / Lead Analytics
    const sourceMap = new Map<string, { source: string; total: number; converted: number }>();
    for (const l of leads) {
      const cur = sourceMap.get(l.leadSource) || { source: l.leadSource, total: 0, converted: 0 };
      cur.total += 1;
      if (l.status === 'CONVERTED') cur.converted += 1;
      sourceMap.set(l.leadSource, cur);
    }

    return NextResponse.json({
      leads,
      seatMatrix,
      sourceAnalytics: Array.from(sourceMap.values()),
    });
  } catch (error) {
    console.error('[Admissions 2.0 GET]', error);
    return NextResponse.json({ error: 'Failed to load Admissions 2.0' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'ADMISSIONS', 'CREATE')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const { action } = body;

    if (action === 'UPDATE_LEAD') {
      const { id, status, entranceScore, interviewDate, meritRank, notes } = body;
      if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

      const updated = await prisma.onlineAdmissionLead.update({
        where: { id },
        data: {
          status: status || undefined,
          entranceScore: entranceScore !== undefined ? Number(entranceScore) : undefined,
          interviewDate: interviewDate ? new Date(interviewDate) : undefined,
          meritRank: meritRank !== undefined ? Number(meritRank) : undefined,
          notes: notes !== undefined ? notes : undefined,
        },
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'UPDATE_ADMISSION_LEAD',
        module: 'ADMISSIONS',
        recordId: id,
        newValue: JSON.stringify({ status: updated.status, entranceScore: updated.entranceScore, meritRank: updated.meritRank }),
      });

      return NextResponse.json({ success: true, lead: updated });
    }

    if (action === 'SAVE_SEAT_MATRIX') {
      const { className, totalSeats = 60, generalSeats = 40, rteQuotaSeats = 15, staffWardSeats = 5, applicationFee = 500 } = body;
      if (!className) return NextResponse.json({ error: 'className required' }, { status: 400 });
      const saved = await prisma.classSeatMatrix.upsert({
        where: { className },
        update: {
          totalSeats: Number(totalSeats),
          generalSeats: Number(generalSeats),
          rteQuotaSeats: Number(rteQuotaSeats),
          staffWardSeats: Number(staffWardSeats),
          applicationFee: Number(applicationFee),
        },
        create: {
          className,
          totalSeats: Number(totalSeats),
          generalSeats: Number(generalSeats),
          rteQuotaSeats: Number(rteQuotaSeats),
          staffWardSeats: Number(staffWardSeats),
          applicationFee: Number(applicationFee),
        },
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'UPDATE_SEAT_MATRIX',
        module: 'ADMISSIONS',
        recordId: saved.id,
        newValue: JSON.stringify(saved),
      });

      return NextResponse.json({ success: true, seat: saved });
    }

    if (action === 'CONVERT_TO_STUDENT') {
      const { id } = body;
      const lead = await prisma.onlineAdmissionLead.findUnique({ where: { id } });
      if (!lead) return NextResponse.json({ error: 'Application not found' }, { status: 404 });
      if (lead.status === 'CONVERTED') {
        return NextResponse.json({ error: 'Already converted to student' }, { status: 400 });
      }

      const parts = lead.studentName.trim().split(/\s+/);
      const firstName = parts[0];
      const lastName = parts.slice(1).join(' ') || 'Student';
      const admNo = `EDV-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`;
      const passHash = await hashPassword('password123');

      // Atomic transaction: User + StudentProfile + Enrollment + Lead update + SeatMatrix increment
      const { student, updatedLead } = await prisma.$transaction(async (tx) => {
        const stUser = await tx.user.create({
          data: {
            schoolId: user.schoolId,
            email: `stu.${admNo.toLowerCase()}@edvonest.com`,
            username: admNo.toLowerCase(),
            passwordHash: passHash,
            role: 'STUDENT',
            firstName,
            lastName,
            phone: lead.parentPhone,
          },
        });

        const st = await tx.studentProfile.create({
          data: {
            userId: stUser.id,
            admissionNumber: admNo,
            dob: new Date(lead.dob || '2014-05-10'),
            gender: lead.gender,
            emergencyContact: lead.parentPhone,
            city: 'Chennai',
            state: 'Tamil Nadu',
            lifecycleStage: 'ACTIVE_ENROLLMENT',
          },
        });

        const currentYear = await tx.academicYear.findFirst({ where: { isCurrent: true } });
        if (currentYear) {
          const cls =
            (await tx.class.findFirst({
              where: { name: lead.applyingClass, isActive: true },
              include: { sections: { where: { isActive: true }, orderBy: { name: 'asc' } } },
            })) ||
            (await tx.class.findFirst({
              where: { isActive: true },
              include: { sections: { where: { isActive: true }, orderBy: { name: 'asc' } } },
            }));

          if (cls && cls.sections[0]) {
            await tx.studentEnrollment.create({
              data: {
                studentId: st.id,
                classId: cls.id,
                sectionId: cls.sections[0].id,
                academicYearId: currentYear.id,
              },
            });
          }
        }

        const leadUpd = await tx.onlineAdmissionLead.update({
          where: { id: lead.id },
          data: { status: 'CONVERTED', convertedStudentId: st.id, applicationFeePaid: true },
        });

        const seatRow = await tx.classSeatMatrix.findUnique({
          where: { className: lead.applyingClass },
        });
        if (seatRow) {
          await tx.classSeatMatrix.update({
            where: { id: seatRow.id },
            data: { filledSeats: { increment: 1 } },
          });
        }

        return { student: st, updatedLead: leadUpd };
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'AUTO_CONVERT_ADMISSION_TO_STUDENT',
        module: 'ADMISSIONS',
        recordId: student.id,
        newValue: JSON.stringify({ applicationNo: lead.applicationNo, admissionNumber: admNo }),
      });

      return NextResponse.json({
        success: true,
        admissionNumber: admNo,
        studentId: student.id,
        lead: updatedLead,
      });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    console.error('[Admissions 2.0 POST]', error);
    return NextResponse.json({ error: error.message || 'Admissions action failed' }, { status: 500 });
  }
}
