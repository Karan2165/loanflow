import { getDb } from '../db/connection.js';
import { addDays, daysBetween, round2, todayDateString } from '../domain/calculator.js';
import { getActiveReminderCounts, listReminders } from './reminderService.js';

export function getDashboardData() {
  const db = getDb();
  const today = todayDateString();

  const personCount = db.prepare('SELECT COUNT(*) as c FROM persons').get() as { c: number };
  const loanAgg = db
    .prepare(
      `SELECT
         COUNT(*) as total_loans,
         SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_loans,
         SUM(CASE WHEN status = 'overdue' THEN 1 ELSE 0 END) as overdue_loans,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_loans,
         COALESCE(SUM(principal_amount), 0) as total_principal,
         COALESCE(SUM(total_interest), 0) as total_interest,
         COALESCE(SUM(total_repayment), 0) as total_repayment,
         COALESCE(SUM(amount_paid), 0) as total_collected,
         COALESCE(SUM(remaining_balance), 0) as total_pending
       FROM loans`
    )
    .get() as {
    total_loans: number;
    active_loans: number;
    overdue_loans: number;
    completed_loans: number;
    total_principal: number;
    total_interest: number;
    total_repayment: number;
    total_collected: number;
    total_pending: number;
  };

  // Installment status breakdown for pie/bar chart
  const instStatusRows = db
    .prepare(
      `SELECT status, COUNT(*) as count, COALESCE(SUM(remaining_amount), 0) as pending_amount,
              COALESCE(SUM(amount_paid), 0) as paid_amount
       FROM loan_installments
       GROUP BY status`
    )
    .all() as Array<{
    status: string;
    count: number;
    pending_amount: number;
    paid_amount: number;
  }>;

  const statusBreakdown = ['paid', 'due_soon', 'upcoming', 'overdue'].map((status) => {
    const found = instStatusRows.find((r) => r.status === status);
    return {
      status,
      label:
        status === 'paid'
          ? 'Paid'
          : status === 'due_soon'
            ? 'Due Soon'
            : status === 'upcoming'
              ? 'Upcoming'
              : 'Overdue',
      count: found?.count || 0,
      amount:
        status === 'paid'
          ? round2(found?.paid_amount || 0)
          : round2(found?.pending_amount || 0),
    };
  });

  // 8-week collection trend (past 5 weeks + next 3 weeks expected)
  const weeklyTrend = [];
  for (let offset = -5; offset <= 2; offset++) {
    const start = addDays(today, offset * 7);
    const end = addDays(today, offset * 7 + 6);
    const collectedRow = db
      .prepare(
        'SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE payment_date >= ? AND payment_date <= ?'
      )
      .get(start, end) as { total: number };
    const dueRow = db
      .prepare(
        'SELECT COALESCE(SUM(installment_amount), 0) as total FROM loan_installments WHERE due_date >= ? AND due_date <= ?'
      )
      .get(start, end) as { total: number };

    weeklyTrend.push({
      label: offset === 0 ? 'This Wk' : offset < 0 ? `${offset}w` : `+${offset}w`,
      range: `${start.slice(5)} – ${end.slice(5)}`,
      collected: round2(collectedRow.total),
      scheduled: round2(dueRow.total),
    });
  }

  // Upcoming & overdue installments (actionable queue)
  const upcomingRows = db
    .prepare(
      `SELECT li.id as installment_id, li.loan_id, li.week_number, li.due_date,
              li.installment_amount, li.amount_paid, li.remaining_amount, li.status,
              l.person_id, l.title as loan_title, l.cycle_unit, l.cycle_label, l.installment_count,
              p.full_name as person_name,
              p.phone as person_phone, p.photo_path as person_photo
       FROM loan_installments li
       JOIN loans l ON l.id = li.loan_id
       JOIN persons p ON p.id = l.person_id
       WHERE li.status IN ('overdue', 'due_soon', 'upcoming')
       ORDER BY
         CASE li.status WHEN 'overdue' THEN 0 WHEN 'due_soon' THEN 1 ELSE 2 END,
         li.due_date ASC
       LIMIT 10`
    )
    .all() as Array<{
    installment_id: number;
    loan_id: number;
    week_number: number;
    due_date: string;
    installment_amount: number;
    amount_paid: number;
    remaining_amount: number;
    status: string;
    person_id: number;
    loan_title: string;
    cycle_unit?: string;
    cycle_label?: string;
    installment_count?: number;
    person_name: string;
    person_phone: string;
    person_photo: string | null;
  }>;

  const recentPayments = db
    .prepare(
      `SELECT pay.*, p.full_name as person_name, p.photo_path as person_photo,
              l.title as loan_title, l.cycle_unit, l.cycle_label
       FROM payments pay
       JOIN persons p ON p.id = pay.person_id
       JOIN loans l ON l.id = pay.loan_id
       ORDER BY pay.payment_date DESC, pay.id DESC
       LIMIT 6`
    )
    .all();

  const totalRepayment = round2(loanAgg.total_repayment || 0);
  const totalCollected = round2(loanAgg.total_collected || 0);
  const collectionRate =
    totalRepayment > 0 ? round2((totalCollected / totalRepayment) * 100) : 0;

  return {
    kpis: {
      totalPersons: personCount.c,
      totalLoans: loanAgg.total_loans || 0,
      activeLoans: loanAgg.active_loans || 0,
      overdueLoans: loanAgg.overdue_loans || 0,
      completedLoans: loanAgg.completed_loans || 0,
      totalPrincipal: round2(loanAgg.total_principal || 0),
      totalInterest: round2(loanAgg.total_interest || 0),
      totalRepayment,
      totalCollected,
      totalPending: round2(loanAgg.total_pending || 0),
      collectionRate,
    },
    reminderCounts: getActiveReminderCounts(),
    reminders: listReminders({ status: 'active' }).slice(0, 8),
    statusBreakdown,
    weeklyTrend,
    upcomingInstallments: upcomingRows.map((u) => ({
      ...u,
      days_until_due: daysBetween(today, u.due_date),
    })),
    recentPayments,
  };
}
