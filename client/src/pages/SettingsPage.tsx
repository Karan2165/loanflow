import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ShieldCheck,
  Database,
  Download,
  Save,
  HardDriveDownload,
  Sliders,
  Users,
  UserPlus,
  KeyRound,
  Trash2,
  Power,
  Smartphone,
} from 'lucide-react';
import { api, downloadFile } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import type { AdminRole, AdminUserRow, AppSettings, AuditLogRow, BackupFileInfo, CycleUnit } from '../types';
import { formatBytes } from '../lib/format';
import { InstallAppButton } from '../components/InstallAppButton';
import { ConfirmDialog } from '../components/ConfirmDialog';

export function SettingsPage() {
  const { admin, setAdmin } = useAuth();
  const isOwner = admin?.role !== 'staff';
  const { settings, setSettings, refreshReminderCounts } = useSettings();
  const toast = useToast();

  // App Settings
  const [orgName, setOrgName] = useState(settings.organizationName);
  const [currencySymbol, setCurrencySymbol] = useState(settings.currencySymbol);
  const [currencyCode, setCurrencyCode] = useState(settings.currencyCode);
  const [reminderDays, setReminderDays] = useState(String(settings.reminderDaysBefore));
  const [defaultRate, setDefaultRate] = useState(String(settings.defaultInterestRate));
  const [defaultMethod, setDefaultMethod] = useState<'flat' | 'reducing'>(
    settings.defaultInterestMethod
  );
  const [defaultCycleUnit, setDefaultCycleUnit] = useState<CycleUnit>(
    settings.defaultCycleUnit || 'week'
  );
  const [defaultInstallmentCount, setDefaultInstallmentCount] = useState(
    String(settings.defaultInstallmentCount || 10)
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // Admin Profile & Password
  const [profileName, setProfileName] = useState(admin?.name || '');
  const [profileEmail, setProfileEmail] = useState(admin?.email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Team Management (Owner only)
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<AdminRole>('staff');
  const [creatingUser, setCreatingUser] = useState(false);
  const [resetTarget, setResetTarget] = useState<AdminUserRow | null>(null);
  const [resetPwValue, setResetPwValue] = useState('');
  const [deleteUserTarget, setDeleteUserTarget] = useState<AdminUserRow | null>(null);

  // Backups & Logs (Owner only)
  const [backups, setBackups] = useState<BackupFileInfo[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [creatingBackup, setCreatingBackup] = useState(false);

  useEffect(() => {
    setOrgName(settings.organizationName);
    setCurrencySymbol(settings.currencySymbol);
    setCurrencyCode(settings.currencyCode);
    setReminderDays(String(settings.reminderDaysBefore));
    setDefaultRate(String(settings.defaultInterestRate));
    setDefaultMethod(settings.defaultInterestMethod);
    setDefaultCycleUnit(settings.defaultCycleUnit || 'week');
    setDefaultInstallmentCount(String(settings.defaultInstallmentCount || 10));
  }, [settings]);

  const loadMeta = useCallback(async () => {
    if (!isOwner) return;
    try {
      const [uRes, bRes, lRes] = await Promise.all([
        api.get<{ users: AdminUserRow[] }>('/users'),
        api.get<{ backups: BackupFileInfo[] }>('/backups'),
        api.get<{ logs: AuditLogRow[] }>('/settings/audit-logs'),
      ]);
      setUsers(uRes.users);
      setBackups(bRes.backups);
      setLogs(lRes.logs);
    } catch {
      // ignore
    }
  }, [isOwner]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await api.put<{ settings: AppSettings }>('/settings', {
        organizationName: orgName.trim(),
        currencySymbol: currencySymbol.trim(),
        currencyCode: currencyCode.trim().toUpperCase(),
        reminderDaysBefore: Number(reminderDays),
        defaultInterestRate: Number(defaultRate),
        defaultInterestMethod: defaultMethod,
        defaultCycleUnit,
        defaultInstallmentCount: Number(defaultInstallmentCount) || 10,
      });
      setSettings(res.settings);
      await refreshReminderCounts();
      toast.success('Application defaults saved and reminders refreshed!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.put<{ admin: { id: number; name: string; email: string; role: AdminRole } }>(
        '/auth/profile',
        { name: profileName.trim(), email: profileEmail.trim() }
      );
      setAdmin(res.admin);
      toast.success('Account profile updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password changed successfully.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Password change failed.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingUser(true);
    try {
      await api.post('/users', {
        name: newUserName.trim(),
        email: newUserEmail.trim(),
        password: newUserPassword,
        role: newUserRole,
      });
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserRole('staff');
      toast.success('Team member account created! Share their email & password to sign in.');
      void loadMeta();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create user.');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleToggleActive = async (u: AdminUserRow) => {
    try {
      await api.put(`/users/${u.id}`, { isActive: !u.is_active });
      toast.success(u.is_active ? `${u.name} disabled.` : `${u.name} re-enabled.`);
      void loadMeta();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update user.');
    }
  };

  const handleToggleRole = async (u: AdminUserRow) => {
    const nextRole: AdminRole = u.role === 'owner' ? 'staff' : 'owner';
    try {
      await api.put(`/users/${u.id}`, { role: nextRole });
      toast.success(`${u.name} role updated to ${nextRole}.`);
      void loadMeta();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to change role.');
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      await api.post(`/users/${resetTarget.id}/reset-password`, { newPassword: resetPwValue });
      toast.success(`Password reset for ${resetTarget.name}.`);
      setResetTarget(null);
      setResetPwValue('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Password reset failed.');
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteUserTarget) return;
    try {
      await api.delete(`/users/${deleteUserTarget.id}`);
      toast.success(`${deleteUserTarget.name} removed.`);
      setDeleteUserTarget(null);
      void loadMeta();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete user.');
    }
  };

  const handleCreateBackup = async () => {
    setCreatingBackup(true);
    try {
      const res = await api.post<{ backup: BackupFileInfo; backups: BackupFileInfo[] }>(
        '/backups/sqlite'
      );
      setBackups(res.backups);
      toast.success(`Backup created: ${res.backup.filename}`);
      void loadMeta();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Backup failed.');
    } finally {
      setCreatingBackup(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Settings, Team &amp; Backups
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          {isOwner
            ? 'Manage loan cycle defaults, staff logins, mobile installation, and database backups.'
            : 'Update your account details and password.'}
        </p>
      </div>

      {/* Mobile App Install Card */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Use as a Mobile App (Android &amp; iPhone)</h2>
            <p className="mt-0.5 text-xs text-slate-600">
              On Android Chrome tap <strong>⋮ → Install app</strong>. On iPhone Safari tap{' '}
              <strong>Share → Add to Home Screen</strong>.
            </p>
          </div>
        </div>
        <div className="w-full sm:w-auto">
          <InstallAppButton />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* General Settings (Owner only) */}
        {isOwner && (
          <form
            onSubmit={handleSaveSettings}
            className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs"
          >
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <Sliders className="h-5 w-5 text-teal-600" />
              <h2 className="text-base font-bold text-slate-900">Loan &amp; Reminder Defaults</h2>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Organization / App Name
              </label>
              <input
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Symbol</label>
                <input
                  required
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Code</label>
                <input
                  required
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Remind Days Before
                </label>
                <input
                  required
                  type="number"
                  min="0"
                  max="14"
                  value={reminderDays}
                  onChange={(e) => setReminderDays(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Default Interest (%)
                </label>
                <input
                  required
                  type="number"
                  min="0"
                  step="0.1"
                  value={defaultRate}
                  onChange={(e) => setDefaultRate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Default Method
                </label>
                <select
                  value={defaultMethod}
                  onChange={(e) => setDefaultMethod(e.target.value as 'flat' | 'reducing')}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                >
                  <option value="flat">Flat Interest</option>
                  <option value="reducing">Reducing Balance</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Default Cycle Unit
                </label>
                <select
                  value={defaultCycleUnit}
                  onChange={(e) => setDefaultCycleUnit(e.target.value as CycleUnit)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                >
                  <option value="week">Weeks (e.g. 10 Weeks)</option>
                  <option value="month">Months (e.g. 1 / 6 Months)</option>
                  <option value="day">Days</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Default Installments
                </label>
                <input
                  required
                  type="number"
                  min="1"
                  max="120"
                  value={defaultInstallmentCount}
                  onChange={(e) => setDefaultInstallmentCount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {savingSettings ? 'Saving...' : 'Save Settings'}
            </button>
          </form>
        )}

        {/* Account & Password */}
        <div
          className={`space-y-6 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs ${!isOwner ? 'lg:col-span-2' : ''}`}
        >
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <ShieldCheck className="h-5 w-5 text-teal-600" />
            <h2 className="text-base font-bold text-slate-900">Your Account &amp; Security</h2>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Name</label>
                <input
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
                <input
                  required
                  type="email"
                  value={profileEmail}
                  onChange={(e) => setProfileEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
            </div>
            <button
              type="submit"
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              Update Profile
            </button>
          </form>

          <form onSubmit={handleChangePassword} className="space-y-3 border-t border-slate-100 pt-4">
            <div className="text-xs font-bold text-slate-700">Change Password</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                required
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
              <input
                required
                type="password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 8 chars)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <button
              type="submit"
              disabled={savingPassword}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {savingPassword ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>

      {/* Team & Staff User Management (Owner Only) */}
      {isOwner && (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <Users className="h-5 w-5 text-teal-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">Team &amp; Staff Access</h2>
                <p className="text-xs text-slate-500">
                  Give partners or collectors their own login. Staff can manage borrowers, loans, reminders &amp; record payments — only Owners can delete records, manage users, or access backups.
                </p>
              </div>
            </div>
          </div>

          {/* Add New User Form */}
          <form
            onSubmit={handleCreateUser}
            className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200/70 sm:grid-cols-2 lg:grid-cols-5"
          >
            <input
              required
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="Full Name"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
            />
            <input
              required
              type="email"
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
              placeholder="Email address"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
            />
            <input
              required
              type="password"
              minLength={8}
              value={newUserPassword}
              onChange={(e) => setNewUserPassword(e.target.value)}
              placeholder="Password (min 8 chars)"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
            />
            <select
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value as AdminRole)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-teal-500"
            >
              <option value="staff">Staff / Collector</option>
              <option value="owner">Owner (Full Access)</option>
            </select>
            <button
              type="submit"
              disabled={creatingUser}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {creatingUser ? 'Adding...' : 'Add Member'}
            </button>
          </form>

          {/* Users Table */}
          <div className="mt-4 divide-y divide-slate-100">
            {users.map((u) => {
              const isSelf = u.id === admin?.id;
              return (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">{u.name}</span>
                      {isSelf && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                          You
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          u.role === 'owner'
                            ? 'bg-teal-100 text-teal-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {u.role}
                      </span>
                      {!u.is_active && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-700">
                          Disabled
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {u.email}
                      {u.last_login_at ? ` • Last login: ${u.last_login_at}` : ' • Never logged in'}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isSelf && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleToggleRole(u)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Make {u.role === 'owner' ? 'Staff' : 'Owner'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(u)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-semibold ${
                            u.is_active
                              ? 'border-amber-200 text-amber-800 hover:bg-amber-50'
                              : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          <Power className="h-3 w-3" />
                          {u.is_active ? 'Disable' : 'Enable'}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setResetTarget(u);
                        setResetPwValue('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <KeyRound className="h-3 w-3" />
                      Reset PW
                    </button>
                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => setDeleteUserTarget(u)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Remove user"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Backups & Export (Owner Only) */}
      {isOwner && (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <Database className="h-5 w-5 text-teal-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">Data Backups &amp; Exports</h2>
                <p className="text-xs text-slate-500">
                  Create instant SQLite database snapshots or export everything as portable JSON.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void downloadFile('/backups/export-json', 'loanflow_export.json')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => void handleCreateBackup()}
                disabled={creatingBackup}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                <HardDriveDownload className="h-4 w-4" />
                {creatingBackup ? 'Creating...' : 'Create SQLite Backup'}
              </button>
            </div>
          </div>

          <div className="mt-4">
            {backups.length === 0 ? (
              <p className="text-xs text-slate-500">
                No manual snapshots created yet. Click &ldquo;Create SQLite Backup&rdquo; to generate one safely.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {backups.map((b) => (
                  <div
                    key={b.filename}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-mono font-semibold text-slate-800">{b.filename}</div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(b.createdAt).toLocaleString()} • {formatBytes(b.sizeBytes)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadFile(
                          `/backups/download/${encodeURIComponent(b.filename)}`,
                          b.filename
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-200"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Audit Logs (Owner Only) */}
      {isOwner && (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
          <h2 className="mb-3 text-base font-bold text-slate-900">Recent Team Activity</h2>
          <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto text-xs">
            {logs.map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                    {log.action}
                  </span>
                  {log.admin_name && (
                    <span className="font-semibold text-teal-800">{log.admin_name}</span>
                  )}
                  <span className="text-slate-700">{log.details || log.entity_type || ''}</span>
                </div>
                <span className="text-[11px] text-slate-400">{log.created_at}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleResetPassword}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              Reset Password for {resetTarget.name}
            </h3>
            <input
              required
              type="password"
              minLength={8}
              value={resetPwValue}
              onChange={(e) => setResetPwValue(e.target.value)}
              placeholder="New password (min 8 characters)"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-teal-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
              >
                Save Password
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteUserTarget)}
        title={`Remove ${deleteUserTarget?.name}?`}
        description="This user will immediately lose access to LoanFlow. Their past audit logs will be preserved."
        confirmLabel="Remove User"
        onConfirm={() => void handleDeleteUser()}
        onCancel={() => setDeleteUserTarget(null)}
      />
    </div>
  );
}
