const db = require('../config/database');
const { badRequest } = require('../utils/httpError');

async function getFinanceSummary(schoolId) {
  const [rows] = await db.execute(
    `SELECT
       COALESCE(SUM(total_amount + adjustment_amount), 0) AS total_billed,
       COALESCE(SUM(concession_amount), 0) AS total_concession,
       COALESCE(SUM(late_fee_amount), 0) AS total_late_fee,
       COALESCE(SUM(paid_amount), 0) AS total_collected,
       COALESCE(SUM(balance_amount), 0) AS total_pending,
       COUNT(fee_id) AS total_invoices,
       SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END) AS paid_invoices,
       SUM(CASE WHEN balance_amount > 0 THEN 1 ELSE 0 END) AS open_invoices
     FROM student_fees
     WHERE school_id = ?`,
    [schoolId]
  );
  return rows[0];
}

function computeInvoiceStatus(balance, paid, dueDate) {
  if (balance <= 0) return 'PAID';
  const isPastDue = dueDate && new Date(dueDate) < new Date(new Date().toISOString().slice(0, 10));
  if (isPastDue) return 'OVERDUE';
  if (paid > 0) return 'PARTIAL';
  return 'PENDING';
}

/**
 * Records a full or partial payment atomically inside a MySQL transaction.
 * Recalculates paid_so_far from SUCCESS rows in fee_payments (never client input),
 * tracks sequential installment_number, balance_before, and balance_after.
 */
async function recordPaymentTx(
  conn,
  { schoolId, feeId, studentId, amountPaid, paymentMode, transactionRef, bankName, upiId, chequeNumber, notes, collectedByUserId }
) {
  const [feeRows] = await conn.execute(
    'SELECT * FROM student_fees WHERE fee_id = ? AND school_id = ? FOR UPDATE',
    [feeId, schoolId]
  );
  const fee = feeRows[0];
  if (!fee) throw badRequest('Fee invoice not found for this school');

  // Recompute paid_so_far & installment count strictly from permanent fee_payments rows
  const [[payAgg]] = await conn.execute(
    `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount_paid), 0) AS paid_sum
     FROM fee_payments
     WHERE fee_id = ? AND school_id = ? AND status = 'SUCCESS'`,
    [feeId, schoolId]
  );
  // Respect legacy migrated paid_amount if no payment rows existed previously
  const paidSoFar = Math.max(Number(payAgg.paid_sum || 0), Number(fee.paid_amount || 0));
  const netPayable = Number(
    (
      Number(fee.total_amount || 0) -
      Number(fee.concession_amount || 0) +
      Number(fee.late_fee_amount || 0) +
      Number(fee.adjustment_amount || 0)
    ).toFixed(2)
  );
  const balanceBefore = Math.max(0, Number((netPayable - paidSoFar).toFixed(2)));

  if (balanceBefore <= 0) {
    throw badRequest('This invoice is already fully paid');
  }
  const amt = Number(Number(amountPaid).toFixed(2));
  if (amt > balanceBefore + 0.001) {
    throw badRequest(`Payment of ${amt} exceeds outstanding balance of ${balanceBefore}`);
  }

  const installmentNumber = Number(payAgg.cnt || 0) + 1;
  const newPaid = Number((paidSoFar + amt).toFixed(2));
  const balanceAfter = Math.max(0, Number((netPayable - newPaid).toFixed(2)));
  const newStatus = computeInvoiceStatus(balanceAfter, newPaid, fee.due_date);

  const [payRes] = await conn.execute(
    `INSERT INTO fee_payments
       (school_id, fee_id, student_id, installment_number, amount_paid, balance_before, balance_after, payment_mode, status, collected_by_user_id, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'SUCCESS', ?, ?)`,
    [schoolId, feeId, studentId, installmentNumber, amt, balanceBefore, balanceAfter, paymentMode || 'UPI', collectedByUserId || null, notes || null]
  );
  const paymentId = payRes.insertId;

  const txnRef = transactionRef || `TXN-${Date.now()}-${paymentId}`;
  const [txnRes] = await conn.execute(
    `INSERT INTO payment_transactions
       (school_id, payment_id, fee_id, student_id, transaction_ref, payment_mode, amount, bank_name, upi_id, cheque_number, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SUCCESS')`,
    [schoolId, paymentId, feeId, studentId, txnRef, paymentMode || 'UPI', amt, bankName || null, upiId || null, chequeNumber || null]
  );

  const receiptNo = `RCPT-${new Date().getFullYear()}-${String(paymentId).padStart(5, '0')}`;
  const [rcptRes] = await conn.execute(
    `INSERT INTO fee_receipts (school_id, payment_id, fee_id, student_id, receipt_number, amount_paid, issued_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [schoolId, paymentId, feeId, studentId, receiptNo, amt, collectedByUserId || null]
  );

  await conn.execute(
    'UPDATE student_fees SET paid_amount = ?, balance_amount = ?, status = ? WHERE fee_id = ? AND school_id = ?',
    [newPaid, balanceAfter, newStatus, feeId, schoolId]
  );

  return {
    payment_id: paymentId,
    installment_number: installmentNumber,
    transaction_id: txnRes.insertId,
    receipt_id: rcptRes.insertId,
    receipt_number: receiptNo,
    transaction_ref: txnRef,
    fee_id: feeId,
    amount_paid: amt,
    balance_before: balanceBefore,
    balance_after: balanceAfter,
    paid_amount: newPaid,
    balance_amount: balanceAfter,
    net_payable: netPayable,
    status: newStatus,
    is_final_payment: balanceAfter === 0,
  };
}

/**
 * Applies a mid-cycle fee revision adjustment (+delta or -delta) to an existing invoice
 * without ever modifying historical fee_payments, fee_receipts, or original total_amount.
 * If a fee reduction drops new_net below already-paid amount, records excess as credit_balance.
 */
async function applyInvoiceAdjustmentTx(
  conn,
  { schoolId, feeId, deltaAmount, reason, feeStructureId = null, approvedByUserId = null }
) {
  const [feeRows] = await conn.execute(
    'SELECT * FROM student_fees WHERE fee_id = ? AND school_id = ? FOR UPDATE',
    [feeId, schoolId]
  );
  const fee = feeRows[0];
  if (!fee) throw badRequest('Invoice not found for this school');

  const delta = Number(Number(deltaAmount).toFixed(2));
  if (delta === 0) throw badRequest('Adjustment delta cannot be zero');

  const prevNet = Number(
    (
      Number(fee.total_amount || 0) -
      Number(fee.concession_amount || 0) +
      Number(fee.late_fee_amount || 0) +
      Number(fee.adjustment_amount || 0)
    ).toFixed(2)
  );
  const newAdjustmentTotal = Number((Number(fee.adjustment_amount || 0) + delta).toFixed(2));
  const newNet = Math.max(0, Number((prevNet + delta).toFixed(2)));

  const [[payAgg]] = await conn.execute(
    `SELECT COALESCE(SUM(amount_paid), 0) AS paid_sum
     FROM fee_payments WHERE fee_id = ? AND school_id = ? AND status = 'SUCCESS'`,
    [feeId, schoolId]
  );
  const paidSoFar = Math.max(Number(payAgg.paid_sum || 0), Number(fee.paid_amount || 0));

  let newBalance = Number((newNet - paidSoFar).toFixed(2));
  let creditCreated = 0;
  let newCreditBalance = Number(fee.credit_balance || 0);

  if (newBalance < 0) {
    creditCreated = Math.abs(newBalance);
    newCreditBalance = Number((newCreditBalance + creditCreated).toFixed(2));
    newBalance = 0;
  }

  const newStatus = computeInvoiceStatus(newBalance, paidSoFar, fee.due_date);
  const adjustmentType = delta > 0 ? 'FEE_INCREASE' : 'FEE_DECREASE';

  const [adjRes] = await conn.execute(
    `INSERT INTO fee_adjustments
       (school_id, fee_id, student_id, fee_structure_id, adjustment_type, delta_amount, previous_net, new_net, reason, approved_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [schoolId, feeId, fee.student_id, feeStructureId || fee.fee_structure_id || null, adjustmentType, delta, prevNet, newNet, String(reason || 'Mid-cycle fee revision').slice(0, 255), approvedByUserId]
  );

  if (creditCreated > 0) {
    await conn.execute(
      `INSERT INTO fee_adjustments
         (school_id, fee_id, student_id, fee_structure_id, adjustment_type, delta_amount, previous_net, new_net, reason, approved_by_user_id)
       VALUES (?, ?, ?, ?, 'CREDIT_CARRY_FORWARD', ?, ?, ?, ?, ?)`,
      [schoolId, feeId, fee.student_id, feeStructureId || fee.fee_structure_id || null, creditCreated, prevNet, newNet, `Excess paid credited after fee reduction: ${reason || ''}`.slice(0, 255), approvedByUserId]
    );
  }

  await conn.execute(
    `UPDATE student_fees
     SET adjustment_amount = ?, balance_amount = ?, credit_balance = ?, status = ?
     WHERE fee_id = ? AND school_id = ?`,
    [newAdjustmentTotal, newBalance, newCreditBalance, newStatus, feeId, schoolId]
  );

  return {
    adjustment_id: adjRes.insertId,
    fee_id: feeId,
    student_id: fee.student_id,
    adjustment_type: adjustmentType,
    delta_amount: delta,
    previous_net: prevNet,
    new_net: newNet,
    paid_so_far: paidSoFar,
    recalculated_balance: newBalance,
    credit_created: creditCreated,
    credit_balance: newCreditBalance,
    status: newStatus,
  };
}

module.exports = {
  getFinanceSummary,
  recordPaymentTx,
  applyInvoiceAdjustmentTx,
};
