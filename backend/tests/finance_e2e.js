/**
 * Strict 12-Scenario Verification Suite — Finance & Fees Module + MD Immutable Audit Logs
 * Tests live Express API + XAMPP MySQL (schoolerp) end-to-end.
 */
const BASE = process.env.API_BASE || 'http://localhost:5000/api';
let pass = 0;
let fail = 0;
const failures = [];

async function call(token, method, path, body) {
  const r = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const ct = r.headers.get('content-type') || '';
  const json = ct.includes('json') ? await r.json() : null;
  return { status: r.status, json, ct };
}

async function login(email) {
  const r = await call(null, 'POST', '/auth/login', { email, password: 'password123' });
  if (r.status !== 200 || !r.json?.token) {
    throw new Error(`Login failed for ${email}: ${r.status} ${JSON.stringify(r.json)}`);
  }
  return r.json.token;
}

function check(name, cond, detail = '') {
  if (cond) {
    pass++;
    console.log(`PASS  ${name}`);
  } else {
    fail++;
    failures.push(`${name} ${detail}`);
    console.log(`FAIL  ${name} ${detail}`);
  }
}

(async () => {
  const adminToken = await login('admin@edvonest.com');
  const acctToken = await login('accountant@edvonest.com');
  const mdToken = await login('md@edvonest.com');
  const principalToken = await login('principal@edvonest.com');

  // Ensure Class 1 (class_id = 3) has at least 2 real enrolled students in schoolerp
  const classesRes = await call(adminToken, 'GET', '/academics/classes');
  const class1 = classesRes.json.data.find((c) => c.name === 'Class 1');
  check('Class 1 exists in schoolerp', Boolean(class1));

  const secRes = await call(adminToken, 'GET', `/academics/sections?class_id=${class1.class_id}`);
  const sec1A = secRes.json.data[0];
  check('Class 1 has an active section', Boolean(sec1A));

  let c1Students = (await call(adminToken, 'GET', `/students?class_id=${class1.class_id}`)).json.data;
  if (c1Students.length < 2) {
    for (let i = c1Students.length; i < 2; i++) {
      const adm = await call(adminToken, 'POST', '/students', {
        first_name: i === 0 ? 'Vihaan' : 'Aadhya',
        last_name: 'Sharma',
        date_of_birth: '2019-06-12',
        gender: i === 0 ? 'MALE' : 'FEMALE',
        class_id: class1.class_id,
        section_id: sec1A.section_id,
        roll_number: `C1-${i + 1}`,
      });
      check(`Admitted Class 1 student #${i + 1}`, adm.status === 201);
    }
    c1Students = (await call(adminToken, 'GET', `/students?class_id=${class1.class_id}`)).json.data;
  }

  const cats = (await call(adminToken, 'GET', '/fees/categories')).json.data;
  const tuitionCat = cats.find((c) => /tuition/i.test(c.name)) || cats[0];
  check('Tuition fee category available', Boolean(tuitionCat));

  // SCENARIO 1: Admin creates Class 1 fee structure
  const structName = `Class 1 Tuition Fee ${Date.now() % 10000}`;
  const createRes = await call(adminToken, 'POST', '/fees/structures', {
    class_id: class1.class_id,
    fee_category_id: tuitionCat.fee_category_id,
    name: structName,
    amount: 15000,
    frequency: 'QUARTERLY',
    due_date: '2026-12-31',
    installment_count: 2,
    reason: 'Initial Class 1 tuition fee setup',
  });
  check('1. Admin creates Class 1 fee structure (201)', createRes.status === 201, JSON.stringify(createRes.json));
  const structureId = createRes.json.fee_structure_id;

  // SCENARIO 2: All Class 1 students automatically receive assigned fees
  check(
    '2. All applicable Class 1 students auto-assigned fees',
    createRes.json.auto_assigned_students === c1Students.length,
    `assigned=${createRes.json.auto_assigned_students} expected=${c1Students.length}`
  );

  // SCENARIO 3: Accountant logs in and sees Class 1 students and correct fees
  const acctClass1 = await call(acctToken, 'GET', `/fees/students?class_id=${class1.class_id}`);
  check('3a. Accountant sees Class 1 students grouped by class/section', acctClass1.status === 200 && acctClass1.json.groups.length >= 1 && acctClass1.json.data.length === c1Students.length);
  const targetStudent = acctClass1.json.data[0];
  check('3b. Accountant sees assigned fee >= 15000 on Class 1 student', Number(targetStudent.total_assigned) >= 15000, `assigned=${targetStudent.total_assigned}`);

  const profileBefore = await call(acctToken, 'GET', `/fees/students/${targetStudent.student_id}/profile`);
  check('3c. Student Financial Profile loads assigned structures', profileBefore.status === 200 && profileBefore.json.data.assignments.some((a) => a.fee_structure_id === structureId));

  // SCENARIO 4 & 5: Accountant generates invoice from assigned fees & records partial payment
  const genInv = await call(acctToken, 'POST', '/fees/invoices/generate', {
    student_id: targetStudent.student_id,
    title: `Class 1 Q1 Invoice ${Date.now() % 1000}`,
  });
  check('4a. Accountant generates invoice from Admin-assigned structure (201)', genInv.status === 201, JSON.stringify(genInv.json));
  const invoiceId = genInv.json.fee_id;
  const originalInvTotal = Number(genInv.json.total_amount);

  const partialAmt = 5000;
  const payRes = await call(acctToken, 'POST', '/fees/payments', {
    fee_id: invoiceId,
    amount_paid: partialAmt,
    payment_mode: 'UPI',
    transaction_ref: `UPI-TEST-${Date.now()}`,
    notes: 'First partial installment',
  });
  check('4b. Accountant records partial payment (201)', payRes.status === 201, JSON.stringify(payRes.json));
  check(
    '5a. Balance updates automatically & status becomes PARTIAL',
    Number(payRes.json.data.balance_amount) === Number((originalInvTotal - partialAmt).toFixed(2)) && payRes.json.data.status === 'PARTIAL',
    JSON.stringify(payRes.json.data)
  );
  const pdfRes = await call(acctToken, 'GET', `/fees/receipts/${payRes.json.data.receipt_id}/pdf`);
  check('5b. Payment receipt PDF downloads', pdfRes.status === 200 && pdfRes.ct.includes('pdf'));

  // Overpayment blocked
  const overpay = await call(acctToken, 'POST', '/fees/payments', {
    fee_id: invoiceId,
    amount_paid: originalInvTotal + 1000,
    payment_mode: 'CASH',
  });
  check('5c. Overpayment exceeding balance rejected (400)', overpay.status === 400);

  // SCENARIO 6 & 9: Accountant attempts to modify fixed fees / access Admin-only endpoints -> 403
  const acctCreateStruct = await call(acctToken, 'POST', '/fees/structures', { class_id: class1.class_id, fee_category_id: tuitionCat.fee_category_id, name: 'Hack', amount: 1 });
  check('6a. Accountant blocked from creating fee structure (403)', acctCreateStruct.status === 403);
  const acctEditStruct = await call(acctToken, 'PUT', `/fees/structures/${structureId}`, { amount: 1 });
  check('6b. Accountant blocked from modifying fixed fee structure (403)', acctEditStruct.status === 403);
  const acctCreateCat = await call(acctToken, 'POST', '/fees/categories', { name: 'HackCat' });
  check('6c. Accountant blocked from creating fee category (403)', acctCreateCat.status === 403);
  const acctConc = await call(acctToken, 'POST', '/fees/concessions', { student_id: targetStudent.student_id, discount_value: 5000 });
  check('6d. Accountant blocked from approving concessions (403)', acctConc.status === 403);
  const acctCustomInv = await call(acctToken, 'POST', '/fees/invoices', { student_id: targetStudent.student_id, title: 'Override', total_amount: 100, due_date: '2026-12-31' });
  check('6e. Accountant blocked from custom override invoice (403)', acctCustomInv.status === 403);
  const acctAudit = await call(acctToken, 'GET', '/fees/audit-logs');
  check('9a. Accountant blocked from MD Finance Audit Logs (403)', acctAudit.status === 403);
  const acctRbac = await call(acctToken, 'PUT', '/rbac/role-permission', { role_id: 4, permission_id: 1, enabled: true });
  check('9b. Accountant blocked from RBAC permission management (403)', acctRbac.status === 403);

  // SCENARIO 7: Admin modifies Class 1 fee structure (15000 -> 17000)
  const modRes = await call(adminToken, 'PUT', `/fees/structures/${structureId}`, {
    amount: 17000,
    reason: 'Board approved ₹2,000 tuition revision for Class 1',
  });
  check('7. Admin modifies Class 1 fee structure 15000 -> 17000 (200)', modRes.status === 200, JSON.stringify(modRes.json));

  // SCENARIO 8: MD logs in and sees exact Admin change in finance_audit_logs
  const mdLogs = await call(mdToken, 'GET', `/fees/audit-logs?class_id=${class1.class_id}&action_type=FEE_AMOUNT_CHANGED`);
  check('8a. MD accesses Finance Audit Logs (200)', mdLogs.status === 200);
  const changeLog = (mdLogs.json.data || []).find((l) => String(l.record_id) === String(structureId) && l.action_type === 'FEE_AMOUNT_CHANGED');
  check(
    '8b. MD sees exact previous (15000) & new (17000) values, Admin role, and reason',
    Boolean(changeLog) &&
      String(changeLog.previous_value).includes('15000') &&
      String(changeLog.new_value).includes('17000') &&
      changeLog.user_role === 'SCHOOL_ADMIN' &&
      String(changeLog.reason).includes('2,000'),
    JSON.stringify(changeLog)
  );
  const mdDash = await call(mdToken, 'GET', '/fees/dashboard');
  check('8c. MD views live Finance Dashboard (200)', mdDash.status === 200 && Number(mdDash.json.data.total_collected) > 0);

  // SCENARIO 10: MD (and Admin) CANNOT edit or delete audit logs; MD & Principal CANNOT write finance records
  const mdEditLog = await call(mdToken, 'PUT', `/fees/audit-logs/${changeLog.audit_id}`, { reason: 'tamper' });
  const mdDelLog = await call(mdToken, 'DELETE', `/fees/audit-logs/${changeLog.audit_id}`);
  const adminDelLog = await call(adminToken, 'DELETE', `/fees/audit-logs/${changeLog.audit_id}`);
  const mdWriteFee = await call(mdToken, 'POST', '/fees/payments', { fee_id: invoiceId, amount_paid: 100 });
  const prinWriteFee = await call(principalToken, 'POST', '/fees/structures', { class_id: class1.class_id, fee_category_id: tuitionCat.fee_category_id, name: 'P', amount: 100 });
  check('10a. MD blocked from editing audit log (403)', mdEditLog.status === 403);
  check('10b. MD blocked from deleting audit log (403)', mdDelLog.status === 403);
  check('10c. Admin also blocked from deleting immutable audit log (403)', adminDelLog.status === 403);
  check('10d. MD blocked from modifying finance records (403)', mdWriteFee.status === 403);
  check('10e. Principal blocked from modifying fee structures (403)', prinWriteFee.status === 403);

  // SCENARIO 11: Previous invoices & payment history remain intact after fee structure change
  const profileAfter = await call(acctToken, 'GET', `/fees/students/${targetStudent.student_id}/profile`);
  const existingInv = profileAfter.json.data.invoices.find((i) => i.fee_id === invoiceId);
  const existingPay = profileAfter.json.data.payments.find((p) => p.payment_id === payRes.json.data.payment_id);
  check(
    '11. Historical invoice total & payment remain 100% intact after fee structure revision',
    Boolean(existingInv) && Number(existingInv.total_amount) === originalInvTotal && Number(existingInv.paid_amount) === partialAmt && Boolean(existingPay),
    JSON.stringify({ existingInvTotal: existingInv?.total_amount, originalInvTotal, paid: existingInv?.paid_amount })
  );

  // SCENARIO 12: Logout + fresh re-login confirms full MySQL persistence
  await call(mdToken, 'POST', '/auth/logout');
  const freshMdToken = await login('md@edvonest.com');
  const persistLogs = await call(freshMdToken, 'GET', `/fees/audit-logs?class_id=${class1.class_id}`);
  const freshAcctToken = await login('accountant@edvonest.com');
  const persistProfile = await call(freshAcctToken, 'GET', `/fees/students/${targetStudent.student_id}/profile`);
  check(
    '12. All finance & audit records persist after logout and fresh re-login',
    persistLogs.status === 200 &&
      persistLogs.json.data.some((l) => l.audit_id === changeLog.audit_id) &&
      persistProfile.json.data.payments.some((p) => p.payment_id === payRes.json.data.payment_id)
  );

  console.log(`\n==== FINANCE E2E RESULT: ${pass} passed, ${fail} failed ====`);
  if (failures.length) console.log('FAILURES:\n' + failures.join('\n'));
  process.exitCode = fail ? 1 : 0;
})();
