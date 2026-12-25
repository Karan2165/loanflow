import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  Pencil,
  Trash2,
  Phone,
  Mail,
  MapPin,
  Download,
  CreditCard,
  Info,
} from 'lucide-react';
import { api, downloadFile } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import type { LoanRow, PaymentRecord, PersonSummary } from '../types';
import { formatDate, formatMoney } from '../lib/format';
import { periodLabel } from '../lib/calculator';
import { useAuth } from '../context/AuthContext';
import { Avatar } from '../components/Avatar';
import { StatusBadge } from '../components/StatusBadge';
import { WeekCalendar } from '../components/WeekCalendar';
import { PersonModal } from '../components/PersonModal';
import { CreateLoanModal } from '../components/CreateLoanModal';
import { RecordPaymentModal, type PaymentTarget } from '../components/RecordPaymentModal';
import { ConfirmDialog } from '../components/ConfirmDialog';

export function PersonDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { settings, refreshReminderCounts } = useSettings();
  const { admin } = useAuth();
  const isOwner = admin?.role !== 'staff';
  const toast = useToast();

  const [person, setPerson] = useState<PersonSummary | null>(null);
  const [loans, setLoans] = useState<LoanRow[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [activeLoanId, setActiveLoanId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const [editOpen, setEditOpen] = useState(false);
  const [newLoanOpen, setNewLoanOpen] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<PaymentTarget | null>(null);
  const [deletePersonOpen, setDeletePersonOpen] = useState(false);
  const [deleteLoanTarget, setDeleteLoanTarget] = useState<LoanRow | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.get<{
        person: PersonSummary;
        loans: LoanRow[];
        payments: PaymentRecord[];
      }>(`/persons/${id}`);
      setPerson(data.person);
      setLoans(data.loans);
      setPayments(data.payments);
      setActiveLoanId((prev) =>
        prev && data.loans.some((l) => l.id === prev) ? prev : (data.loans[0]?.id ?? null)
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Borrower not found.');
      navigate('/persons');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeLoan = loans.find((l) => l.id === activeLoanId) || loans[0] || null;

  const handleDeletePerson = async () => {
    if (!person) return;
    try {
      await api.delete(`/persons/${person.id}`);
      toast.success('Borrower deleted.');
      await refreshReminderCounts();
      navigate('/persons');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete.');
    }
  };

  const handleDeleteLoan = async () => {
    if (!deleteLoanTarget) return;
    try {
      await api.delete(`/loans/${deleteLoanTarget.id}`);
      toast.success('Loan deleted.');
      setDeleteLoanTarget(null);
      await refreshReminderCounts();
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete loan.');
    }
  };

  if (loading || !person) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-80 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/persons"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Borrowers
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit Profile
          </button>
          {isOwner && (
            <button
              type="button"
              onClick={() => setDeletePersonOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          )}
          <button
            type="button"
            onClick={() => setNewLoanOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" />
            Add New Loan
          </button>
        </div>
      </div>

      {/* Person Profile Banner */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <Avatar name={person.full_name} photoPath={person.photo_path} size="xl" />
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-slate-900">{person.full_name}</h1>
                <StatusBadge status={person.overall_status} />
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" />
                  {person.phone}
                </span>
                {person.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5" />
                    {person.email}
                  </span>
                )}
                {person.address && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {person.address}
                  </span>
                )}
              </div>
              {person.notes && (
                <p className="mt-2 max-w-xl text-xs text-slate-600">{person.notes}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200/70">
              <div className="text-[11px] font-medium text-slate-500">Total Principal</div>
              <div className="mt-0.5 text-base font-extrabold text-slate-900 tabular-nums">
                {formatMoney(person.total_principal, settings.currencySymbol)}
              </div>
            </div>
            <div className="rounded-xl bg-teal-50 px-4 py-3 ring-1 ring-teal-200/70">
              <div className="text-[11px] font-medium text-teal-800">Total Interest</div>
              <div className="mt-0.5 text-base font-extrabold text-teal-800 tabular-nums">
                {formatMoney(person.total_interest, settings.currencySymbol)}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-200/70">
              <div className="text-[11px] font-medium text-emerald-800">Amount Paid</div>
              <div className="mt-0.5 text-base font-extrabold text-emerald-800 tabular-nums">
                {formatMoney(person.total_paid, settings.currencySymbol)}
              </div>
            </div>
            <div className="rounded-xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200/70">
              <div className="text-[11px] font-medium text-amber-800">Remaining</div>
              <div className="mt-0.5 text-base font-extrabold text-amber-900 tabular-nums">
                {formatMoney(person.pending_balance, settings.currencySymbol)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Loans Tabs & Active 10-Week Calendar */}
      {loans.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-base font-bold text-slate-800">No loans yet for {person.full_name}</p>
          <p className="mt-1 text-sm text-slate-500">
            Create a 10-week loan to automatically generate the repayment calendar and interest breakdown.
          </p>
          <button
            type="button"
            onClick={() => setNewLoanOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" />
            Create First Loan
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Loan Selector Pills (Multi-loan support) */}
          <div className="flex flex-wrap items-center gap-2">
            {loans.map((loan) => (
              <button
                key={loan.id}
                type="button"
                onClick={() => setActiveLoanId(loan.id)}
                className={`flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-left text-xs font-bold transition ${
                  activeLoan?.id === loan.id
                    ? 'border-teal-600 bg-teal-700 text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{loan.title}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                    activeLoan?.id === loan.id
                      ? 'bg-white/20 text-white'
                      : loan.status === 'overdue'
                        ? 'bg-rose-100 text-rose-700'
                        : loan.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-teal-100 text-teal-800'
                  }`}
                >
                  {loan.paid_weeks}/{loan.installment_count || 10}{' '}
                  {loan.cycle_unit === 'month' ? 'mo' : loan.cycle_unit === 'day' ? 'inst' : 'wks'}
                </span>
              </button>
            ))}
          </div>

          {/* Active Loan Card */}
          {activeLoan && (
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-xl font-extrabold text-slate-900">{activeLoan.title}</h2>
                    <StatusBadge status={activeLoan.status} />
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    Cycle:{' '}
                    <span className="font-semibold text-teal-700">
                      {activeLoan.cycle_label || '10 Weeks'}
                    </span>{' '}
                    • Start: {formatDate(activeLoan.start_date)} • End:{' '}
                    {formatDate(activeLoan.end_date)} • Method:{' '}
                    <span className="capitalize font-semibold text-slate-700">
                      {activeLoan.interest_method}
                    </span>{' '}
                    ({activeLoan.interest_rate}%{' '}
                    {activeLoan.rate_basis === 'per_cycle'
                      ? 'per full cycle'
                      : activeLoan.rate_basis === 'per_period'
                        ? 'per installment'
                        : activeLoan.rate_basis === 'per_week'
                          ? 'per week'
                          : activeLoan.rate_basis === 'per_month'
                            ? 'per month'
                            : 'annual'}
                    )
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeLoan.remaining_balance > 0.01 && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = activeLoan.installments?.find((i) => i.status !== 'paid');
                        setPaymentTarget({
                          loanId: activeLoan.id,
                          loanTitle: activeLoan.title,
                          personName: person.full_name,
                          installmentId: next?.id,
                          weekNumber: next?.week_number,
                          suggestedAmount: next?.remaining_amount ?? activeLoan.remaining_balance,
                          maxAmount: activeLoan.remaining_balance,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
                    >
                      <CreditCard className="h-4 w-4" />
                      Record Payment
                    </button>
                  )}
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => setDeleteLoanTarget(activeLoan)}
                      className="rounded-xl border border-slate-200 p-2 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete this loan"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Financial Breakdown Row */}
              <div className="my-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
                  <div className="text-[11px] text-slate-500">Loan Amount</div>
                  <div className="mt-0.5 text-sm font-extrabold text-slate-900 tabular-nums">
                    {formatMoney(activeLoan.principal_amount, settings.currencySymbol)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
                  <div className="text-[11px] text-slate-500">Total Interest</div>
                  <div className="mt-0.5 text-sm font-extrabold text-teal-700 tabular-nums">
                    {formatMoney(activeLoan.total_interest, settings.currencySymbol)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
                  <div className="text-[11px] text-slate-500">Total Repayment</div>
                  <div className="mt-0.5 text-sm font-extrabold text-slate-900 tabular-nums">
                    {formatMoney(activeLoan.total_repayment, settings.currencySymbol)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
                  <div className="text-[11px] text-slate-500">
                    {activeLoan.installment_count === 1
                      ? 'Single Due'
                      : activeLoan.cycle_unit === 'month'
                        ? 'Monthly Amount'
                        : activeLoan.cycle_unit === 'day'
                          ? 'Per Installment'
                          : 'Weekly Amount'}
                  </div>
                  <div className="mt-0.5 text-sm font-extrabold text-blue-700 tabular-nums">
                    {formatMoney(activeLoan.weekly_installment, settings.currencySymbol)}
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-200/70">
                  <div className="text-[11px] text-emerald-800">Already Paid</div>
                  <div className="mt-0.5 text-sm font-extrabold text-emerald-800 tabular-nums">
                    {formatMoney(activeLoan.amount_paid, settings.currencySymbol)}
                  </div>
                </div>
                <div className="rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200/70">
                  <div className="text-[11px] text-amber-800">Remaining Balance</div>
                  <div className="mt-0.5 text-sm font-extrabold text-amber-900 tabular-nums">
                    {formatMoney(activeLoan.remaining_balance, settings.currencySymbol)}
                  </div>
                </div>
              </div>

              {activeLoan.notes && (
                <div className="mb-5 flex items-center gap-2 rounded-xl bg-slate-50 px-3.5 py-2 text-xs text-slate-600 ring-1 ring-slate-200/60">
                  <Info className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>{activeLoan.notes}</span>
                </div>
              )}

              {/* Interactive Dynamic Repayment Calendar */}
              {activeLoan.installments && (
                <WeekCalendar
                  installments={activeLoan.installments}
                  cycleUnit={activeLoan.cycle_unit || 'week'}
                  cycleLabel={activeLoan.cycle_label || '10 Weeks'}
                  onRecordPayment={(inst) =>
                    setPaymentTarget({
                      loanId: activeLoan.id,
                      loanTitle: activeLoan.title,
                      personName: person.full_name,
                      installmentId: inst.id,
                      weekNumber: inst.week_number,
                      suggestedAmount: inst.remaining_amount,
                      maxAmount: activeLoan.remaining_balance,
                    })
                  }
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* Payment History for this Borrower */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Payment History</h2>
            <p className="text-xs text-slate-500">
              Complete record of payments made by {person.full_name}
            </p>
          </div>
          {payments.length > 0 && (
            <button
              type="button"
              onClick={() =>
                void downloadFile(
                  `/payments/export?personId=${person.id}`,
                  `${person.full_name.replace(/\s+/g, '_')}_payments.csv`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download CSV
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          {payments.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No payments recorded for this borrower yet.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Loan</th>
                  <th className="px-4 py-3 font-semibold">Week</th>
                  <th className="px-4 py-3 font-semibold">Method</th>
                  <th className="px-4 py-3 text-right font-semibold">Received</th>
                  <th className="px-4 py-3 text-right font-semibold">Balance After</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-medium text-slate-700">
                      {formatDate(p.payment_date)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{p.loan_title}</td>
                    <td className="px-4 py-3 font-semibold text-slate-800">
                      {periodLabel(p.cycle_unit, p.week_number)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                        {p.payment_method}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">
                      {formatMoney(p.amount, settings.currencySymbol)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {formatMoney(p.balance_after, settings.currencySymbol)}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <PersonModal
        open={editOpen}
        person={person}
        onClose={() => setEditOpen(false)}
        onSaved={() => void load()}
      />
      <CreateLoanModal
        open={newLoanOpen}
        personId={person.id}
        onClose={() => setNewLoanOpen(false)}
        onCreated={(loan) => {
          setActiveLoanId(loan.id);
          void load();
        }}
      />
      <RecordPaymentModal
        open={Boolean(paymentTarget)}
        target={paymentTarget}
        onClose={() => setPaymentTarget(null)}
        onRecorded={() => void load()}
      />
      <ConfirmDialog
        open={deletePersonOpen}
        title={`Delete ${person.full_name}?`}
        description="All loans, installments, payment history, and reminders for this borrower will be permanently deleted."
        onConfirm={() => void handleDeletePerson()}
        onCancel={() => setDeletePersonOpen(false)}
      />
      <ConfirmDialog
        open={Boolean(deleteLoanTarget)}
        title={`Delete "${deleteLoanTarget?.title}"?`}
        description="All 10 weekly installments and payments linked to this loan will be removed."
        onConfirm={() => void handleDeleteLoan()}
        onCancel={() => setDeleteLoanTarget(null)}
      />
    </div>
  );
}
