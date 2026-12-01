import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function seedPhaseB() {
  console.log('🌱 Seeding Phase B: Fees 2.0, Parent Portal 2.0, Grievances & Admissions 2.0...');

  // 1. Receipt Series Config (Campus-wise financial year numbering)
  const receiptSeries = [
    {
      campusCode: 'CHN-MAIN',
      campusName: 'EdvoNest Chennai Main Campus (CBSE)',
      prefix: 'EDV-CHN-26',
      nextNumber: 1042,
      financialYear: '2026-27',
    },
    {
      campusCode: 'CBE-ANNEX',
      campusName: 'EdvoNest Coimbatore Annex (TN Matric)',
      prefix: 'EDV-CBE-26',
      nextNumber: 2015,
      financialYear: '2026-27',
    },
  ];
  for (const rs of receiptSeries) {
    await prisma.receiptSeriesConfig.upsert({
      where: { campusCode: rs.campusCode },
      update: {},
      create: rs,
    });
  }

  // 2. Late Fee Rules
  const existingLateRules = await prisma.lateFeeRule.count();
  if (existingLateRules === 0) {
    await prisma.lateFeeRule.createMany({
      data: [
        {
          name: 'Standard Tuition Late Fee (10-day grace)',
          graceDays: 10,
          penaltyType: 'PER_DAY',
          amount: 50,
          maxCap: 1500,
          isActive: true,
        },
        {
          name: 'Transport & Hostel Monthly Fine',
          graceDays: 5,
          penaltyType: 'FLAT',
          amount: 250,
          maxCap: 500,
          isActive: true,
        },
      ],
    });
  }

  // 3. Fee AutoPay / eNACH Mandates
  const mandates = [
    {
      studentName: 'Aarav Verma',
      parentName: 'Rajesh Verma',
      mandateType: 'UPI_AUTOPAY',
      handleOrBank: 'rajesh.verma@okhdfcbank',
      maxAmount: 35000,
      frequency: 'QUARTERLY',
      mandateRef: 'UMRN-EDV-2026-001',
      status: 'ACTIVE',
      nextDebitDate: new Date(Date.now() + 25 * 86400000),
    },
    {
      studentName: 'Diya Subramanian',
      parentName: 'Kavitha Subramanian',
      mandateType: 'ENACH',
      handleOrBank: 'ICICI Bank · A/C ****4821',
      maxAmount: 45000,
      frequency: 'TERM',
      mandateRef: 'UMRN-EDV-2026-002',
      status: 'ACTIVE',
      nextDebitDate: new Date(Date.now() + 40 * 86400000),
    },
  ];
  for (const m of mandates) {
    await prisma.feeAutopayMandate.upsert({
      where: { mandateRef: m.mandateRef },
      update: {},
      create: m,
    });
  }

  // 4. Instant / One-Time Fee Charges
  const existingCharges = await prisma.instantFeeCharge.count();
  if (existingCharges === 0) {
    await prisma.instantFeeCharge.createMany({
      data: [
        {
          title: 'Annual Day Costume & Cultural Contribution',
          category: 'EVENT',
          classScope: 'LKG - Class 10',
          amount: 850,
          dueDate: new Date(Date.now() + 18 * 86400000),
          collected: 59500,
          paidCount: 70,
          status: 'ACTIVE',
        },
        {
          title: 'Chennai Flood Relief Community Fund (Voluntary)',
          category: 'RELIEF_FUND',
          classScope: 'ALL',
          amount: 500,
          dueDate: new Date(Date.now() + 30 * 86400000),
          collected: 32000,
          paidCount: 64,
          status: 'ACTIVE',
        },
      ],
    });
  }

  // 5. Cheque / DD Instruments
  const cheques = [
    {
      instrumentNo: 'CHQ-459821',
      instrumentType: 'CHEQUE',
      bankName: 'HDFC Bank, Adyar Branch',
      studentName: 'Aarav Verma',
      invoiceNumber: 'INV-2026-001',
      amount: 24500,
      issueDate: new Date(Date.now() - 2 * 86400000),
      status: 'RECEIVED',
      bounceCharge: 0,
      remarks: 'Term 2 Tuition Cheque deposited at office counter',
    },
    {
      instrumentNo: 'CHQ-772104',
      instrumentType: 'CHEQUE',
      bankName: 'State Bank of India, Velachery',
      studentName: 'Rohan Nair',
      invoiceNumber: 'INV-2026-004',
      amount: 18000,
      issueDate: new Date(Date.now() - 9 * 86400000),
      status: 'BOUNCED',
      bounceCharge: 500,
      remarks: 'Returned: Insufficient Funds — ₹500 bounce fee applied',
    },
    {
      instrumentNo: 'DD-908312',
      instrumentType: 'DD',
      bankName: 'Indian Bank, Mylapore',
      studentName: 'Meera Krishnan',
      invoiceNumber: 'INV-2026-007',
      amount: 31000,
      issueDate: new Date(Date.now() - 12 * 86400000),
      status: 'CLEARED',
      bounceCharge: 0,
      remarks: 'Demand Draft cleared & reconciled with bank statement',
    },
  ];
  for (const c of cheques) {
    await prisma.chequeDdInstrument.upsert({
      where: { instrumentNo: c.instrumentNo },
      update: {},
      create: c,
    });
  }

  // 6. Student Advance Credits
  const existingAdvances = await prisma.studentAdvanceCredit.count();
  if (existingAdvances === 0) {
    await prisma.studentAdvanceCredit.createMany({
      data: [
        {
          studentName: 'Aarav Verma',
          admissionNo: 'EDV-2023-0101',
          amount: 10000,
          remaining: 6500,
          mode: 'UPI',
          referenceNo: 'UPI-ADV-88912',
          notes: 'Advance deposit for Term 3 transport & lab fees',
        },
        {
          studentName: 'Diya Subramanian',
          admissionNo: 'EDV-2023-0102',
          amount: 15000,
          remaining: 15000,
          mode: 'NEFT',
          referenceNo: 'NEFT-ICIC-44109',
          notes: 'Annual fee prepayment credit',
        },
      ],
    });
  }

  // 7. Parent Document Requests
  const docRequests = [
    {
      requestNo: 'DOC-260101',
      studentName: 'Aarav Verma',
      admissionNo: 'EDV-2023-0101',
      parentName: 'Rajesh Verma',
      docType: 'BONAFIDE',
      purpose: 'Required for Indian Passport renewal appointment',
      status: 'READY',
      remarks: 'Signed by Principal; ready at Front Desk',
    },
    {
      requestNo: 'DOC-260102',
      studentName: 'Diya Subramanian',
      admissionNo: 'EDV-2023-0102',
      parentName: 'Kavitha Subramanian',
      docType: 'FEE_CERT',
      purpose: 'Income Tax Section 80C tuition fee proof for FY 2025-26',
      status: 'ISSUED',
      remarks: 'PDF emailed and hard copy collected',
    },
    {
      requestNo: 'DOC-260103',
      studentName: 'Rohan Nair',
      admissionNo: 'EDV-2023-0103',
      parentName: 'Suresh Nair',
      docType: 'MARKSHEET',
      purpose: 'Duplicate Term 1 Progress Report for Olympiad registration',
      status: 'PENDING',
    },
  ];
  for (const d of docRequests) {
    await prisma.documentRequest.upsert({
      where: { requestNo: d.requestNo },
      update: {},
      create: d,
    });
  }

  // 8. School Polls & Votes
  const existingPolls = await prisma.schoolPoll.count();
  if (existingPolls === 0) {
    const poll1 = await prisma.schoolPoll.create({
      data: {
        question: 'Preferred timing for Saturday Parent-Teacher Meeting (PTM)?',
        optionsJson: JSON.stringify([
          'Morning Slot (9:00 AM – 11:30 AM)',
          'Midday Slot (11:30 AM – 1:30 PM)',
          'Online Video PTM via Portal',
        ]),
        audience: 'PARENTS',
        closesAt: new Date(Date.now() + 14 * 86400000),
        isActive: true,
      },
    });
    await prisma.schoolPollVote.createMany({
      data: [
        { pollId: poll1.id, voterId: 'demo-p1', voterName: 'Rajesh Verma', optionIndex: 0 },
        { pollId: poll1.id, voterId: 'demo-p2', voterName: 'Kavitha Subramanian', optionIndex: 0 },
        { pollId: poll1.id, voterId: 'demo-p3', voterName: 'Suresh Nair', optionIndex: 2 },
      ],
    });

    const poll2 = await prisma.schoolPoll.create({
      data: {
        question: 'Which co-curricular club should we expand for Term 2?',
        optionsJson: JSON.stringify([
          'Robotics & STEM Maker Lab',
          'Classical Carnatic Music & Bharatanatyam',
          'Chess & Athletics Coaching',
        ]),
        audience: 'ALL',
        closesAt: new Date(Date.now() + 21 * 86400000),
        isActive: true,
      },
    });
    await prisma.schoolPollVote.createMany({
      data: [
        { pollId: poll2.id, voterId: 'demo-p1', voterName: 'Rajesh Verma', optionIndex: 0 },
        { pollId: poll2.id, voterId: 'demo-p2', voterName: 'Kavitha Subramanian', optionIndex: 2 },
      ],
    });
  }

  // 9. Moderated Parent-Teacher Chat Messages
  const existingChats = await prisma.moderatedChatMessage.count();
  if (existingChats === 0) {
    await prisma.moderatedChatMessage.createMany({
      data: [
        {
          threadKey: 'parent1-class_teacher_10a',
          senderId: 'demo-parent-1',
          senderName: 'Rajesh Verma',
          senderRole: 'PARENT',
          recipientName: 'Vikram Verma (Class Teacher 10-A)',
          studentContext: 'Aarav Verma',
          body: 'Good morning Sir, Aarav will attend extra Maths doubt clearing session after school today.',
          moderationStatus: 'APPROVED',
        },
        {
          threadKey: 'teacher1-parent1',
          senderId: 'demo-teacher-1',
          senderName: 'Vikram Verma',
          senderRole: 'CLASS_TEACHER',
          recipientName: 'Rajesh Verma',
          studentContext: 'Aarav Verma',
          body: 'Noted Mr. Verma! He performed very well in the Trigonometry worksheet today.',
          moderationStatus: 'APPROVED',
        },
        {
          threadKey: 'parent2-transport_desk',
          senderId: 'demo-parent-2',
          senderName: 'Suresh Nair',
          senderRole: 'PARENT',
          recipientName: 'Transport Coordinator',
          studentContext: 'Rohan Nair',
          body: 'Bus route 4 delay feels like a total scam when we pay full transport fees!',
          moderationStatus: 'FLAGGED',
          moderationNote: 'Rule auto-flagged keyword: "scam"',
        },
      ],
    });
  }

  // 10. Grievance Tickets
  const tickets = [
    {
      ticketNo: 'GRV-260201',
      category: 'TRANSPORT',
      subject: 'Morning Bus #4 pickup delayed by 12 minutes at Thiruvanmiyur stop',
      description: 'Over the last 3 days, Bus #4 arrived at 7:42 AM instead of 7:30 AM due to OMR signal traffic.',
      submittedById: 'demo-parent-1',
      submittedBy: 'Rajesh Verma',
      isAnonymous: false,
      priority: 'HIGH',
      status: 'IN_PROGRESS',
      assignedTo: 'Transport Manager',
      resolutionNote: 'Adjusted route departure 10 mins earlier starting Monday.',
    },
    {
      ticketNo: 'GRV-260202',
      category: 'FACILITIES',
      subject: 'Drinking water cooler filter service on 2nd Floor Science Block',
      description: 'Water pressure from the RO tap near Lab 2 is low during lunch break.',
      submittedById: 'demo-parent-2',
      submittedBy: 'Anonymous Stakeholder',
      isAnonymous: true,
      priority: 'NORMAL',
      status: 'RESOLVED',
      assignedTo: 'Campus Maintenance Officer',
      resolutionNote: 'RO cartridge replaced and TDS tested at 68 ppm.',
    },
    {
      ticketNo: 'GRV-260203',
      category: 'ACADEMICS',
      subject: 'Request extra Tamil grammar revision sheet before Mid-Term exams',
      description: 'Class 8 students would benefit from a consolidated Ilakkanam practice handout.',
      submittedById: 'demo-parent-3',
      submittedBy: 'Kavitha Subramanian',
      isAnonymous: false,
      priority: 'LOW',
      status: 'OPEN',
    },
  ];
  for (const t of tickets) {
    await prisma.grievanceTicket.upsert({
      where: { ticketNo: t.ticketNo },
      update: {},
      create: t,
    });
  }

  // 11. School Surveys & Responses
  const existingSurveys = await prisma.schoolSurvey.count();
  if (existingSurveys === 0) {
    const s1 = await prisma.schoolSurvey.create({
      data: {
        title: 'Academic Term 1 Parent Experience Survey (2026-27)',
        description: 'Help us improve classroom communication, safety, and co-curricular programs.',
        audience: 'PARENTS',
        questionsJson: JSON.stringify([
          { id: 'q1', prompt: 'How satisfied are you with teacher feedback & progress tracking?', type: 'TEXT' },
          { id: 'q2', prompt: 'Any suggestions for campus transport or canteen services?', type: 'TEXT' },
        ]),
        isActive: true,
      },
    });
    await prisma.surveyResponse.createMany({
      data: [
        {
          surveyId: s1.id,
          respondentId: 'demo-p1',
          respondentName: 'Rajesh Verma',
          rating: 5,
          answersJson: JSON.stringify({
            q1: 'Very responsive teachers and clear weekly homework updates.',
            q2: 'Live bus ETA alerts are super helpful.',
          }),
        },
        {
          surveyId: s1.id,
          respondentId: 'demo-p2',
          respondentName: 'Kavitha Subramanian',
          rating: 4,
          answersJson: JSON.stringify({
            q1: 'Great academic rigor and balanced exam schedule.',
            q2: 'Please add more millet snacks in the canteen menu.',
          }),
        },
      ],
    });

    await prisma.schoolSurvey.create({
      data: {
        title: 'Faculty Digital Classroom & Workload Feedback',
        description: 'Internal quarterly check-in for all teaching staff.',
        audience: 'TEACHERS',
        questionsJson: JSON.stringify([
          { id: 'q1', prompt: 'Which ERP feature saves you the most time each week?', type: 'TEXT' },
        ]),
        isActive: true,
      },
    });
  }

  // 12. Class Seat Matrix & RTE 25% Quota
  const seatRows = [
    {
      className: 'LKG',
      academicYear: '2026-2027',
      totalSeats: 60,
      generalSeats: 40,
      rteQuotaSeats: 15, // 25% RTE statutory quota
      staffWardSeats: 5,
      filledSeats: 44,
      waitlistCount: 3,
      applicationFee: 500,
    },
    {
      className: 'UKG',
      academicYear: '2026-2027',
      totalSeats: 60,
      generalSeats: 40,
      rteQuotaSeats: 15,
      staffWardSeats: 5,
      filledSeats: 48,
      waitlistCount: 2,
      applicationFee: 500,
    },
    {
      className: 'Class 1',
      academicYear: '2026-2027',
      totalSeats: 80,
      generalSeats: 55,
      rteQuotaSeats: 20, // 25% RTE statutory quota
      staffWardSeats: 5,
      filledSeats: 62,
      waitlistCount: 4,
      applicationFee: 750,
    },
    {
      className: 'Class 6',
      academicYear: '2026-2027',
      totalSeats: 80,
      generalSeats: 60,
      rteQuotaSeats: 15,
      staffWardSeats: 5,
      filledSeats: 58,
      waitlistCount: 1,
      applicationFee: 750,
    },
    {
      className: 'Class 9',
      academicYear: '2026-2027',
      totalSeats: 80,
      generalSeats: 65,
      rteQuotaSeats: 10,
      staffWardSeats: 5,
      filledSeats: 67,
      waitlistCount: 2,
      applicationFee: 1000,
    },
  ];
  for (const row of seatRows) {
    await prisma.classSeatMatrix.upsert({
      where: { className: row.className },
      update: {},
      create: row,
    });
  }

  // 13. Online Admission Leads (with Entrance Score, Merit Rank, RTE, Sources)
  const leads = [
    {
      applicationNo: 'ADM-2026-1001',
      studentName: 'Ananya Sundaram',
      dob: '2021-05-14',
      gender: 'FEMALE',
      applyingClass: 'LKG',
      boardPreference: 'CBSE',
      quotaCategory: 'GENERAL',
      parentName: 'Sundaram Natarajan',
      parentPhone: '+91 98401 22110',
      parentEmail: 'sundaram.n@example.com',
      leadSource: 'WEBSITE',
      documentsJson: JSON.stringify(['Birth Certificate', 'Aadhaar Copy', 'Passport Photo']),
      applicationFeePaid: true,
      feePaymentRef: 'TXN-ADM-88101',
      entranceScore: 92,
      meritRank: 1,
      status: 'MERIT_LISTED',
      notes: 'Strong readiness interaction; eligible for immediate seat offer.',
    },
    {
      applicationNo: 'ADM-2026-1002',
      studentName: 'Karthik Murugan',
      dob: '2020-08-22',
      gender: 'MALE',
      applyingClass: 'Class 1',
      boardPreference: 'TN_STATE',
      quotaCategory: 'RTE',
      parentName: 'Murugan Selvam',
      parentPhone: '+91 97890 44123',
      parentEmail: 'murugan.s@example.com',
      leadSource: 'WALK_IN',
      documentsJson: JSON.stringify(['Birth Certificate', 'TN RTE Income Certificate', 'Residence Proof']),
      applicationFeePaid: true,
      feePaymentRef: 'RTE-WAIVED-001',
      entranceScore: 86,
      meritRank: 2,
      status: 'OFFERED',
      notes: 'Verified under TN RTE 25% quota; ready for 1-click admission conversion.',
    },
    {
      applicationNo: 'ADM-2026-1003',
      studentName: 'Pranav Iyer',
      dob: '2014-11-03',
      gender: 'MALE',
      applyingClass: 'Class 6',
      boardPreference: 'CBSE',
      quotaCategory: 'SIBLING',
      parentName: 'Deepak Iyer',
      parentPhone: '+91 98409 77812',
      parentEmail: 'deepak.iyer@example.com',
      leadSource: 'REFERRAL',
      documentsJson: JSON.stringify(['Previous TC', 'Class 5 Marksheet', 'Aadhaar Copy']),
      applicationFeePaid: true,
      feePaymentRef: 'TXN-ADM-88109',
      entranceScore: 81,
      interviewDate: new Date(Date.now() + 4 * 86400000),
      status: 'TEST_SCHEDULED',
      notes: 'Parent interaction scheduled with Academic Coordinator.',
    },
    {
      applicationNo: 'ADM-2026-1004',
      studentName: 'Zoya Fathima',
      dob: '2011-02-19',
      gender: 'FEMALE',
      applyingClass: 'Class 9',
      boardPreference: 'ICSE',
      quotaCategory: 'GENERAL',
      parentName: 'Imran Ahmed',
      parentPhone: '+91 99402 65321',
      parentEmail: 'imran.ahmed@example.com',
      leadSource: 'SOCIAL',
      documentsJson: JSON.stringify(['Class 8 Report Card', 'Birth Certificate']),
      applicationFeePaid: false,
      status: 'WAITLISTED',
      notes: 'Waitlist #1 for Class 9 Science stream; pending application fee.',
    },
  ];
  for (const lead of leads) {
    await prisma.onlineAdmissionLead.upsert({
      where: { applicationNo: lead.applicationNo },
      update: {},
      create: lead,
    });
  }

  console.log('✅ Phase B demo data seeded successfully!');
}

if (require.main === module) {
  seedPhaseB()
    .catch((err) => {
      console.error('Phase B seed failed:', err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
