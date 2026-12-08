/**
 * 8-Scenario End-to-End Verification:
 * Multi-Partial Payments (Partial #1, #2, #3) + Mid-Cycle Fee Revisions + Credit Carry-Forward + MD Audit Trail
 */
const BASE = process.env.API_BASE || 'http://localhost:5000/api';
let pass = 0;
let fail = 0;
const failures = [];

async function call(token, method, path, body) {
  const r = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const ct = r.headers.get('content-type') || '';
  const json = ct.includes('json') ? await r.json() : null;
  return { status: r.status, json, ct };
}

async function login(email) {
  const r = await call(null, 'POST', '/auth/login', { email, password: 'password123' });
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

  const students = (await call(adminToken, 'GET', '/students?class_id=3')).json.data;
  const student = students[0];
  check('Target Class 1 student loaded', Boolean(student));

  // 1. Create clean ₹15,000 invoice (PENDING, balance ₹15,000)
  const invRes = await call(adminToken, 'POST', '/fees/invoices', {
    student_id: student.student_id,
    title: `Partial-Test Invoice ${Date.now() % 10000}`,
    total_amount: 15000,
    due_date: '2026-12-31',
  });
  check('1. Invoice created (₹15,000 PENDING)', invRes.status === 201);
  const feeId = invRes.json.fee_id;

  // 2. Accountant records Partial #1 = ₹5,000
  const p1 = await call(acctToken, 'POST', '/fees/payments', {
    fee_id: feeId,
    amount_paid: 5000,
    payment_mode: 'UPI',
    transaction_ref: `UPI-P1-${Date.now()}`,
    notes: 'Partial installment #1',
  });
  check(
    '2. Partial #1 (₹5,000) -> status PARTIAL, inst #1, balance 15000 -> 10000',
    p1.status === 201 &&
      p1.json.data.installment_number === 1 &&
      p1.json.data.balance_before === 15000 &&
      p1.json.data.balance_after === 10000 &&
      p1.json.data.paid_amount === 5000 &&
      p1.json.data.status === 'PARTIAL',
    JSON.stringify(p1.json)
  );

  // 3. Accountant records Partial #2 = ₹2,000
  const p2 = await call(acctToken, 'POST', '/fees/payments', {
    fee_id: feeId,
    amount_paid: 2000,
    payment_mode: 'CASH',
    notes: 'Partial installment #2',
  });
  check(
    '3. Partial #2 (₹2,000) -> status PARTIAL, inst #2, balance 10000 -> 8000, paid=7000',
    p2.status === 201 &&
      p2.json.data.installment_number === 2 &&
      p2.json.data.balance_before === 10000 &&
      p2.json.data.balance_after === 8000 &&
      p2.json.data.paid_amount === 7000 &&
      p2.json.data.status === 'PARTIAL',
    JSON.stringify(p2.json)
  );

  // 4. Admin revises fee mid-cycle: +₹2,000 (₹15,000 -> ₹17,000)
  const acctTryAdj = await call(acctToken, 'POST', `/fees/invoices/${feeId}/adjust`, { delta_amount: 2000, reason: 'hack' });
  check('4a. Accountant blocked from mid-cycle fee revision (403)', acctTryAdj.status === 403);

  const adj = await call(adminToken, 'POST', `/fees/invoices/${feeId}/adjust`, {
    delta_amount: 2000,
    reason: 'Mid-cycle lab & exam fee revision (+2000)',
  });
  check(
    '4b. Admin applies +₹2,000 mid-cycle revision -> new_net=17000, paid=7000, balance=10000',
    adj.status === 201 &&
      adj.json.data.previous_net === 15000 &&
      adj.json.data.new_net === 17000 &&
      adj.json.data.paid_so_far === 7000 &&
      adj.json.data.recalculated_balance === 10000,
    JSON.stringify(adj.json)
  );

  // Verify Receipts #1 and #2 remain intact & downloadable
  const pdf1 = await call(acctToken, 'GET', `/fees/receipts/${p1.json.data.receipt_id}/pdf`);
  const pdf2 = await call(acctToken, 'GET', `/fees/receipts/${p2.json.data.receipt_id}/pdf`);
  check('4c. Both prior partial receipts (#1 & #2) remain intact & downloadable', pdf1.status === 200 && pdf2.status === 200);

  // 5. Overpayment of ₹11,000 (> ₹10,000 balance) rejected
  const over = await call(acctToken, 'POST', '/fees/payments', { fee_id: feeId, amount_paid: 11000, payment_mode: 'UPI' });
  check('5. Overpayment of ₹11,000 rejected (400)', over.status === 400);

  // 6. Accountant records Final Partial #3 = ₹10,000 -> PAID, balance ₹0
  const p3 = await call(acctToken, 'POST', '/fees/payments', {
    fee_id: feeId,
    amount_paid: 10000,
    payment_mode: 'BANK_TRANSFER',
    transaction_ref: `NEFT-P3-${Date.now()}`,
    notes: 'Final settlement installment #3',
  });
  check(
    '6. Final Partial #3 (₹10,000) -> status PAID, inst #3, balance 10000 -> 0, paid=17000',
    p3.status === 201 &&
      p3.json.data.installment_number === 3 &&
      p3.json.data.balance_before === 10000 &&
      p3.json.data.balance_after === 0 &&
      p3.json.data.paid_amount === 17000 &&
      p3.json.data.status === 'PAID' &&
      p3.json.data.is_final_payment === true,
    JSON.stringify(p3.json)
  );

  // Bonus: Fee reduction below already-paid creates carry-forward credit (no negative balance)
  const decAdj = await call(adminToken, 'POST', `/fees/invoices/${feeId}/adjust`, {
    delta_amount: -1000,
    reason: 'Post-payment scholarship credit adjustment (-1000)',
  });
  check(
    '6b. Fee decrease below paid creates ₹1,000 carry-forward credit & balance stays ₹0',
    decAdj.status === 201 && decAdj.json.data.recalculated_balance === 0 && decAdj.json.data.credit_created === 1000,
    JSON.stringify(decAdj.json)
  );

  // 7. MD sees all 3 partial/final payments + fee revision adjustment + credit carry-forward in audit logs
  const mdLogs = (await call(mdToken, 'GET', '/fees/audit-logs')).json.data;
  const hasP1 = mdLogs.some((l) => l.action_type === 'PARTIAL_PAYMENT_RECORDED' && String(l.record_id) === String(p1.json.data.payment_id));
  const hasP2 = mdLogs.some((l) => l.action_type === 'PARTIAL_PAYMENT_RECORDED' && String(l.record_id) === String(p2.json.data.payment_id));
  const hasP3 = mdLogs.some((l) => l.action_type === 'FINAL_PAYMENT_RECORDED' && String(l.record_id) === String(p3.json.data.payment_id));
  const hasAdj = mdLogs.some((l) => l.action_type === 'FEE_REVISION_ADJUSTMENT_APPLIED' && String(l.record_id) === String(adj.json.data.adjustment_id));
  const hasCred = mdLogs.some((l) => l.action_type === 'CREDIT_CARRY_FORWARD_CREATED' && String(l.record_id) === String(decAdj.json.data.adjustment_id));
  check('7. MD sees Partial #1, Partial #2, Final #3, Fee Revision, and Credit Carry-Forward in audit logs', hasP1 && hasP2 && hasP3 && hasAdj && hasCred, JSON.stringify({ hasP1, hasP2, hasP3, hasAdj, hasCred }));

  // 8. Logout & re-login persistence check
  const freshAcct = await login('accountant@edvonest.com');
  const invList = (await call(freshAcct, 'GET', `/fees/invoices?student_id=${student.student_id}`)).json.data;
  const savedInv = invList.find((i) => i.fee_id === feeId);
  check(
    '8. All 3 installments & adjustments persist intact after fresh re-login',
    Boolean(savedInv) &&
      savedInv.installments.length === 3 &&
      savedInv.adjustments.length >= 2 &&
      Number(savedInv.paid_amount) === 17000 &&
      Number(savedInv.balance_amount) === 0 &&
      Number(savedInv.credit_balance) === 1000,
    JSON.stringify({ inst: savedInv?.installments?.length, adj: savedInv?.adjustments?.length, paid: savedInv?.paid_amount, bal: savedInv?.balance_amount, cred: savedInv?.credit_balance })
  );

  console.log(`\n==== MULTI-PARTIAL & REVISION E2E RESULT: ${pass} passed, ${fail} failed ====`);
  if (failures.length) console.log('FAILURES:\n' + failures.join('\n'));
  process.exitCode = fail ? 1 : 0;
})();
