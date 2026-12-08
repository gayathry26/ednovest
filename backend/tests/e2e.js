const BASE = process.env.API_BASE || 'http://localhost:5000/api';
let pass = 0, fail = 0;
const failures = [];

async function call(token, method, path, body) {
  const r = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  const ct = r.headers.get('content-type') || '';
  if (ct.includes('json')) json = await r.json();
  return { status: r.status, json, ct };
}
async function login(email) {
  const r = await call(null, 'POST', '/auth/login', { email, password: 'password123' });
  return r.json.token;
}
function check(name, cond, extra = '') {
  if (cond) pass++; else { fail++; failures.push(`${name} ${extra}`); }
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${cond ? '' : extra}`);
}
const expect = async (name, token, method, path, status, body) => {
  const r = await call(token, method, path, body);
  check(name, r.status === status, `(got ${r.status}, want ${status}) ${JSON.stringify(r.json)?.slice(0, 120)}`);
  return r;
};

(async () => {
  const T = {};
  for (const [k, e] of Object.entries({
    super: 'superadmin@edvonest.com', admin: 'admin@edvonest.com', principal: 'principal@edvonest.com',
    acct: 'accountant@edvonest.com', facA: 'teacher.math@edvonest.com', facB: 'teacher.science@edvonest.com',
    parent: 'parent1@edvonest.com', parent2: 'parent2.e2e@edvonest.test', student: 'student1@edvonest.com',
    gw: 'admin@greenwood.edu.in',
  })) T[k] = await login(e);

  console.log('\n-- Unauthenticated / invalid --');
  await expect('no token -> 401', null, 'GET', '/students', 401);
  await expect('bad login -> 401', null, 'POST', '/auth/login', 401, { email: 'admin@edvonest.com', password: 'wrong' });

  console.log('\n-- Admin full access --');
  const students = await expect('admin GET /students', T.admin, 'GET', '/students', 200);
  await expect('admin GET /student-accounts', T.admin, 'GET', '/student-accounts', 200);
  await expect('admin GET /fees/summary', T.admin, 'GET', '/fees/summary', 200);
  await expect('admin GET /rbac/matrix', T.admin, 'GET', '/rbac/matrix', 200);
  const sList = students.json.data;
  check('students use integer student_id', sList.length > 0 && Number.isInteger(sList[0].student_id));

  console.log('\n-- Principal view-only --');
  await expect('principal GET /students', T.principal, 'GET', '/students', 200);
  await expect('principal GET /fees/summary', T.principal, 'GET', '/fees/summary', 200);
  await expect('principal POST /academics/classes -> 403', T.principal, 'POST', '/academics/classes', 403, { name: 'X' });
  await expect('principal POST /attendance/save -> 403', T.principal, 'POST', '/attendance/save', 403, {});
  await expect('principal POST /fees/payments -> 403', T.principal, 'POST', '/fees/payments', 403, {});
  await expect('principal POST /faculty/assignments -> 403', T.principal, 'POST', '/faculty/assignments', 403, {});

  console.log('\n-- Accountant strictly finance --');
  await expect('acct GET /student-accounts', T.acct, 'GET', '/student-accounts', 200);
  await expect('acct GET /fees/invoices', T.acct, 'GET', '/fees/invoices', 200);
  for (const p of ['/students', '/attendance/register?section_id=1', '/timetables', '/homework', '/examinations', '/report-cards', '/faculty', '/transport', '/academics/years', '/parent/children', '/settings', '/rbac/matrix']) {
    await expect(`acct GET ${p} -> 403`, T.acct, 'GET', p, 403);
  }
  const ledger = await call(T.acct, 'GET', `/student-accounts/${sList[0].student_id}`);
  const keys = Object.keys(ledger.json.data.student);
  check('accountant ledger has no medical/TC/DOB fields', !['blood_group', 'date_of_birth', 'tc_number', 'gender', 'house'].some((k) => keys.includes(k)), keys.join(','));
  await expect('acct cannot edit student profile fields -> 403', T.acct, 'PUT', `/student-accounts/${sList[0].student_id}`, 403, { first_name: 'Hacked' });

  console.log('\n-- Faculty scoping (A vs B) --');
  const fa = await call(T.facA, 'GET', '/students');
  const fb = await call(T.facB, 'GET', '/students');
  check('faculty A sees only assigned students (< all)', fa.status === 200 && fa.json.data.length > 0 && fa.json.data.length < sList.length, `A=${fa.json?.data?.length} all=${sList.length}`);
  const aIds = new Set(fa.json.data.map((s) => s.student_id));
  const bIds = fb.json.data.map((s) => s.student_id);
  check('faculty B has zero overlap with A or no students', bIds.every((id) => !aIds.has(id)), `B=${bIds.length}`);
  const outsider = sList.find((s) => !aIds.has(s.student_id));
  await expect('faculty A cannot open outside student -> 403', T.facA, 'GET', `/students/${outsider.student_id}`, 403);
  await expect('faculty A GET /student-accounts -> 403', T.facA, 'GET', '/student-accounts', 403);
  await expect('faculty A GET /fees/summary -> 403', T.facA, 'GET', '/fees/summary', 403);
  await expect('faculty A POST /students -> 403', T.facA, 'POST', '/students', 403, {});
  await expect('faculty A GET /faculty -> 403', T.facA, 'GET', '/faculty', 403);
  const outSec = outsider.section_id;
  await expect('faculty A register for foreign section -> 403', T.facA, 'GET', `/attendance/register?section_id=${outSec}`, 403);
  const mySec = fa.json.data[0].section_id;
  const reg = await expect('faculty A register for own section', T.facA, 'GET', `/attendance/register?section_id=${mySec}`, 200);
  check('register lists real enrolled students', reg.json.data.length > 0 && reg.json.data.every((s) => Number.isInteger(s.student_id)));

  console.log('\n-- Attendance save + notify (single workspace API) --');
  const date = '2026-12-04';
  const save = await expect('faculty A saves attendance', T.facA, 'POST', '/attendance/save', 200, {
    section_id: mySec, attendance_date: date, period_index: 0, notify_absent_parents: true,
    records: reg.json.data.map((s, i) => ({ student_id: s.student_id, status: i === 0 ? 'ABSENT' : 'PRESENT', remarks: i === 0 ? 'e2e' : '' })),
  });
  check('saved_count matches roster', save.json?.saved_count === reg.json.data.length);
  const reread = await call(T.facA, 'GET', `/attendance/register?section_id=${mySec}&date=${date}`);
  check('saved attendance persists', reread.json.data[0].status === 'ABSENT' && reread.json.data[0].is_marked === 1);
  await expect('faculty A save for foreign section -> 403', T.facA, 'POST', '/attendance/save', 403, { section_id: outSec, attendance_date: date, records: [{ student_id: outsider.student_id, status: 'ABSENT' }] });

  console.log('\n-- Immediate revocation of faculty allocation --');
  const facList = await call(T.admin, 'GET', '/faculty');
  const facAObj = facList.json.data.find((f) => f.email === 'teacher.math@edvonest.com');
  const classes = await call(T.admin, 'GET', '/academics/classes');
  const someClass = classes.json.data.find((c) => c.section_count > 0);
  const secs = await call(T.admin, 'GET', `/academics/sections?class_id=${someClass.class_id}`);
  const newSec = secs.json.data.find((s) => !aIds.has(sList.find((x) => x.section_id === s.section_id)?.student_id) && !fa.json.data.some((x) => x.section_id === s.section_id));
  const assign = await expect('admin assigns faculty A -> new section', T.admin, 'POST', '/faculty/assignments', 201, { faculty_id: facAObj.faculty_id, class_id: someClass.class_id, section_id: newSec.section_id });
  const regNew = await call(T.facA, 'GET', `/attendance/register?section_id=${newSec.section_id}`);
  check('faculty A gains access immediately', regNew.status === 200);
  await expect('admin revokes assignment', T.admin, 'DELETE', `/faculty/assignments/${assign.json.assignment_id}`, 200);
  const regGone = await call(T.facA, 'GET', `/attendance/register?section_id=${newSec.section_id}`);
  check('faculty A loses access immediately after revoke', regGone.status === 403, `got ${regGone.status}`);

  console.log('\n-- Parent isolation --');
  const kids = await expect('parent GET /parent/children', T.parent, 'GET', '/parent/children', 200);
  const kid2 = await call(T.parent2, 'GET', '/parent/children');
  check('parent 1 has exactly 1 child', kids.json.data.length === 1);
  check('parent 2 has a different child', kid2.json.data.length === 1 && kid2.json.data[0].student_id !== kids.json.data[0].student_id);
  const otherChild = kid2.json.data[0].student_id;
  await expect('parent 1 -> other child attendance 403', T.parent, 'GET', `/parent/attendance?student_id=${otherChild}`, 403);
  await expect('parent 1 -> other child fees 403', T.parent, 'GET', `/parent/fees?student_id=${otherChild}`, 403);
  await expect('parent 1 -> own child attendance', T.parent, 'GET', `/parent/attendance?student_id=${kids.json.data[0].student_id}`, 200);
  for (const p of ['/students', '/student-accounts', '/fees/summary', '/attendance/history', '/examinations', '/faculty', '/transport', '/settings', '/academics/classes', '/communication/announcements']) {
    await expect(`parent GET ${p} -> 403`, T.parent, 'GET', p, 403);
  }
  const fees = await call(T.parent, 'GET', '/parent/fees');
  const otherFee = (await call(T.admin, 'GET', `/fees/invoices?student_id=${otherChild}`)).json.data[0];
  if (otherFee) await expect('parent 1 pays other child invoice -> 403', T.parent, 'POST', '/parent/fees/pay', 403, { fee_id: otherFee.fee_id, amount_paid: 1 });
  const rcPdf = await fetch(`${BASE}/parent/report-cards/999999/pdf`, { headers: { Authorization: `Bearer ${T.parent}` } });
  check('parent unknown report card -> 404', rcPdf.status === 404);

  console.log('\n-- Student isolation --');
  await expect('student GET /student/overview', T.student, 'GET', '/student/overview', 200);
  for (const p of ['/students', '/parent/children', '/fees/summary', '/student-accounts']) {
    await expect(`student GET ${p} -> 403`, T.student, 'GET', p, 403);
  }

  console.log('\n-- Fee payment transaction --');
  const open = (await call(T.acct, 'GET', '/fees/invoices?status=PENDING')).json.data[0] || (await call(T.acct, 'GET', '/fees/invoices?status=PARTIAL')).json.data[0];
  if (open) {
    const bal = Number(open.balance_amount);
    const pay = await expect('accountant collects payment', T.acct, 'POST', '/fees/payments', 201, { fee_id: open.fee_id, amount_paid: 1, payment_mode: 'CASH' });
    const after = (await call(T.acct, 'GET', '/fees/invoices')).json.data.find((i) => i.fee_id === open.fee_id);
    check('invoice balance reduced by 1', Number(after.balance_amount) === bal - 1, `${bal} -> ${after.balance_amount}`);
    const pdf = await fetch(`${BASE}/fees/receipts/${pay.json.data.receipt_id}/pdf`, { headers: { Authorization: `Bearer ${T.acct}` } });
    check('receipt PDF downloads', pdf.status === 200 && (pdf.headers.get('content-type') || '').includes('pdf'));
    await expect('overpayment rejected -> 400', T.acct, 'POST', '/fees/payments', 400, { fee_id: open.fee_id, amount_paid: bal + 1000000, payment_mode: 'CASH' });
  }

  console.log('\n-- Multi-school isolation --');
  const gw = await call(T.gw, 'GET', '/students');
  check('greenwood admin sees only its students', gw.status === 200 && gw.json.data.every((s) => !sList.some((x) => x.student_id === s.student_id)), `n=${gw.json?.data?.length}`);
  await expect('greenwood admin cannot open main-school student -> 404', T.gw, 'GET', `/students/${sList[0].student_id}`, 404);
  const xs = await fetch(`${BASE}/students`, { headers: { Authorization: `Bearer ${T.gw}`, 'x-school-id': String(sList[0].school_id) } });
  check('x-school-id spoof -> 403', xs.status === 403, `got ${xs.status}`);

  console.log('\n-- Admin creates class -> section -> student (ID flow) --');
  const cls = await expect('admin creates class', T.admin, 'POST', '/academics/classes', 201, { name: `E2E-${Date.now() % 10000}`, numeric_order: 99 });
  const sec = await expect('admin creates section with class_id', T.admin, 'POST', '/academics/sections', 201, { class_id: cls.json.class_id, name: 'Z' });
  await expect('section with bogus class_id -> 404', T.admin, 'POST', '/academics/sections', 404, { class_id: 999999, name: 'Q' });
  const st = await expect('admin admits student', T.admin, 'POST', '/students', 201, { first_name: 'E2E', last_name: 'Tester', date_of_birth: '2015-01-01', gender: 'MALE', class_id: cls.json.class_id, section_id: sec.json.section_id });
  const promote = await expect('promote student (same class new section transfer)', T.admin, 'POST', `/students/${st.json.student_id}/promote`, 200, { to_class_id: cls.json.class_id, to_section_id: sec.json.section_id, action_type: 'SECTION_TRANSFER' });
  check('promotion returns promotion_id', Number.isInteger(promote.json?.promotion_id));
  await expect('mismatched class/section on admission -> 400', T.admin, 'POST', '/students', 400, { first_name: 'B', last_name: 'B', date_of_birth: '2015-01-01', gender: 'MALE', class_id: someClass.class_id, section_id: sec.json.section_id });

  console.log('\n-- Report cards --');
  const exams = (await call(T.admin, 'GET', '/examinations')).json.data;
  check('examinations list loads', exams.length > 0);
  const rcs = await expect('admin GET /report-cards', T.admin, 'GET', '/report-cards', 200);
  if (rcs.json.data.length) {
    const pdf = await fetch(`${BASE}/report-cards/${rcs.json.data[0].report_card_id}?format=pdf`, { headers: { Authorization: `Bearer ${T.admin}` } });
    check('report card PDF downloads', pdf.status === 200 && (pdf.headers.get('content-type') || '').includes('pdf'));
  }

  console.log(`\n==== RESULT: ${pass} passed, ${fail} failed ====`);
  if (failures.length) console.log('FAILURES:\n' + failures.join('\n'));
  process.exitCode = fail ? 1 : 0;
})();
