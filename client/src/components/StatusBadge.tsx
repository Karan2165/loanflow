import type { InstallmentStatus, LoanStatus } from '../types';

export function getInstallmentBadge(status: InstallmentStatus) {
  switch (status) {
    case 'paid':
      return {
        label: 'Paid',
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        dot: 'bg-emerald-500',
        tile: 'bg-emerald-500 text-white border-emerald-600 shadow-emerald-200/60',
        softTile: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100',
      };
    case 'overdue':
      return {
        label: 'Overdue',
        badge: 'bg-rose-50 text-rose-700 border-rose-200',
        dot: 'bg-rose-500',
        tile: 'bg-rose-500 text-white border-rose-600 shadow-rose-200/60',
        softTile: 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100',
      };
    case 'due_soon':
      return {
        label: 'Due Soon',
        badge: 'bg-blue-50 text-blue-700 border-blue-200',
        dot: 'bg-blue-500',
        tile: 'bg-blue-500 text-white border-blue-600 shadow-blue-200/60',
        softTile: 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100',
      };
    default:
      return {
        label: 'Upcoming',
        badge: 'bg-amber-50 text-amber-800 border-amber-200',
        dot: 'bg-amber-400',
        tile: 'bg-amber-400 text-amber-950 border-amber-500 shadow-amber-200/60',
        softTile: 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100',
      };
  }
}

export function StatusBadge({
  status,
  labelOverride,
}: {
  status: InstallmentStatus | LoanStatus | 'no_loans' | 'completed' | 'partial' | 'due_today';
  labelOverride?: string;
}) {
  let cls = 'bg-slate-100 text-slate-700 border-slate-200';
  let dot = 'bg-slate-400';
  let label = labelOverride || status;

  if (status === 'paid' || status === 'completed') {
    cls = 'bg-emerald-50 text-emerald-700 border-emerald-200';
    dot = 'bg-emerald-500';
    label = labelOverride || (status === 'completed' ? 'Completed' : 'Paid');
  } else if (status === 'overdue') {
    cls = 'bg-rose-50 text-rose-700 border-rose-200';
    dot = 'bg-rose-500';
    label = labelOverride || 'Overdue';
  } else if (status === 'due_soon' || status === 'due_today') {
    cls = 'bg-blue-50 text-blue-700 border-blue-200';
    dot = 'bg-blue-500';
    label = labelOverride || (status === 'due_today' ? 'Due Today' : 'Due Soon');
  } else if (status === 'upcoming' || status === 'partial') {
    cls = 'bg-amber-50 text-amber-800 border-amber-200';
    dot = 'bg-amber-400';
    label = labelOverride || (status === 'partial' ? 'Partial' : 'Upcoming');
  } else if (status === 'active') {
    cls = 'bg-teal-50 text-teal-700 border-teal-200';
    dot = 'bg-teal-500';
    label = labelOverride || 'Active';
  } else if (status === 'no_loans') {
    label = labelOverride || 'No Loans';
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
}
