import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { paymentGateway, PaymentMethod } from '@/lib/payments/gatewayAdapter';

/**
 * PUBLIC ADMISSIONS APPLICATION ENDPOINT (Shareable /apply form — no login required)
 */
export async function GET() {
  try {
    const seats = await prisma.classSeatMatrix.findMany({ orderBy: { className: 'asc' } });
    return NextResponse.json({ seats });
  } catch {
    return NextResponse.json({ seats: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      studentName,
      dob,
      gender = 'MALE',
      applyingClass,
      boardPreference = 'CBSE',
      quotaCategory = 'GENERAL',
      parentName,
      parentPhone,
      parentEmail,
      leadSource = 'WEBSITE',
      documents = [],
      payApplicationFee = true,
      paymentMethod = 'UPI',
    } = body;

    if (!studentName || !dob || !applyingClass || !parentName || !parentPhone || !parentEmail) {
      return NextResponse.json(
        { error: 'Student name, DOB, applying class, and parent contact details are required.' },
        { status: 400 }
      );
    }

    const seatRow = await prisma.classSeatMatrix.findUnique({ where: { className: applyingClass } });
    const appFee = seatRow?.applicationFee ?? 500;
    const applicationNo = `ADM-2026-${Date.now().toString().slice(-5)}`;

    let feePaymentRef: string | null = null;
    let applicationFeePaid = false;

    if (payApplicationFee) {
      const gw = await paymentGateway.initiatePayment({
        amount: appFee,
        method: paymentMethod as PaymentMethod,
        payerName: parentName,
        referenceLabel: applicationNo,
      });
      if (gw.success) {
        applicationFeePaid = true;
        feePaymentRef = gw.transactionRef;
      }
    }

    const created = await prisma.onlineAdmissionLead.create({
      data: {
        applicationNo,
        studentName: String(studentName).trim(),
        dob: String(dob),
        gender,
        applyingClass,
        boardPreference,
        quotaCategory,
        parentName: String(parentName).trim(),
        parentPhone: String(parentPhone).trim(),
        parentEmail: String(parentEmail).trim().toLowerCase(),
        leadSource,
        documentsJson: JSON.stringify(Array.isArray(documents) ? documents : []),
        applicationFeePaid,
        feePaymentRef,
        status: applicationFeePaid ? 'APPLIED' : 'ENQUIRY',
      },
    });

    return NextResponse.json(
      {
        success: true,
        applicationNo: created.applicationNo,
        feePaymentRef,
        lead: created,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('[Public Apply POST]', error);
    return NextResponse.json({ error: error.message || 'Could not submit application' }, { status: 500 });
  }
}
