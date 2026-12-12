import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { AUTH_BUTTON_CLASS, AUTH_FIELD_CLASS, AuthShell } from '@/components/AuthShell';
import { Icon, type IconName } from '@/components/icons';
import { Alert, FormField, Input } from '@/components/ui/primitives';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';

/** Informational only: the role always comes from the backend after sign-in. */
const ROLES: { label: string; icon: IconName; chip: string }[] = [
  { label: 'Service manager', icon: 'shield', chip: 'bg-primary-soft text-primary-strong' },
  { label: 'Coordinator', icon: 'headset', chip: 'bg-indigo-50 text-indigo-700' },
  { label: 'Technician', icon: 'hardHat', chip: 'bg-emerald-50 text-success' },
];

const fieldClass = AUTH_FIELD_CLASS;

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={user.role === 'TECHNICIAN' ? '/my-complaints' : '/'} replace />;

  const emailError = touched && email && !/^\S+@\S+\.\S+$/.test(email.trim()) ? 'Enter a valid email address.' : undefined;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return; // no duplicate submissions
    setTouched(true);
    if (!email.trim() || !password || emailError) return;
    setError(null);
    setBusy(true);
    try {
      const u = await login(email.trim(), password);
      navigate(u.role === 'TECHNICIAN' ? '/my-complaints' : '/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
          <h2 className="text-[26px] font-bold leading-8 tracking-[-0.02em] text-ink sm:text-[28px] sm:leading-9">Sign in to BA Service Desk</h2>
          <p className="mt-2 text-[15px] text-muted">Use your Beyond Alliance staff account to continue.</p>

          <form className="mt-7 space-y-5" onSubmit={submit} noValidate aria-busy={busy}>
            {error && <Alert tone="red">{error}</Alert>}
            <FormField label="Email address" htmlFor="email" error={emailError ?? (touched && !email ? 'Email is required.' : undefined)}>
              <div className="relative">
                <Icon name="mail" className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-muted" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  aria-invalid={!!emailError || (touched && !email)}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className={fieldClass}
                />
              </div>
            </FormField>
            <FormField
              label="Password"
              htmlFor="password"
              error={touched && !password ? 'Password is required.' : undefined}
              labelAside={
                <Link to="/forgot-password" className="rounded text-[13px] font-medium text-primary-strong hover:underline">
                  Forgot password?
                </Link>
              }
            >
              <div className="relative">
                <Icon name="lock" className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-muted" />
                <Input
                  id="password"
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  aria-invalid={touched && !password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={`${fieldClass} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  className="ba-transition absolute right-2 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-slate-900/5 hover:text-ink"
                  aria-label={show ? 'Hide password' : 'Show password'}
                  aria-pressed={show}
                >
                  <Icon name={show ? 'eyeOff' : 'eye'} className="size-[18px]" />
                </button>
              </div>
            </FormField>
            <button
              type="submit"
              disabled={busy}
              className={AUTH_BUTTON_CLASS}
            >
              {busy ? <span className="size-[18px] animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden /> : <Icon name="logIn" className="size-[18px]" />}
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="mt-8 flex items-center gap-3" aria-hidden>
            <span className="h-px flex-1 bg-gradient-to-r from-transparent to-line-strong" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Service access for</span>
            <span className="h-px flex-1 bg-gradient-to-l from-transparent to-line-strong" />
          </div>
          <ul className="mt-4 grid grid-cols-3 gap-2.5 sm:gap-3" aria-label="Staff roles that use this service desk">
            {ROLES.map((r) => (
              <li key={r.label} className="flex h-full flex-col items-center gap-2 rounded-2xl border border-white/90 bg-white/55 px-2 py-3.5 text-center shadow-[var(--ba-shadow-sm)]">
                <span className={`grid size-9 place-items-center rounded-full ${r.chip}`}>
                  <Icon name={r.icon} className="size-[18px]" />
                </span>
                <span className="text-[12px] font-medium leading-4 text-ink sm:text-[13px]">{r.label}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-center text-[13px] text-muted">Accounts are created by your service manager.</p>
    </AuthShell>
  );
}
