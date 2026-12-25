import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Wallet,
  TrendingUp,
  Clock,
  Bell,
  Plus,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { api } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import type { DashboardData, PersonSummary } from '../types';
import { formatMoney, formatShortDate, relativeDueLabel } from '../lib/format';
import { periodLabel, periodShortTag } from '../lib/calculator';
import { Avatar } from '../components/Avatar';
import { StatusBadge } from '../components/StatusBadge';
import { PersonModal } from '../components/PersonModal';
import { CreateLoanModal } from '../components/CreateLoanModal';
import { RecordPaymentModal, type PaymentTarget } from '../components/RecordPaymentModal';

const STATUS_COLORS: Record<string, string> = {
  paid: '#10b981',
  due_soon: '#3b82f6',
  upcoming: '#f59e0b',
  overdue: '#f43f5e',
};

export function DashboardPage() {
  const { settings, refreshReminderCounts } = useSettings();
  const toast = useToast();

  const [data, setData] = useState<DashboardData | null>(null);
  const [persons, setPersons] = useState<PersonSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [personModalOpen, setPersonModalOpen] = useState(false);
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<PaymentTarget | null>(null);

  const load = useCallback(async () => {
    try {
      const [dash, pers] = await Promise.all([
        api.get<DashboardData>('/dashboard'),
        api.get<{ persons: PersonSummary[] }>('/persons'),
      ]);
      setData(dash);
      setPersons(pers.persons);
      await refreshReminderCounts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [refreshReminderCounts, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="h-72 animate-pulse rounded-2xl bg-slate-200 lg:col-span-2" />
          <div className="h-72 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { kpis, reminderCounts, statusBreakdown, weeklyTrend, upcomingInstallments, recentPayments } =
    data;

  const kpiCards = [
    {
      label: 'Total Loan Value',
      value: formatMoney(kpis.totalRepayment, settings.currencySymbol),
      sub: `Principal ${formatMoney(kpis.totalPrincipal, settings.currencySymbol)} • Int. ${formatMoney(kpis.totalInterest, settings.currencySymbol)}`,
      icon: Wallet,
      accent: 'bg-teal-50 text-teal-700',
    },
    {
      label: 'Collected Payments',
      value: formatMoney(kpis.totalCollected, settings.currencySymbol),
      sub: `${kpis.collectionRate}% of total repayment collected`,
      icon: TrendingUp,
      accent: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Pending Balance',
      value: formatMoney(kpis.totalPending, settings.currencySymbol),
      sub: `${kpis.activeLoans} active • ${kpis.overdueLoans} overdue loans`,
      icon: Clock,
      accent: kpis.overdueLoans > 0 ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Registered Borrowers',
      value: String(kpis.totalPersons),
      sub: `${kpis.totalLoans} total loans (${kpis.completedLoans} completed)`,
      icon: Users,
      accent: 'bg-blue-50 text-blue-700',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Dashboard</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Overview of loans, weekly collections, pending balances, and active reminders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPersonModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-xs hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" />
            Add Borrower
          </button>
          <button
            type="button"
            onClick={() => setLoanModalOpen(true)}
            disabled={persons.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            New Loan
          </button>
        </div>
      </div>

      {/* Urgent Reminder Banner */}
      {reminderCounts.total > 0 && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-3.5 ${
            reminderCounts.overdue > 0
              ? 'border-rose-200 bg-rose-50 text-rose-900'
              : 'border-blue-200 bg-blue-50 text-blue-900'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                reminderCounts.overdue > 0
                  ? 'bg-rose-500 text-white'
                  : 'bg-blue-500 text-white'
              }`}
            >
              {reminderCounts.overdue > 0 ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <Bell className="h-5 w-5" />
              )}
            </div>
            <div className="text-sm">
              <span className="font-bold">
                {reminderCounts.overdue > 0
                  ? `${reminderCounts.overdue} overdue`
                  : `${reminderCounts.dueToday + reminderCounts.dueSoon} upcoming`}
              </span>{' '}
              payment reminder{reminderCounts.total === 1 ? '' : 's'} need attention
              {reminderCounts.dueToday > 0 && ` • ${reminderCounts.dueToday} due today`}
              {reminderCounts.dueSoon > 0 && ` • ${reminderCounts.dueSoon} due soon`}
            </div>
          </div>
          <Link
            to="/reminders"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-slate-900 shadow-xs ring-1 ring-slate-200 hover:bg-slate-50"
          >
            Open Reminders
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {card.label}
              </div>
              <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.accent}`}>
                <card.icon className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">
              {card.value}
            </div>
            <div className="mt-1 text-xs text-slate-500">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Analytics Charts */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Weekly Cashflow Trend</h2>
              <p className="text-xs text-slate-500">Scheduled vs. collected installments</p>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-slate-200" />
                Scheduled
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-teal-600" />
                Collected
              </span>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyTrend} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={52} />
                <Tooltip
                  formatter={(value: number) => formatMoney(value, settings.currencySymbol)}
                  labelFormatter={(label, payload) =>
                    `${label} (${payload?.[0]?.payload?.range || ''})`
                  }
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 10px 25px rgba(0,0,0,0.08)',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="scheduled" fill="#e2e8f0" radius={[6, 6, 0, 0]} maxBarSize={32} />
                <Bar dataKey="collected" fill="#0d9488" radius={[6, 6, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">Installment Health</h2>
          <p className="text-xs text-slate-500">Breakdown across all 10-week schedules</p>
          <div className="mt-2 h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusBreakdown.filter((s) => s.count > 0)}
                  dataKey="count"
                  nameKey="label"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {statusBreakdown
                    .filter((s) => s.count > 0)
                    .map((entry) => (
                      <Cell key={entry.status} fill={STATUS_COLORS[entry.status]} />
                    ))}
                </Pie>
                <Tooltip
                  formatter={(value: number, name: string) => [`${value} weeks`, name]}
                  contentStyle={{ borderRadius: 10, fontSize: 12 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {statusBreakdown.map((item) => (
              <div
                key={item.status}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
              >
                <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: STATUS_COLORS[item.status] }}
                  />
                  {item.label}
                </span>
                <span className="font-bold text-slate-900 tabular-nums">{item.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Upcoming Due Payments & Recent Collections */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/90 bg-white shadow-xs lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Upcoming &amp; Overdue Payments</h2>
              <p className="text-xs text-slate-500">Click Mark Paid to confirm and update schedules instantly</p>
            </div>
            <Link to="/reminders" className="text-xs font-bold text-teal-700 hover:underline">
              View All
            </Link>
          </div>

          <div className="divide-y divide-slate-100">
            {upcomingInstallments.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-10 text-center text-sm text-slate-500">
                <CheckCircle2 className="mb-2 h-8 w-8 text-emerald-500" />
                All installments are currently settled!
              </div>
            ) : (
              upcomingInstallments.slice(0, 6).map((item) => (
                <div
                  key={item.installment_id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70"
                >
                  <Link
                    to={`/persons/${item.person_id}`}
                    className="flex min-w-0 items-center gap-3"
                  >
                    <Avatar name={item.person_name} photoPath={item.person_photo} size="sm" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-bold text-slate-900">
                          {item.person_name}
                        </span>
                        <StatusBadge status={item.status} />
                      </div>
                      <div className="text-xs text-slate-500">
                        {item.loan_title} •{' '}
                        {periodLabel(item.cycle_unit, item.week_number, item.installment_count)} • Due{' '}
                        {formatShortDate(item.due_date)} ({relativeDueLabel(item.days_until_due)})
                      </div>
                    </div>
                  </Link>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                        {formatMoney(item.remaining_amount, settings.currencySymbol)}
                      </div>
                      {item.amount_paid > 0 && (
                        <div className="text-[10px] font-medium text-emerald-700">
                          Paid {formatMoney(item.amount_paid, settings.currencySymbol)}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPaymentTarget({
                          loanId: item.loan_id,
                          loanTitle: item.loan_title,
                          personName: item.person_name,
                          installmentId: item.installment_id,
                          weekNumber: item.week_number,
                          suggestedAmount: item.remaining_amount,
                        })
                      }
                      className="rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-teal-800"
                    >
                      Mark Paid
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Payments */}
        <div className="rounded-2xl border border-slate-200/90 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-base font-bold text-slate-900">Recent Payments</h2>
            <Link to="/payments" className="text-xs font-bold text-teal-700 hover:underline">
              History
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {recentPayments.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No payments recorded yet.</div>
            ) : (
              recentPayments.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 px-5 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900">
                      {p.person_name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {periodShortTag(p.cycle_unit, p.week_number)} • {p.payment_method} • {formatShortDate(p.payment_date)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-emerald-700 tabular-nums">
                      +{formatMoney(p.amount, settings.currencySymbol)}
                    </div>
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      Bal {formatMoney(p.balance_after, settings.currencySymbol)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <PersonModal
        open={personModalOpen}
        onClose={() => setPersonModalOpen(false)}
        onSaved={() => void load()}
      />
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
