import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Calculator, X, Info } from 'lucide-react';
import type { CycleUnit, InterestMethod, LoanRow, PersonSummary, RateBasis } from '../types';
import { api } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { periodShortTag, previewLoanSchedule } from '../lib/calculator';
import { formatMoney, formatShortDate, todayInputDate } from '../lib/format';

interface CyclePreset {
  id: string;
  label: string;
  unit: CycleUnit;
  interval: number;
  count: number;
  suggestedBasis: RateBasis;
}

const CYCLE_PRESETS: CyclePreset[] = [
  { id: '10w', label: '10 Weeks', unit: 'week', interval: 1, count: 10, suggestedBasis: 'per_cycle' },
  { id: '1m', label: '1 Month', unit: 'month', interval: 1, count: 1, suggestedBasis: 'per_month' },
  { id: '4w', label: '4 Weeks', unit: 'week', interval: 1, count: 4, suggestedBasis: 'per_cycle' },
  { id: '3m', label: '3 Months', unit: 'month', interval: 1, count: 3, suggestedBasis: 'per_month' },
  { id: '6m', label: '6 Months', unit: 'month', interval: 1, count: 6, suggestedBasis: 'per_month' },
  { id: '12m', label: '12 Months', unit: 'month', interval: 1, count: 12, suggestedBasis: 'annual' },
];

export function CreateLoanModal({
  open,
  personId,
  persons,
  onClose,
  onCreated,
}: {
  open: boolean;
  personId?: number | null;
  persons?: PersonSummary[];
  onClose: () => void;
  onCreated: (loan: LoanRow) => void;
}) {
  const { settings, refreshReminderCounts } = useSettings();
  const toast = useToast();

  const [selectedPersonId, setSelectedPersonId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [principal, setPrincipal] = useState('10000');
  const [startDate, setStartDate] = useState(todayInputDate());
  const [interestRate, setInterestRate] = useState(String(settings.defaultInterestRate));
  const [interestMethod, setInterestMethod] = useState<InterestMethod>(
    settings.defaultInterestMethod
  );
  const [rateBasis, setRateBasis] = useState<RateBasis>(settings.defaultRateBasis);
  const [cycleUnit, setCycleUnit] = useState<CycleUnit>(settings.defaultCycleUnit || 'week');
  const [cycleInterval, setCycleInterval] = useState(String(settings.defaultCycleInterval || 1));
  const [installmentCount, setInstallmentCount] = useState(
    String(settings.defaultInstallmentCount || 10)
  );
  const [showCustomCycle, setShowCustomCycle] = useState(false);

  const [useCustomInstallment, setUseCustomInstallment] = useState(false);
  const [customInstallment, setCustomInstallment] = useState('');
  const [notes, setNotes] = useState('');
  const [showBreakdown, setShowBreakdown] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setSelectedPersonId(personId ? String(personId) : persons?.[0] ? String(persons[0].id) : '');
      setTitle('');
      setPrincipal('10000');
      setStartDate(todayInputDate());
      setInterestRate(String(settings.defaultInterestRate));
      setInterestMethod(settings.defaultInterestMethod);
      setRateBasis(settings.defaultRateBasis);
      setCycleUnit(settings.defaultCycleUnit || 'week');
      setCycleInterval(String(settings.defaultCycleInterval || 1));
      setInstallmentCount(String(settings.defaultInstallmentCount || 10));
      setShowCustomCycle(false);
      setUseCustomInstallment(false);
      setCustomInstallment('');
      setNotes('');
      setError('');
    }
  }, [open, personId, persons, settings]);

  const activePresetId = useMemo(() => {
    const found = CYCLE_PRESETS.find(
      (p) =>
        p.unit === cycleUnit &&
        p.interval === Number(cycleInterval) &&
        p.count === Number(installmentCount)
    );
    return found?.id || 'custom';
  }, [cycleUnit, cycleInterval, installmentCount]);

  const preview = useMemo(() => {
    return previewLoanSchedule({
      principalAmount: Number(principal),
      startDate,
      interestRate: Number(interestRate),
      interestMethod,
      rateBasis,
      cycleUnit,
      cycleInterval: Number(cycleInterval) || 1,
      installmentCount: Number(installmentCount) || 1,
      customWeeklyInstallment:
        useCustomInstallment && customInstallment ? Number(customInstallment) : null,
    });
  }, [
    principal,
    startDate,
    interestRate,
    interestMethod,
    rateBasis,
    cycleUnit,
    cycleInterval,
    installmentCount,
    useCustomInstallment,
    customInstallment,
  ]);

  if (!open) return null;

  const applyPreset = (p: CyclePreset) => {
    setCycleUnit(p.unit);
    setCycleInterval(String(p.interval));
    setInstallmentCount(String(p.count));
    setRateBasis(p.suggestedBasis);
    setShowCustomCycle(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedPersonId) {
      setError('Please select a borrower.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post<{ loan: LoanRow }>('/loans', {
        personId: Number(selectedPersonId),
        title: title.trim() || undefined,
        principalAmount: Number(principal),
        startDate,
        interestRate: Number(interestRate),
        interestMethod,
        rateBasis,
        cycleUnit,
        cycleInterval: Number(cycleInterval) || 1,
        installmentCount: Number(installmentCount) || 1,
        customWeeklyInstallment:
          useCustomInstallment && customInstallment ? Number(customInstallment) : null,
        notes: notes.trim() || null,
      });
      await refreshReminderCounts();
      toast.success(`New ${res.loan.cycle_label} loan created successfully!`);
      onCreated(res.loan);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create loan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-xs sm:items-center">
      <div className="my-4 w-full max-w-4xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Create New Loan</h2>
              <p className="text-xs text-slate-500">
                Choose any repayment cycle (10 weeks, 1 month, 3/6/12 months, or custom) &amp; rate
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-6 p-6 lg:grid-cols-12">
          {/* Left Form */}
          <div className="space-y-4 lg:col-span-5">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            {!personId && persons && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Borrower *
                </label>
                <select
                  required
                  value={selectedPersonId}
                  onChange={(e) => setSelectedPersonId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="">Select borrower...</option>
                  {persons.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.phone})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Loan Label / Purpose
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Monthly Working Capital"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Loan Amount ({settings.currencySymbol}) *
                </label>
                <input
                  required
                  type="number"
                  min="1"
                  step="any"
                  value={principal}
                  onChange={(e) => setPrincipal(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Start Date *
                </label>
                <input
                  required
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
            </div>

            {/* Flexible Repayment Cycle Picker */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800">
                  Repayment Cycle &amp; Term
                </label>
                <span className="rounded-md bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                  {preview?.cycleLabel || 'Custom'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {CYCLE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                      activePresetId === p.id && !showCustomCycle
                        ? 'border-teal-600 bg-teal-700 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowCustomCycle((v) => !v)}
                className="text-[11px] font-bold text-teal-700 hover:underline"
              >
                {showCustomCycle || activePresetId === 'custom'
                  ? 'Custom cycle settings'
                  : '+ Set custom cycle (e.g. every 15 days, 8 weeks, 4 months)'}
              </button>

              {(showCustomCycle || activePresetId === 'custom') && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                      Installments
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="120"
                      value={installmentCount}
                      onChange={(e) => setInstallmentCount(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold tabular-nums outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                      Every
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="365"
                      value={cycleInterval}
                      onChange={(e) => setCycleInterval(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold tabular-nums outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                      Unit
                    </label>
                    <select
                      value={cycleUnit}
                      onChange={(e) => setCycleUnit(e.target.value as CycleUnit)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold outline-none focus:border-teal-500"
                    >
                      <option value="week">Week(s)</option>
                      <option value="month">Month(s)</option>
                      <option value="day">Day(s)</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Method Toggle */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Interest Calculation Method
              </label>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setInterestMethod('flat')}
                  className={`rounded-lg px-3 py-2 text-xs font-bold transition-all ${
                    interestMethod === 'flat'
                      ? 'bg-white text-teal-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Flat Interest
                </button>
                <button
                  type="button"
                  onClick={() => setInterestMethod('reducing')}
                  className={`rounded-lg px-3 py-2 text-xs font-bold transition-all ${
                    interestMethod === 'reducing'
                      ? 'bg-white text-teal-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Reducing Balance
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Interest Rate (%) *
                </label>
                <input
                  required
                  type="number"
                  min="0"
                  max="500"
                  step="0.01"
                  value={interestRate}
                  disabled={useCustomInstallment}
                  onChange={(e) => setInterestRate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums outline-none disabled:bg-slate-100 disabled:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Rate Basis
                </label>
                <select
                  value={rateBasis}
                  disabled={useCustomInstallment}
                  onChange={(e) => setRateBasis(e.target.value as RateBasis)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2.5 text-xs font-semibold outline-none disabled:bg-slate-100 disabled:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="per_cycle">Per Full Cycle</option>
                  <option value="per_period">Per Installment</option>
                  <option value="per_week">Per Week</option>
                  <option value="per_month">Per Month</option>
                  <option value="annual">Annual (% p.a.)</option>
                </select>
              </div>
            </div>

            {/* Optional custom installment override */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={useCustomInstallment}
                  onChange={(e) => {
                    setUseCustomInstallment(e.target.checked);
                    if (e.target.checked && preview && !customInstallment) {
                      setCustomInstallment(String(Math.ceil(preview.weeklyInstallment)));
                    }
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                Override Per-Installment Amount
              </label>
              {useCustomInstallment && (
                <div className="mt-2.5">
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={customInstallment}
                    onChange={(e) => setCustomInstallment(e.target.value)}
                    placeholder="e.g. 1200"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold tabular-nums outline-none focus:border-teal-500"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Min:{' '}
                    {formatMoney(
                      Number(principal) / Math.max(1, Number(installmentCount) || 1),
                      settings.currencySymbol
                    )}{' '}
                    / installment to cover principal.
                  </p>
                </div>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Notes (optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Terms, collateral, or remarks"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
          </div>

          {/* Right Live Transparent Calculation Breakdown */}
          <div className="flex flex-col justify-between space-y-4 lg:col-span-7">
            {preview ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
                    <div className="text-[11px] font-medium text-slate-500">Principal</div>
                    <div className="mt-1 text-base font-extrabold text-slate-900 tabular-nums">
                      {formatMoney(preview.principalAmount, settings.currencySymbol)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-teal-50 p-3 ring-1 ring-teal-200/70">
                    <div className="text-[11px] font-medium text-teal-800">Total Interest</div>
                    <div className="mt-1 text-base font-extrabold text-teal-800 tabular-nums">
                      {formatMoney(preview.totalInterest, settings.currencySymbol)}
                    </div>
                    <div className="text-[10px] font-semibold text-teal-700">
                      {preview.effectiveCycleRatePercent}% effective
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900 p-3 text-white">
                    <div className="text-[11px] font-medium text-slate-300">Total Repayment</div>
                    <div className="mt-1 text-base font-extrabold tabular-nums">
                      {formatMoney(preview.totalRepayment, settings.currencySymbol)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-blue-50 p-3 ring-1 ring-blue-200/70">
                    <div className="text-[11px] font-medium text-blue-800">
                      {preview.installmentCount === 1
                        ? 'Single Payment'
                        : cycleUnit === 'month'
                          ? 'Per Month'
                          : cycleUnit === 'week'
                            ? 'Per Week'
                            : 'Per Installment'}
                    </div>
                    <div className="mt-1 text-base font-extrabold text-blue-900 tabular-nums">
                      {formatMoney(preview.weeklyInstallment, settings.currencySymbol)}
                    </div>
                    <div className="text-[10px] font-semibold text-blue-700">
                      Ends {formatShortDate(preview.endDate)}
                    </div>
                  </div>
                </div>

                {/* Formula transparency card */}
                <div className="flex items-start gap-2.5 rounded-xl border border-teal-200/70 bg-teal-50/50 px-3.5 py-2.5 text-xs text-teal-900">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <div>
                    <span className="font-bold">{preview.formulaLabel}</span>
                    <p className="mt-0.5 leading-relaxed text-teal-800/90">
                      {preview.formulaExplanation}
                    </p>
                  </div>
                </div>

                {/* Dynamic Schedule Table Preview */}
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setShowBreakdown((b) => !b)}
                    className="flex w-full items-center justify-between bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <span>
                      {preview.cycleLabel} Breakdown ({preview.installmentCount} installment
                      {preview.installmentCount === 1 ? '' : 's'} • {preview.totalDays} days)
                    </span>
                    <span className="text-teal-700">{showBreakdown ? 'Hide' : 'Show'}</span>
                  </button>
                  {showBreakdown && (
                    <div className="max-h-64 overflow-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-white text-[11px] uppercase text-slate-500 shadow-xs">
                          <tr>
                            <th className="px-3 py-2 font-semibold">#</th>
                            <th className="px-3 py-2 font-semibold">Due Date</th>
                            <th className="px-3 py-2 text-right font-semibold">Principal</th>
                            <th className="px-3 py-2 text-right font-semibold">Interest</th>
                            <th className="px-3 py-2 text-right font-semibold">Installment</th>
                            <th className="px-3 py-2 text-right font-semibold">Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 tabular-nums">
                          {preview.installments.map((row) => (
                            <tr key={row.weekNumber} className="hover:bg-slate-50/80">
                              <td className="px-3 py-2 font-bold text-slate-900">
                                {periodShortTag(cycleUnit, row.weekNumber)}
                              </td>
                              <td className="px-3 py-2 text-slate-600">
                                {formatShortDate(row.dueDate)}
                              </td>
                              <td className="px-3 py-2 text-right text-slate-700">
                                {formatMoney(row.principalComponent, settings.currencySymbol)}
                              </td>
                              <td className="px-3 py-2 text-right font-medium text-teal-700">
                                {formatMoney(row.interestComponent, settings.currencySymbol)}
                              </td>
                              <td className="px-3 py-2 text-right font-bold text-slate-900">
                                {formatMoney(row.installmentAmount, settings.currencySymbol)}
                              </td>
                              <td className="px-3 py-2 text-right text-slate-500">
                                {formatMoney(row.closingBalance, settings.currencySymbol)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
                Enter a valid loan amount, start date, cycle, and interest rate to preview the exact schedule.
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !preview}
                className="rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
              >
                {saving ? 'Creating Loan...' : `Create ${preview?.cycleLabel || ''} Loan`}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
