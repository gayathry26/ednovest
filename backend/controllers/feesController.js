const db = require('../config/database');
const { asyncHandler, badRequest, forbidden, notFound, toIntId } = require('../utils/httpError');
const { requireFields, positiveInt, optionalPositiveInt, nonNegativeNumber, validDateStr } = require('../validators/validators');
const { getCurrentAcademicYear, verifyClassBelongsToSchool, verifySectionBelongsToSchool } = require('../repositories/academicRepository');
const { recordPaymentTx, applyInvoiceAdjustmentTx } = require('../repositories/financeRepository');
const { generateFeeReceiptPdf } = require('../services/pdfService');
const { logFinanceAudit } = require('../utils/financeAudit');

const VALID_FREQUENCIES = ['MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'ANNUALLY', 'ONE_TIME'];
const VALID_PAYMENT_MODES = ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD'];

/**
 * Syncs an active fee structure into student_fee_assignments for all active students
 * in the matching class (and optional section). Preserves all previously generated invoices!
 */
async function syncStructureAssignmentsTx(conn, structure, actorUserId) {
  if (!structure.class_id || !structure.is_active) return 0;

  const params = [structure.school_id, structure.class_id];
  let sql = `
    SELECT student_id, class_id, section_id, academic_year_id
    FROM students
    WHERE school_id = ? AND class_id = ? AND status = 'ACTIVE'
  `;
  if (structure.section_id) {
    sql += ' AND section_id = ?';
    params.push(structure.section_id);
  }
  const [students] = await conn.execute(sql, params);

  let synced = 0;
  for (const st of students) {
    // Check any active approved concession for this student & academic year
    const [concs] = await conn.execute(
      `SELECT discount_type, discount_value
       FROM fee_concessions
       WHERE school_id = ? AND student_id = ? AND academic_year_id = ? AND is_active = 1`,
      [structure.school_id, st.student_id, structure.academic_year_id]
    );
    let concessionAmt = 0;
    if (structure.allow_concession && concs.length > 0) {
      for (const c of concs) {
        if (c.discount_type === 'PERCENTAGE') {
          concessionAmt += (Number(structure.amount) * Number(c.discount_value)) / 100;
        } else {
          concessionAmt += Number(c.discount_value);
        }
      }
      concessionAmt = Math.min(Number(structure.amount), Number(concessionAmt.toFixed(2)));
    }
    const netAmt = Math.max(0, Number((Number(structure.amount) - concessionAmt).toFixed(2)));

    await conn.execute(
      `INSERT INTO student_fee_assignments
         (school_id, student_id, academic_year_id, class_id, section_id, fee_structure_id, fee_category_id,
          assigned_amount, concession_amount, net_amount, due_date, status, is_active, assigned_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ASSIGNED', 1, ?)
       ON DUPLICATE KEY UPDATE
         class_id = VALUES(class_id),
         section_id = VALUES(section_id),
         assigned_amount = VALUES(assigned_amount),
         concession_amount = VALUES(concession_amount),
         net_amount = VALUES(net_amount),
         due_date = VALUES(due_date),
         is_active = 1`,
      [
        structure.school_id,
        st.student_id,
        structure.academic_year_id,
        st.class_id,
        st.section_id,
        structure.fee_structure_id,
        structure.fee_category_id,
        structure.amount,
        concessionAmt,
        netAmt,
        structure.due_date || null,
        actorUserId || null,
      ]
    );
    synced++;
  }
  return synced;
}

/**
 * Finance Dashboard statistics calculated strictly from live schoolerp tables.
 * Supports filters: academic_year_id, class_id, section_id, fee_category_id, status, from_date, to_date.
 */
const getSummary = asyncHandler(async (req, res) => {
  const schoolId = req.schoolId;
  const yearId = optionalPositiveInt(req.query.academic_year_id, 'academic_year_id');
  const classId = optionalPositiveInt(req.query.class_id, 'class_id');
  const sectionId = optionalPositiveInt(req.query.section_id, 'section_id');
  const categoryId = optionalPositiveInt(req.query.fee_category_id, 'fee_category_id');
  const statusFilter = req.query.status ? String(req.query.status).toUpperCase() : null;
  const fromDate = req.query.from_date ? validDateStr(req.query.from_date, 'from_date') : null;
  const toDate = req.query.to_date ? validDateStr(req.query.to_date, 'to_date') : null;

  // Student-level aggregated metrics
  const stuParams = [schoolId];
  let stuWhere = "s.school_id = ? AND s.status = 'ACTIVE'";
  if (classId) { stuWhere += ' AND s.class_id = ?'; stuParams.push(classId); }
  if (sectionId) { stuWhere += ' AND s.section_id = ?'; stuParams.push(sectionId); }
  if (yearId) { stuWhere += ' AND s.academic_year_id = ?'; stuParams.push(yearId); }

  // Assigned amounts per student (respecting optional fee_category_id)
  const assignConds = ['sfa.school_id = s.school_id', 'sfa.student_id = s.student_id', 'sfa.is_active = 1'];
  const assignParams = [];
  if (categoryId) { assignConds.push('sfa.fee_category_id = ?'); assignParams.push(categoryId); }
  if (yearId) { assignConds.push('sfa.academic_year_id = ?'); assignParams.push(yearId); }

  const invConds = ['sf.school_id = s.school_id', 'sf.student_id = s.student_id'];
  const invParams = [];
  if (yearId) { invConds.push('sf.academic_year_id = ?'); invParams.push(yearId); }
  if (fromDate) { invConds.push('sf.due_date >= ?'); invParams.push(fromDate); }
  if (toDate) { invConds.push('sf.due_date <= ?'); invParams.push(toDate); }

  const [rows] = await db.execute(
    `SELECT s.student_id, s.class_id, c.name AS class_name,
            COALESCE((SELECT SUM(sfa.net_amount) FROM student_fee_assignments sfa WHERE ${assignConds.join(' AND ')}), 0) AS assigned_net,
            COALESCE((SELECT SUM(sf.total_amount - sf.concession_amount + sf.late_fee_amount + sf.adjustment_amount) FROM student_fees sf WHERE ${invConds.join(' AND ')}), 0) AS invoiced_net,
            COALESCE((SELECT SUM(sf.paid_amount) FROM student_fees sf WHERE ${invConds.join(' AND ')}), 0) AS total_paid,
            COALESCE((SELECT SUM(sf.balance_amount) FROM student_fees sf WHERE ${invConds.join(' AND ')}), 0) AS invoiced_pending,
            COALESCE((SELECT SUM(CASE WHEN sf.balance_amount > 0 AND sf.due_date < CURDATE() THEN sf.balance_amount ELSE 0 END) FROM student_fees sf WHERE ${invConds.join(' AND ')}), 0) AS overdue_amount
     FROM students s
     INNER JOIN classes c ON c.class_id = s.class_id
     WHERE ${stuWhere}`,
    [...assignParams, ...invParams, ...invParams, ...invParams, ...invParams, ...stuParams]
  );

  let totalAssigned = 0;
  let totalCollected = 0;
  let totalPending = 0;
  let totalOverdue = 0;
  let paidStudents = 0;
  let partialStudents = 0;
  let pendingStudents = 0;
  let overdueStudents = 0;
  const classMap = new Map();

  for (const r of rows) {
    const effectiveAssigned = Math.max(Number(r.assigned_net || 0), Number(r.invoiced_net || 0));
    const paid = Number(r.total_paid || 0);
    const pending = Math.max(0, Number((effectiveAssigned - paid).toFixed(2)));
    const overdue = Number(r.overdue_amount || 0);

    let payStatus = 'UNASSIGNED';
    if (effectiveAssigned > 0) {
      if (pending <= 0) payStatus = 'PAID';
      else if (overdue > 0) payStatus = 'OVERDUE';
      else if (paid > 0) payStatus = 'PARTIAL';
      else payStatus = 'PENDING';
    }

    if (statusFilter && payStatus !== statusFilter) continue;

    totalAssigned += effectiveAssigned;
    totalCollected += paid;
    totalPending += pending;
    totalOverdue += overdue;

    if (payStatus === 'PAID') paidStudents++;
    else if (payStatus === 'PARTIAL') partialStudents++;
    else if (payStatus === 'OVERDUE') { overdueStudents++; pendingStudents++; }
    else if (payStatus === 'PENDING') pendingStudents++;

    if (!classMap.has(r.class_id)) {
      classMap.set(r.class_id, { class_id: r.class_id, class_name: r.class_name, students: 0, assigned: 0, collected: 0, pending: 0 });
    }
    const cm = classMap.get(r.class_id);
    cm.students++;
    cm.assigned += effectiveAssigned;
    cm.collected += paid;
    cm.pending += pending;
  }

  const [[invCountRow]] = await db.execute(
    `SELECT COUNT(*) AS total_invoices,
            SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END) AS paid_invoices,
            SUM(CASE WHEN balance_amount > 0 THEN 1 ELSE 0 END) AS open_invoices
     FROM student_fees WHERE school_id = ?`,
    [schoolId]
  );

  res.json({
    success: true,
    data: {
      total_assigned: Number(totalAssigned.toFixed(2)),
      total_billed: Number(totalAssigned.toFixed(2)),
      total_collected: Number(totalCollected.toFixed(2)),
      total_pending: Number(totalPending.toFixed(2)),
      total_overdue: Number(totalOverdue.toFixed(2)),
      total_students: rows.length,
      paid_students: paidStudents,
      partial_students: partialStudents,
      pending_students: pendingStudents,
      overdue_students: overdueStudents,
      total_invoices: invCountRow.total_invoices || 0,
      paid_invoices: invCountRow.paid_invoices || 0,
      open_invoices: invCountRow.open_invoices || 0,
      class_breakdown: [...classMap.values()],
    },
  });
});

/**
 * Class-wise Student Financial Directory (reads live from students, classes, sections, student_guardians).
 * Never duplicates student records.
 */
const listClassWiseStudents = asyncHandler(async (req, res) => {
  const schoolId = req.schoolId;
  const classId = optionalPositiveInt(req.query.class_id, 'class_id');
  const sectionId = optionalPositiveInt(req.query.section_id, 'section_id');
  const yearId = optionalPositiveInt(req.query.academic_year_id, 'academic_year_id');
  const statusFilter = req.query.status ? String(req.query.status).toUpperCase() : null;
  const search = req.query.search ? String(req.query.search).trim() : null;

  const params = [schoolId];
  let where = "s.school_id = ? AND s.status = 'ACTIVE'";
  if (classId) { where += ' AND s.class_id = ?'; params.push(classId); }
  if (sectionId) { where += ' AND s.section_id = ?'; params.push(sectionId); }
  if (yearId) { where += ' AND s.academic_year_id = ?'; params.push(yearId); }
  if (search) {
    where += ' AND (s.first_name LIKE ? OR s.last_name LIKE ? OR s.admission_number LIKE ? OR CONCAT(s.first_name, " ", s.last_name) LIKE ?)';
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  const [rows] = await db.execute(
    `SELECT s.student_id, s.admission_number, s.roll_number,
            CONCAT(s.first_name, ' ', s.last_name) AS full_name,
            s.class_id, c.name AS class_name, c.numeric_order,
            s.section_id, sec.name AS section_name,
            s.academic_year_id, ay.name AS academic_year_name,
            (SELECT CONCAT(g.first_name, ' ', g.last_name)
             FROM parent_student ps
             INNER JOIN student_guardians g ON g.parent_id = ps.parent_id
             WHERE ps.student_id = s.student_id AND ps.status = 'ACTIVE'
             ORDER BY ps.is_primary_contact DESC LIMIT 1) AS parent_name,
            (SELECT COALESCE(g.phone, s.emergency_contact)
             FROM parent_student ps
             INNER JOIN student_guardians g ON g.parent_id = ps.parent_id
             WHERE ps.student_id = s.student_id AND ps.status = 'ACTIVE'
             ORDER BY ps.is_primary_contact DESC LIMIT 1) AS parent_phone,
            s.emergency_contact,
            COALESCE((SELECT SUM(sfa.assigned_amount) FROM student_fee_assignments sfa WHERE sfa.student_id = s.student_id AND sfa.school_id = s.school_id AND sfa.is_active = 1), 0) AS assigned_gross,
            COALESCE((SELECT SUM(sfa.concession_amount) FROM student_fee_assignments sfa WHERE sfa.student_id = s.student_id AND sfa.school_id = s.school_id AND sfa.is_active = 1), 0) AS assigned_concession,
            COALESCE((SELECT SUM(sfa.net_amount) FROM student_fee_assignments sfa WHERE sfa.student_id = s.student_id AND sfa.school_id = s.school_id AND sfa.is_active = 1), 0) AS assigned_net,
            COALESCE((SELECT SUM(sf.total_amount - sf.concession_amount + sf.late_fee_amount + sf.adjustment_amount) FROM student_fees sf WHERE sf.student_id = s.student_id AND sf.school_id = s.school_id), 0) AS invoiced_net,
            COALESCE((SELECT SUM(sf.paid_amount) FROM student_fees sf WHERE sf.student_id = s.student_id AND sf.school_id = s.school_id), 0) AS total_paid,
            COALESCE((SELECT SUM(CASE WHEN sf.balance_amount > 0 AND sf.due_date < CURDATE() THEN sf.balance_amount ELSE 0 END) FROM student_fees sf WHERE sf.student_id = s.student_id AND sf.school_id = s.school_id), 0) AS overdue_amount,
            (SELECT COUNT(*) FROM student_fees sf WHERE sf.student_id = s.student_id AND sf.school_id = s.school_id) AS invoice_count
     FROM students s
     INNER JOIN classes c ON c.class_id = s.class_id
     INNER JOIN sections sec ON sec.section_id = s.section_id
     INNER JOIN academic_years ay ON ay.academic_year_id = s.academic_year_id
     WHERE ${where}
     ORDER BY c.numeric_order ASC, sec.name ASC, s.roll_number ASC, s.student_id ASC`,
    params
  );

  const enriched = rows
    .map((r) => {
      const totalAssigned = Math.max(Number(r.assigned_net || 0), Number(r.invoiced_net || 0));
      const totalPaid = Number(r.total_paid || 0);
      const pendingBalance = Math.max(0, Number((totalAssigned - totalPaid).toFixed(2)));
      const overdueAmount = Number(r.overdue_amount || 0);

      let paymentStatus = 'UNASSIGNED';
      if (totalAssigned > 0) {
        if (pendingBalance <= 0) paymentStatus = 'PAID';
        else if (overdueAmount > 0) paymentStatus = 'OVERDUE';
        else if (totalPaid > 0) paymentStatus = 'PARTIAL';
        else paymentStatus = 'PENDING';
      }

      return {
        student_id: r.student_id,
        admission_number: r.admission_number,
        roll_number: r.roll_number,
        full_name: r.full_name,
        class_id: r.class_id,
        class_name: r.class_name,
        section_id: r.section_id,
        section_name: r.section_name,
        academic_year_id: r.academic_year_id,
        academic_year_name: r.academic_year_name,
        parent_name: r.parent_name || 'Not Linked',
        parent_phone: r.parent_phone || r.emergency_contact || '—',
        total_assigned: totalAssigned,
        assigned_gross: Number(r.assigned_gross || 0),
        concession_amount: Number(r.assigned_concession || 0),
        total_paid: totalPaid,
        pending_balance: pendingBalance,
        overdue_amount: overdueAmount,
        invoice_count: r.invoice_count,
        payment_status: paymentStatus,
      };
    })
    .filter((r) => (!statusFilter ? true : r.payment_status === statusFilter));

  // Group by Class - Section for clean class-wise presentation
  const groupMap = new Map();
  for (const st of enriched) {
    const key = `${st.class_id}:${st.section_id}`;
    if (!groupMap.has(key)) {
      groupMap.set(key, {
        key,
        class_id: st.class_id,
        class_name: st.class_name,
        section_id: st.section_id,
        section_name: st.section_name,
        label: `${st.class_name} - Section ${st.section_name}`,
        student_count: 0,
        total_assigned: 0,
        total_paid: 0,
        total_pending: 0,
        students: [],
      });
    }
    const g = groupMap.get(key);
    g.student_count++;
    g.total_assigned = Number((g.total_assigned + st.total_assigned).toFixed(2));
    g.total_paid = Number((g.total_paid + st.total_paid).toFixed(2));
    g.total_pending = Number((g.total_pending + st.pending_balance).toFixed(2));
    g.students.push(st);
  }

  res.json({
    success: true,
    data: enriched,
    groups: [...groupMap.values()],
  });
});

/**
 * Complete Student Financial Profile (all 10 required sections).
 */
const getStudentFinancialProfile = asyncHandler(async (req, res) => {
  const studentId = toIntId(req.params.studentId, 'student_id');
  const [[student]] = await db.execute(
    `SELECT s.student_id, s.admission_number, s.roll_number,
            CONCAT(s.first_name, ' ', s.last_name) AS full_name,
            s.class_id, c.name AS class_name,
            s.section_id, sec.name AS section_name,
            s.academic_year_id, ay.name AS academic_year_name,
            s.emergency_contact, s.status AS enrollment_status
     FROM students s
     INNER JOIN classes c ON c.class_id = s.class_id
     INNER JOIN sections sec ON sec.section_id = s.section_id
     INNER JOIN academic_years ay ON ay.academic_year_id = s.academic_year_id
     WHERE s.student_id = ? AND s.school_id = ?
     LIMIT 1`,
    [studentId, req.schoolId]
  );
  if (!student) throw notFound('Student not found in this school');

  const [guardians] = await db.execute(
    `SELECT g.parent_id, CONCAT(g.first_name, ' ', g.last_name) AS full_name, g.phone, g.email, ps.relationship, ps.is_primary_contact
     FROM parent_student ps
     INNER JOIN student_guardians g ON g.parent_id = ps.parent_id
     WHERE ps.student_id = ? AND ps.school_id = ? AND ps.status = 'ACTIVE'`,
    [studentId, req.schoolId]
  );

  const [assignments] = await db.execute(
    `SELECT sfa.*, fs.name AS structure_name, fs.frequency, fs.installment_count, fs.is_active AS structure_active,
            fc.name AS category_name, fc.code AS category_code, ay.name AS academic_year_name
     FROM student_fee_assignments sfa
     INNER JOIN fee_structures fs ON fs.fee_structure_id = sfa.fee_structure_id
     INNER JOIN fee_categories fc ON fc.fee_category_id = sfa.fee_category_id
     INNER JOIN academic_years ay ON ay.academic_year_id = sfa.academic_year_id
     WHERE sfa.student_id = ? AND sfa.school_id = ?
     ORDER BY ay.start_date DESC, fc.name ASC`,
    [studentId, req.schoolId]
  );

  const [invoices] = await db.execute(
    `SELECT sf.*, ay.name AS academic_year_name,
            CASE WHEN sf.balance_amount > 0 AND sf.due_date < CURDATE() THEN 'OVERDUE' ELSE sf.status END AS computed_status
     FROM student_fees sf
     INNER JOIN academic_years ay ON ay.academic_year_id = sf.academic_year_id
     WHERE sf.student_id = ? AND sf.school_id = ?
     ORDER BY sf.due_date DESC, sf.fee_id DESC`,
    [studentId, req.schoolId]
  );

  const [invoiceItems] = await db.execute(
    `SELECT ii.*, fc.name AS category_name
     FROM invoice_items ii
     LEFT JOIN fee_categories fc ON fc.fee_category_id = ii.fee_category_id
     INNER JOIN student_fees sf ON sf.fee_id = ii.fee_id
     WHERE sf.student_id = ? AND ii.school_id = ?`,
    [studentId, req.schoolId]
  );

  const [payments] = await db.execute(
    `SELECT fp.*, fr.receipt_id, fr.receipt_number, pt.transaction_ref, pt.bank_name, pt.upi_id, pt.cheque_number,
            sf.invoice_number, sf.title AS fee_title,
            CONCAT(cu.first_name, ' ', cu.last_name) AS collected_by_name
     FROM fee_payments fp
     INNER JOIN student_fees sf ON sf.fee_id = fp.fee_id
     LEFT JOIN fee_receipts fr ON fr.payment_id = fp.payment_id
     LEFT JOIN payment_transactions pt ON pt.payment_id = fp.payment_id
     LEFT JOIN users cu ON cu.user_id = fp.collected_by_user_id
     WHERE fp.student_id = ? AND fp.school_id = ?
     ORDER BY fp.paid_at DESC`,
    [studentId, req.schoolId]
  );

  const [concessions] = await db.execute(
    `SELECT fc.*, ay.name AS academic_year_name, CONCAT(u.first_name, ' ', u.last_name) AS approved_by_name
     FROM fee_concessions fc
     INNER JOIN academic_years ay ON ay.academic_year_id = fc.academic_year_id
     LEFT JOIN users u ON u.user_id = fc.approved_by_user_id
     WHERE fc.student_id = ? AND fc.school_id = ?
     ORDER BY fc.created_at DESC`,
    [studentId, req.schoolId]
  );

  const [adjustments] = await db.execute(
    `SELECT fa.*, CONCAT(u.first_name, ' ', u.last_name) AS approved_by_name
     FROM fee_adjustments fa
     LEFT JOIN users u ON u.user_id = fa.approved_by_user_id
     WHERE fa.student_id = ? AND fa.school_id = ?
     ORDER BY fa.created_at DESC`,
    [studentId, req.schoolId]
  );

  const activeAssigned = assignments.filter((a) => a.is_active).reduce((s, a) => s + Number(a.net_amount || 0), 0);
  const invoicedNet = invoices.reduce((s, i) => s + (Number(i.total_amount) - Number(i.concession_amount) + Number(i.late_fee_amount) + Number(i.adjustment_amount || 0)), 0);
  const totalAssigned = Math.max(activeAssigned, invoicedNet);
  const totalPaid = invoices.reduce((s, i) => s + Number(i.paid_amount || 0), 0);
  const pendingBalance = Math.max(0, Number((totalAssigned - totalPaid).toFixed(2)));
  const overdueAmount = invoices
    .filter((i) => Number(i.balance_amount) > 0 && new Date(i.due_date) < new Date())
    .reduce((s, i) => s + Number(i.balance_amount), 0);

  res.json({
    success: true,
    data: {
      student,
      guardians,
      summary: {
        total_assigned: Number(totalAssigned.toFixed(2)),
        total_invoiced: Number(invoicedNet.toFixed(2)),
        unbilled_assigned: Math.max(0, Number((activeAssigned - invoicedNet).toFixed(2))),
        total_paid: Number(totalPaid.toFixed(2)),
        pending_balance: pendingBalance,
        overdue_amount: Number(overdueAmount.toFixed(2)),
      },
      assignments,
      invoices: invoices.map((inv) => ({
        ...inv,
        items: invoiceItems.filter((it) => it.fee_id === inv.fee_id),
        installments: payments.filter((p) => p.fee_id === inv.fee_id).sort((a, b) => a.installment_number - b.installment_number),
        adjustments: adjustments.filter((adj) => adj.fee_id === inv.fee_id),
      })),
      payments,
      adjustments,
      concessions,
    },
  });
});

// ============================================================================
// ADMIN-ONLY: FEE CATEGORIES
// ============================================================================

const listCategories = asyncHandler(async (req, res) => {
  const [rows] = await db.execute('SELECT * FROM fee_categories WHERE school_id = ? ORDER BY name ASC', [req.schoolId]);
  res.json({ success: true, data: rows });
});

const createCategory = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name']);
  const name = String(req.body.name).trim();
  const code = req.body.code ? String(req.body.code).trim().toUpperCase() : name.slice(0, 10).toUpperCase().replace(/[^A-Z0-9]/g, '');

  const categoryId = await db.withTransaction(async (conn) => {
    const [resIns] = await conn.execute(
      'INSERT INTO fee_categories (school_id, name, code, description, is_active) VALUES (?, ?, ?, ?, 1)',
      [req.schoolId, name, code, req.body.description || null]
    );
    await logFinanceAudit(
      {
        schoolId: req.schoolId,
        user: req.user,
        actionType: 'FEE_CATEGORY_CREATED',
        recordId: resIns.insertId,
        newValue: { name, code, description: req.body.description || null },
        reason: req.body.reason || 'New fee category added by Admin',
        ipAddress: req.ip,
      },
      conn
    );
    return resIns.insertId;
  });

  res.status(201).json({ success: true, fee_category_id: categoryId });
});

const updateCategory = asyncHandler(async (req, res) => {
  const categoryId = toIntId(req.params.id, 'fee_category_id');
  const [[prev]] = await db.execute('SELECT * FROM fee_categories WHERE fee_category_id = ? AND school_id = ?', [categoryId, req.schoolId]);
  if (!prev) throw notFound('Fee category not found');

  const nextName = req.body.name ? String(req.body.name).trim() : prev.name;
  const nextActive = req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : prev.is_active;

  await db.withTransaction(async (conn) => {
    await conn.execute(
      'UPDATE fee_categories SET name = ?, description = ?, is_active = ? WHERE fee_category_id = ? AND school_id = ?',
      [nextName, req.body.description ?? prev.description, nextActive, categoryId, req.schoolId]
    );
    await logFinanceAudit(
      {
        schoolId: req.schoolId,
        user: req.user,
        actionType: 'FEE_CATEGORY_UPDATED',
        recordId: categoryId,
        previousValue: { name: prev.name, is_active: prev.is_active },
        newValue: { name: nextName, is_active: nextActive },
        reason: req.body.reason || 'Fee category updated by Admin',
        ipAddress: req.ip,
      },
      conn
    );
  });

  res.json({ success: true, fee_category_id: categoryId });
});

// ============================================================================
// ADMIN-ONLY: CLASS-WISE FEE STRUCTURES + AUTOMATIC STUDENT ALLOCATION
// ============================================================================

const listStructures = asyncHandler(async (req, res) => {
  const classId = optionalPositiveInt(req.query.class_id, 'class_id');
  const yearId = optionalPositiveInt(req.query.academic_year_id, 'academic_year_id');
  const params = [req.schoolId];
  let sql = `
    SELECT fs.*, fc.name AS category_name, fc.code AS category_code,
           c.name AS class_name, sec.name AS section_name, ay.name AS academic_year_name,
           (SELECT COUNT(*) FROM student_fee_assignments sfa WHERE sfa.fee_structure_id = fs.fee_structure_id AND sfa.is_active = 1) AS assigned_students
    FROM fee_structures fs
    INNER JOIN fee_categories fc ON fc.fee_category_id = fs.fee_category_id
    INNER JOIN academic_years ay ON ay.academic_year_id = fs.academic_year_id
    LEFT JOIN classes c ON c.class_id = fs.class_id
    LEFT JOIN sections sec ON sec.section_id = fs.section_id
    WHERE fs.school_id = ?
  `;
  if (classId) { sql += ' AND fs.class_id = ?'; params.push(classId); }
  if (yearId) { sql += ' AND fs.academic_year_id = ?'; params.push(yearId); }
  sql += ' ORDER BY c.numeric_order ASC, fs.fee_structure_id DESC';
  const [rows] = await db.execute(sql, params);
  res.json({ success: true, data: rows });
});

const createStructure = asyncHandler(async (req, res) => {
  requireFields(req.body, ['class_id', 'fee_category_id', 'name', 'amount']);
  const classId = positiveInt(req.body.class_id, 'class_id');
  const sectionId = optionalPositiveInt(req.body.section_id, 'section_id');
  const catId = positiveInt(req.body.fee_category_id, 'fee_category_id');
  const amount = nonNegativeNumber(req.body.amount, 'amount');
  const frequency = String(req.body.frequency || 'QUARTERLY').toUpperCase();
  if (!VALID_FREQUENCIES.includes(frequency)) throw badRequest(`Invalid frequency. Allowed: ${VALID_FREQUENCIES.join(', ')}`);

  const cls = await verifyClassBelongsToSchool(classId, req.schoolId);
  if (!cls) throw notFound('class_id not found in this school');
  if (sectionId) {
    const sec = await verifySectionBelongsToSchool(sectionId, req.schoolId);
    if (!sec || sec.class_id !== classId) throw badRequest('section_id does not belong to class_id');
  }
  const [[cat]] = await db.execute('SELECT * FROM fee_categories WHERE fee_category_id = ? AND school_id = ?', [catId, req.schoolId]);
  if (!cat) throw notFound('fee_category_id not found in this school');

  let yearId = optionalPositiveInt(req.body.academic_year_id, 'academic_year_id');
  if (!yearId) {
    const cy = await getCurrentAcademicYear(req.schoolId);
    yearId = cy.academic_year_id;
  }

  const dueDate = req.body.due_date ? validDateStr(req.body.due_date, 'due_date') : null;
  const installmentCount = Math.max(1, Number(req.body.installment_count || 1));
  const allowConcession = req.body.allow_concession === false || req.body.allow_concession === 0 ? 0 : 1;

  const result = await db.withTransaction(async (conn) => {
    const [resIns] = await conn.execute(
      `INSERT INTO fee_structures
         (school_id, academic_year_id, class_id, section_id, fee_category_id, name, amount, frequency, due_day, due_date, installment_count, allow_concession, description, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [req.schoolId, yearId, classId, sectionId, catId, String(req.body.name).trim(), amount, frequency, Number(req.body.due_day || 10), dueDate, installmentCount, allowConcession, req.body.description || null]
    );
    const structureId = resIns.insertId;
    const [[created]] = await conn.execute('SELECT * FROM fee_structures WHERE fee_structure_id = ?', [structureId]);

    // Automatically assign to all active students in this class (and section if specified)
    const assignedCount = await syncStructureAssignmentsTx(conn, created, req.user.user_id);

    await logFinanceAudit(
      {
        schoolId: req.schoolId,
        user: req.user,
        actionType: 'FEE_STRUCTURE_CREATED',
        affectedClassId: classId,
        recordId: structureId,
        newValue: {
          class_name: cls.name,
          category: cat.name,
          name: created.name,
          amount,
          frequency,
          due_date: dueDate,
          installment_count: installmentCount,
          auto_assigned_students: assignedCount,
        },
        reason: req.body.reason || `Admin created ${cls.name} ${cat.name} fee structure`,
        ipAddress: req.ip,
      },
      conn
    );

    return { fee_structure_id: structureId, auto_assigned_students: assignedCount };
  });

  res.status(201).json({ success: true, ...result });
});

/**
 * Admin updates a fee structure.
 * Automatically updates future student_fee_assignments WITHOUT overwriting historical invoices/payments!
 * Logs exact previous_value and new_value to finance_audit_logs for MD oversight.
 */
const updateStructure = asyncHandler(async (req, res) => {
  const structureId = toIntId(req.params.id, 'fee_structure_id');
  const [[prev]] = await db.execute(
    `SELECT fs.*, c.name AS class_name, fc.name AS category_name
     FROM fee_structures fs
     LEFT JOIN classes c ON c.class_id = fs.class_id
     INNER JOIN fee_categories fc ON fc.fee_category_id = fs.fee_category_id
     WHERE fs.fee_structure_id = ? AND fs.school_id = ?`,
    [structureId, req.schoolId]
  );
  if (!prev) throw notFound('Fee structure not found');

  const nextName = req.body.name ? String(req.body.name).trim() : prev.name;
  const nextAmount = req.body.amount !== undefined ? nonNegativeNumber(req.body.amount, 'amount') : Number(prev.amount);
  const nextFreq = req.body.frequency ? String(req.body.frequency).toUpperCase() : prev.frequency;
  if (!VALID_FREQUENCIES.includes(nextFreq)) throw badRequest('Invalid frequency');
  const nextDueDate = req.body.due_date !== undefined ? (req.body.due_date ? validDateStr(req.body.due_date, 'due_date') : null) : prev.due_date;
  const nextInstallments = req.body.installment_count !== undefined ? Math.max(1, Number(req.body.installment_count)) : prev.installment_count;
  const nextActive = req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : prev.is_active;
  const nextAllowConc = req.body.allow_concession !== undefined ? (req.body.allow_concession ? 1 : 0) : prev.allow_concession;

  const result = await db.withTransaction(async (conn) => {
    await conn.execute(
      `UPDATE fee_structures
       SET name = ?, amount = ?, frequency = ?, due_date = ?, installment_count = ?, allow_concession = ?, description = ?, is_active = ?
       WHERE fee_structure_id = ? AND school_id = ?`,
      [nextName, nextAmount, nextFreq, nextDueDate, nextInstallments, nextAllowConc, req.body.description ?? prev.description, nextActive, structureId, req.schoolId]
    );
    const [[updated]] = await conn.execute('SELECT * FROM fee_structures WHERE fee_structure_id = ?', [structureId]);

    let syncedStudents = 0;
    let adjustedInvoices = 0;
    if (nextActive) {
      syncedStudents = await syncStructureAssignmentsTx(conn, updated, req.user.user_id);
    } else {
      await conn.execute('UPDATE student_fee_assignments SET is_active = 0 WHERE fee_structure_id = ? AND school_id = ?', [structureId, req.schoolId]);
    }

    // Optional mid-cycle revision propagation to existing open/partial invoices via fee_adjustments
    const delta = Number((nextAmount - Number(prev.amount)).toFixed(2));
    if (req.body.apply_to_open_invoices && delta !== 0) {
      const [openInvs] = await conn.execute(
        `SELECT DISTINCT sf.fee_id, sf.student_id
         FROM student_fees sf
         LEFT JOIN invoice_items ii ON ii.fee_id = sf.fee_id
         LEFT JOIN student_fee_assignments sfa ON sfa.assignment_id = ii.assignment_id
         WHERE sf.school_id = ? AND sf.balance_amount > 0
           AND (sf.fee_structure_id = ? OR sfa.fee_structure_id = ?)`,
        [req.schoolId, structureId, structureId]
      );
      for (const inv of openInvs) {
        const adj = await applyInvoiceAdjustmentTx(conn, {
          schoolId: req.schoolId,
          feeId: inv.fee_id,
          deltaAmount: delta,
          feeStructureId: structureId,
          reason: req.body.reason || `Mid-cycle fee revision for ${prev.name}`,
          approvedByUserId: req.user.user_id,
        });
        adjustedInvoices++;
        await logFinanceAudit(
          {
            schoolId: req.schoolId,
            user: req.user,
            actionType: 'FEE_REVISION_ADJUSTMENT_APPLIED',
            affectedClassId: prev.class_id,
            affectedStudentId: inv.student_id,
            recordId: adj.adjustment_id,
            previousValue: { net_payable: adj.previous_net, paid_so_far: adj.paid_so_far },
            newValue: { delta_amount: adj.delta_amount, new_net: adj.new_net, recalculated_balance: adj.recalculated_balance, status: adj.status },
            reason: req.body.reason || `Mid-cycle fee revision (${delta > 0 ? '+' : ''}${delta})`,
            ipAddress: req.ip,
          },
          conn
        );
        if (adj.credit_created > 0) {
          await logFinanceAudit(
            {
              schoolId: req.schoolId,
              user: req.user,
              actionType: 'CREDIT_CARRY_FORWARD_CREATED',
              affectedClassId: prev.class_id,
              affectedStudentId: inv.student_id,
              recordId: adj.adjustment_id,
              newValue: { credit_created: adj.credit_created, total_credit_balance: adj.credit_balance },
              reason: `Excess paid converted to carry-forward credit after fee decrease`,
              ipAddress: req.ip,
            },
            conn
          );
        }
      }
    }

    const actionType = Number(prev.amount) !== nextAmount
      ? 'FEE_AMOUNT_CHANGED'
      : prev.is_active !== nextActive
        ? 'FEE_STRUCTURE_TOGGLED'
        : 'FEE_STRUCTURE_UPDATED';

    await logFinanceAudit(
      {
        schoolId: req.schoolId,
        user: req.user,
        actionType,
        affectedClassId: prev.class_id,
        recordId: structureId,
        previousValue: {
          class_name: prev.class_name,
          category: prev.category_name,
          name: prev.name,
          amount: Number(prev.amount),
          frequency: prev.frequency,
          due_date: prev.due_date,
          installment_count: prev.installment_count,
          is_active: prev.is_active,
        },
        newValue: {
          class_name: prev.class_name,
          category: prev.category_name,
          name: nextName,
          amount: nextAmount,
          frequency: nextFreq,
          due_date: nextDueDate,
          installment_count: nextInstallments,
          is_active: nextActive,
          synced_students: syncedStudents,
          adjusted_open_invoices: adjustedInvoices,
        },
        reason: req.body.reason || 'Admin modified fee structure configuration',
        ipAddress: req.ip,
      },
      conn
    );

    return { fee_structure_id: structureId, synced_students: syncedStudents, adjusted_open_invoices: adjustedInvoices };
  });

  res.json({ success: true, ...result });
});

// ============================================================================
// INVOICES (Generated from Admin-assigned fee structures — preserves history)
// ============================================================================

const listInvoices = asyncHandler(async (req, res) => {
  const studentId = optionalPositiveInt(req.query.student_id, 'student_id');
  const classId = optionalPositiveInt(req.query.class_id, 'class_id');
  const sectionId = optionalPositiveInt(req.query.section_id, 'section_id');
  const status = req.query.status ? String(req.query.status).toUpperCase() : null;

  const params = [req.schoolId];
  let sql = `
    SELECT sf.*, s.admission_number, CONCAT(s.first_name, ' ', s.last_name) AS student_name,
           s.class_id, c.name AS class_name, s.section_id, sec.name AS section_name, ay.name AS academic_year_name,
           CASE WHEN sf.balance_amount > 0 AND sf.due_date < CURDATE() THEN 'OVERDUE' ELSE sf.status END AS computed_status
    FROM student_fees sf
    INNER JOIN students s ON s.student_id = sf.student_id
    INNER JOIN classes c ON c.class_id = s.class_id
    INNER JOIN sections sec ON sec.section_id = s.section_id
    INNER JOIN academic_years ay ON ay.academic_year_id = sf.academic_year_id
    WHERE sf.school_id = ?
  `;
  if (studentId) { sql += ' AND sf.student_id = ?'; params.push(studentId); }
  if (classId) { sql += ' AND s.class_id = ?'; params.push(classId); }
  if (sectionId) { sql += ' AND s.section_id = ?'; params.push(sectionId); }
  if (status === 'OVERDUE') {
    sql += ' AND sf.balance_amount > 0 AND sf.due_date < CURDATE()';
  } else if (status) {
    sql += ' AND sf.status = ?';
    params.push(status);
  }
  sql += ' ORDER BY sf.due_date DESC, sf.fee_id DESC';
  const [rows] = await db.execute(sql, params);

  // Attach installment history & fee revision adjustments per invoice
  const [allPayments] = await db.execute(
    `SELECT fp.payment_id, fp.fee_id, fp.installment_number, fp.amount_paid, fp.balance_before, fp.balance_after,
            fp.payment_mode, fp.paid_at, fp.notes, fr.receipt_id, fr.receipt_number, pt.transaction_ref
     FROM fee_payments fp
     LEFT JOIN fee_receipts fr ON fr.payment_id = fp.payment_id
     LEFT JOIN payment_transactions pt ON pt.payment_id = fp.payment_id
     WHERE fp.school_id = ? AND fp.status = 'SUCCESS'
     ORDER BY fp.installment_number ASC, fp.payment_id ASC`,
    [req.schoolId]
  );
  const [allAdjustments] = await db.execute(
    `SELECT fa.*, CONCAT(u.first_name, ' ', u.last_name) AS approved_by_name
     FROM fee_adjustments fa
     LEFT JOIN users u ON u.user_id = fa.approved_by_user_id
     WHERE fa.school_id = ?
     ORDER BY fa.created_at ASC`,
    [req.schoolId]
  );

  const enriched = rows.map((r) => ({
    ...r,
    net_payable: Number((Number(r.total_amount) - Number(r.concession_amount) + Number(r.late_fee_amount) + Number(r.adjustment_amount || 0)).toFixed(2)),
    installments: allPayments.filter((p) => p.fee_id === r.fee_id),
    adjustments: allAdjustments.filter((a) => a.fee_id === r.fee_id),
  }));

  res.json({ success: true, data: enriched });
});

/**
 * Generates an official invoice strictly from the student's Admin-assigned fee structures.
 * Accountant CANNOT override fixed fee amounts.
 */
const generateInvoiceFromAssignments = asyncHandler(async (req, res) => {
  requireFields(req.body, ['student_id']);
  const studentId = positiveInt(req.body.student_id, 'student_id');

  const [[st]] = await db.execute(
    'SELECT student_id, class_id, section_id, academic_year_id, CONCAT(first_name, " ", last_name) AS full_name FROM students WHERE student_id = ? AND school_id = ?',
    [studentId, req.schoolId]
  );
  if (!st) throw notFound('Student not found');

  const [assignments] = await db.execute(
    `SELECT sfa.*, fs.name AS structure_name, fc.name AS category_name
     FROM student_fee_assignments sfa
     INNER JOIN fee_structures fs ON fs.fee_structure_id = sfa.fee_structure_id
     INNER JOIN fee_categories fc ON fc.fee_category_id = sfa.fee_category_id
     WHERE sfa.student_id = ? AND sfa.school_id = ? AND sfa.is_active = 1`,
    [studentId, req.schoolId]
  );
  if (assignments.length === 0) {
    throw badRequest('No active Admin-assigned fee structure exists for this student. Ask Admin to configure class fees first.');
  }

  const totalGross = assignments.reduce((s, a) => s + Number(a.assigned_amount), 0);
  const totalConc = assignments.reduce((s, a) => s + Number(a.concession_amount), 0);
  const netBalance = Math.max(0, Number((totalGross - totalConc).toFixed(2)));
  const dueDate = req.body.due_date
    ? validDateStr(req.body.due_date, 'due_date')
    : assignments.find((a) => a.due_date)?.due_date || new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);
  const title = req.body.title ? String(req.body.title).trim() : `Fee Invoice - ${st.full_name}`;
  const invoiceNumber = `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;

  const created = await db.withTransaction(async (conn) => {
    const [invRes] = await conn.execute(
      `INSERT INTO student_fees
         (school_id, student_id, academic_year_id, fee_structure_id, invoice_number, title, total_amount, concession_amount, late_fee_amount, paid_amount, balance_amount, status, due_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)`,
      [req.schoolId, studentId, st.academic_year_id, assignments[0].fee_structure_id, invoiceNumber, title, totalGross, totalConc, netBalance, netBalance === 0 ? 'PAID' : 'PENDING', dueDate]
    );
    const feeId = invRes.insertId;

    for (const a of assignments) {
      await conn.execute(
        `INSERT INTO invoice_items (school_id, fee_id, assignment_id, fee_category_id, description, amount)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [req.schoolId, feeId, a.assignment_id, a.fee_category_id, `${a.category_name} - ${a.structure_name}`, a.assigned_amount]
      );
    }

    await logFinanceAudit(
      {
        schoolId: req.schoolId,
        user: req.user,
        actionType: 'INVOICE_GENERATED',
        affectedClassId: st.class_id,
        affectedStudentId: studentId,
        recordId: feeId,
        newValue: { invoice_number: invoiceNumber, title, total_amount: totalGross, concession_amount: totalConc, balance_amount: netBalance, items_count: assignments.length },
        reason: req.body.reason || 'Invoice generated from Admin-assigned fee structure',
        ipAddress: req.ip,
      },
      conn
    );

    return { fee_id: feeId, invoice_number: invoiceNumber, total_amount: totalGross, concession_amount: totalConc, balance_amount: netBalance };
  });

  res.status(201).json({ success: true, ...created });
});

/**
 * Direct custom invoice creation (Admin-only to prevent Accountant overriding fixed fee amounts).
 */
const createInvoice = asyncHandler(async (req, res) => {
  requireFields(req.body, ['student_id', 'title', 'total_amount', 'due_date']);
  const studentId = positiveInt(req.body.student_id, 'student_id');
  const totalAmount = nonNegativeNumber(req.body.total_amount, 'total_amount');
  const concessionAmount = nonNegativeNumber(req.body.concession_amount || 0, 'concession_amount');
  const lateFeeAmount = nonNegativeNumber(req.body.late_fee_amount || 0, 'late_fee_amount');
  const dueDate = validDateStr(req.body.due_date, 'due_date');

  const [[st]] = await db.execute('SELECT student_id, class_id, academic_year_id FROM students WHERE student_id = ? AND school_id = ?', [studentId, req.schoolId]);
  if (!st) throw notFound('student_id not found in this school');

  const balance = Math.max(0, totalAmount - concessionAmount + lateFeeAmount);
  const invoiceNumber = req.body.invoice_number || `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;

  const feeId = await db.withTransaction(async (conn) => {
    const [resIns] = await conn.execute(
      `INSERT INTO student_fees (school_id, student_id, academic_year_id, fee_structure_id, invoice_number, title, total_amount, concession_amount, late_fee_amount, paid_amount, balance_amount, status, due_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      [req.schoolId, studentId, st.academic_year_id, optionalPositiveInt(req.body.fee_structure_id, 'fee_structure_id'), invoiceNumber, String(req.body.title).trim(), totalAmount, concessionAmount, lateFeeAmount, balance, balance === 0 ? 'PAID' : 'PENDING', dueDate]
    );
    await logFinanceAudit(
      {
        schoolId: req.schoolId,
        user: req.user,
        actionType: 'INVOICE_GENERATED',
        affectedClassId: st.class_id,
        affectedStudentId: studentId,
        recordId: resIns.insertId,
        newValue: { invoice_number: invoiceNumber, title: req.body.title, total_amount: totalAmount, balance_amount: balance },
        reason: req.body.reason || 'Custom invoice created by Admin',
        ipAddress: req.ip,
      },
      conn
    );
    return resIns.insertId;
  });

  res.status(201).json({ success: true, fee_id: feeId, invoice_number: invoiceNumber });
});

// ============================================================================
// PAYMENTS & RECEIPTS (Accountant + Admin, Transactional, Overpayment Blocked)
// ============================================================================

const collectPayment = asyncHandler(async (req, res) => {
  requireFields(req.body, ['fee_id', 'amount_paid']);
  const feeId = positiveInt(req.body.fee_id, 'fee_id');
  const amountPaid = nonNegativeNumber(req.body.amount_paid, 'amount_paid');
  if (amountPaid <= 0) throw badRequest('amount_paid must be greater than zero');

  const paymentMode = String(req.body.payment_mode || 'UPI').toUpperCase();
  if (!VALID_PAYMENT_MODES.includes(paymentMode)) {
    throw badRequest(`Invalid payment_mode. Allowed: ${VALID_PAYMENT_MODES.join(', ')}`);
  }

  const [[fee]] = await db.execute(
    `SELECT sf.*, s.class_id FROM student_fees sf
     INNER JOIN students s ON s.student_id = sf.student_id
     WHERE sf.fee_id = ? AND sf.school_id = ?`,
    [feeId, req.schoolId]
  );
  if (!fee) throw notFound('Fee invoice not found');

  const result = await db.withTransaction(async (conn) => {
    const payResult = await recordPaymentTx(conn, {
      schoolId: req.schoolId,
      feeId,
      studentId: fee.student_id,
      amountPaid,
      paymentMode,
      transactionRef: req.body.transaction_ref || null,
      bankName: req.body.bank_name || null,
      upiId: req.body.upi_id || null,
      chequeNumber: req.body.cheque_number || null,
      notes: req.body.notes || null,
      collectedByUserId: req.user.user_id,
    });

    await logFinanceAudit(
      {
        schoolId: req.schoolId,
        user: req.user,
        actionType: payResult.is_final_payment ? 'FINAL_PAYMENT_RECORDED' : 'PARTIAL_PAYMENT_RECORDED',
        affectedClassId: fee.class_id,
        affectedStudentId: fee.student_id,
        recordId: payResult.payment_id,
        previousValue: {
          paid_amount: Number(fee.paid_amount),
          balance_before: payResult.balance_before,
          status: fee.status,
        },
        newValue: {
          installment_number: payResult.installment_number,
          amount_paid: amountPaid,
          balance_before: payResult.balance_before,
          balance_after: payResult.balance_after,
          payment_mode: paymentMode,
          receipt_number: payResult.receipt_number,
          transaction_ref: payResult.transaction_ref,
          paid_amount: payResult.paid_amount,
          status: payResult.status,
        },
        reason: req.body.notes || `${payResult.is_final_payment ? 'Final' : 'Partial'} payment #${payResult.installment_number} recorded via ${paymentMode}`,
        ipAddress: req.ip,
      },
      conn
    );
    return payResult;
  });

  res.status(201).json({ success: true, data: result });
});

/**
 * Admin-only mid-cycle fee revision adjustment on an individual invoice (increase or decrease).
 * Preserves all historical partial payments & receipts intact and logs immutable audit trail.
 */
const adjustInvoiceFee = asyncHandler(async (req, res) => {
  const feeId = toIntId(req.params.feeId, 'fee_id');
  requireFields(req.body, ['delta_amount', 'reason']);
  const delta = Number(req.body.delta_amount);
  if (Number.isNaN(delta) || delta === 0) {
    throw badRequest('delta_amount must be a non-zero number (positive for increase, negative for decrease)');
  }

  const [[inv]] = await db.execute(
    `SELECT sf.fee_id, sf.student_id, s.class_id FROM student_fees sf
     INNER JOIN students s ON s.student_id = sf.student_id
     WHERE sf.fee_id = ? AND sf.school_id = ?`,
    [feeId, req.schoolId]
  );
  if (!inv) throw notFound('Invoice not found');

  const adj = await db.withTransaction(async (conn) => {
    const resAdj = await applyInvoiceAdjustmentTx(conn, {
      schoolId: req.schoolId,
      feeId,
      deltaAmount: delta,
      reason: String(req.body.reason).trim(),
      approvedByUserId: req.user.user_id,
    });
    await logFinanceAudit(
      {
        schoolId: req.schoolId,
        user: req.user,
        actionType: 'FEE_REVISION_ADJUSTMENT_APPLIED',
        affectedClassId: inv.class_id,
        affectedStudentId: inv.student_id,
        recordId: resAdj.adjustment_id,
        previousValue: { net_payable: resAdj.previous_net, paid_so_far: resAdj.paid_so_far },
        newValue: {
          delta_amount: resAdj.delta_amount,
          new_net: resAdj.new_net,
          recalculated_balance: resAdj.recalculated_balance,
          credit_created: resAdj.credit_created,
          status: resAdj.status,
        },
        reason: String(req.body.reason).trim(),
        ipAddress: req.ip,
      },
      conn
    );
    if (resAdj.credit_created > 0) {
      await logFinanceAudit(
        {
          schoolId: req.schoolId,
          user: req.user,
          actionType: 'CREDIT_CARRY_FORWARD_CREATED',
          affectedClassId: inv.class_id,
          affectedStudentId: inv.student_id,
          recordId: resAdj.adjustment_id,
          newValue: { credit_created: resAdj.credit_created, total_credit_balance: resAdj.credit_balance },
          reason: `Credit created after fee reduction: ${String(req.body.reason).trim()}`,
          ipAddress: req.ip,
        },
        conn
      );
    }
    return resAdj;
  });

  res.status(201).json({ success: true, data: adj });
});

const listPayments = asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    `SELECT fp.*, fr.receipt_id, fr.receipt_number, pt.transaction_ref,
            sf.invoice_number, sf.title AS fee_title,
            s.admission_number, CONCAT(s.first_name, ' ', s.last_name) AS student_name,
            c.name AS class_name, sec.name AS section_name,
            CONCAT(cu.first_name, ' ', cu.last_name) AS collected_by_name
     FROM fee_payments fp
     INNER JOIN student_fees sf ON sf.fee_id = fp.fee_id
     INNER JOIN students s ON s.student_id = fp.student_id
     INNER JOIN classes c ON c.class_id = s.class_id
     INNER JOIN sections sec ON sec.section_id = s.section_id
     LEFT JOIN fee_receipts fr ON fr.payment_id = fp.payment_id
     LEFT JOIN payment_transactions pt ON pt.payment_id = fp.payment_id
     LEFT JOIN users cu ON cu.user_id = fp.collected_by_user_id
     WHERE fp.school_id = ?
     ORDER BY fp.paid_at DESC`,
    [req.schoolId]
  );
  res.json({ success: true, data: rows });
});

const downloadReceiptPdf = asyncHandler(async (req, res) => {
  const receiptId = toIntId(req.params.receiptId, 'receipt_id');
  const [[row]] = await db.execute(
    `SELECT fr.*, fp.installment_number, fp.balance_before, fp.balance_after, fp.payment_mode, fp.status AS payment_status, pt.transaction_ref,
            sf.invoice_number, sf.title AS fee_title, sf.total_amount, sf.concession_amount, sf.adjustment_amount, sf.paid_amount, sf.balance_amount,
            s.admission_number, CONCAT(s.first_name, ' ', s.last_name) AS student_name,
            c.name AS class_name, sec.name AS section_name, sch.school_name
     FROM fee_receipts fr
     INNER JOIN fee_payments fp ON fp.payment_id = fr.payment_id
     LEFT JOIN payment_transactions pt ON pt.payment_id = fr.payment_id
     INNER JOIN student_fees sf ON sf.fee_id = fr.fee_id
     INNER JOIN students s ON s.student_id = fr.student_id
     INNER JOIN classes c ON c.class_id = s.class_id
     INNER JOIN sections sec ON sec.section_id = s.section_id
     INNER JOIN schools sch ON sch.school_id = fr.school_id
     WHERE fr.receipt_id = ? AND fr.school_id = ?
     LIMIT 1`,
    [receiptId, req.schoolId]
  );
  if (!row) throw notFound('Fee receipt not found');

  const pdfBuffer = await generateFeeReceiptPdf(row);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Receipt_${row.receipt_number}.pdf"`);
  res.send(pdfBuffer);
});

// ============================================================================
// ADMIN-ONLY: CONCESSIONS
// ============================================================================

const listConcessions = asyncHandler(async (req, res) => {
  const [rows] = await db.execute(
    `SELECT fc.*, s.admission_number, CONCAT(s.first_name, ' ', s.last_name) AS student_name,
            c.name AS class_name, sec.name AS section_name, ay.name AS academic_year_name,
            CONCAT(u.first_name, ' ', u.last_name) AS approved_by_name
     FROM fee_concessions fc
     INNER JOIN students s ON s.student_id = fc.student_id
     INNER JOIN classes c ON c.class_id = s.class_id
     INNER JOIN sections sec ON sec.section_id = s.section_id
     INNER JOIN academic_years ay ON ay.academic_year_id = fc.academic_year_id
     LEFT JOIN users u ON u.user_id = fc.approved_by_user_id
     WHERE fc.school_id = ?
     ORDER BY fc.created_at DESC`,
    [req.schoolId]
  );
  res.json({ success: true, data: rows });
});

const createConcession = asyncHandler(async (req, res) => {
  requireFields(req.body, ['student_id', 'discount_value']);
  const studentId = positiveInt(req.body.student_id, 'student_id');
  const discountValue = nonNegativeNumber(req.body.discount_value, 'discount_value');
  const discountType = req.body.discount_type === 'PERCENTAGE' ? 'PERCENTAGE' : 'FIXED';
  const [[st]] = await db.execute('SELECT student_id, class_id, academic_year_id FROM students WHERE student_id = ? AND school_id = ?', [studentId, req.schoolId]);
  if (!st) throw notFound('Student not found');

  const concessionId = await db.withTransaction(async (conn) => {
    const [resIns] = await conn.execute(
      `INSERT INTO fee_concessions (school_id, student_id, academic_year_id, concession_type, discount_type, discount_value, reason, approved_by_user_id, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [req.schoolId, studentId, st.academic_year_id, req.body.concession_type || 'SCHOLARSHIP', discountType, discountValue, req.body.reason || null, req.user.user_id]
    );
    await logFinanceAudit(
      {
        schoolId: req.schoolId,
        user: req.user,
        actionType: 'CONCESSION_APPROVED',
        affectedClassId: st.class_id,
        affectedStudentId: studentId,
        recordId: resIns.insertId,
        newValue: { concession_type: req.body.concession_type || 'SCHOLARSHIP', discount_type: discountType, discount_value: discountValue },
        reason: req.body.reason || 'Admin approved student fee concession',
        ipAddress: req.ip,
      },
      conn
    );
    return resIns.insertId;
  });

  res.status(201).json({ success: true, concession_id: concessionId });
});

// ============================================================================
// MD & ADMIN READ-ONLY IMMUTABLE FINANCE AUDIT LOGS
// ============================================================================

const listFinanceAuditLogs = asyncHandler(async (req, res) => {
  const userId = optionalPositiveInt(req.query.user_id, 'user_id');
  const classId = optionalPositiveInt(req.query.class_id, 'class_id');
  const userRole = req.query.user_role ? String(req.query.user_role).toUpperCase() : null;
  const actionType = req.query.action_type ? String(req.query.action_type).toUpperCase() : null;
  const moduleName = req.query.module_name ? String(req.query.module_name).trim() : null;
  const fromDate = req.query.from_date ? validDateStr(req.query.from_date, 'from_date') : null;
  const toDate = req.query.to_date ? validDateStr(req.query.to_date, 'to_date') : null;

  const params = [req.schoolId];
  let sql = `
    SELECT fal.*,
           c.name AS affected_class_name,
           CONCAT(s.first_name, ' ', s.last_name) AS affected_student_name,
           s.admission_number AS affected_student_admission
    FROM finance_audit_logs fal
    LEFT JOIN classes c ON c.class_id = fal.affected_class_id
    LEFT JOIN students s ON s.student_id = fal.affected_student_id
    WHERE fal.school_id = ?
  `;
  if (userId) { sql += ' AND fal.user_id = ?'; params.push(userId); }
  if (classId) { sql += ' AND fal.affected_class_id = ?'; params.push(classId); }
  if (userRole) { sql += ' AND fal.user_role = ?'; params.push(userRole); }
  if (actionType) { sql += ' AND fal.action_type = ?'; params.push(actionType); }
  if (moduleName) { sql += ' AND fal.module_name = ?'; params.push(moduleName); }
  if (fromDate) { sql += ' AND DATE(fal.created_at) >= ?'; params.push(fromDate); }
  if (toDate) { sql += ' AND DATE(fal.created_at) <= ?'; params.push(toDate); }
  sql += ' ORDER BY fal.created_at DESC, fal.audit_id DESC LIMIT 200';

  const [rows] = await db.execute(sql, params);
  const [actors] = await db.execute(
    `SELECT DISTINCT user_id, user_name, user_role
     FROM finance_audit_logs WHERE school_id = ? AND user_id IS NOT NULL ORDER BY user_name ASC`,
    [req.schoolId]
  );

  res.json({ success: true, data: rows, actors });
});

const blockAuditMutation = asyncHandler(async () => {
  throw forbidden('Finance audit logs are strictly immutable and cannot be modified or deleted by any user.');
});

module.exports = {
  getSummary,
  listClassWiseStudents,
  getStudentFinancialProfile,
  listCategories,
  createCategory,
  updateCategory,
  listStructures,
  createStructure,
  updateStructure,
  listInvoices,
  generateInvoiceFromAssignments,
  createInvoice,
  adjustInvoiceFee,
  collectPayment,
  listPayments,
  downloadReceiptPdf,
  listConcessions,
  createConcession,
  listFinanceAuditLogs,
  blockAuditMutation,
};
