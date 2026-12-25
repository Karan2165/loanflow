import { daysBetween, round2 } from './calculator.js';

export type InstallmentStatus = 'paid' | 'overdue' | 'due_soon' | 'upcoming';
export type LoanStatus = 'active' | 'overdue' | 'completed';

/**
 * Classifies a weekly installment into the exact 4 calendar color indicators:
 * - green: paid
 * - red: overdue (due date passed and balance remains)
 * - blue: due_soon (due today or within reminderDaysBefore days)
 * - yellow: upcoming (due further in the future)
 */
export function computeInstallmentStatus(
  installmentAmount: number,
  amountPaid: number,
  dueDate: string,
  today: string,
  reminderDaysBefore: number
): InstallmentStatus {
  const remaining = round2(installmentAmount - amountPaid);
  if (remaining <= 0.009) {
    return 'paid';
  }
  const diff = daysBetween(today, dueDate);
  if (diff < 0) {
    return 'overdue';
  }
  if (diff <= Math.max(0, reminderDaysBefore)) {
    return 'due_soon';
  }
  return 'upcoming';
}

export function computeLoanStatus(
  totalRepayment: number,
  amountPaid: number,
  installmentStatuses: InstallmentStatus[]
): LoanStatus {
  if (round2(totalRepayment - amountPaid) <= 0.009) {
    return 'completed';
  }
  if (installmentStatuses.includes('overdue')) {
    return 'overdue';
  }
  return 'active';
}
