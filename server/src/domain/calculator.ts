export const WEEKS_IN_CYCLE = 10;
export const DAYS_PER_WEEK = 7;
export const TOTAL_CYCLE_DAYS = WEEKS_IN_CYCLE * DAYS_PER_WEEK; // 70 days default

export type InterestMethod = 'flat' | 'reducing';
export type RateBasis = 'per_cycle' | 'per_week' | 'per_month' | 'per_period' | 'annual';
export type CycleUnit = 'week' | 'month' | 'day';

export interface CalculationInput {
  principalAmount: number;
  startDate: string; // YYYY-MM-DD
  interestRate: number; // percentage, e.g. 10 for 10%
  interestMethod: InterestMethod;
  rateBasis?: RateBasis;
  cycleUnit?: CycleUnit;
  cycleInterval?: number; // e.g., 1 week, 1 month, 15 days
  installmentCount?: number; // e.g., 10 weeks, 1 month, 6 months
  customWeeklyInstallment?: number | null; // optional custom per-period installment override
}

export interface InstallmentPlanRow {
  weekNumber: number; // period index 1..N (kept as weekNumber for API compatibility)
  dueDate: string; // YYYY-MM-DD
  openingBalance: number;
  principalComponent: number;
  interestComponent: number;
  installmentAmount: number;
  closingBalance: number;
}

export interface CalculationResult {
  principalAmount: number;
  interestRate: number;
  interestMethod: InterestMethod;
  rateBasis: RateBasis;
  cycleUnit: CycleUnit;
  cycleInterval: number;
  installmentCount: number;
  cycleLabel: string;
  weeklyRatePercent: number; // effective rate per installment period
  effectiveCycleRatePercent: number;
  totalInterest: number;
  totalRepayment: number;
  weeklyInstallment: number; // per-installment amount
  startDate: string;
  endDate: string;
  totalDays: number;
  formulaLabel: string;
  formulaExplanation: string;
  installments: InstallmentPlanRow[];
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Adds exact calendar days to a YYYY-MM-DD string using UTC to prevent DST/timezone drift.
 */
export function addDays(dateStr: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid date format "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month, day));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Adds calendar months safely (clamping Jan 31 + 1 month => Feb 28/29 instead of overflowing to March).
 */
export function addMonths(dateStr: string, months: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid date format "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);

  const targetMonthIndex = month + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, daysInTargetMonth);

  return new Date(Date.UTC(targetYear, normalizedMonth, clampedDay)).toISOString().slice(0, 10);
}

export function addCycleStep(
  startDate: string,
  periodNumber: number,
  unit: CycleUnit,
  interval: number
): string {
  const step = periodNumber * interval;
  if (unit === 'month') return addMonths(startDate, step);
  if (unit === 'week') return addDays(startDate, step * 7);
  return addDays(startDate, step);
}

export function formatCycleLabel(unit: CycleUnit, interval: number, count: number): string {
  const total = interval * count;
  if (unit === 'week') {
    if (interval === 1) return `${count} Week${count === 1 ? '' : 's'}`;
    return `${count} × ${interval} Wks`;
  }
  if (unit === 'month') {
    if (interval === 1) return `${count} Month${count === 1 ? '' : 's'}`;
    return `${count} × ${interval} Mos`;
  }
  if (interval === 1) return `${total} Day${total === 1 ? '' : 's'}`;
  return `${count} × ${interval} Days`;
}

export function periodUnitWord(unit: CycleUnit, plural = false): string {
  if (unit === 'month') return plural ? 'months' : 'month';
  if (unit === 'week') return plural ? 'weeks' : 'week';
  return plural ? 'periods' : 'period';
}

/**
 * Returns today's date in YYYY-MM-DD (local system date, ideal for IST/admin locality).
 */
export function todayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Signed day difference: (target - reference) in whole days.
 * Positive => target is in the future. Negative => target is in the past (overdue).
 */
export function daysBetween(referenceDate: string, targetDate: string): number {
  const [ry, rm, rd] = referenceDate.split('-').map(Number);
  const [ty, tm, td] = targetDate.split('-').map(Number);
  const refUtc = Date.UTC(ry, rm - 1, rd);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((targetUtc - refUtc) / 86_400_000);
}

export function calculateLoanSchedule(input: CalculationInput): CalculationResult {
  const principal = round2(Number(input.principalAmount));
  const rate = Number(input.interestRate);
  const method = input.interestMethod;
  const rateBasis: RateBasis = input.rateBasis || 'per_cycle';
  const cycleUnit: CycleUnit = input.cycleUnit || 'week';
  const cycleInterval = Math.max(1, Math.min(365, Math.floor(Number(input.cycleInterval || 1))));
  const n = Math.max(1, Math.min(120, Math.floor(Number(input.installmentCount || WEEKS_IN_CYCLE))));
  const cycleLabel = formatCycleLabel(cycleUnit, cycleInterval, n);

  if (!Number.isFinite(principal) || principal <= 0) {
    throw new Error('Principal amount must be greater than 0.');
  }
  if (!Number.isFinite(rate) || rate < 0 || rate > 500) {
    throw new Error('Interest rate must be between 0% and 500%.');
  }

  const endDate = addCycleStep(input.startDate, n, cycleUnit, cycleInterval);
  const totalDays = Math.max(1, daysBetween(input.startDate, endDate));
  const approxMonths = totalDays / 30.4375;
  const approxWeeks = totalDays / 7;

  let installments: InstallmentPlanRow[] = [];
  let totalInterest = 0;
  let totalRepayment = 0;
  let perInstallment = 0;
  let periodRatePercent = 0;
  let formulaLabel = '';
  let formulaExplanation = '';

  const customInstallment =
    input.customWeeklyInstallment != null && Number.isFinite(Number(input.customWeeklyInstallment))
      ? round2(Number(input.customWeeklyInstallment))
      : null;

  if (customInstallment !== null) {
    if (customInstallment <= 0) {
      throw new Error('Custom installment amount must be greater than 0.');
    }
    const minInstallment = round2(principal / n);
    if (customInstallment < minInstallment) {
      throw new Error(
        `Custom installment must be at least ${minInstallment.toFixed(2)} to cover the principal over ${n} installment${n === 1 ? '' : 's'}.`
      );
    }

    totalRepayment = round2(customInstallment * n);
    totalInterest = round2(totalRepayment - principal);
    perInstallment = customInstallment;
    periodRatePercent = principal > 0 ? round2((totalInterest / principal / n) * 100) : 0;

    const basePrincipal = round2(principal / n);
    const baseInterest = round2(totalInterest / n);
    let balance = principal;
    let allocatedPrincipal = 0;
    let allocatedInterest = 0;

    for (let p = 1; p <= n; p++) {
      const isLast = p === n;
      const pPart = isLast ? round2(principal - allocatedPrincipal) : basePrincipal;
      const iPart = isLast ? round2(totalInterest - allocatedInterest) : baseInterest;
      const instAmt = round2(pPart + iPart);
      const closing = round2(Math.max(0, balance - pPart));

      installments.push({
        weekNumber: p,
        dueDate: addCycleStep(input.startDate, p, cycleUnit, cycleInterval),
        openingBalance: round2(balance),
        principalComponent: pPart,
        interestComponent: iPart,
        installmentAmount: instAmt,
        closingBalance: closing,
      });

      allocatedPrincipal = round2(allocatedPrincipal + pPart);
      allocatedInterest = round2(allocatedInterest + iPart);
      balance = closing;
    }

    formulaLabel = `Custom = ${customInstallment.toFixed(2)} × ${n} (${cycleLabel})`;
    formulaExplanation = `Total repayment is fixed at ${totalRepayment.toFixed(2)}. Implied total interest over ${cycleLabel} (${totalDays} days) is ${totalInterest.toFixed(2)} (${round2((totalInterest / principal) * 100)}%).`;
  } else if (method === 'flat') {
    let cycleRate = 0;
    if (rateBasis === 'per_cycle') {
      cycleRate = rate / 100;
      periodRatePercent = round2(rate / n);
      formulaLabel = `Flat Interest = P × ${rate}%`;
      formulaExplanation = `${rate}% flat applied over the full ${cycleLabel} (${totalDays}-day) cycle, split evenly across ${n} installment${n === 1 ? '' : 's'}.`;
    } else if (rateBasis === 'per_period') {
      cycleRate = (rate * n) / 100;
      periodRatePercent = round2(rate);
      formulaLabel = `Flat Interest = P × (${rate}% × ${n})`;
      formulaExplanation = `${rate}% flat per installment × ${n} installments = ${round2(rate * n)}% total over ${cycleLabel}.`;
    } else if (rateBasis === 'per_week') {
      cycleRate = (rate * approxWeeks) / 100;
      periodRatePercent = round2((cycleRate * 100) / n);
      formulaLabel = `Flat Interest = P × (${rate}% × ${round2(approxWeeks)} wks)`;
      formulaExplanation = `${rate}% flat per week across ${cycleLabel} (${totalDays} days ≈ ${round2(approxWeeks)} weeks).`;
    } else if (rateBasis === 'per_month') {
      cycleRate = (rate * (cycleUnit === 'month' ? cycleInterval * n : approxMonths)) / 100;
      periodRatePercent = round2((cycleRate * 100) / n);
      const mCount = cycleUnit === 'month' ? cycleInterval * n : round2(approxMonths);
      formulaLabel = `Flat Interest = P × (${rate}% × ${mCount} mo)`;
      formulaExplanation = `${rate}% flat per month across ${cycleLabel} (${mCount} month${mCount === 1 ? '' : 's'}).`;
    } else {
      cycleRate = (rate / 100) * (totalDays / 365);
      periodRatePercent = round2((cycleRate * 100) / n);
      formulaLabel = `Flat Interest = P × (${rate}% × ${totalDays} / 365)`;
      formulaExplanation = `${rate}% per annum pro-rated for ${totalDays} days (${cycleLabel}) on the original principal.`;
    }

    totalInterest = round2(principal * cycleRate);
    totalRepayment = round2(principal + totalInterest);
    perInstallment = round2(totalRepayment / n);

    const basePrincipal = round2(principal / n);
    const baseInterest = round2(totalInterest / n);

    let balance = principal;
    let allocatedPrincipal = 0;
    let allocatedInterest = 0;

    for (let p = 1; p <= n; p++) {
      const isLast = p === n;
      const pPart = isLast ? round2(principal - allocatedPrincipal) : basePrincipal;
      const iPart = isLast ? round2(totalInterest - allocatedInterest) : baseInterest;
      const instAmt = round2(pPart + iPart);
      const closing = round2(Math.max(0, balance - pPart));

      installments.push({
        weekNumber: p,
        dueDate: addCycleStep(input.startDate, p, cycleUnit, cycleInterval),
        openingBalance: round2(balance),
        principalComponent: pPart,
        interestComponent: iPart,
        installmentAmount: instAmt,
        closingBalance: closing,
      });

      allocatedPrincipal = round2(allocatedPrincipal + pPart);
      allocatedInterest = round2(allocatedInterest + iPart);
      balance = closing;
    }
  } else {
    // Reducing balance amortization over n installments
    let periodRate = 0;
    const periodsPerYear =
      cycleUnit === 'month'
        ? 12 / cycleInterval
        : cycleUnit === 'week'
          ? 52 / cycleInterval
          : 365 / cycleInterval;

    if (rateBasis === 'per_cycle') {
      periodRate = rate / 100 / n;
      formulaLabel = `EMI = P × [i(1+i)^${n}] / [(1+i)^${n} − 1], i = ${rate}% / ${n}`;
      formulaExplanation = `${rate}% cycle rate divided into ${round2(periodRate * 100)}% per installment on the reducing principal balance over ${cycleLabel}.`;
    } else if (rateBasis === 'per_period') {
      periodRate = rate / 100;
      formulaLabel = `EMI = P × [i(1+i)^${n}] / [(1+i)^${n} − 1], i = ${rate}%/inst`;
      formulaExplanation = `${rate}% per installment period charged only on the remaining unpaid principal balance.`;
    } else if (rateBasis === 'per_week') {
      const stepDays = cycleUnit === 'month' ? cycleInterval * 30.4375 : cycleUnit === 'week' ? cycleInterval * 7 : cycleInterval;
      periodRate = (rate / 100) * (stepDays / 7);
      formulaLabel = `EMI = P × [i(1+i)^${n}] / [(1+i)^${n} − 1], ${rate}%/wk`;
      formulaExplanation = `${rate}% per week converted to ${round2(periodRate * 100)}% per installment on the reducing balance.`;
    } else if (rateBasis === 'per_month') {
      const stepMonths =
        cycleUnit === 'month'
          ? cycleInterval
          : cycleUnit === 'week'
            ? (cycleInterval * 7) / 30.4375
            : cycleInterval / 30.4375;
      periodRate = (rate / 100) * stepMonths;
      formulaLabel = `EMI = P × [i(1+i)^${n}] / [(1+i)^${n} − 1], ${rate}%/mo`;
      formulaExplanation = `${rate}% per month converted to ${round2(periodRate * 100)}% per installment on the reducing balance.`;
    } else {
      periodRate = rate / 100 / periodsPerYear;
      formulaLabel = `EMI = P × [i(1+i)^${n}] / [(1+i)^${n} − 1], ${rate}% p.a.`;
      formulaExplanation = `${rate}% annual rate converted to ${round2(periodRate * 100)}% per installment on the reducing balance over ${cycleLabel}.`;
    }

    periodRatePercent = round2(periodRate * 100);

    let emi = 0;
    if (periodRate === 0) {
      emi = round2(principal / n);
    } else {
      const factor = Math.pow(1 + periodRate, n);
      emi = round2((principal * (periodRate * factor)) / (factor - 1));
    }

    let balance = principal;
    let sumInterest = 0;
    let sumRepayment = 0;

    for (let p = 1; p <= n; p++) {
      const isLast = p === n;
      const iPart = round2(balance * periodRate);
      let pPart = isLast ? round2(balance) : round2(emi - iPart);
      if (pPart > balance) pPart = round2(balance);
      const instAmt = round2(pPart + iPart);
      const closing = round2(Math.max(0, balance - pPart));

      installments.push({
        weekNumber: p,
        dueDate: addCycleStep(input.startDate, p, cycleUnit, cycleInterval),
        openingBalance: round2(balance),
        principalComponent: pPart,
        interestComponent: iPart,
        installmentAmount: instAmt,
        closingBalance: closing,
      });

      sumInterest = round2(sumInterest + iPart);
      sumRepayment = round2(sumRepayment + instAmt);
      balance = closing;
    }

    totalInterest = sumInterest;
    totalRepayment = sumRepayment;
    perInstallment = emi;
  }

  return {
    principalAmount: principal,
    interestRate: round2(rate),
    interestMethod: method,
    rateBasis,
    cycleUnit,
    cycleInterval,
    installmentCount: n,
    cycleLabel,
    weeklyRatePercent: periodRatePercent,
    effectiveCycleRatePercent: principal > 0 ? round2((totalInterest / principal) * 100) : 0,
    totalInterest,
    totalRepayment,
    weeklyInstallment: perInstallment,
    startDate: input.startDate,
    endDate,
    totalDays,
    formulaLabel,
    formulaExplanation,
    installments,
  };
}
