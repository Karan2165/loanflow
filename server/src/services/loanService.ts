import { getDb, withTransaction } from '../db/connection.js';
import {
  calculateLoanSchedule,
  daysBetween,
  round2,
  todayDateString,
  type CycleUnit,
  type InterestMethod,
  type RateBasis,
} from '../domain/calculator.js';
import { computeInstallmentStatus, computeLoanStatus } from '../domain/status.js';
import { AppError } from '../middleware/errorHandler.js';
import { getSettings } from './settingsService.js';

export interface CreateLoanInput {
  personId: number;
  title?: string;
  principalAmount: number;
  startDate: string;
  interestRate: number;
  interestMethod: InterestMethod;
  rateBasis?: RateBasis;
  cycleUnit?: CycleUnit;
  cycleInterval?: number;
  installmentCount?: number;
  customWeeklyInstallment?: number | null;
  notes?: string | null;
}

export interface InstallmentRow {
  id: number;
  loan_id: number;
  week_number: number;
  due_date: string;
  opening_balance: number;
  principal_component: number;
  interest_component: number;
  installment_amount: number;
  amount_paid: number;
  remaining_amount: number;
  status: 'paid' | 'upcoming' | 'due_soon' | 'overdue';
  paid_at: string | null;
  days_until_due?: number;
  payments?: unknown[];
}

export interface LoanRow {
  id: number;
  person_id: number;
  person_name?: string;
  person_photo?: string | null;
  title: string;
  principal_amount: number;
  start_date: string;
  end_date: string;
  interest_rate: number;
  interest_method: InterestMethod;
  rate_basis: RateBasis;
  cycle_unit: CycleUnit;
  cycle_interval: number;
  installment_count: number;
  cycle_label: string;
  total_interest: number;
  total_repayment: number;
  weekly_installment: number;
  amount_paid: number;
  remaining_balance: number;
  status: 'active' | 'overdue' | 'completed';
  notes: string | null;
  created_at: string;
  updated_at: string;
  installments?: InstallmentRow[];
  next_due_date?: string | null;
  next_due_amount?: number;
  next_due_status?: string | null;
  paid_weeks?: number;
  overdue_weeks?: number;
}

export function recalculateLoanState(loanId: number): void {
  const db = getDb();
  const settings = getSettings();
  const today = todayDateString();

  const loan = db.prepare('SELECT id, total_repayment FROM loans WHERE id = ?').get(loanId) as
    | { id: number; total_repayment: number }
    | undefined;
  if (!loan) return;

  const installments = db
    .prepare(
      'SELECT id, installment_amount, amount_paid, due_date, paid_at FROM loan_installments WHERE loan_id = ? ORDER BY week_number'
    )
    .all(loanId) as Array<{
    id: number;
    installment_amount: number;
    amount_paid: number;
    due_date: string;
    paid_at: string | null;
  }>;

  let totalPaid = 0;
  const statuses: Array<'paid' | 'upcoming' | 'due_soon' | 'overdue'> = [];

  const updateInst = db.prepare(`
    UPDATE loan_installments
    SET remaining_amount = ?, status = ?, paid_at = ?
    WHERE id = ?
  `);

  for (const inst of installments) {
    const paid = round2(inst.amount_paid);
    const remaining = round2(Math.max(0, inst.installment_amount - paid));
    const status = computeInstallmentStatus(
      inst.installment_amount,
      paid,
      inst.due_date,
      today,
      settings.reminderDaysBefore
    );
    const paidAt = status === 'paid' ? inst.paid_at || new Date().toISOString() : null;
    updateInst.run(remaining, status, paidAt, inst.id);
    totalPaid = round2(totalPaid + paid);
    statuses.push(status);
  }

  const remainingBalance = round2(Math.max(0, loan.total_repayment - totalPaid));
  const loanStatus = computeLoanStatus(loan.total_repayment, totalPaid, statuses);

  db.prepare(`
    UPDATE loans
    SET amount_paid = ?, remaining_balance = ?, status = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(totalPaid, remainingBalance, loanStatus, loanId);
}

export function recalculateAllLoans(): void {
  const db = getDb();
  const rows = db.prepare('SELECT id FROM loans').all() as Array<{ id: number }>;
  for (const r of rows) {
    recalculateLoanState(r.id);
  }
}

export function createLoan(input: CreateLoanInput): LoanRow {
  const db = getDb();
  const person = db.prepare('SELECT id, full_name FROM persons WHERE id = ?').get(input.personId) as
    | { id: number; full_name: string }
    | undefined;
  if (!person) {
    throw new AppError('Person not found.', 404);
  }

  const calc = calculateLoanSchedule({
    principalAmount: input.principalAmount,
    startDate: input.startDate,
    interestRate: input.interestRate,
    interestMethod: input.interestMethod,
    rateBasis: input.rateBasis || 'per_cycle',
    cycleUnit: input.cycleUnit || 'week',
    cycleInterval: input.cycleInterval || 1,
    installmentCount: input.installmentCount || 10,
    customWeeklyInstallment: input.customWeeklyInstallment,
  });

  const existingCount = db
    .prepare('SELECT COUNT(*) as c FROM loans WHERE person_id = ?')
    .get(input.personId) as { c: number };

  const title = input.title?.trim() || `Loan #${existingCount.c + 1} (${calc.cycleLabel})`;

  const loanId = withTransaction(() => {
    const res = db
      .prepare(
        `INSERT INTO loans (
          person_id, title, principal_amount, start_date, end_date,
          interest_rate, interest_method, rate_basis,
          cycle_unit, cycle_interval, installment_count, cycle_label,
          total_interest, total_repayment, weekly_installment,
          amount_paid, remaining_balance, status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'active', ?)`
      )
      .run(
        input.personId,
        title,
        calc.principalAmount,
        calc.startDate,
        calc.endDate,
        calc.interestRate,
        calc.interestMethod,
        calc.rateBasis,
        calc.cycleUnit,
        calc.cycleInterval,
        calc.installmentCount,
        calc.cycleLabel,
        calc.totalInterest,
        calc.totalRepayment,
        calc.weeklyInstallment,
        calc.totalRepayment,
        input.notes?.trim() || null
      );

    const id = Number(res.lastInsertRowid);
    const settings = getSettings();
    const today = todayDateString();

    const insertInst = db.prepare(
      `INSERT INTO loan_installments (
        loan_id, week_number, due_date, opening_balance,
        principal_component, interest_component, installment_amount,
        amount_paid, remaining_amount, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    );

    for (const row of calc.installments) {
      const status = computeInstallmentStatus(
        row.installmentAmount,
        0,
        row.dueDate,
        today,
        settings.reminderDaysBefore
      );
      insertInst.run(
        id,
        row.weekNumber,
        row.dueDate,
        row.openingBalance,
        row.principalComponent,
        row.interestComponent,
        row.installmentAmount,
        row.installmentAmount,
        status
      );
    }

    recalculateLoanState(id);
    return id;
  });

  return getLoanById(loanId);
}

export function getLoanById(loanId: number): LoanRow {
  const db = getDb();
  const today = todayDateString();

  const loan = db
    .prepare(
      `SELECT l.*, p.full_name as person_name, p.photo_path as person_photo
       FROM loans l
       JOIN persons p ON p.id = l.person_id
       WHERE l.id = ?`
    )
    .get(loanId) as LoanRow | undefined;

  if (!loan) {
    throw new AppError('Loan not found.', 404);
  }

  const installments = db
    .prepare('SELECT * FROM loan_installments WHERE loan_id = ? ORDER BY week_number')
    .all(loanId) as unknown as InstallmentRow[];

  const payments = db
    .prepare('SELECT * FROM payments WHERE loan_id = ? ORDER BY payment_date DESC, id DESC')
    .all(loanId) as Array<{ installment_id: number | null }>;

  const paymentsByInst = new Map<number, unknown[]>();
  for (const p of payments) {
    if (p.installment_id) {
      const list = paymentsByInst.get(p.installment_id) || [];
      list.push(p);
      paymentsByInst.set(p.installment_id, list);
    }
  }

  for (const inst of installments) {
    inst.days_until_due = daysBetween(today, inst.due_date);
    inst.payments = paymentsByInst.get(inst.id) || [];
  }

  const nextUnpaid = installments.find((i) => i.status !== 'paid');
  return {
    ...loan,
    installments,
    next_due_date: nextUnpaid?.due_date || null,
    next_due_amount: nextUnpaid?.remaining_amount || 0,
    next_due_status: nextUnpaid?.status || null,
    paid_weeks: installments.filter((i) => i.status === 'paid').length,
    overdue_weeks: installments.filter((i) => i.status === 'overdue').length,
  };
}

export function listLoans(filters?: { personId?: number; status?: string; search?: string }): LoanRow[] {
  const db = getDb();
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (filters?.personId) {
    conditions.push('l.person_id = ?');
    params.push(filters.personId);
  }
  if (filters?.status && filters.status !== 'all') {
    conditions.push('l.status = ?');
    params.push(filters.status);
  }
  if (filters?.search?.trim()) {
    conditions.push('(p.full_name LIKE ? OR l.title LIKE ? OR p.phone LIKE ?)');
    const q = `%${filters.search.trim()}%`;
    params.push(q, q, q);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const loans = db
    .prepare(
      `SELECT l.*, p.full_name as person_name, p.photo_path as person_photo
       FROM loans l
       JOIN persons p ON p.id = l.person_id
       ${where}
       ORDER BY
         CASE l.status WHEN 'overdue' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,
         l.created_at DESC`
    )
    .all(...params) as unknown as LoanRow[];

  const instStmt = db.prepare(
    'SELECT * FROM loan_installments WHERE loan_id = ? ORDER BY week_number'
  );
  const today = todayDateString();

  return loans.map((l) => {
    const installments = (instStmt.all(l.id) as unknown as InstallmentRow[]).map((i) => ({
      ...i,
      days_until_due: daysBetween(today, i.due_date),
    }));
    const nextUnpaid = installments.find((i) => i.status !== 'paid');
    return {
      ...l,
      installments,
      next_due_date: nextUnpaid?.due_date || null,
      next_due_amount: nextUnpaid?.remaining_amount || 0,
      next_due_status: nextUnpaid?.status || null,
      paid_weeks: installments.filter((i) => i.status === 'paid').length,
      overdue_weeks: installments.filter((i) => i.status === 'overdue').length,
    };
  });
}

export function deleteLoan(loanId: number): void {
  const db = getDb();
  const res = db.prepare('DELETE FROM loans WHERE id = ?').run(loanId);
  if (res.changes === 0) {
    throw new AppError('Loan not found.', 404);
  }
}

export function updateLoanNotes(loanId: number, title: string, notes: string | null): LoanRow {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM loans WHERE id = ?').get(loanId);
  if (!existing) throw new AppError('Loan not found.', 404);
  db.prepare(
    "UPDATE loans SET title = ?, notes = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(title.trim(), notes?.trim() || null, loanId);
  return getLoanById(loanId);
}
