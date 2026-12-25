import { getDb } from '../db/connection.js';
import { daysBetween, round2, todayDateString } from '../domain/calculator.js';
import { AppError } from '../middleware/errorHandler.js';
import { deleteUploadedFile } from '../middleware/upload.js';
import { listLoans, type InstallmentRow, type LoanRow } from './loanService.js';
import { listPayments, type PaymentRecord } from './paymentService.js';

export interface PersonSummary {
  id: number;
  full_name: string;
  phone: string;
  email: string | null;
  address: string | null;
  photo_path: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  total_loans_count: number;
  active_loans_count: number;
  overdue_loans_count: number;
  completed_loans_count: number;
  total_principal: number;
  total_interest: number;
  total_repayment: number;
  total_paid: number;
  pending_balance: number;
  next_due_date: string | null;
  next_due_amount: number;
  next_due_status: 'paid' | 'upcoming' | 'due_soon' | 'overdue' | null;
  next_due_days: number | null;
  overall_status: 'no_loans' | 'overdue' | 'due_soon' | 'active' | 'completed';
  featured_loan_id: number | null;
  featured_loan_title: string | null;
  featured_loan_cycle_unit: 'week' | 'month' | 'day' | null;
  featured_loan_cycle_label: string | null;
  featured_loan_installment_count: number | null;
  calendar_preview: Array<{
    week_number: number;
    due_date: string;
    installment_amount: number;
    amount_paid: number;
    remaining_amount: number;
    status: 'paid' | 'upcoming' | 'due_soon' | 'overdue';
  }>;
}

export interface PersonInput {
  fullName: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
  photoPath?: string | null;
}

export function listPersons(filters?: { search?: string; status?: string }): PersonSummary[] {
  const db = getDb();
  const today = todayDateString();

  const where = filters?.search?.trim()
    ? 'WHERE full_name LIKE ? OR phone LIKE ? OR email LIKE ?'
    : '';
  const params = filters?.search?.trim()
    ? [
        `%${filters.search.trim()}%`,
        `%${filters.search.trim()}%`,
        `%${filters.search.trim()}%`,
      ]
    : [];

  const persons = db
    .prepare(`SELECT * FROM persons ${where} ORDER BY full_name COLLATE NOCASE ASC`)
    .all(...params) as Array<{
    id: number;
    full_name: string;
    phone: string;
    email: string | null;
    address: string | null;
    photo_path: string | null;
    notes: string | null;
    created_at: string;
    updated_at: string;
  }>;

  const loansStmt = db.prepare(
    'SELECT * FROM loans WHERE person_id = ? ORDER BY created_at DESC'
  );
  const instStmt = db.prepare(
    'SELECT week_number, due_date, installment_amount, amount_paid, remaining_amount, status FROM loan_installments WHERE loan_id = ? ORDER BY week_number'
  );

  const summaries: PersonSummary[] = persons.map((person) => {
    const loans = loansStmt.all(person.id) as unknown as LoanRow[];
    const totalPrincipal = round2(loans.reduce((s, l) => s + l.principal_amount, 0));
    const totalInterest = round2(loans.reduce((s, l) => s + l.total_interest, 0));
    const totalRepayment = round2(loans.reduce((s, l) => s + l.total_repayment, 0));
    const totalPaid = round2(loans.reduce((s, l) => s + l.amount_paid, 0));
    const pendingBalance = round2(loans.reduce((s, l) => s + l.remaining_balance, 0));

    const overdueLoans = loans.filter((l) => l.status === 'overdue').length;
    const activeLoans = loans.filter((l) => l.status === 'active').length;
    const completedLoans = loans.filter((l) => l.status === 'completed').length;

    // Pick featured loan for card backside 10-week calendar: prioritize overdue -> active -> latest
    const featured =
      loans.find((l) => l.status === 'overdue') ||
      loans.find((l) => l.status === 'active') ||
      loans[0] ||
      null;

    const calendarPreview = featured
      ? (instStmt.all(featured.id) as PersonSummary['calendar_preview'])
      : [];

    // Earliest unpaid installment across ALL of this person's loans
    let nextDue: {
      due_date: string;
      remaining_amount: number;
      status: 'paid' | 'upcoming' | 'due_soon' | 'overdue';
    } | null = null;

    for (const loan of loans) {
      if (loan.status === 'completed') continue;
      const insts = instStmt.all(loan.id) as unknown as InstallmentRow[];
      const firstUnpaid = insts.find((i) => i.status !== 'paid');
      if (firstUnpaid && (!nextDue || firstUnpaid.due_date < nextDue.due_date)) {
        nextDue = {
          due_date: firstUnpaid.due_date,
          remaining_amount: firstUnpaid.remaining_amount,
          status: firstUnpaid.status,
        };
      }
    }

    let overallStatus: PersonSummary['overall_status'] = 'no_loans';
    if (loans.length === 0) overallStatus = 'no_loans';
    else if (overdueLoans > 0) overallStatus = 'overdue';
    else if (nextDue?.status === 'due_soon') overallStatus = 'due_soon';
    else if (activeLoans > 0) overallStatus = 'active';
    else overallStatus = 'completed';

    return {
      ...person,
      total_loans_count: loans.length,
      active_loans_count: activeLoans,
      overdue_loans_count: overdueLoans,
      completed_loans_count: completedLoans,
      total_principal: totalPrincipal,
      total_interest: totalInterest,
      total_repayment: totalRepayment,
      total_paid: totalPaid,
      pending_balance: pendingBalance,
      next_due_date: nextDue?.due_date || null,
      next_due_amount: nextDue?.remaining_amount || 0,
      next_due_status: nextDue?.status || null,
      next_due_days: nextDue ? daysBetween(today, nextDue.due_date) : null,
      overall_status: overallStatus,
      featured_loan_id: featured?.id || null,
      featured_loan_title: featured?.title || null,
      featured_loan_cycle_unit: featured?.cycle_unit || null,
      featured_loan_cycle_label: featured?.cycle_label || null,
      featured_loan_installment_count: featured?.installment_count || null,
      calendar_preview: calendarPreview,
    };
  });

  if (filters?.status && filters.status !== 'all') {
    return summaries.filter((p) => {
      if (filters.status === 'active') return p.active_loans_count > 0 || p.overdue_loans_count > 0;
      return p.overall_status === filters.status;
    });
  }

  return summaries;
}

export function getPersonDetail(personId: number): {
  person: PersonSummary;
  loans: LoanRow[];
  payments: PaymentRecord[];
} {
  const all = listPersons();
  const person = all.find((p) => p.id === personId);
  if (!person) {
    throw new AppError('Person not found.', 404);
  }
  const loans = listLoans({ personId });
  const payments = listPayments({ personId });
  return { person, loans, payments };
}

export function createPerson(input: PersonInput): PersonSummary {
  const db = getDb();
  const res = db
    .prepare(
      `INSERT INTO persons (full_name, phone, email, address, photo_path, notes)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.fullName.trim(),
      input.phone.trim(),
      input.email?.trim() || null,
      input.address?.trim() || null,
      input.photoPath || null,
      input.notes?.trim() || null
    );

  const id = Number(res.lastInsertRowid);
  return getPersonDetail(id).person;
}

export function updatePerson(personId: number, input: Partial<PersonInput>): PersonSummary {
  const db = getDb();
  const existing = db
    .prepare('SELECT id, full_name, phone, email, address, photo_path, notes FROM persons WHERE id = ?')
    .get(personId) as
    | {
        id: number;
        full_name: string;
        phone: string;
        email: string | null;
        address: string | null;
        photo_path: string | null;
        notes: string | null;
      }
    | undefined;

  if (!existing) {
    throw new AppError('Person not found.', 404);
  }

  if (input.photoPath !== undefined && input.photoPath !== existing.photo_path) {
    deleteUploadedFile(existing.photo_path);
  }

  db.prepare(
    `UPDATE persons
     SET full_name = ?, phone = ?, email = ?, address = ?, photo_path = ?, notes = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    input.fullName !== undefined ? input.fullName.trim() : existing.full_name,
    input.phone !== undefined ? input.phone.trim() : existing.phone,
    input.email !== undefined ? input.email?.trim() || null : existing.email,
    input.address !== undefined ? input.address?.trim() || null : existing.address,
    input.photoPath !== undefined ? input.photoPath : existing.photo_path,
    input.notes !== undefined ? input.notes?.trim() || null : existing.notes,
    personId
  );

  return getPersonDetail(personId).person;
}

export function deletePerson(personId: number): void {
  const db = getDb();
  const existing = db
    .prepare('SELECT id, photo_path FROM persons WHERE id = ?')
    .get(personId) as { id: number; photo_path: string | null } | undefined;

  if (!existing) {
    throw new AppError('Person not found.', 404);
  }

  db.prepare('DELETE FROM persons WHERE id = ?').run(personId);
  deleteUploadedFile(existing.photo_path);
}
