import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  RotateCw,
  ArrowRight,
  CalendarDays,
  Phone,
  Pencil,
  Trash2,
  Plus,
} from 'lucide-react';
import type { PersonSummary } from '../types';
import { useSettings } from '../context/SettingsContext';
import { formatMoney, formatShortDate, relativeDueLabel } from '../lib/format';
import { periodShortTag } from '../lib/calculator';
import { Avatar } from './Avatar';
import { StatusBadge, getInstallmentBadge } from './StatusBadge';

export function PersonFlipCard({
  person,
  onEdit,
  onDelete,
  onAddLoan,
}: {
  person: PersonSummary;
  onEdit: (person: PersonSummary) => void;
  onDelete: (person: PersonSummary) => void;
  onAddLoan: (person: PersonSummary) => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const { settings } = useSettings();
  const navigate = useNavigate();

  const progress =
    person.total_repayment > 0
      ? Math.min(100, Math.round((person.total_paid / person.total_repayment) * 100))
      : 0;

  return (
    <div className="flip-scene h-[370px] w-full">
      <div
        className={`flip-card-inner cursor-pointer ${flipped ? 'is-flipped' : ''}`}
        onClick={() => setFlipped((f) => !f)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setFlipped((f) => !f);
          }
        }}
        aria-label={`${person.full_name} profile card. Click to ${flipped ? 'show front summary' : 'flip and view 10-week loan calendar'}.`}
      >
        {/* FRONT FACE */}
        <div className="flip-face absolute inset-0 flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
          {/* Top accent ribbon */}
          <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-teal-500 via-emerald-500 to-teal-600" />

          <div>
            <div className="flex items-start justify-between gap-2 pt-1">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={person.full_name} photoPath={person.photo_path} size="lg" />
                <div className="min-w-0">
                  <h3 className="truncate text-base font-bold text-slate-900">
                    {person.full_name}
                  </h3>
                  <div className="mt-0.5 flex items-center gap-1 text-xs font-medium text-slate-500">
                    <Phone className="h-3 w-3 shrink-0" />
                    <span className="truncate">{person.phone}</span>
                  </div>
                  <div className="mt-1.5">
                    <StatusBadge
                      status={person.overall_status}
                      labelOverride={
                        person.overall_status === 'overdue'
                          ? `${person.overdue_loans_count} Overdue`
                          : person.overall_status === 'due_soon'
                            ? 'Due Soon'
                            : person.overall_status === 'active'
                              ? `${person.active_loans_count} Active`
                              : person.overall_status === 'completed'
                                ? 'All Paid'
                                : 'No Loans'
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => onEdit(person)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  title="Edit person"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(person)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  title="Delete person"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Financial Tiles */}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Total Loan
                </div>
                <div className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
                  {formatMoney(person.total_repayment, settings.currencySymbol)}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {person.total_loans_count} loan{person.total_loans_count === 1 ? '' : 's'}
                </div>
              </div>
              <div className="rounded-xl bg-amber-50/70 p-3 ring-1 ring-amber-200/60">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-800/80">
                  Pending
                </div>
                <div className="mt-1 text-lg font-extrabold text-amber-900 tabular-nums">
                  {formatMoney(person.pending_balance, settings.currencySymbol)}
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-amber-800/80 tabular-nums">
                  Paid {formatMoney(person.total_paid, settings.currencySymbol)}
                </div>
              </div>
            </div>

            {/* Repayment progress */}
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-600">Repayment Progress</span>
                <span className="text-teal-700 tabular-nums">{progress}%</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    person.overall_status === 'overdue'
                      ? 'bg-rose-500'
                      : 'bg-gradient-to-r from-teal-500 to-emerald-500'
                  }`}
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>

          {/* Footer: Next Due Date + Flip hint */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Next Due Date</span>
              </div>
              {person.next_due_date ? (
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-900">
                    {formatShortDate(person.next_due_date)}
                  </span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                      person.next_due_status === 'overdue'
                        ? 'bg-rose-100 text-rose-700'
                        : person.next_due_status === 'due_soon'
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {relativeDueLabel(person.next_due_days)}
                  </span>
                </div>
              ) : (
                <div className="mt-0.5 text-xs font-semibold text-emerald-700">
                  {person.total_loans_count > 0 ? 'All installments settled' : 'No active loan'}
                </div>
              )}
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-700 ring-1 ring-teal-200/70">
              <RotateCw className="h-3 w-3" />
              Flip
            </span>
          </div>
        </div>

        {/* BACK FACE — 10-Week Loan Calendar & Financial Details */}
        <div className="flip-face flip-face-back absolute inset-0 flex flex-col justify-between overflow-hidden rounded-2xl border border-teal-700/30 bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950 p-5 text-white shadow-lg">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-white">{person.full_name}</div>
                <div className="truncate text-[11px] font-medium text-teal-300">
                  {person.featured_loan_title || 'No loan created yet'}
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFlipped(false);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
              >
                <RotateCw className="h-3 w-3" />
                Front
              </button>
            </div>

            {/* Compact Dynamic Repayment Calendar */}
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  {person.featured_loan_cycle_label || '10-Week'} Calendar
                </span>
                <span className="flex items-center gap-2 text-[9px] text-slate-300">
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    Paid
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-blue-500" />
                    Soon
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                    Up
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-rose-500" />
                    Late
                  </span>
                </span>
              </div>

              {person.calendar_preview.length > 0 ? (
                <div
                  className={`grid gap-2 max-h-[118px] overflow-y-auto pr-0.5 ${
                    person.calendar_preview.length === 1
                      ? 'grid-cols-1'
                      : person.calendar_preview.length <= 3
                        ? 'grid-cols-3'
                        : person.calendar_preview.length === 4
                          ? 'grid-cols-4'
                          : 'grid-cols-5'
                  }`}
                >
                  {person.calendar_preview.map((week) => {
                    const meta = getInstallmentBadge(week.status);
                    return (
                      <div
                        key={week.week_number}
                        className={`rounded-lg border px-1.5 py-2 text-center ${
                          week.status === 'paid'
                            ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                            : week.status === 'overdue'
                              ? 'border-rose-400/60 bg-rose-500/25 text-rose-100'
                              : week.status === 'due_soon'
                                ? 'border-blue-400/60 bg-blue-500/25 text-blue-100'
                                : 'border-amber-400/50 bg-amber-400/20 text-amber-100'
                        }`}
                        title={`${periodShortTag(person.featured_loan_cycle_unit, week.week_number)} • ${formatShortDate(week.due_date)} • ${meta.label} • ${formatMoney(week.installment_amount, settings.currencySymbol)}`}
                      >
                        <div className="text-[10px] font-bold opacity-85">
                          {person.calendar_preview.length === 1
                            ? person.featured_loan_cycle_label || 'Due'
                            : periodShortTag(person.featured_loan_cycle_unit, week.week_number)}
                        </div>
                        <div className="mt-0.5 text-[10px] font-semibold leading-tight opacity-95">
                          {formatShortDate(week.due_date).split(' ').slice(0, 2).join(' ')}
                        </div>
                        <div className="mt-1 flex justify-center">
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex h-[108px] flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-white/5 text-center">
                  <p className="text-xs font-medium text-slate-300">No 10-week schedule yet</p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddLoan(person);
                    }}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-teal-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create Loan
                  </button>
                </div>
              )}
            </div>

            {/* Detailed Financial Snapshot */}
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-white/5 p-3 ring-1 ring-white/10">
              <div>
                <div className="text-[10px] font-medium text-slate-400">Principal</div>
                <div className="mt-0.5 text-xs font-bold text-white tabular-nums">
                  {formatMoney(person.total_principal, settings.currencySymbol)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-medium text-slate-400">Interest</div>
                <div className="mt-0.5 text-xs font-bold text-teal-300 tabular-nums">
                  {formatMoney(person.total_interest, settings.currencySymbol)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-medium text-slate-400">Collected</div>
                <div className="mt-0.5 text-xs font-bold text-emerald-300 tabular-nums">
                  {formatMoney(person.total_paid, settings.currencySymbol)}
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 pt-2" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => navigate(`/persons/${person.id}`)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-500 px-3 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-teal-400"
            >
              Manage Loans
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onAddLoan(person)}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
              title="Add another loan"
            >
              <Plus className="h-3.5 w-3.5" />
              Loan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
