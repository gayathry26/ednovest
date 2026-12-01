import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function seedPhaseA() {
  console.log('Seeding Phase A: Platform Foundation...');

  const adminUser = await prisma.user.findFirst({ where: { role: 'SCHOOL_ADMIN' } });
  const school = await prisma.school.findFirst();
  const schoolId = school?.id || 'edvonest-main-school';
  const adminId = adminUser?.id || 'admin-seed';

  // 1. Notification Preferences (Quiet Hours 21:00 - 07:00)
  await prisma.notificationPreference.upsert({
    where: { schoolId },
    update: {},
    create: {
      schoolId,
      quietStartHour: 21,
      quietEndHour: 7,
      smsEnabled: true,
      whatsappEnabled: true,
      emailEnabled: true,
      pushEnabled: true,
      defaultLang: 'en',
    },
  });

  // 2. 7 Bilingual Notification Templates (English + Tamil)
  const templates = [
    {
      templateKey: 'STUDENT_ABSENT_ALERT',
      eventTrigger: 'ABSENT',
      defaultChannel: 'WHATSAPP',
      titleTemplate: 'Absence Alert: {{studentName}}',
      bodyTemplate: 'Dear Parent, {{studentName}} was marked absent on {{date}}. Please submit a leave note in the Parent Portal.',
      titleTemplateTa: 'வருகை அறிவிப்பு: {{studentName}}',
      bodyTemplateTa: 'அன்புள்ள பெற்றோரே, {{studentName}} இன்று ({{date}}) பள்ளிக்கு வரவில்லை. பெற்றோர் தளத்தில் விடுப்பு விண்ணப்பிக்கவும்.',
      variablesJson: JSON.stringify(['studentName', 'date']),
    },
    {
      templateKey: 'FEE_DUE_REMINDER',
      eventTrigger: 'FEE_DUE',
      defaultChannel: 'SMS',
      titleTemplate: 'Term Fee Due: {{amount}}',
      bodyTemplate: 'Reminder: Fee balance of {{amount}} for {{studentName}} is due on {{date}}. Pay easily via UPI/Card.',
      titleTemplateTa: 'கட்டண நினைவூட்டல்: {{amount}}',
      bodyTemplateTa: 'நினைவூட்டல்: {{studentName}} அவர்களின் பள்ளி கட்டணம் {{amount}} ({{date}} தேதிக்குள்) செலுத்தவும்.',
      variablesJson: JSON.stringify(['studentName', 'amount', 'date']),
    },
    {
      templateKey: 'FEE_PAID_RECEIPT',
      eventTrigger: 'FEE_PAID',
      defaultChannel: 'WHATSAPP',
      titleTemplate: 'Fee Payment Received — {{amount}}',
      bodyTemplate: 'Thank you! We received {{amount}} for {{studentName}} on {{date}}. Download your digital receipt from EdvoNest.',
      titleTemplateTa: 'கட்டணம் பெறப்பட்டது — {{amount}}',
      bodyTemplateTa: 'நன்றி! {{studentName}} அவர்களுக்கான {{amount}} கட்டணம் {{date}} அன்று பெறப்பட்டது.',
      variablesJson: JSON.stringify(['studentName', 'amount', 'date']),
    },
    {
      templateKey: 'RESULT_PUBLISHED_NOTICE',
      eventTrigger: 'RESULT_PUBLISHED',
      defaultChannel: 'PUSH',
      titleTemplate: '{{examName}} Results Published',
      bodyTemplate: 'Results for {{studentName}} ({{examName}}) are now available in the Parent Portal.',
      titleTemplateTa: '{{examName}} தேர்வு முடிவுகள் வெளியிடப்பட்டன',
      bodyTemplateTa: '{{studentName}} அவர்களின் {{examName}} தேர்வு முடிவுகள் பெற்றோர் தளத்தில் வெளியிடப்பட்டுள்ளன.',
      variablesJson: JSON.stringify(['studentName', 'examName']),
    },
    {
      templateKey: 'HOMEWORK_DUE_REMINDER',
      eventTrigger: 'HOMEWORK_DUE',
      defaultChannel: 'IN_APP',
      titleTemplate: 'Homework Due Tomorrow',
      bodyTemplate: 'Reminder for {{studentName}}: Pending homework submission is due on {{date}}.',
      titleTemplateTa: 'வீட்டுப்பாடம் சமர்ப்பிப்பு நினைவூட்டல்',
      bodyTemplateTa: '{{studentName}} அவர்களுக்கான வீட்டுப்பாடம் {{date}} அன்று சமர்ப்பிக்கப்பட வேண்டும்.',
      variablesJson: JSON.stringify(['studentName', 'date']),
    },
    {
      templateKey: 'SCHOOL_CIRCULAR_BROADCAST',
      eventTrigger: 'CIRCULAR',
      defaultChannel: 'EMAIL',
      titleTemplate: 'New School Circular Published',
      bodyTemplate: 'A new school notice has been issued on {{date}}. Please review and acknowledge in EdvoNest.',
      titleTemplateTa: 'புதிய பள்ளி சுற்றறிக்கை',
      bodyTemplateTa: '{{date}} அன்று புதிய பள்ளி சுற்றறிக்கை வெளியிடப்பட்டுள்ளது. தயவுசெய்து பார்வையிடவும்.',
      variablesJson: JSON.stringify(['date']),
    },
    {
      templateKey: 'BUS_DELAY_ALERT',
      eventTrigger: 'BUS_DELAY',
      defaultChannel: 'SMS',
      titleTemplate: 'School Bus Delay: {{busNumber}}',
      bodyTemplate: 'Bus {{busNumber}} is running approximately {{delayMins}} mins behind schedule due to traffic.',
      titleTemplateTa: 'பள்ளி பேருந்து தாமத அறிவிப்பு: {{busNumber}}',
      bodyTemplateTa: 'பேருந்து {{busNumber}} போக்குவரத்து நெரிசல் காரணமாக சுமார் {{delayMins}} நிமிடங்கள் தாமதமாக வருகிறது.',
      variablesJson: JSON.stringify(['busNumber', 'delayMins']),
    },
  ];

  for (const t of templates) {
    await prisma.notificationTemplate.upsert({
      where: { templateKey: t.templateKey },
      update: t,
      create: t,
    });
  }

  // Sample Delivery Logs (including 1 DEFERRED and 1 DELIVERED)
  const existingLogs = await prisma.notificationDeliveryLog.count();
  if (existingLogs < 3) {
    await prisma.notificationDeliveryLog.createMany({
      data: [
        {
          userId: adminId,
          templateKey: 'STUDENT_ABSENT_ALERT',
          notificationType: 'ABSENT',
          channel: 'WHATSAPP',
          language: 'ta',
          recipientAddress: '+91 98401 23456',
          messageBody: 'வருகை அறிவிப்பு: Aarav Sharma — இன்று பள்ளிக்கு வரவில்லை.',
          status: 'DELIVERED',
          providerRef: 'MOCK-WA-881201',
        },
        {
          userId: adminId,
          templateKey: 'FEE_DUE_REMINDER',
          notificationType: 'FEE_DUE',
          channel: 'SMS',
          language: 'en',
          recipientAddress: '+91 98401 55412',
          messageBody: 'Reminder: Fee balance of ₹ 12,500 for Aarav Sharma is due soon.',
          status: 'DEFERRED_QUIET_HOURS',
          lastError: 'Deferred during quiet hours (21:00–07:00)',
        },
      ],
    });
  }

  // 3. 7 Configurable Approval Workflows
  const workflowDefs = [
    {
      entityType: 'LEAVE',
      name: 'Staff & Student Leave Approval',
      stepsJson: JSON.stringify([
        { order: 1, role: 'CLASS_TEACHER', label: 'Class Advisor / HOD Verification' },
        { order: 2, role: 'PRINCIPAL', label: 'Principal Approval' },
      ]),
    },
    {
      entityType: 'FEE_CONCESSION',
      name: 'Fee Waiver & Scholarship Concession',
      stepsJson: JSON.stringify([
        { order: 1, role: 'ACCOUNTANT', label: 'Accounts Eligibility Check' },
        { order: 2, role: 'PRINCIPAL', label: 'Principal Final Sign-off' },
      ]),
    },
    {
      entityType: 'TC_REQUEST',
      name: 'Transfer Certificate (TC) Clearance',
      stepsJson: JSON.stringify([
        { order: 1, role: 'ACCOUNTANT', label: 'No-Dues & Library Clearance' },
        { order: 2, role: 'PRINCIPAL', label: 'Principal TC Issuance' },
      ]),
    },
    {
      entityType: 'PURCHASE_REQUISITION',
      name: 'Campus Purchase Requisition',
      stepsJson: JSON.stringify([
        { order: 1, role: 'ACCOUNTANT', label: 'Budget Verification' },
        { order: 2, role: 'SCHOOL_ADMIN', label: 'Admin PO Authorization' },
      ]),
    },
    {
      entityType: 'GATE_PASS',
      name: 'Early Dismissal / Gate Pass',
      stepsJson: JSON.stringify([
        { order: 1, role: 'CLASS_TEACHER', label: 'Class Teacher Confirmation' },
        { order: 2, role: 'VICE_PRINCIPAL', label: 'Gate Pass Release' },
      ]),
    },
    {
      entityType: 'CERTIFICATE_REQUEST',
      name: 'Bonafide / Study Certificate',
      stepsJson: JSON.stringify([
        { order: 1, role: 'SCHOOL_ADMIN', label: 'Office Verification & Print' },
      ]),
    },
    {
      entityType: 'OUTING_PASS',
      name: 'Hostel Weekend Outing Pass',
      stepsJson: JSON.stringify([
        { order: 1, role: 'CLASS_TEACHER', label: 'Parent Consent Check' },
        { order: 2, role: 'PRINCIPAL', label: 'Warden / Principal Release' },
      ]),
    },
  ];

  const wfMap: Record<string, string> = {};
  for (const wf of workflowDefs) {
    const saved = await prisma.approvalWorkflow.upsert({
      where: { entityType: wf.entityType },
      update: { name: wf.name, stepsJson: wf.stepsJson },
      create: wf,
    });
    wfMap[wf.entityType] = saved.id;
  }

  const existingReqs = await prisma.approvalRequest.count();
  if (existingReqs === 0) {
    await prisma.approvalRequest.createMany({
      data: [
        {
          workflowId: wfMap.FEE_CONCESSION,
          entityType: 'FEE_CONCESSION',
          title: '25% Sibling Fee Concession — Priya Nair (Class 7-B)',
          summary: 'Second child enrolled in Class 10-A. Parent requested annual tuition concession as per school sibling policy.',
          requesterId: adminId,
          requesterName: 'Accounts Desk',
          currentStep: 1,
          totalSteps: 2,
          status: 'PENDING',
          priority: 'HIGH',
        },
        {
          workflowId: wfMap.TC_REQUEST,
          entityType: 'TC_REQUEST',
          title: 'Transfer Certificate Request — Rohan Menon (Class 9-A)',
          summary: 'Parent relocating to Bengaluru. Library & tuition fee clearance initiated.',
          requesterId: adminId,
          requesterName: 'Front Office',
          currentStep: 2,
          totalSteps: 2,
          status: 'PENDING',
          priority: 'NORMAL',
        },
        {
          workflowId: wfMap.PURCHASE_REQUISITION,
          entityType: 'PURCHASE_REQUISITION',
          title: 'Physics Lab Optical Benches (Qty 12)',
          summary: 'Required for CBSE Class 12 board practical examinations in February.',
          requesterId: adminId,
          requesterName: 'Science HOD',
          currentStep: 2,
          totalSteps: 2,
          status: 'APPROVED',
          priority: 'NORMAL',
        },
      ],
    });
  }

  // 4. 4 Board-Wise Document Templates (CBSE, ICSE, TN State/Matriculation)
  const docTemplates = [
    {
      code: 'CBSE_LETTERHEAD_OFFICIAL',
      name: 'CBSE Official School Letterhead',
      category: 'LETTERHEAD',
      board: 'CBSE',
      isDefault: true,
      headerHtml:
        '<div style="text-align:center;"><h2 style="margin:0;color:#14142B;font-size:22px;">{{schoolName}}</h2><p style="margin:4px 0;font-size:12px;color:#6B7280;">Affiliated to CBSE, New Delhi • {{affiliationNo}}</p><p style="margin:0;font-size:12px;color:#6B7280;">{{schoolAddress}}</p></div>',
      bodyHtml:
        '<p><strong>Ref:</strong> EDV/CIR/{{academicYear}} &nbsp;&nbsp; <strong>Date:</strong> {{issueDate}}</p><p>Dear Parents and Guardians,</p><p>This official letterhead template can be used for circulars, board communications, and administrative notices.</p>',
      footerHtml: 'Principal: {{principalName}} • Official Seal • {{schoolName}}',
    },
    {
      code: 'TN_STATE_BONAFIDE',
      name: 'Tamil Nadu Matriculation / State Board Bonafide Certificate',
      category: 'CERTIFICATE',
      board: 'TN_STATE',
      isDefault: true,
      headerHtml:
        '<div style="text-align:center;"><h2 style="margin:0;color:#14142B;">{{schoolName}}</h2><p style="margin:4px 0;font-size:12px;color:#6B7280;">Recognised by Directorate of School Education, Tamil Nadu • {{schoolAddress}}</p><h3 style="margin:12px 0 0;color:#F2545B;letter-spacing:1px;">BONAFIDE &amp; STUDY CERTIFICATE</h3></div>',
      bodyHtml:
        '<p>This is to certify that <strong>{{studentName}}</strong> (Admission No: <strong>{{admissionNo}}</strong>) is a bonafide student of this institution studying in <strong>{{className}}</strong> during the academic year <strong>{{academicYear}}</strong>.</p><p>His/Her character and conduct during the period of study have been found to be <strong>Good</strong>.</p>',
      footerHtml: 'Date: {{issueDate}} • Head of Institution: {{principalName}} (Signature &amp; School Stamp)',
    },
    {
      code: 'CBSE_FEE_RECEIPT',
      name: 'Official Fee Payment Receipt',
      category: 'RECEIPT',
      board: 'ALL',
      isDefault: true,
      headerHtml:
        '<div style="display:flex;justify-content:space-between;align-items:center;"><div><h2 style="margin:0;color:#14142B;">{{schoolName}}</h2><p style="margin:2px 0;font-size:12px;color:#6B7280;">{{schoolAddress}}</p></div><div style="text-align:right;"><strong style="color:#F2545B;">FEE RECEIPT</strong><br/><span style="font-size:12px;">{{receiptNo}}</span></div></div>',
      bodyHtml:
        '<p>Received with thanks from <strong>{{studentName}}</strong> ({{admissionNo}} — {{className}}) a sum of <strong>{{amountPaid}}</strong> towards School Tuition &amp; Academic Fees via <strong>{{paymentMode}}</strong> on <strong>{{issueDate}}</strong>.</p>',
      footerHtml: 'Computer generated receipt • Accounts Office • {{schoolName}}',
    },
    {
      code: 'ICSE_PROGRESS_REPORT',
      name: 'ICSE Term Progress Report Card',
      category: 'REPORT_CARD',
      board: 'ICSE',
      isDefault: false,
      headerHtml:
        '<div style="text-align:center;"><h2 style="margin:0;color:#14142B;">{{schoolName}}</h2><p style="margin:4px 0;font-size:12px;color:#6B7280;">CISCE Pattern Academic Progress Statement • Session {{academicYear}}</p></div>',
      bodyHtml:
        '<p><strong>Student:</strong> {{studentName}} &nbsp;|&nbsp; <strong>Class:</strong> {{className}} &nbsp;|&nbsp; <strong>Adm No:</strong> {{admissionNo}}</p><p><strong>Overall Performance:</strong> {{gradeSummary}}</p><p>Class Teacher Remarks: Consistent academic discipline and strong classroom participation.</p>',
      footerHtml: 'Class Teacher Signature &nbsp;&nbsp;&nbsp;&nbsp; Principal ({{principalName}}) &nbsp;&nbsp;&nbsp;&nbsp; Parent Signature',
    },
  ];

  for (const doc of docTemplates) {
    await prisma.documentTemplate.upsert({
      where: { code: doc.code },
      update: doc,
      create: doc,
    });
  }

  // 5. DPDP Privacy Consents & Retention Policies
  const existingConsents = await prisma.privacyConsentRecord.count();
  if (existingConsents === 0) {
    await prisma.privacyConsentRecord.createMany({
      data: [
        {
          studentName: 'Aarav Sharma',
          parentName: 'Amit Sharma',
          parentPhone: '+91 98401 23456',
          purpose: 'APAAR_ID',
          status: 'GRANTED',
          grantedAt: new Date(),
        },
        {
          studentName: 'Ananya Krishnan',
          parentName: 'Suresh Krishnan',
          parentPhone: '+91 98401 77889',
          purpose: 'AADHAAR_KYC',
          status: 'GRANTED',
          grantedAt: new Date(),
        },
        {
          studentName: 'Kabir Verma',
          parentName: 'Meera Verma',
          parentPhone: '+91 98401 66554',
          purpose: 'PHOTO_MEDIA',
          status: 'OPTED_OUT',
          revokedAt: new Date(),
        },
        {
          studentName: 'Diya Subramanian',
          parentName: 'Ramesh Subramanian',
          parentPhone: '+91 98401 44332',
          purpose: 'TRANSPORT_GPS',
          status: 'GRANTED',
          grantedAt: new Date(),
        },
      ],
    });
  }

  const retentionPolicies = [
    { moduleName: 'Students & Admission Records', retentionDays: 2555, autoMaskFields: 'aadhaar,phone', autoArchive: true },
    { moduleName: 'Financial Receipts & Fee Ledgers', retentionDays: 2555, autoMaskFields: 'bankAccount,phone', autoArchive: true },
    { moduleName: 'Health Clinic & Medical Logs', retentionDays: 1825, autoMaskFields: 'medicalNotes,phone', autoArchive: true },
    { moduleName: 'Visitor & Gate Security Logs', retentionDays: 365, autoMaskFields: 'idNumber,phone', autoArchive: true },
  ];
  for (const p of retentionPolicies) {
    await prisma.dataRetentionPolicy.upsert({
      where: { moduleName: p.moduleName },
      update: p,
      create: p,
    });
  }

  // 6. Seed Saved Custom Reports
  const existingReports = await prisma.savedCustomReport.count();
  if (existingReports === 0) {
    await prisma.savedCustomReport.createMany({
      data: [
        {
          name: 'Active Students by House',
          module: 'STUDENTS',
          fieldsJson: JSON.stringify(['admissionNumber', 'name', 'class', 'gender', 'house']),
          filtersJson: JSON.stringify({ filterValue: '' }),
          groupBy: 'house',
          scheduleCron: 'WEEKLY',
          scheduleEmail: 'principal@edvonest.com',
          createdById: adminId,
          lastRunAt: new Date(),
        },
        {
          name: 'Pending Fee Invoices Follow-up',
          module: 'FEES',
          fieldsJson: JSON.stringify(['invoiceNo', 'studentName', 'totalAmount', 'paidAmount', 'balance', 'status']),
          filtersJson: JSON.stringify({ filterValue: 'PENDING' }),
          groupBy: 'status',
          scheduleCron: 'DAILY',
          scheduleEmail: 'accountant@edvonest.com',
          createdById: adminId,
          lastRunAt: new Date(),
        },
      ],
    });
  }

  console.log('Phase A seed complete!');
}

if (require.main === module) {
  seedPhaseA()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
