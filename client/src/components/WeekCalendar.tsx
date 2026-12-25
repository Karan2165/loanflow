import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  CalendarDays,
  CreditCard,
  X,
} from 'lucide-react';
import type { CycleUnit, InstallmentRow } from '../types';
import { useSettings } from '../context/SettingsContext';
import { formatDate, formatMoney, formatShortDate, relativeDueLabel } from '../lib/format';
import { periodLabel } from '../lib/calculator';
import { StatusBadge, getInstallmentBadge } from './StatusBadge';

export function WeekCalendar({
  installments,
  cycleUnit = 'week',
  cycleLabel = '10 Weeks',
  onRecordPayment,
  compact = false,
}: {
  installments: InstallmentRow[];
  cycleUnit?: CycleUnit;
  cycleLabel?: string;
  onRecordPayment?: (installment: InstallmentRow) => void;
  compact?: boolean;
}) {
  const { settings } = useSettings();
  const [selectedWeek, setSelectedWeek] = useState<number | null>(() => {
    const urgent =
      installments.find((i) => i.status === 'overdue') ||
      installments.find((i) => i.status === 'due_soon') ||
      installments.find((i) => i.status === 'upcoming') ||
      installments[0];
    return urgent?.week_number ?? null;
  });

  const active = installments.find((i) => i.week_number === selectedWeek) || null;
  const gridCols =
    installments.length === 1
      ? 'grid-cols-1 max-w-xs'
      : installments.length === 2
        ? 'grid-cols-2'
        : installments.length <= 4
          ? 'grid-cols-2 sm:grid-cols-4'
          : installments.length === 6
            ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-6'
            : 'grid-cols-2 sm:grid-cols-5';

  return (
    <div className="space-y-4">
      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <CalendarDays className="h-4 w-4 text-teal-600" />
          <span>
            {cycleLabel} Repayment Schedule ({installments.length} installment
            {installments.length === 1 ? '' : 's'})
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Paid
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
            Due Soon
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            Upcoming
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            Overdue
          </span>
        </div>
      </div>

      {/* Dynamic Installment Cards */}
      <div className={`grid gap-3 ${compact ? 'grid-cols-2 sm:grid-cols-5' : gridCols}`}>
        {installments.map((inst) => {
          const isSelected = inst.week_number === selectedWeek;
          const style = getInstallmentBadge(inst.status);
          const StatusIcon =
            inst.status === 'paid'
              ? CheckCircle2
              : inst.status === 'overdue'
                ? AlertCircle
                : Clock;

          return (
            <button
              key={inst.id}
              type="button"
              onClick={() => setSelectedWeek(isSelected ? null : inst.week_number)}
              className={`group relative flex flex-col justify-between rounded-xl border p-3 text-left transition-all ${
                isSelected
                  ? `${style.tile} scale-[1.01] shadow-md ring-2 ring-slate-900/20 ring-offset-2`
                  : `${style.softTile} shadow-xs`
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-extrabold tracking-wide">
                  {periodLabel(cycleUnit, inst.week_number, installments.length)}
                </span>
                <StatusIcon className="h-4 w-4 shrink-0 opacity-90" />
              </div>

              <div className="mt-2.5">
                <div className="text-sm font-extrabold tabular-nums">
                  {formatMoney(inst.installment_amount, settings.currencySymbol)}
                </div>
                <div className="mt-0.5 text-[11px] font-medium opacity-85">
                  Due {formatShortDate(inst.due_date)}
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between border-t border-current/15 pt-1.5 text-[10px] font-bold">
                <span className="uppercase tracking-wide">
                  {inst.status === 'paid'
                    ? 'Settled'
                    : inst.amount_paid > 0
                      ? `Paid ${formatMoney(inst.amount_paid, settings.currencySymbol)}`
                      : style.label}
                </span>
                <span>
                  {inst.week_number}/{installments.length}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Installment Detail Drawer */}
      {active && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-base font-bold text-slate-900">
                  {periodLabel(cycleUnit, active.week_number, installments.length)} Details
                </h4>
                <StatusBadge status={active.status} />
                {active.status !== 'paid' && active.days_until_due !== undefined && (
                  <span className="text-xs font-semibold text-slate-500">
                    ({relativeDueLabel(active.days_until_due)})
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs font-medium text-slate-500">
                Due Date: {formatDate(active.due_date)} • Installment {active.week_number} of{' '}
                {installments.length}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {active.status !== 'paid' && onRecordPayment && (
                <button
                  type="button"
                  onClick={() => onRecordPayment(active)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-800"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  Record Payment ({formatMoney(active.remaining_amount, settings.currencySymbol)})
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedWeek(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                aria-label="Close installment details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/70">
              <div className="text-[11px] font-medium text-slate-500">Opening Balance</div>
              <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                {formatMoney(active.opening_balance, settings.currencySymbol)}
              </div>
            </div>
            <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/70">
              <div className="text-[11px] font-medium text-slate-500">Principal Part</div>
              <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                {formatMoney(active.principal_component, settings.currencySymbol)}
              </div>
            </div>
            <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/70">
              <div className="text-[11px] font-medium text-slate-500">Interest Part</div>
              <div className="mt-0.5 text-sm font-bold text-teal-700 tabular-nums">
                {formatMoney(active.interest_component, settings.currencySymbol)}
              </div>
            </div>
            <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/70">
              <div className="text-[11px] font-medium text-slate-500">Paid So Far</div>
              <div className="mt-0.5 text-sm font-bold text-emerald-700 tabular-nums">
                {formatMoney(active.amount_paid, settings.currencySymbol)}
              </div>
            </div>
            <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/70">
              <div className="text-[11px] font-medium text-slate-500">Remaining Due</div>
              <div
                className={`mt-0.5 text-sm font-extrabold tabular-nums ${
                  active.remaining_amount > 0 ? 'text-rose-600' : 'text-emerald-700'
                }`}
              >
                {formatMoney(active.remaining_amount, settings.currencySymbol)}
              </div>
            </div>
          </div>

          {active.payments && active.payments.length > 0 && (
            <div className="mt-4">
              <div className="mb-2 text-xs font-bold text-slate-700">
                Payments Linked to {periodLabel(cycleUnit, active.week_number, installments.length)}
              </div>
              <div className="space-y-2">
                {active.payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 text-xs ring-1 ring-slate-200/70"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-emerald-700 tabular-nums">
                        +{formatMoney(p.amount, settings.currencySymbol)}
                      </span>
                      <span className="text-slate-600">{formatDate(p.payment_date)}</span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                        {p.payment_method}
                      </span>
                      {p.reference_no && (
                        <span className="text-slate-400">Ref: {p.reference_no}</span>
                      )}
                    </div>
                    <span className="text-slate-500 tabular-nums">
                      Bal after: {formatMoney(p.balance_after, settings.currencySymbol)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
