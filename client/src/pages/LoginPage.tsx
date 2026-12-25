import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, Lock, Mail, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('admin@loanflow.local');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-900 via-teal-950 to-emerald-950 px-8 py-10 text-white lg:w-[48%] lg:px-14 lg:py-14">
        <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-teal-500/20 blur-3xl" />
        <div className="absolute right-0 bottom-0 h-80 w-80 rounded-full bg-emerald-500/15 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-400 to-emerald-500 text-slate-950 shadow-lg">
            <CalendarClock className="h-6 w-6" />
          </div>
          <div>
            <div className="text-lg font-extrabold tracking-tight">LoanFlow</div>
            <div className="text-xs font-medium text-teal-300">Admin Loan Management</div>
          </div>
        </div>

        <div className="relative z-10 my-10 max-w-md space-y-5 lg:my-0">
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            Manage every loan, week by week, with clarity.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Track borrowers, 3D profile cards, transparent flat &amp; reducing balance interest,
            10-week repayment calendars, automated overdue reminders, and payment reports in one
            secure workspace.
          </p>

          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="rounded-xl bg-white/10 p-3 backdrop-blur-xs ring-1 ring-white/15">
              <div className="text-xl font-extrabold text-teal-300">10 Wks</div>
              <div className="mt-0.5 text-[11px] text-slate-300">70-Day Cycle</div>
            </div>
            <div className="rounded-xl bg-white/10 p-3 backdrop-blur-xs ring-1 ring-white/15">
              <div className="text-xl font-extrabold text-emerald-300">Auto</div>
              <div className="mt-0.5 text-[11px] text-slate-300">Interest Math</div>
            </div>
            <div className="rounded-xl bg-white/10 p-3 backdrop-blur-xs ring-1 ring-white/15">
              <div className="text-xl font-extrabold text-sky-300">Live</div>
              <div className="mt-0.5 text-[11px] text-slate-300">Due Alerts</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-teal-400" />
          <span>Encrypted scrypt password hashing • HttpOnly session cookies • Local SQLite backups</span>
        </div>
      </div>

      {/* Right Login Form */}
      <div className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/50">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-900">Admin Sign In</h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter your administrator credentials to access the dashboard.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                {error}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@loanflow.local"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-11 pl-10 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
            >
              {loading ? 'Signing in...' : 'Sign In to Dashboard'}
            </button>
          </form>

          <div className="mt-6 rounded-xl border border-teal-100 bg-teal-50/70 p-3.5 text-xs text-teal-900">
            <div className="font-bold">Default Admin Credentials (First Launch)</div>
            <div className="mt-1 space-y-0.5 font-mono text-[11px] text-teal-800">
              <div>Email: admin@loanflow.local</div>
              <div>Password: Admin@12345</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setEmail('admin@loanflow.local');
                setPassword('Admin@12345');
              }}
              className="mt-2 text-[11px] font-bold text-teal-700 hover:underline"
            >
              Fill default credentials
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
