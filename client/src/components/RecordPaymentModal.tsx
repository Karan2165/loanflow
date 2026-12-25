import { useEffect, useState, type FormEvent } from 'react';
import { CreditCard, X } from 'lucide-react';
import { api } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { formatMoney, todayInputDate } from '../lib/format';

export interface PaymentTarget {
  loanId: number;
  loanTitle?: string;
  personName?: string;
  installmentId?: number;
  weekNumber?: number;
  suggestedAmount: number;
  maxAmount?: number;
}

const METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Card', 'Cheque', 'Other'] as const;

export function RecordPaymentModal({
  open,
  target,
  onClose,
  onRecorded,
}: {
  open: boolean;
  target: PaymentTarget | null;
  onClose: () => void;
  onRecorded: () => void;
}) {
  const { settings, refreshReminderCounts } = useSettings();
  const toast = useToast();

  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayInputDate());
  const [method, setMethod] = useState<(typeof METHODS)[number]>('UPI');
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && target) {
      setAmount(String(target.suggestedAmount.toFixed(2).replace(/\.00$/, '')));
      setPaymentDate(todayInputDate());
      setMethod('UPI');
      setReferenceNo('');
      setNotes('');
      setError('');
    }
  }, [open, target]);

  if (!open || !target) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.post('/payments', {
        loanId: target.loanId,
        installmentId: target.installmentId,
        weekNumber: target.weekNumber,
        amount: Number(amount),
        paymentDate,
        paymentMethod: method,
        referenceNo: referenceNo.trim() || null,
        notes: notes.trim() || null,
      });
      await refreshReminderCounts();
      toast.success('Payment recorded! Calendar and balance updated.');
      onRecorded();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <CreditCard className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Record Payment</h2>
              <p className="text-xs text-slate-500">
                {target.personName ? `${target.personName} • ` : ''}
                {target.weekNumber ? `Week ${target.weekNumber}` : target.loanTitle || 'Loan'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">
                Amount Received ({settings.currencySymbol}) *
              </label>
              <button
                type="button"
                onClick={() => setAmount(String(target.suggestedAmount))}
                className="text-[11px] font-bold text-teal-700 hover:underline"
              >
                Full week ({formatMoney(target.suggestedAmount, settings.currencySymbol)})
              </button>
            </div>
            <input
              required
              type="number"
              min="0.01"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-base font-bold text-slate-900 tabular-nums outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
            />
            {target.maxAmount !== undefined && (
              <p className="mt-1 text-[11px] text-slate-500">
                Total loan balance remaining: {formatMoney(target.maxAmount, settings.currencySymbol)}. Extra amount automatically applies to the next unpaid week.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Payment Date *
              </label>
              <input
                required
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Payment Method
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as (typeof METHODS)[number])}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium outline-none focus:border-teal-500"
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Reference / Transaction ID (optional)
            </label>
            <input
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder="e.g. UPI-123456789"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Notes (optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any collection remarks..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving ? 'Confirming...' : 'Confirm Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
