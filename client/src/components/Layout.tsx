import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Wallet,
  Bell,
  ReceiptText,
  Settings,
  LogOut,
  CalendarClock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { getInitials } from '../lib/format';
import { InstallAppButton } from './InstallAppButton';

export function Layout() {
  const { admin, logout } = useAuth();
  const { settings, reminderCounts } = useSettings();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/persons', label: 'Borrowers', icon: Users },
    { to: '/loans', label: 'Loans', icon: Wallet },
    {
      to: '/reminders',
      label: 'Reminders',
      icon: Bell,
      badge: reminderCounts.total > 0 ? reminderCounts.total : undefined,
      badgeUrgent: reminderCounts.overdue > 0,
    },
    { to: '/payments', label: 'Payments', icon: ReceiptText },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200/80 bg-white lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-slate-100 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-emerald-600 text-white shadow-sm">
            <CalendarClock className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-slate-900">
              {settings.organizationName}
            </div>
            <div className="text-[11px] font-medium text-teal-700">Flexible Loan System</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-teal-50 text-teal-800 shadow-xs ring-1 ring-teal-200/60'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <item.icon className="h-[18px] w-[18px]" />
                {item.label}
              </span>
              {item.badge !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    item.badgeUrgent
                      ? 'bg-rose-500 text-white'
                      : 'bg-blue-500 text-white'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="space-y-2 border-t border-slate-100 p-3">
          <InstallAppButton />
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">
              {getInitials(admin?.name || 'AD')}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-bold text-slate-900">{admin?.name}</span>
                <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-teal-800">
                  {admin?.role || 'owner'}
                </span>
              </div>
              <div className="truncate text-[11px] text-slate-500">{admin?.email}</div>
            </div>
            <button
              onClick={handleLogout}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-teal-600 to-emerald-600 text-white">
              <CalendarClock className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold text-slate-900 truncate max-w-[180px]">
              {settings.organizationName}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <InstallAppButton compact />
            <NavLink
              to="/reminders"
              className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Reminders"
            >
              <Bell className="h-5 w-5" />
              {reminderCounts.total > 0 && (
                <span
                  className={`absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ${
                    reminderCounts.overdue > 0 ? 'bg-rose-500' : 'bg-blue-500'
                  }`}
                >
                  {reminderCounts.total}
                </span>
              )}
            </NavLink>
            <button
              onClick={handleLogout}
              className="rounded-lg p-2 text-slate-600 hover:bg-rose-50 hover:text-rose-600"
              aria-label="Sign out"
            >
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:py-7 lg:pb-10">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white/95 px-1 py-1.5 backdrop-blur-md lg:hidden">
        {navItems.slice(0, 5).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `relative flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
              }`
            }
          >
            <item.icon className="h-5 w-5" />
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span
                className={`absolute top-0.5 right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white ${
                  item.badgeUrgent ? 'bg-rose-500' : 'bg-blue-500'
                }`}
              >
                {item.badge}
              </span>
            )}
          </NavLink>
        ))}
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
              isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
            }`
          }
        >
          <Settings className="h-5 w-5" />
          <span>More</span>
        </NavLink>
      </nav>
    </div>
  );
}
