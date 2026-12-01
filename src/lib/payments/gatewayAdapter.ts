export type PaymentMethod = 'UPI' | 'CARD' | 'NETBANKING' | 'QR';

export interface GatewayPaymentRequest {
  amount: number;
  method: PaymentMethod;
  payerName: string;
  referenceLabel: string;
  upiHandle?: string;
}

export interface GatewayPaymentResult {
  success: boolean;
  provider: string;
  transactionRef: string;
  qrPayload?: string;
  status: 'CAPTURED' | 'PENDING' | 'FAILED';
  settledAt: string;
}

export interface PaymentGatewayAdapter {
  readonly providerName: string;
  initiatePayment(req: GatewayPaymentRequest): Promise<GatewayPaymentResult>;
}

class MockSandboxPaymentGateway implements PaymentGatewayAdapter {
  readonly providerName = process.env.PAYMENT_GATEWAY_PROVIDER || 'MOCK_RAZORPAY_SANDBOX';

  async initiatePayment(req: GatewayPaymentRequest): Promise<GatewayPaymentResult> {
    const upiVpa = process.env.SCHOOL_UPI_ID || 'edvonest.academy@okaxis';
    const txnRef = `PAY-${req.method}-${Date.now().toString().slice(-7)}`;
    const qrPayload = `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(
      'EdvoNest School'
    )}&am=${req.amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(req.referenceLabel)}`;

    return {
      success: req.amount > 0,
      provider: this.providerName,
      transactionRef: txnRef,
      qrPayload,
      status: req.amount > 0 ? 'CAPTURED' : 'FAILED',
      settledAt: new Date().toISOString(),
    };
  }
}

export const paymentGateway: PaymentGatewayAdapter = new MockSandboxPaymentGateway();

/**
 * Formats receipts & fee entries into Tally ERP 9 / TallyPrime compatible accounting CSV rows.
 */
export function buildTallyAccountingRows(
  receipts: Array<{
    receiptNumber: string;
    paymentDate: Date | string;
    amountPaid: number;
    paymentMode: string;
    studentName: string;
    invoiceTitle?: string;
  }>
) {
  return receipts.map((r) => {
    const dt = new Date(r.paymentDate).toISOString().slice(0, 10);
    const isCash = r.paymentMode.toUpperCase() === 'CASH';
    return {
      Date: dt,
      'Voucher Type': 'Receipt',
      'Voucher No': r.receiptNumber,
      'Dr Ledger': isCash ? 'Cash-in-Hand' : 'HDFC School Fee Bank A/c',
      'Cr Ledger': 'Tuition & Academic Fees A/c',
      Amount: r.amountPaid,
      'Payment Mode': r.paymentMode,
      Narration: `Fee received from ${r.studentName} (${r.invoiceTitle || 'School Fee'})`,
    };
  });
}
