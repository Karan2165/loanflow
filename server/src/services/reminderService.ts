import { getDb } from '../db/connection.js';
import { daysBetween, round2, todayDateString } from '../domain/calculator.js';
import { getSettings } from './settingsService.js';
import { recalculateAllLoans } from './loanService.js';
import { AppError } from '../middleware/errorHandler.js';

export interface ReminderItem {
  id: number;
  loan_id: number;
  person_id: number;
  installment_id: number;
  week_number: number;
  reminder_type: 'due_soon' | 'due_today' | 'overdue';
  due_date: string;
  amount_due: number;
  message: string;
  status: 'active' | 'acknowledged' | 'resolved';
  triggered_at: string;
  resolved_at: string | null;
  person_name: string;
  person_phone: string;
  person_photo: string | null;
  loan_title: string;
  cycle_unit?: string;
  cycle_label?: string;
  days_until_due: number;
}

/**
 * Evaluates every unpaid installment against today's date and reminder window.
 * Automatically creates/updates reminders and resolves settled ones.
 */
export function syncReminders(): { createdOrUpdated: number; resolved: number } {
  recalculateAllLoans();
  const db = getDb();
  const settings = getSettings();
  const today = todayDateString();
  const windowDays = settings.reminderDaysBefore;

  const installments = db
    .prepare(
      `SELECT li.id, li.loan_id, li.week_number, li.due_date, li.remaining_amount, li.status,
              l.person_id, l.title as loan_title, l.cycle_unit, l.installment_count, p.full_name as person_name
       FROM loan_installments li
       JOIN loans l ON l.id = li.loan_id
       JOIN persons p ON p.id = l.person_id`
    )
    .all() as Array<{
    id: number;
    loan_id: number;
    week_number: number;
    due_date: string;
    remaining_amount: number;
    status: string;
    person_id: number;
    loan_title: string;
    cycle_unit: string;
    installment_count: number;
    person_name: string;
  }>;

  const upsertReminder = db.prepare(`
    INSERT INTO reminders (
      loan_id, person_id, installment_id, week_number,
      reminder_type, due_date, amount_due, message, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')
    ON CONFLICT(installment_id, reminder_type) DO UPDATE SET
      amount_due = excluded.amount_due,
      due_date = excluded.due_date,
      message = excluded.message,
      status = CASE WHEN reminders.status = 'resolved' THEN 'active' ELSE reminders.status END,
      resolved_at = NULL
  `);

  const resolveByInst = db.prepare(`
    UPDATE reminders
    SET status = 'resolved', resolved_at = datetime('now')
    WHERE installment_id = ? AND status != 'resolved'
  `);

  const resolveOtherTypes = db.prepare(`
    UPDATE reminders
    SET status = 'resolved', resolved_at = datetime('now')
    WHERE installment_id = ? AND reminder_type != ? AND status != 'resolved'
  `);

  let createdOrUpdated = 0;
  let resolved = 0;

  for (const inst of installments) {
    if (inst.remaining_amount <= 0.009 || inst.status === 'paid') {
      const r = resolveByInst.run(inst.id);
      resolved += Number(r.changes);
      continue;
    }

    const diff = daysBetween(today, inst.due_date);
    let type: 'due_soon' | 'due_today' | 'overdue' | null = null;
    let message = '';

    const periodName =
      inst.installment_count === 1
        ? 'final'
        : inst.cycle_unit === 'month'
          ? `Month ${inst.week_number}`
          : inst.cycle_unit === 'day'
            ? `Installment #${inst.week_number}`
            : `Week ${inst.week_number}`;

    if (diff < 0) {
      type = 'overdue';
      const overdueDays = Math.abs(diff);
      message = `${inst.person_name}'s ${periodName} installment (${inst.loan_title}) is overdue by ${overdueDays} day${overdueDays === 1 ? '' : 's'}. Balance due: ${settings.currencySymbol}${round2(inst.remaining_amount).toFixed(2)}.`;
    } else if (diff === 0) {
      type = 'due_today';
      message = `${inst.person_name}'s ${periodName} installment (${inst.loan_title}) is due today! Amount: ${settings.currencySymbol}${round2(inst.remaining_amount).toFixed(2)}.`;
    } else if (diff <= windowDays) {
      type = 'due_soon';
      message = `${inst.person_name}'s ${periodName} installment (${inst.loan_title}) is due in ${diff} day${diff === 1 ? '' : 's'}. Amount: ${settings.currencySymbol}${round2(inst.remaining_amount).toFixed(2)}.`;
    }

    if (type) {
      upsertReminder.run(
        inst.loan_id,
        inst.person_id,
        inst.id,
        inst.week_number,
        type,
        inst.due_date,
        round2(inst.remaining_amount),
        message
      );
      resolveOtherTypes.run(inst.id, type);
      createdOrUpdated += 1;
    } else {
      const r = resolveByInst.run(inst.id);
      resolved += Number(r.changes);
    }
  }

  return { createdOrUpdated, resolved };
}

export function listReminders(filters?: { status?: string; type?: string }): ReminderItem[] {
  const db = getDb();
  const today = todayDateString();
  const conditions: string[] = [];
  const params: string[] = [];

  if (filters?.status && filters.status !== 'all') {
    conditions.push('r.status = ?');
    params.push(filters.status);
  }
  if (filters?.type && filters.type !== 'all') {
    conditions.push('r.reminder_type = ?');
    params.push(filters.type);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT r.*, p.full_name as person_name, p.phone as person_phone,
              p.photo_path as person_photo, l.title as loan_title,
              l.cycle_unit, l.cycle_label
       FROM reminders r
       JOIN persons p ON p.id = r.person_id
       JOIN loans l ON l.id = r.loan_id
       ${where}
       ORDER BY
         CASE r.status WHEN 'active' THEN 0 WHEN 'acknowledged' THEN 1 ELSE 2 END,
         CASE r.reminder_type WHEN 'overdue' THEN 0 WHEN 'due_today' THEN 1 ELSE 2 END,
         r.due_date ASC`
    )
    .all(...params) as Omit<ReminderItem, 'days_until_due'>[];

  return rows.map((r) => ({
    ...r,
    days_until_due: daysBetween(today, r.due_date),
  }));
}

export function acknowledgeReminder(reminderId: number): ReminderItem {
  const db = getDb();
  const res = db
    .prepare("UPDATE reminders SET status = 'acknowledged' WHERE id = ? AND status = 'active'")
    .run(reminderId);
  if (res.changes === 0) {
    const existing = db.prepare('SELECT id FROM reminders WHERE id = ?').get(reminderId);
    if (!existing) throw new AppError('Reminder not found.', 404);
  }
  const today = todayDateString();
  const row = db
    .prepare(
      `SELECT r.*, p.full_name as person_name, p.phone as person_phone,
              p.photo_path as person_photo, l.title as loan_title,
              l.cycle_unit, l.cycle_label
       FROM reminders r
       JOIN persons p ON p.id = r.person_id
       JOIN loans l ON l.id = r.loan_id
       WHERE r.id = ?`
    )
    .get(reminderId) as Omit<ReminderItem, 'days_until_due'>;
  return { ...row, days_until_due: daysBetween(today, row.due_date) };
}

export function getActiveReminderCounts() {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT reminder_type, COUNT(*) as count
       FROM reminders
       WHERE status = 'active'
       GROUP BY reminder_type`
    )
    .all() as Array<{ reminder_type: string; count: number }>;

  let overdue = 0;
  let dueToday = 0;
  let dueSoon = 0;
  for (const r of rows) {
    if (r.reminder_type === 'overdue') overdue = r.count;
    if (r.reminder_type === 'due_today') dueToday = r.count;
    if (r.reminder_type === 'due_soon') dueSoon = r.count;
  }
  return { overdue, dueToday, dueSoon, total: overdue + dueToday + dueSoon };
}
