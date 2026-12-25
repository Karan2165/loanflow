import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Printer, Search, Trash2 } from 'lucide-react';
import { api, downloadFile } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import type { PaymentRecord } from '../types';
import { formatDate, formatMoney } from '../lib/format';
import { periodLabel } from '../lib/calculator';
import { useAuth } from '../context/AuthContext';
import { Avatar } from '../components/Avatar';
import { StatusBadge } from '../components/StatusBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';

export function PaymentsPage() {
  const { settings, refreshReminderCounts } = useSettings();
  const { admin } = useAuth();
  const isOwner = admin?.role !== 'staff';
  const toast = useToast();

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [method, setMethod] = useState('all');
  const [status, setStatus] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [deleting, setDeleting] = useState<PaymentRecord | null>(null);

  const buildQuery = useCallback(() => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (method !== 'all') qs.set('method', method);
    if (status !== 'all') qs.set('status', status);
    if (dateFrom) qs.set('dateFrom', dateFrom);
    if (dateTo) qs.set('dateTo', dateTo);
    return qs.toString();
  }, [search, method, status, dateFrom, dateTo]);

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ payments: PaymentRecord[] }>(`/payments?${buildQuery()}`);
      setPayments(data.payments);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load payment history.');
    } finally {
      setLoading(false);
    }
  }, [buildQuery, toast]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 150);
    return () => window.clearTimeout(t);
  }, [load]);

  const totalReceived = payments.reduce((sum, p) => sum + p.amount, 0);

  const handleDownloadCsv = async () => {
    try {
      await downloadFile(`/payments/export?${buildQuery()}`, 'payment_report.csv');
      toast.success('Payment report CSV downloaded.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await api.delete(`/payments/${deleting.id}`);
      toast.success('Payment reversed and loan balance recalculated.');
      setDeleting(null);
      await refreshReminderCounts();
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Payment History</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            View, filter, print, and download complete borrower payment reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            Print Report
          </button>
          <button
            type="button"
            onClick={() => void handleDownloadCsv()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-800"
          >
            <Download className="h-4 w-4" />
            Download CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5 no-print">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search borrower, loan, or reference..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-4 pl-10 text-sm outline-none focus:border-teal-500 focus:bg-white"
          />
        </div>
        <select
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-teal-500"
        >
          <option value="all">All Methods</option>
          <option value="Cash">Cash</option>
          <option value="UPI">UPI</option>
          <option value="Bank Transfer">Bank Transfer</option>
          <option value="Card">Card</option>
          <option value="Cheque">Cheque</option>
          <option value="Other">Other</option>
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          title="From date"
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-teal-500"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          title="To date"
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-teal-500"
        />
      </div>

      {/* Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-slate-900 to-teal-950 px-6 py-4 text-white">
        <div>
          <div className="text-xs font-medium text-teal-300">Filtered Collection Total</div>
          <div className="mt-0.5 text-2xl font-extrabold tabular-nums">
            {formatMoney(totalReceived, settings.currencySymbol)}
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs font-semibold">
          <span>{payments.length} payment record{payments.length === 1 ? '' : 's'}</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs text-white ring-1 ring-white/20 outline-none no-print"
          >
            <option value="all" className="text-slate-900">All Status</option>
            <option value="completed" className="text-slate-900">Completed</option>
            <option value="partial" className="text-slate-900">Partial</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="h-48 animate-pulse bg-slate-100" />
          ) : payments.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              No payment records match your filter criteria.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Borrower</th>
                  <th className="px-4 py-3 font-semibold">Loan</th>
                  <th className="px-4 py-3 font-semibold">Week</th>
                  <th className="px-4 py-3 font-semibold">Method</th>
                  <th className="px-4 py-3 text-right font-semibold">Received</th>
                  <th className="px-4 py-3 text-right font-semibold">Balance After</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold no-print">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-700 whitespace-nowrap">
                      {formatDate(p.payment_date)}
                    </td>
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/persons/${p.person_id}`}
                        className="flex items-center gap-2.5 hover:text-teal-700"
                      >
                        <Avatar
                          name={p.person_name || 'Borrower'}
                          photoPath={p.person_photo}
                          size="xs"
                        />
                        <span className="font-bold text-slate-900">{p.person_name}</span>
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{p.loan_title}</td>
                    <td className="px-4 py-3.5 font-semibold text-slate-800">
                      {periodLabel(p.cycle_unit, p.week_number)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                        {p.payment_method}
                      </span>
                      {p.reference_no && (
                        <div className="mt-0.5 text-[10px] text-slate-400">{p.reference_no}</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-emerald-700">
                      {formatMoney(p.amount, settings.currencySymbol)}
                    </td>
                    <td className="px-4 py-3.5 text-right text-slate-600">
                      {formatMoney(p.balance_after, settings.currencySymbol)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right no-print">
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => setDeleting(p)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Reverse / delete payment"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Reverse this payment?"
        description={`Deleting this ${formatMoney(deleting?.amount, settings.currencySymbol)} payment (Week ${deleting?.week_number}) will automatically reopen the week and recalculate the loan's remaining balance.`}
        confirmLabel="Reverse Payment"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
