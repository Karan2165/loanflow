import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateLoanSchedule, addDays, addMonths, daysBetween, round2 } from './calculator.js';
import { computeInstallmentStatus, computeLoanStatus } from './status.js';

test('flat interest per 10-week cycle computes exact schedule with zero drift', () => {
  const res = calculateLoanSchedule({
    principalAmount: 10000,
    startDate: '2026-01-01',
    interestRate: 10,
    interestMethod: 'flat',
    rateBasis: 'per_cycle',
  });

  assert.equal(res.totalInterest, 1000);
  assert.equal(res.totalRepayment, 11000);
  assert.equal(res.weeklyInstallment, 1100);
  assert.equal(res.installments.length, 10);
  assert.equal(res.cycleLabel, '10 Weeks');
  assert.equal(res.installments[0].dueDate, '2026-01-08');
  assert.equal(res.installments[9].dueDate, '2026-03-12');
  assert.equal(res.totalDays, 70);

  const sumPrincipal = round2(res.installments.reduce((s, r) => s + r.principalComponent, 0));
  const sumInterest = round2(res.installments.reduce((s, r) => s + r.interestComponent, 0));
  const sumTotal = round2(res.installments.reduce((s, r) => s + r.installmentAmount, 0));

  assert.equal(sumPrincipal, 10000);
  assert.equal(sumInterest, 1000);
  assert.equal(sumTotal, 11000);
  assert.equal(res.installments[9].closingBalance, 0);
});

test('1-month single-repayment loan calculates exact due date and interest', () => {
  const res = calculateLoanSchedule({
    principalAmount: 25000,
    startDate: '2026-01-31',
    interestRate: 5,
    interestMethod: 'flat',
    rateBasis: 'per_month',
    cycleUnit: 'month',
    cycleInterval: 1,
    installmentCount: 1,
  });

  assert.equal(res.installments.length, 1);
  assert.equal(res.cycleLabel, '1 Month');
  assert.equal(res.installments[0].dueDate, '2026-02-28'); // Clamped safely!
  assert.equal(res.totalInterest, 1250);
  assert.equal(res.totalRepayment, 26250);
  assert.equal(res.installments[0].closingBalance, 0);
});

test('6-month reducing balance loan computes monthly EMI schedule accurately', () => {
  const res = calculateLoanSchedule({
    principalAmount: 60000,
    startDate: '2026-01-01',
    interestRate: 2,
    interestMethod: 'reducing',
    rateBasis: 'per_month',
    cycleUnit: 'month',
    cycleInterval: 1,
    installmentCount: 6,
  });

  assert.equal(res.installments.length, 6);
  assert.equal(res.cycleLabel, '6 Months');
  assert.equal(res.endDate, '2026-07-01');
  assert.ok(res.installments[0].interestComponent > res.installments[5].interestComponent);

  const sumPrincipal = round2(res.installments.reduce((s, r) => s + r.principalComponent, 0));
  assert.equal(sumPrincipal, 60000);
  assert.equal(res.installments[5].closingBalance, 0);
});

test('custom 15-day interval loan schedules exact due dates', () => {
  const res = calculateLoanSchedule({
    principalAmount: 8000,
    startDate: '2026-03-01',
    interestRate: 10,
    interestMethod: 'flat',
    rateBasis: 'per_cycle',
    cycleUnit: 'day',
    cycleInterval: 15,
    installmentCount: 4,
  });

  assert.equal(res.installments.length, 4);
  assert.equal(res.installments[0].dueDate, '2026-03-16');
  assert.equal(res.installments[3].dueDate, '2026-04-30');
  assert.equal(res.totalDays, 60);
  assert.equal(res.totalRepayment, 8800);
});

test('flat interest with odd principal reconciles pennies on final installment', () => {
  const res = calculateLoanSchedule({
    principalAmount: 10003,
    startDate: '2026-01-01',
    interestRate: 12.5,
    interestMethod: 'flat',
    rateBasis: 'per_cycle',
  });

  const sumPrincipal = round2(res.installments.reduce((s, r) => s + r.principalComponent, 0));
  const sumInterest = round2(res.installments.reduce((s, r) => s + r.interestComponent, 0));
  const sumTotal = round2(res.installments.reduce((s, r) => s + r.installmentAmount, 0));

  assert.equal(sumPrincipal, res.principalAmount);
  assert.equal(sumInterest, res.totalInterest);
  assert.equal(sumTotal, res.totalRepayment);
  assert.equal(res.installments[9].closingBalance, 0);
});

test('reducing balance interest yields lower total interest than flat for same cycle rate', () => {
  const flat = calculateLoanSchedule({
    principalAmount: 20000,
    startDate: '2026-01-01',
    interestRate: 15,
    interestMethod: 'flat',
    rateBasis: 'per_cycle',
  });

  const reducing = calculateLoanSchedule({
    principalAmount: 20000,
    startDate: '2026-01-01',
    interestRate: 15,
    interestMethod: 'reducing',
    rateBasis: 'per_cycle',
  });

  assert.ok(reducing.totalInterest < flat.totalInterest);
  assert.ok(reducing.installments[0].interestComponent > reducing.installments[9].interestComponent);

  const sumPrincipal = round2(reducing.installments.reduce((s, r) => s + r.principalComponent, 0));
  const sumInterest = round2(reducing.installments.reduce((s, r) => s + r.interestComponent, 0));
  assert.equal(sumPrincipal, 20000);
  assert.equal(sumInterest, reducing.totalInterest);
  assert.equal(reducing.installments[9].closingBalance, 0);
});

test('custom weekly installment override calculates implied interest accurately', () => {
  const res = calculateLoanSchedule({
    principalAmount: 10000,
    startDate: '2026-02-01',
    interestRate: 0,
    interestMethod: 'flat',
    customWeeklyInstallment: 1200,
  });

  assert.equal(res.totalRepayment, 12000);
  assert.equal(res.totalInterest, 2000);
  assert.equal(res.effectiveCycleRatePercent, 20);
  assert.equal(res.installments[9].closingBalance, 0);
});

test('installment & loan status classification matches calendar color indicators', () => {
  assert.equal(computeInstallmentStatus(1000, 1000, '2026-01-01', '2026-01-10', 2), 'paid');
  assert.equal(computeInstallmentStatus(1000, 500, '2026-01-05', '2026-01-10', 2), 'overdue');
  assert.equal(computeInstallmentStatus(1000, 0, '2026-01-10', '2026-01-10', 2), 'due_soon');
  assert.equal(computeInstallmentStatus(1000, 0, '2026-01-12', '2026-01-10', 2), 'due_soon');
  assert.equal(computeInstallmentStatus(1000, 0, '2026-01-13', '2026-01-10', 2), 'upcoming');

  assert.equal(computeLoanStatus(10000, 10000, ['paid']), 'completed');
  assert.equal(computeLoanStatus(10000, 2000, ['paid', 'overdue', 'upcoming']), 'overdue');
  assert.equal(computeLoanStatus(10000, 2000, ['paid', 'due_soon', 'upcoming']), 'active');
});

test('date helpers avoid timezone drift and clamp months', () => {
  assert.equal(addDays('2026-03-01', 70), '2026-05-10');
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2024-01-31', 1), '2024-02-29'); // leap year!
  assert.equal(daysBetween('2026-05-08', '2026-05-10'), 2);
  assert.equal(daysBetween('2026-05-12', '2026-05-10'), -2);
});
