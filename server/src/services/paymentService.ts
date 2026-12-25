import { getDb, withTransaction } from '../db/connection.js';
import { round2, todayDateString } from '../domain/calculator.js';
import { AppError } from '../middleware/errorHandler.js';
import { recalculateLoanState } from './loanService.js';
import { syncReminders } from './reminderService.js';

export interface RecordPaymentInput {
  loanId: number;
  weekNumber?: number;
  installmentId?: number;
  amount: number;
  paymentDate?: string;
  paymentMethod?: string;
  referenceNo?: string | null;
  notes?: string | null;
}

export interface PaymentRecord {
  id: number;
  loan_id: number;
  person_id: number;
  installment_id: number | null;
  week_number: number;
  amount: number;
  payment_date: string;
  payment_method: string;
  balance_after: number;
  status: 'completed' | 'partial';
  reference_no: string | null;
  notes: string | null;
  created_at: string;
  person_name?: string;
  loan_title?: string;
  person_photo?: string | null;
  cycle_unit?: string;
  cycle_label?: string;
}

export function recordPayment(input: RecordPaymentInput): {
  payments: PaymentRecord[];
  loanRemainingBalance: number;
} {
  const db = getDb();
  const paymentDate = input.paymentDate || todayDateString();
  const paymentMethod = input.paymentMethod?.trim() || 'Cash';
  const amountToApply = round2(Number(input.amount));

  if (!Number.isFinite(amountToApply) || amountToApply <= 0) {
    throw new AppError('Payment amount must be greater than 0.', 400);
  }

  const createdIds = withTransaction(() => {
    const loan = db
      .prepare('SELECT id, person_id, total_repayment, amount_paid, remaining_balance FROM loans WHERE id = ?')
      .get(input.loanId) as
      | {
          id: number;
          person_id: number;
          total_repayment: number;
          amount_paid: number;
          remaining_balance: number;
        }
      | undefined;

    if (!loan) {
      throw new AppError('Loan not found.', 404);
    }

    if (loan.remaining_balance <= 0.009) {
      throw new AppError('This loan is already fully paid.', 400);
    }

    if (amountToApply > round2(loan.remaining_balance + 0.01)) {
      throw new AppError(
        `Payment amount (${amountToApply.toFixed(2)}) exceeds the remaining loan balance (${loan.remaining_balance.toFixed(2)}).`,
        400
      );
    }

    const installments = db
      .prepare(
        `SELECT id, week_number, installment_amount, amount_paid, remaining_amount
         FROM loan_installments
         WHERE loan_id = ?
         ORDER BY week_number ASC`
      )
      .all(input.loanId) as Array<{
      id: number;
      week_number: number;
      installment_amount: number;
      amount_paid: number;
      remaining_amount: number;
    }>;

    // Determine starting installment index
    let startIdx = installments.findIndex((i) => i.remaining_amount > 0.009);
    if (input.installmentId) {
      const idx = installments.findIndex((i) => i.id === input.installmentId);
      if (idx === -1) throw new AppError('Installment not found for this loan.', 404);
      startIdx = idx;
    } else if (input.weekNumber) {
      const idx = installments.findIndex((i) => i.week_number === input.weekNumber);
      if (idx === -1) throw new AppError('Week number not found for this loan.', 404);
      startIdx = idx;
    }

    if (startIdx === -1) {
      throw new AppError('All installments are already paid.', 400);
    }

    // Build ordered queue starting from the selected week, then remaining unpaid weeks
    const queue = [
      ...installments.slice(startIdx),
      ...installments.slice(0, startIdx),
    ].filter((i) => i.remaining_amount > 0.009);

    let remainingToAllocate = amountToApply;
    let runningPaid = round2(loan.amount_paid);
    const ids: number[] = [];

    const updateInst = db.prepare(
      'UPDATE loan_installments SET amount_paid = ? WHERE id = ?'
    );
    const insertPayment = db.prepare(
      `INSERT INTO payments (
        loan_id, person_id, installment_id, week_number, amount,
        payment_date, payment_method, balance_after, status, reference_no, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const inst of queue) {
      if (remainingToAllocate <= 0.009) break;
      const allocate = round2(Math.min(remainingToAllocate, inst.remaining_amount));
      const newInstPaid = round2(inst.amount_paid + allocate);
      const isFullWeekSettled = round2(inst.installment_amount - newInstPaid) <= 0.009;
      runningPaid = round2(runningPaid + allocate);
      const balanceAfter = round2(Math.max(0, loan.total_repayment - runningPaid));

      updateInst.run(newInstPaid, inst.id);

      const res = insertPayment.run(
        loan.id,
        loan.person_id,
        inst.id,
        inst.week_number,
        allocate,
        paymentDate,
        paymentMethod,
        balanceAfter,
        isFullWeekSettled ? 'completed' : 'partial',
        input.referenceNo?.trim() || null,
        input.notes?.trim() || null
      );

      ids.push(Number(res.lastInsertRowid));
      remainingToAllocate = round2(remainingToAllocate - allocate);
    }

    recalculateLoanState(loan.id);
    return ids;
  });

  syncReminders();

  const placeholders = createdIds.map(() => '?').join(',');
  const payments = db
    .prepare(
      `SELECT pay.*, p.full_name as person_name, l.title as loan_title, p.photo_path as person_photo
       FROM payments pay
       JOIN persons p ON p.id = pay.person_id
       JOIN loans l ON l.id = pay.loan_id
       WHERE pay.id IN (${placeholders})
       ORDER BY pay.week_number ASC`
    )
    .all(...createdIds) as unknown as PaymentRecord[];

  const updatedLoan = db
    .prepare('SELECT remaining_balance FROM loans WHERE id = ?')
    .get(input.loanId) as { remaining_balance: number };

  return {
    payments,
    loanRemainingBalance: updatedLoan.remaining_balance,
  };
}

export function deletePayment(paymentId: number): void {
  withTransaction(() => {
    const db = getDb();
    const pay = db
      .prepare('SELECT id, loan_id, installment_id, amount FROM payments WHERE id = ?')
      .get(paymentId) as
      | { id: number; loan_id: number; installment_id: number | null; amount: number }
      | undefined;

    if (!pay) {
      throw new AppError('Payment record not found.', 404);
    }

    db.prepare('DELETE FROM payments WHERE id = ?').run(paymentId);

    if (pay.installment_id) {
      const sumRow = db
        .prepare('SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE installment_id = ?')
        .get(pay.installment_id) as { total: number };
      db.prepare('UPDATE loan_installments SET amount_paid = ? WHERE id = ?').run(
        round2(sumRow.total),
        pay.installment_id
      );
    }

    recalculateLoanState(pay.loan_id);
  });

  syncReminders();
}

export function listPayments(filters?: {
  personId?: number;
  loanId?: number;
  method?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}): PaymentRecord[] {
  const db = getDb();
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (filters?.personId) {
    conditions.push('pay.person_id = ?');
    params.push(filters.personId);
  }
  if (filters?.loanId) {
    conditions.push('pay.loan_id = ?');
    params.push(filters.loanId);
  }
  if (filters?.method && filters.method !== 'all') {
    conditions.push('pay.payment_method = ?');
    params.push(filters.method);
  }
  if (filters?.status && filters.status !== 'all') {
    conditions.push('pay.status = ?');
    params.push(filters.status);
  }
  if (filters?.dateFrom) {
    conditions.push('pay.payment_date >= ?');
    params.push(filters.dateFrom);
  }
  if (filters?.dateTo) {
    conditions.push('pay.payment_date <= ?');
    params.push(filters.dateTo);
  }
  if (filters?.search?.trim()) {
    conditions.push('(p.full_name LIKE ? OR l.title LIKE ? OR pay.reference_no LIKE ? OR pay.notes LIKE ?)');
    const q = `%${filters.search.trim()}%`;
    params.push(q, q, q, q);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return db
    .prepare(
      `SELECT pay.*, p.full_name as person_name, p.photo_path as person_photo,
              l.title as loan_title, l.cycle_unit, l.cycle_label
       FROM payments pay
       JOIN persons p ON p.id = pay.person_id
       JOIN loans l ON l.id = pay.loan_id
       ${where}
       ORDER BY pay.payment_date DESC, pay.id DESC`
    )
    .all(...params) as unknown as PaymentRecord[];
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function buildPaymentsCsv(payments: PaymentRecord[]): string {
  const headers = [
    'Payment ID',
    'Payment Date',
    'Borrower',
    'Loan Title',
    'Cycle',
    'Installment / Period',
    'Amount Received',
    'Payment Method',
    'Remaining Balance',
    'Status',
    'Reference No',
    'Notes',
  ];
  const rows = payments.map((p) =>
    [
      p.id,
      p.payment_date,
      p.person_name || '',
      p.loan_title || '',
      p.cycle_label || '10 Weeks',
      p.cycle_unit === 'month'
        ? `Month ${p.week_number}`
        : p.cycle_unit === 'day'
          ? `Installment ${p.week_number}`
          : `Week ${p.week_number}`,
      p.amount.toFixed(2),
      p.payment_method,
      p.balance_after.toFixed(2),
      p.status,
      p.reference_no || '',
      p.notes || '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [headers.join(','), ...rows].join('\r\n');
}
