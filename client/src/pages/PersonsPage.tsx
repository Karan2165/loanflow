import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Plus,
  LayoutGrid,
  List,
  RotateCw,
  ArrowRight,
  Pencil,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import type { PersonSummary } from '../types';
import { formatMoney, formatShortDate } from '../lib/format';
import { PersonFlipCard } from '../components/PersonFlipCard';
import { PersonModal } from '../components/PersonModal';
import { CreateLoanModal } from '../components/CreateLoanModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Avatar } from '../components/Avatar';
import { StatusBadge } from '../components/StatusBadge';

export function PersonsPage() {
  const { settings, refreshReminderCounts } = useSettings();
  const toast = useToast();

  const [persons, setPersons] = useState<PersonSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<PersonSummary | null>(null);
  const [loanForPerson, setLoanForPerson] = useState<PersonSummary | null>(null);
  const [deletingPerson, setDeletingPerson] = useState<PersonSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      const data = await api.get<{ persons: PersonSummary[] }>(`/persons?${qs.toString()}`);
      setPersons(data.persons);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load borrowers.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, toast]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 150);
    return () => window.clearTimeout(t);
  }, [load]);

  const handleConfirmDelete = async () => {
    if (!deletingPerson) return;
    setDeleting(true);
    try {
      await api.delete(`/persons/${deletingPerson.id}`);
      toast.success(`${deletingPerson.full_name} deleted.`);
      setDeletingPerson(null);
      await refreshReminderCounts();
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  const filters = [
    { key: 'all', label: 'All' },
    { key: 'overdue', label: 'Overdue' },
    { key: 'due_soon', label: 'Due Soon' },
    { key: 'active', label: 'Active' },
    { key: 'completed', label: 'Completed' },
    { key: 'no_loans', label: 'No Loans' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Borrowers</h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-500">
            <RotateCw className="h-3.5 w-3.5 text-teal-600" />
            Click any profile card to flip it in 3D and view its 10-week loan calendar.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingPerson(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-800"
        >
          <Plus className="h-4 w-4" />
          Add Borrower
        </button>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, or email..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-4 pl-10 text-sm outline-none transition focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-500/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {filters.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setStatusFilter(f.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === f.key
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="ml-1 flex rounded-lg bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`rounded-md p-1.5 ${viewMode === 'cards' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-500'}`}
              title="3D Flip Card View"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`rounded-md p-1.5 ${viewMode === 'list' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-500'}`}
              title="List Table View"
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-[370px] animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      ) : persons.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-14 text-center">
          <p className="text-base font-bold text-slate-800">No borrowers found</p>
          <p className="mt-1 text-sm text-slate-500">
            Try changing your search filter or add a new borrower to get started.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingPerson(null);
              setModalOpen(true);
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" />
            Add First Borrower
          </button>
        </div>
      ) : viewMode === 'cards' ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {persons.map((person) => (
            <PersonFlipCard
              key={person.id}
              person={person}
              onEdit={(p) => {
                setEditingPerson(p);
                setModalOpen(true);
              }}
              onDelete={(p) => setDeletingPerson(p)}
              onAddLoan={(p) => setLoanForPerson(p)}
            />
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Borrower</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Total Loan</th>
                  <th className="px-4 py-3 text-right font-semibold">Paid</th>
                  <th className="px-4 py-3 text-right font-semibold">Pending</th>
                  <th className="px-4 py-3 font-semibold">Next Due</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {persons.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3.5">
                      <Link to={`/persons/${p.id}`} className="flex items-center gap-3">
                        <Avatar name={p.full_name} photoPath={p.photo_path} size="sm" />
                        <div>
                          <div className="font-bold text-slate-900">{p.full_name}</div>
                          <div className="text-xs text-slate-500">{p.phone}</div>
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={p.overall_status} />
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums">
                      {formatMoney(p.total_repayment, settings.currencySymbol)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-emerald-700 tabular-nums">
                      {formatMoney(p.total_paid, settings.currencySymbol)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-slate-900 tabular-nums">
                      {formatMoney(p.pending_balance, settings.currencySymbol)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {p.next_due_date ? formatShortDate(p.next_due_date) : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => {
                            setEditingPerson(p);
                            setModalOpen(true);
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setDeletingPerson(p)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                        <Link
                          to={`/persons/${p.id}`}
                          className="ml-1 inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
                        >
                          Open <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <PersonModal
        open={modalOpen}
        person={editingPerson}
        onClose={() => setModalOpen(false)}
        onSaved={() => void load()}
      />
      <CreateLoanModal
        open={Boolean(loanForPerson)}
        personId={loanForPerson?.id}
        onClose={() => setLoanForPerson(null)}
        onCreated={() => void load()}
      />
      <ConfirmDialog
        open={Boolean(deletingPerson)}
        title={`Delete ${deletingPerson?.full_name}?`}
        description="This will permanently delete this borrower along with all their loans, 10-week calendars, payment history, and reminders."
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeletingPerson(null)}
      />
    </div>
  );
}
