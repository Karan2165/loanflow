import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Phone,
  Check,
} from 'lucide-react';
import { api } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import type { ReminderCounts, ReminderItem } from '../types';
import { formatDate, formatMoney, relativeDueLabel } from '../lib/format';
import { periodLabel } from '../lib/calculator';
import { Avatar } from '../components/Avatar';
import { StatusBadge } from '../components/StatusBadge';
import { RecordPaymentModal, type PaymentTarget } from '../components/RecordPaymentModal';

export function RemindersPage() {
  const { settings, refreshReminderCounts } = useSettings();
  const toast = useToast();

  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [counts, setCounts] = useState<ReminderCounts>({
    overdue: 0,
    dueToday: 0,
    dueSoon: 0,
    total: 0,
  });
  const [statusFilter, setStatusFilter] = useState('active');
  const [typeFilter, setTypeFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<PaymentTarget | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (typeFilter !== 'all') qs.set('type', typeFilter);
      const data = await api.get<{ reminders: ReminderItem[]; counts: ReminderCounts }>(
        `/reminders?${qs.toString()}`
      );
      setReminders(data.reminders);
      setCounts(data.counts);
      await refreshReminderCounts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load reminders.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, refreshReminderCounts, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await api.post<{ createdOrUpdated: number; resolved: number }>('/reminders/sync');
      toast.success(
        `Reminders synced (${res.createdOrUpdated} checked, ${res.resolved} resolved).`
      );
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleAck = async (id: number) => {
    try {
      await api.post(`/reminders/${id}/acknowledge`);
      toast.info('Reminder marked as acknowledged.');
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Reminders &amp; Notifications
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Automated hourly checks for due-soon ({settings.reminderDaysBefore} days ahead), due-today, and overdue installments.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSync()}
          disabled={syncing}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 shadow-xs hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Checking...' : 'Check Now'}
        </button>
      </div>

      {/* Summary Counters */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex items-center gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500 text-white">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-semibold uppercase text-rose-700">Overdue</div>
            <div className="text-2xl font-extrabold text-rose-900 tabular-nums">{counts.overdue}</div>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-2xl border border-blue-200 bg-blue-50 p-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500 text-white">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-semibold uppercase text-blue-700">Due Today</div>
            <div className="text-2xl font-extrabold text-blue-900 tabular-nums">{counts.dueToday}</div>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-400 text-amber-950">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-semibold uppercase text-amber-800">Due Soon</div>
            <div className="text-2xl font-extrabold text-amber-950 tabular-nums">{counts.dueSoon}</div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {(['active', 'acknowledged', 'resolved', 'all'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                statusFilter === s
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'all', label: 'All Types' },
            { key: 'overdue', label: 'Overdue' },
            { key: 'due_today', label: 'Due Today' },
            { key: 'due_soon', label: 'Due Soon' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTypeFilter(t.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                typeFilter === t.key
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Reminder List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      ) : reminders.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white p-14 text-center">
          <CheckCircle2 className="mb-3 h-10 w-10 text-emerald-500" />
          <p className="text-base font-bold text-slate-900">All caught up!</p>
          <p className="mt-1 text-sm text-slate-500">
            No {statusFilter !== 'all' ? statusFilter : ''} reminders found for this filter.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {reminders.map((r) => (
            <div
              key={r.id}
              className={`rounded-2xl border bg-white p-5 shadow-xs ${
                r.status === 'resolved'
                  ? 'border-slate-200 opacity-75'
                  : r.reminder_type === 'overdue'
                    ? 'border-rose-200'
                    : r.reminder_type === 'due_today'
                      ? 'border-blue-200'
                      : 'border-amber-200'
              }`}
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3.5 min-w-0">
                  <Avatar name={r.person_name} photoPath={r.person_photo} size="md" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/persons/${r.person_id}`}
                        className="text-sm font-bold text-slate-900 hover:text-teal-700"
                      >
                        {r.person_name}
                      </Link>
                      <StatusBadge
                        status={r.status === 'resolved' ? 'completed' : r.reminder_type}
                        labelOverride={r.status === 'resolved' ? 'Resolved' : undefined}
                      />
                      <span className="text-xs font-medium text-slate-500">
                        {periodLabel(r.cycle_unit, r.week_number)} • {relativeDueLabel(r.days_until_due)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{r.message}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-500">
                      <a
                        href={`tel:${r.person_phone}`}
                        className="inline-flex items-center gap-1 text-teal-700 hover:underline"
                      >
                        <Phone className="h-3 w-3" />
                        {r.person_phone}
                      </a>
                      <span>Due: {formatDate(r.due_date)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                  <div className="text-lg font-extrabold text-slate-900 tabular-nums">
                    {formatMoney(r.amount_due, settings.currencySymbol)}
                  </div>
                  {r.status !== 'resolved' && (
                    <div className="flex items-center gap-2">
                      {r.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => void handleAck(r.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Acknowledge
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setPaymentTarget({
                            loanId: r.loan_id,
                            loanTitle: r.loan_title,
                            personName: r.person_name,
                            installmentId: r.installment_id,
                            weekNumber: r.week_number,
                            suggestedAmount: r.amount_due,
                          })
                        }
                        className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                      >
                        Mark as Paid
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <RecordPaymentModal
        open={Boolean(paymentTarget)}
        target={paymentTarget}
        onClose={() => setPaymentTarget(null)}
        onRecorded={() => void load()}
      />
    </div>
  );
}
