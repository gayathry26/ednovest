import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser, hashPassword } from '@/lib/auth';
import { hasEffectivePermission } from '@/lib/permissions';
import { getInstitutionScope } from '@/lib/api/foundation';
import { logAudit } from '@/lib/audit';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!(await hasEffectivePermission(user, 'ADMISSIONS', 'VIEW'))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { schoolWhere } = getInstitutionScope(user);

    const [leads, seatMatrix, classes] = await Promise.all([
      prisma.onlineAdmissionLead.findMany({
        include: {
          followUps: { orderBy: { followUpDate: 'desc' }, take: 10 },
          statusHistory: { orderBy: { changedAt: 'desc' }, take: 15 },
        },
        orderBy: [{ createdAt: 'desc' }],
      }),
      prisma.classSeatMatrix.findMany({ orderBy: { className: 'asc' } }),
      prisma.class.findMany({
        where: { ...schoolWhere, isActive: true },
        include: {
          sections: { where: { isActive: true }, orderBy: { name: 'asc' } },
        },
        orderBy: { numericOrder: 'asc' },
      }),
    ]);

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
      classes: classes.map((c) => ({
        id: c.id,
        name: c.name,
        sections: c.sections.map((s) => ({ id: s.id, name: s.name, capacity: s.capacity })),
      })),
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
    if (!(await hasEffectivePermission(user, 'ADMISSIONS', 'CREATE'))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { schoolId } = getInstitutionScope(user);
    const body = await req.json();
    const { action } = body;

    // 1. CREATE_ENQUIRY (Walk-In / Phone / CRM Enquiry)
    if (action === 'CREATE_ENQUIRY') {
      const studentName = String(body.studentName || '').trim();
      const parentName = String(body.parentName || '').trim();
      const parentPhone = String(body.parentPhone || '').trim();
      const parentEmail = String(body.parentEmail || '').trim().toLowerCase();
      const applyingClass = String(body.applyingClass || 'Class 1').trim();

      if (!studentName || !parentName || !parentPhone || !parentEmail) {
        return NextResponse.json(
          { error: 'Student name, parent name, phone, and email are required.' },
          { status: 400 }
        );
      }

      const appNo = `ENQ-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`;
      const initialStatus = body.status === 'APPLIED' ? 'APPLIED' : 'ENQUIRY';

      const created = await prisma.$transaction(async (tx) => {
        const lead = await tx.onlineAdmissionLead.create({
          data: {
            applicationNo: appNo,
            studentName,
            dob: String(body.dob || '2015-06-15'),
            gender: String(body.gender || 'MALE').toUpperCase(),
            applyingClass,
            boardPreference: String(body.boardPreference || 'CBSE').toUpperCase(),
            quotaCategory: String(body.quotaCategory || 'GENERAL').toUpperCase(),
            parentName,
            parentPhone,
            parentEmail,
            leadSource: String(body.leadSource || 'WALK_IN').toUpperCase(),
            previousSchool: body.previousSchool ? String(body.previousSchool).trim() : null,
            documentsJson: body.documents ? JSON.stringify(body.documents) : null,
            notes: body.notes ? String(body.notes).trim() : null,
            status: initialStatus,
          },
        });

        await tx.admissionStatusHistory.create({
          data: {
            leadId: lead.id,
            fromStatus: null,
            toStatus: initialStatus,
            remarks: `New ${initialStatus.toLowerCase()} registered via ${lead.leadSource}`,
            changedById: user.id,
          },
        });

        return lead;
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'CREATE_ADMISSION_ENQUIRY',
        module: 'ADMISSIONS',
        recordId: created.id,
        newValue: JSON.stringify({ applicationNo: created.applicationNo, studentName, applyingClass }),
      });

      return NextResponse.json({ success: true, lead: created }, { status: 201 });
    }

    // 2. ADD_FOLLOW_UP (CRM Follow-up Call/Visit/Email)
    if (action === 'ADD_FOLLOW_UP') {
      const { leadId, mode = 'CALL', notes, outcome = 'INTERESTED', nextFollowUpDate } = body;
      if (!leadId || !notes) {
        return NextResponse.json({ error: 'leadId and notes are required.' }, { status: 400 });
      }

      const lead = await prisma.onlineAdmissionLead.findUnique({ where: { id: leadId } });
      if (!lead) return NextResponse.json({ error: 'Enquiry/Application not found.' }, { status: 404 });

      const followUp = await prisma.$transaction(async (tx) => {
        const f = await tx.admissionEnquiryFollowUp.create({
          data: {
            leadId,
            mode: String(mode).toUpperCase(),
            notes: String(notes).trim(),
            outcome: String(outcome).toUpperCase(),
            nextFollowUpDate: nextFollowUpDate ? new Date(nextFollowUpDate) : null,
            counselorName: `${user.firstName} ${user.lastName}`,
            createdById: user.id,
          },
        });

        if (lead.status === 'ENQUIRY') {
          await tx.onlineAdmissionLead.update({
            where: { id: leadId },
            data: { status: 'FOLLOW_UP' },
          });
          await tx.admissionStatusHistory.create({
            data: {
              leadId,
              fromStatus: 'ENQUIRY',
              toStatus: 'FOLLOW_UP',
              remarks: `Follow-up (${mode}): ${String(notes).slice(0, 120)}`,
              changedById: user.id,
            },
          });
        }

        return f;
      });

      return NextResponse.json({ success: true, followUp }, { status: 201 });
    }

    // 3. VERIFY_DOCUMENTS
    if (action === 'VERIFY_DOCUMENTS') {
      const { id, documents, remarks } = body;
      if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
      const lead = await prisma.onlineAdmissionLead.findUnique({ where: { id } });
      if (!lead) return NextResponse.json({ error: 'Application not found' }, { status: 404 });

      const updated = await prisma.$transaction(async (tx) => {
        const u = await tx.onlineAdmissionLead.update({
          where: { id },
          data: {
            documentsVerified: true,
            verifiedById: user.id,
            documentsJson: documents ? JSON.stringify(documents) : lead.documentsJson,
            status: 'DOCS_VERIFIED',
          },
        });
        await tx.admissionStatusHistory.create({
          data: {
            leadId: id,
            fromStatus: lead.status,
            toStatus: 'DOCS_VERIFIED',
            remarks: remarks || 'Admission documents verified by admissions desk',
            changedById: user.id,
          },
        });
        return u;
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'VERIFY_ADMISSION_DOCUMENTS',
        module: 'ADMISSIONS',
        recordId: id,
        newValue: JSON.stringify({ applicationNo: updated.applicationNo, documentsVerified: true }),
      });

      return NextResponse.json({ success: true, lead: updated });
    }

    // 4. APPROVE_ADMISSION (Requires ADMISSIONS:APPROVE)
    if (action === 'APPROVE_ADMISSION') {
      if (!(await hasEffectivePermission(user, 'ADMISSIONS', 'APPROVE'))) {
        return NextResponse.json(
          { error: 'Forbidden: Only Principal or Admin can approve admissions.' },
          { status: 403 }
        );
      }
      const { id, remarks } = body;
      if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
      const lead = await prisma.onlineAdmissionLead.findUnique({ where: { id } });
      if (!lead) return NextResponse.json({ error: 'Application not found' }, { status: 404 });

      const updated = await prisma.$transaction(async (tx) => {
        const u = await tx.onlineAdmissionLead.update({
          where: { id },
          data: {
            status: 'APPROVED',
            approvedById: user.id,
            approvedAt: new Date(),
          },
        });
        await tx.admissionStatusHistory.create({
          data: {
            leadId: id,
            fromStatus: lead.status,
            toStatus: 'APPROVED',
            remarks: remarks || `Approved by ${user.firstName} ${user.lastName}`,
            changedById: user.id,
          },
        });
        return u;
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'APPROVE_ADMISSION',
        module: 'ADMISSIONS',
        recordId: id,
        newValue: JSON.stringify({ applicationNo: updated.applicationNo, status: 'APPROVED' }),
      });

      return NextResponse.json({ success: true, lead: updated });
    }

    // 5. CONFIRM_FEE (Admission Fee Confirmation + Atomic Ledger Entry)
    if (action === 'CONFIRM_FEE') {
      const { id, feePaymentRef, amount = 500, remarks } = body;
      if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
      const lead = await prisma.onlineAdmissionLead.findUnique({ where: { id } });
      if (!lead) return NextResponse.json({ error: 'Application not found' }, { status: 404 });

      const ref = String(feePaymentRef || `ADM-FEE-${Date.now().toString().slice(-6)}`).trim();

      const updated = await prisma.$transaction(async (tx) => {
        const u = await tx.onlineAdmissionLead.update({
          where: { id },
          data: {
            applicationFeePaid: true,
            feePaymentRef: ref,
            status: 'FEE_CONFIRMED',
          },
        });

        await tx.financialLedgerEntry.create({
          data: {
            schoolId,
            entryNumber: `LED-ADM-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
            entryType: 'INCOME',
            categoryName: 'Admission Fee',
            amount: Number(amount) || 500,
            paymentMode: 'ONLINE',
            referenceType: 'FEE_PAYMENT',
            referenceId: ref,
            description: `Admission Fee Confirmation — ${lead.studentName} (${lead.applicationNo})`,
            createdById: user.id,
          },
        });

        await tx.admissionStatusHistory.create({
          data: {
            leadId: id,
            fromStatus: lead.status,
            toStatus: 'FEE_CONFIRMED',
            remarks: remarks || `Admission fee confirmed (Ref: ${ref})`,
            changedById: user.id,
          },
        });

        return u;
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'CONFIRM_ADMISSION_FEE',
        module: 'ADMISSIONS',
        recordId: id,
        newValue: JSON.stringify({ applicationNo: updated.applicationNo, feePaymentRef: ref, amount }),
      });

      return NextResponse.json({ success: true, lead: updated });
    }

    // 6. UPDATE_LEAD (General stage / score / rank update with status history)
    if (action === 'UPDATE_LEAD') {
      const { id, status, entranceScore, interviewDate, meritRank, notes } = body;
      if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

      const existing = await prisma.onlineAdmissionLead.findUnique({ where: { id } });
      if (!existing) return NextResponse.json({ error: 'Application not found' }, { status: 404 });

      const updated = await prisma.$transaction(async (tx) => {
        const u = await tx.onlineAdmissionLead.update({
          where: { id },
          data: {
            status: status || undefined,
            entranceScore: entranceScore !== undefined ? Number(entranceScore) : undefined,
            interviewDate: interviewDate ? new Date(interviewDate) : undefined,
            meritRank: meritRank !== undefined ? Number(meritRank) : undefined,
            notes: notes !== undefined ? notes : undefined,
          },
        });

        if (status && status !== existing.status) {
          await tx.admissionStatusHistory.create({
            data: {
              leadId: id,
              fromStatus: existing.status,
              toStatus: status,
              remarks: notes || `Stage changed to ${status}`,
              changedById: user.id,
            },
          });
        }
        return u;
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'UPDATE_ADMISSION_LEAD',
        module: 'ADMISSIONS',
        recordId: id,
        newValue: JSON.stringify({
          status: updated.status,
          entranceScore: updated.entranceScore,
          meritRank: updated.meritRank,
        }),
      });

      return NextResponse.json({ success: true, lead: updated });
    }

    // 7. SAVE_SEAT_MATRIX
    if (action === 'SAVE_SEAT_MATRIX') {
      const {
        className,
        totalSeats = 60,
        generalSeats = 40,
        rteQuotaSeats = 15,
        staffWardSeats = 5,
        applicationFee = 500,
      } = body;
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
        schoolId,
        userId: user.id,
        action: 'UPDATE_SEAT_MATRIX',
        module: 'ADMISSIONS',
        recordId: saved.id,
        newValue: JSON.stringify(saved),
      });

      return NextResponse.json({ success: true, seat: saved });
    }

    // 8. CONVERT_TO_STUDENT (Full Atomic Single-Record Registration + Guardian + Health + Previous School + Docs + Class/Section)
    if (action === 'CONVERT_TO_STUDENT') {
      const { id, classId: requestedClassId, sectionId: requestedSectionId, bloodGroup = 'O+', house = 'Emerald' } = body;
      const lead = await prisma.onlineAdmissionLead.findUnique({ where: { id } });
      if (!lead) return NextResponse.json({ error: 'Application not found' }, { status: 404 });
      if (lead.status === 'CONVERTED' || lead.convertedStudentId) {
        return NextResponse.json(
          {
            error: 'Application has already been converted to an enrolled student (duplicate registration blocked).',
            studentId: lead.convertedStudentId,
          },
          { status: 409 }
        );
      }

      const parts = lead.studentName.trim().split(/\s+/);
      const firstName = parts[0];
      const lastName = parts.slice(1).join(' ') || 'Student';
      const admNo = `EDV-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`;
      const passHash = await hashPassword('password123');

      const result = await prisma.$transaction(async (tx) => {
        // 1. Canonical Student User + StudentProfile
        const stUser = await tx.user.create({
          data: {
            schoolId,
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
            bloodGroup,
            house,
            emergencyContact: lead.parentPhone,
            fatherName: lead.parentName,
            fatherPhone: lead.parentPhone,
            previousSchool: lead.previousSchool || null,
            city: 'Chennai',
            state: 'Tamil Nadu',
            lifecycleStage: 'ACTIVE_ENROLLMENT',
          },
        });

        // 2. Guardian (reuse existing Parent by email to avoid duplication, else create!)
        let parentProfile = null as { id: string; userId: string } | null;
        if (lead.parentEmail) {
          const existingParentUser = await tx.user.findUnique({
            where: { email: lead.parentEmail.toLowerCase() },
            include: { parentProfile: true },
          });

          if (existingParentUser?.parentProfile) {
            parentProfile = existingParentUser.parentProfile;
          } else if (!existingParentUser) {
            const pParts = lead.parentName.trim().split(/\s+/);
            const pUser = await tx.user.create({
              data: {
                schoolId,
                email: lead.parentEmail.toLowerCase(),
                username: `par_${admNo.toLowerCase()}`,
                passwordHash: passHash,
                role: 'PARENT',
                firstName: pParts[0] || 'Parent',
                lastName: pParts.slice(1).join(' ') || 'Guardian',
                phone: lead.parentPhone,
              },
            });
            parentProfile = await tx.parentProfile.create({
              data: {
                userId: pUser.id,
                relation: 'Guardian',
                phone: lead.parentPhone,
              },
            });
          }

          if (parentProfile) {
            await tx.studentParentMap.upsert({
              where: {
                studentId_parentId: { studentId: st.id, parentId: parentProfile.id },
              },
              update: { isPrimary: true },
              create: { studentId: st.id, parentId: parentProfile.id, isPrimary: true },
            });
          }
        }

        // 3. Class & Section Enrollment (explicit selection OR match applyingClass)
        const currentYear = await tx.academicYear.findFirst({
          where: { isCurrent: true, OR: [{ schoolId }, { schoolId: null }] },
        });
        let enrolledClassName = lead.applyingClass;
        let enrolledSectionName = 'A';
        let assignedSectionId: string | null = null;

        if (currentYear) {
          let targetSection = requestedSectionId
            ? await tx.section.findUnique({
                where: { id: requestedSectionId },
                include: { class: true },
              })
            : null;

          if (!targetSection) {
            const cls =
              (requestedClassId
                ? await tx.class.findUnique({
                    where: { id: requestedClassId },
                    include: { sections: { where: { isActive: true }, orderBy: { name: 'asc' } } },
                  })
                : null) ||
              (await tx.class.findFirst({
                where: { name: lead.applyingClass, isActive: true },
                include: { sections: { where: { isActive: true }, orderBy: { name: 'asc' } } },
              })) ||
              (await tx.class.findFirst({
                where: { isActive: true },
                include: { sections: { where: { isActive: true }, orderBy: { name: 'asc' } } },
              }));

            if (cls && cls.sections[0]) {
              targetSection = { ...cls.sections[0], class: cls };
            }
          }

          if (targetSection) {
            await tx.studentEnrollment.create({
              data: {
                studentId: st.id,
                classId: targetSection.classId,
                sectionId: targetSection.id,
                academicYearId: currentYear.id,
                status: 'ACTIVE',
              },
            });
            enrolledClassName = targetSection.class.name;
            enrolledSectionName = targetSection.name;
            assignedSectionId = targetSection.id;
          }
        }

        // 4. Baseline StudentHealthProfile (connected to same studentId!)
        await tx.studentHealthProfile.create({
          data: {
            studentId: st.id,
            bloodGroup,
            allergies: 'None reported at admission',
            emergencyMedicalNotes: `Primary guardian contact: ${lead.parentName} (${lead.parentPhone})`,
          },
        });

        // 5. Previous School Record (if provided on application)
        if (lead.previousSchool) {
          await tx.previousSchoolRecord.create({
            data: {
              studentId: st.id,
              schoolName: lead.previousSchool,
              board: lead.boardPreference || 'CBSE',
              remarks: `Transferred during admission ${lead.applicationNo}`,
            },
          });
        }

        // 6. Carry over verified admission documents into StudentDocument
        if (lead.documentsJson) {
          try {
            const parsedDocs = JSON.parse(lead.documentsJson);
            if (Array.isArray(parsedDocs)) {
              for (const doc of parsedDocs.slice(0, 8)) {
                const docTitle = typeof doc === 'string' ? doc : doc?.title || doc?.documentType || 'Admission Document';
                const docType = typeof doc === 'string' ? 'OTHER' : doc?.documentType || 'OTHER';
                const docUrl = typeof doc === 'string' ? '/uploads/verified-doc.pdf' : doc?.fileUrl || '/uploads/verified-doc.pdf';
                await tx.studentDocument.create({
                  data: {
                    studentId: st.id,
                    title: String(docTitle),
                    documentType: String(docType),
                    fileUrl: String(docUrl),
                    status: lead.documentsVerified ? 'VERIFIED' : 'PENDING',
                    verifiedById: lead.documentsVerified ? lead.verifiedById || user.id : null,
                    verifiedAt: lead.documentsVerified ? new Date() : null,
                  },
                });
              }
            }
          } catch {}
        }

        // 7. Mark Lead CONVERTED + Status History + Seat Matrix increment
        const leadUpd = await tx.onlineAdmissionLead.update({
          where: { id: lead.id },
          data: {
            status: 'CONVERTED',
            convertedStudentId: st.id,
            assignedSectionId,
            applicationFeePaid: true,
          },
        });

        await tx.admissionStatusHistory.create({
          data: {
            leadId: lead.id,
            fromStatus: lead.status,
            toStatus: 'CONVERTED',
            remarks: `Converted to Student ${admNo} (${enrolledClassName}-${enrolledSectionName})`,
            changedById: user.id,
          },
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

        return {
          student: st,
          updatedLead: leadUpd,
          parentId: parentProfile?.id || null,
          enrolledClassName,
          enrolledSectionName,
          assignedSectionId,
        };
      });

      await logAudit({
        schoolId,
        userId: user.id,
        action: 'AUTO_CONVERT_ADMISSION_TO_STUDENT',
        module: 'ADMISSIONS',
        recordId: result.student.id,
        newValue: JSON.stringify({
          applicationNo: lead.applicationNo,
          admissionNumber: admNo,
          class: result.enrolledClassName,
          section: result.enrolledSectionName,
          parentId: result.parentId,
        }),
      });

      return NextResponse.json({
        success: true,
        admissionNumber: admNo,
        studentId: result.student.id,
        parentId: result.parentId,
        className: result.enrolledClassName,
        sectionName: result.enrolledSectionName,
        lead: result.updatedLead,
      });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    console.error('[Admissions 2.0 POST]', error);
    return NextResponse.json({ error: error.message || 'Admissions action failed' }, { status: 500 });
  }
}
