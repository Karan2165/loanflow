import type { CycleUnit, InterestMethod, RateBasis } from '../types';

export interface PreviewInstallment {
  weekNumber: number;
  dueDate: string;
  openingBalance: number;
  principalComponent: number;
  interestComponent: number;
  installmentAmount: number;
  closingBalance: number;
}

export interface PreviewResult {
  principalAmount: number;
  totalInterest: number;
  totalRepayment: number;
  weeklyInstallment: number;
  weeklyRatePercent: number;
  effectiveCycleRatePercent: number;
  cycleUnit: CycleUnit;
  cycleInterval: number;
  installmentCount: number;
  cycleLabel: string;
  totalDays: number;
  endDate: string;
  formulaLabel: string;
  formulaExplanation: string;
  installments: PreviewInstallment[];
}

function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

function addDays(dateStr: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return dateStr;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function addMonths(dateStr: string, months: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return dateStr;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const targetMonthIndex = month + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const daysInTarget = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(targetYear, normalizedMonth, Math.min(day, daysInTarget)))
    .toISOString()
    .slice(0, 10);
}

function addStep(startDate: string, n: number, unit: CycleUnit, interval: number): string {
  if (unit === 'month') return addMonths(startDate, n * interval);
  if (unit === 'week') return addDays(startDate, n * interval * 7);
  return addDays(startDate, n * interval);
}

function daysBetween(ref: string, target: string): number {
  const [ry, rm, rd] = ref.split('-').map(Number);
  const [ty, tm, td] = target.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(ry, rm - 1, rd)) / 86_400_000);
}

export function formatCycleLabel(unit: CycleUnit, interval: number, count: number): string {
  if (unit === 'week') {
    return interval === 1 ? `${count} Week${count === 1 ? '' : 's'}` : `${count} × ${interval} Wks`;
  }
  if (unit === 'month') {
    return interval === 1 ? `${count} Month${count === 1 ? '' : 's'}` : `${count} × ${interval} Mos`;
  }
  return interval === 1 ? `${count} Day${count === 1 ? '' : 's'}` : `${count} × ${interval} Days`;
}

export function periodShortTag(unit: CycleUnit | null | undefined, num: number): string {
  if (unit === 'month') return `M${num}`;
  if (unit === 'day') return `P${num}`;
  return `W${num}`;
}

export function periodLabel(
  unit: CycleUnit | null | undefined,
  num: number,
  totalCount?: number | null
): string {
  if (totalCount === 1) return unit === 'month' ? 'Month 1 (Full)' : 'Final Payment';
  if (unit === 'month') return `Month ${num}`;
  if (unit === 'day') return `Installment ${num}`;
  return `Week ${num}`;
}

export function previewLoanSchedule(params: {
  principalAmount: number;
  startDate: string;
  interestRate: number;
  interestMethod: InterestMethod;
  rateBasis: RateBasis;
  cycleUnit: CycleUnit;
  cycleInterval: number;
  installmentCount: number;
  customWeeklyInstallment?: number | null;
}): PreviewResult | null {
  const P = round2(Number(params.principalAmount));
  const r = Number(params.interestRate);
  const cycleInterval = Math.max(1, Math.min(365, Math.floor(Number(params.cycleInterval || 1))));
  const n = Math.max(1, Math.min(120, Math.floor(Number(params.installmentCount || 10))));
  const unit = params.cycleUnit;

  if (!Number.isFinite(P) || P <= 0 || !Number.isFinite(r) || r < 0 || !params.startDate) {
    return null;
  }

  const cycleLabel = formatCycleLabel(unit, cycleInterval, n);
  const endDate = addStep(params.startDate, n, unit, cycleInterval);
  const totalDays = Math.max(1, daysBetween(params.startDate, endDate));
  const approxMonths = totalDays / 30.4375;
  const approxWeeks = totalDays / 7;

  const installments: PreviewInstallment[] = [];
  let totalInterest = 0;
  let totalRepayment = 0;
  let perInst = 0;
  let periodRatePercent = 0;
  let formulaLabel = '';
  let formulaExplanation = '';

  const custom =
    params.customWeeklyInstallment != null && Number.isFinite(Number(params.customWeeklyInstallment))
      ? round2(Number(params.customWeeklyInstallment))
      : null;

  if (custom !== null && custom >= round2(P / n)) {
    totalRepayment = round2(custom * n);
    totalInterest = round2(totalRepayment - P);
    perInst = custom;
    periodRatePercent = round2((totalInterest / P / n) * 100);
    const bp = round2(P / n);
    const bi = round2(totalInterest / n);
    let bal = P;
    let ap = 0;
    let ai = 0;
    for (let p = 1; p <= n; p++) {
      const pPart = p === n ? round2(P - ap) : bp;
      const iPart = p === n ? round2(totalInterest - ai) : bi;
      const closing = round2(Math.max(0, bal - pPart));
      installments.push({
        weekNumber: p,
        dueDate: addStep(params.startDate, p, unit, cycleInterval),
        openingBalance: round2(bal),
        principalComponent: pPart,
        interestComponent: iPart,
        installmentAmount: round2(pPart + iPart),
        closingBalance: closing,
      });
      ap = round2(ap + pPart);
      ai = round2(ai + iPart);
      bal = closing;
    }
    formulaLabel = `Custom = ${custom.toFixed(2)} × ${n} (${cycleLabel})`;
    formulaExplanation = `Fixed installment overrides the rate formula. Implied interest is ${totalInterest.toFixed(2)} (${round2((totalInterest / P) * 100)}%) over ${totalDays} days.`;
  } else if (params.interestMethod === 'flat') {
    let cycleRate = 0;
    if (params.rateBasis === 'per_cycle') {
      cycleRate = r / 100;
      periodRatePercent = round2(r / n);
      formulaLabel = `Flat = P × ${r}%`;
      formulaExplanation = `${r}% flat over the full ${cycleLabel} (${totalDays}-day) cycle, split evenly across ${n} installment${n === 1 ? '' : 's'}.`;
    } else if (params.rateBasis === 'per_period') {
      cycleRate = (r * n) / 100;
      periodRatePercent = round2(r);
      formulaLabel = `Flat = P × (${r}% × ${n})`;
      formulaExplanation = `${r}% flat per installment × ${n} = ${round2(r * n)}% total over ${cycleLabel}.`;
    } else if (params.rateBasis === 'per_week') {
      cycleRate = (r * approxWeeks) / 100;
      periodRatePercent = round2((cycleRate * 100) / n);
      formulaLabel = `Flat = P × (${r}% × ${round2(approxWeeks)} wks)`;
      formulaExplanation = `${r}% flat per week across ${cycleLabel} (${totalDays} days).`;
    } else if (params.rateBasis === 'per_month') {
      const mCount = unit === 'month' ? cycleInterval * n : round2(approxMonths);
      cycleRate = (r * mCount) / 100;
      periodRatePercent = round2((cycleRate * 100) / n);
      formulaLabel = `Flat = P × (${r}% × ${mCount} mo)`;
      formulaExplanation = `${r}% flat per month across ${cycleLabel} (${mCount} month${mCount === 1 ? '' : 's'}).`;
    } else {
      cycleRate = (r / 100) * (totalDays / 365);
      periodRatePercent = round2((cycleRate * 100) / n);
      formulaLabel = `Flat = P × (${r}% × ${totalDays} / 365)`;
      formulaExplanation = `${r}% annual rate pro-rated over ${totalDays} days (${cycleLabel}).`;
    }

    totalInterest = round2(P * cycleRate);
    totalRepayment = round2(P + totalInterest);
    perInst = round2(totalRepayment / n);
    const bp = round2(P / n);
    const bi = round2(totalInterest / n);
    let bal = P;
    let ap = 0;
    let ai = 0;
    for (let p = 1; p <= n; p++) {
      const pPart = p === n ? round2(P - ap) : bp;
      const iPart = p === n ? round2(totalInterest - ai) : bi;
      const closing = round2(Math.max(0, bal - pPart));
      installments.push({
        weekNumber: p,
        dueDate: addStep(params.startDate, p, unit, cycleInterval),
        openingBalance: round2(bal),
        principalComponent: pPart,
        interestComponent: iPart,
        installmentAmount: round2(pPart + iPart),
        closingBalance: closing,
      });
      ap = round2(ap + pPart);
      ai = round2(ai + iPart);
      bal = closing;
    }
  } else {
    const periodsPerYear =
      unit === 'month' ? 12 / cycleInterval : unit === 'week' ? 52 / cycleInterval : 365 / cycleInterval;
    let i = 0;
    if (params.rateBasis === 'per_cycle') {
      i = r / 100 / n;
    } else if (params.rateBasis === 'per_period') {
      i = r / 100;
    } else if (params.rateBasis === 'per_week') {
      const stepDays = unit === 'month' ? cycleInterval * 30.4375 : unit === 'week' ? cycleInterval * 7 : cycleInterval;
      i = (r / 100) * (stepDays / 7);
    } else if (params.rateBasis === 'per_month') {
      const stepMonths =
        unit === 'month' ? cycleInterval : unit === 'week' ? (cycleInterval * 7) / 30.4375 : cycleInterval / 30.4375;
      i = (r / 100) * stepMonths;
    } else {
      i = r / 100 / periodsPerYear;
    }

    periodRatePercent = round2(i * 100);
    const emi =
      i === 0 ? round2(P / n) : round2((P * (i * Math.pow(1 + i, n))) / (Math.pow(1 + i, n) - 1));
    let bal = P;
    let sInt = 0;
    let sTot = 0;
    for (let p = 1; p <= n; p++) {
      const iPart = round2(bal * i);
      let pPart = p === n ? round2(bal) : round2(emi - iPart);
      if (pPart > bal) pPart = round2(bal);
      const instAmt = round2(pPart + iPart);
      const closing = round2(Math.max(0, bal - pPart));
      installments.push({
        weekNumber: p,
        dueDate: addStep(params.startDate, p, unit, cycleInterval),
        openingBalance: round2(bal),
        principalComponent: pPart,
        interestComponent: iPart,
        installmentAmount: instAmt,
        closingBalance: closing,
      });
      sInt = round2(sInt + iPart);
      sTot = round2(sTot + instAmt);
      bal = closing;
    }
    totalInterest = sInt;
    totalRepayment = sTot;
    perInst = emi;
    formulaLabel = `EMI = P × [i(1+i)^${n}] / [(1+i)^${n} − 1]`;
    formulaExplanation = `Reducing balance at ${periodRatePercent}% per installment on the remaining unpaid principal over ${cycleLabel}.`;
  }

  return {
    principalAmount: P,
    totalInterest,
    totalRepayment,
    weeklyInstallment: perInst,
    weeklyRatePercent: periodRatePercent,
    effectiveCycleRatePercent: P > 0 ? round2((totalInterest / P) * 100) : 0,
    cycleUnit: unit,
    cycleInterval,
    installmentCount: n,
    cycleLabel,
    totalDays,
    endDate,
    formulaLabel,
    formulaExplanation,
    installments,
  };
}
