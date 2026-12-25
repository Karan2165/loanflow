import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, ArrowRight, CreditCard } from 'lucide-react';
import { api } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import type { LoanRow, PersonSummary } from '../types';
import { formatMoney, formatShortDate } from '../lib/format';
import { periodShortTag } from '../lib/calculator';
import { Avatar } from '../components/Avatar';
import { StatusBadge, getInstallmentBadge } from '../components/StatusBadge';
import { CreateLoanModal } from '../components/CreateLoanModal';
import { RecordPaymentModal, type PaymentTarget } from '../components/RecordPaymentModal';

export function LoansPage() {
  const { settings } = useSettings();
  const toast = useToast();

  const [loans, setLoans] = useState<LoanRow[]>([]);
  const [persons, setPersons] = useState<PersonSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<PaymentTarget | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      const [loanRes, personRes] = await Promise.all([
        api.get<{ loans: LoanRow[] }>(`/loans?${qs.toString()}`),
        api.get<{ persons: PersonSummary[] }>('/persons'),
      ]);
      setLoans(loanRes.loans);
      setPersons(personRes.persons);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load loans.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, toast]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 150);
    return () => window.clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">All Loans</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Track every active, overdue, and completed 10-week loan with live schedule indicators.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setLoanModalOpen(true)}
          disabled={persons.length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          New 10-Week Loan
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search borrower or loan label..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-4 pl-10 text-sm outline-none focus:border-teal-500 focus:bg-white"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'overdue', 'active', 'completed'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                statusFilter === status
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      ) : loans.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          No loans match the current filters.
        </div>
      ) : (
        <div className="space-y-3">
          {loans.map((loan) => {
            const nextUnpaid = loan.installments?.find((i) => i.status !== 'paid');
            return (
              <div
                key={loan.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:shadow-sm"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <Avatar
                      name={loan.person_name || 'Borrower'}
                      photoPath={loan.person_photo}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/persons/${loan.person_id}`}
                          className="text-base font-bold text-slate-900 hover:text-teal-700"
                        >
                          {loan.title}
                        </Link>
                        <StatusBadge status={loan.status} />
                        <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800 ring-1 ring-teal-200/70">
                          {loan.cycle_label || '10 Weeks'}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                          {loan.interest_method} {loan.interest_rate}%
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {loan.person_name} • {formatShortDate(loan.start_date)} →{' '}
                        {formatShortDate(loan.end_date)} • {loan.paid_weeks}/
                        {loan.installment_count || 10} paid
                      </div>

                      {/* Mini installment dot strip */}
                      {loan.installments && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          {loan.installments.map((inst) => {
                            const meta = getInstallmentBadge(inst.status);
                            return (
                              <span
                                key={inst.id}
                                title={`${periodShortTag(loan.cycle_unit, inst.week_number)}: ${meta.label} (${formatShortDate(inst.due_date)})`}
                                className={`flex h-6 min-w-6 items-center justify-center rounded-md border px-1 text-[10px] font-bold ${meta.softTile}`}
                              >
                                {periodShortTag(loan.cycle_unit, inst.week_number)}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-3 lg:border-t-0 lg:pt-0">
                    <div className="grid grid-cols-3 gap-4 text-right tabular-nums">
                      <div>
                        <div className="text-[11px] text-slate-500">Total</div>
                        <div className="text-sm font-bold text-slate-900">
                          {formatMoney(loan.total_repayment, settings.currencySymbol)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Paid</div>
                        <div className="text-sm font-bold text-emerald-700">
                          {formatMoney(loan.amount_paid, settings.currencySymbol)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Pending</div>
                        <div className="text-sm font-extrabold text-amber-800">
                          {formatMoney(loan.remaining_balance, settings.currencySymbol)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {nextUnpaid && (
                        <button
                          type="button"
                          onClick={() =>
                            setPaymentTarget({
                              loanId: loan.id,
                              loanTitle: loan.title,
                              personName: loan.person_name,
                              installmentId: nextUnpaid.id,
                              weekNumber: nextUnpaid.week_number,
                              suggestedAmount: nextUnpaid.remaining_amount,
                              maxAmount: loan.remaining_balance,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          Pay {periodShortTag(loan.cycle_unit, nextUnpaid.week_number)}
                        </button>
                      )}
                      <Link
                        to={`/persons/${loan.person_id}`}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        Details
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CreateLoanModal
        open={loanModalOpen}
        persons={persons}
        onClose={() => setLoanModalOpen(false)}
        onCreated={() => void load()}
      />
      <RecordPaymentModal
        open={Boolean(paymentTarget)}
        target={paymentTarget}
        onClose={() => setPaymentTarget(null)}
        onRecorded={() => void load()}
      />
    </div>
  );
}
