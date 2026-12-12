import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { AUTH_BUTTON_CLASS, AUTH_FIELD_CLASS, AuthShell } from '@/components/AuthShell';
import { Icon } from '@/components/icons';
import { Alert, FormField, Input } from '@/components/ui/primitives';
import { ApiError, api } from '@/lib/api';
import { meetsPolicy, passwordRequirements, passwordStrength } from '@/lib/passwordStrength';
import { cn } from '@/lib/utils';

type Status = 'checking' | 'ready' | 'invalid' | 'done' | 'error';

/** Reads the token once, then removes it from the address bar and browser history. */
function useResetToken() {
  const [token] = useState(() => new URLSearchParams(window.location.search).get('token') ?? '');
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
  }, []);
  return token;
}

const STRENGTH_COLOUR = ['bg-slate-200', 'bg-danger', 'bg-warning', 'bg-primary', 'bg-success'];
const STRENGTH_TEXT = ['text-muted', 'text-danger', 'text-warning-text', 'text-primary-strong', 'text-success'];

function PasswordInput({ id, label, value, onChange, error, autoFocus }: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string; autoFocus?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <FormField label={label} htmlFor={id} error={error}>
      <div className="relative">
        <Icon name="lock" className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-muted" />
        <Input
          id={id}
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          autoFocus={autoFocus}
          value={value}
          aria-invalid={!!error}
          onChange={(e) => onChange(e.target.value)}
          className={`${AUTH_FIELD_CLASS} pr-12`}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="ba-transition absolute right-2 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-slate-900/5 hover:text-ink"
          aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={show}
        >
          <Icon name={show ? 'eyeOff' : 'eye'} className="size-[18px]" />
        </button>
      </div>
    </FormField>
  );
}

export function ResetPasswordPage() {
  const token = useResetToken();
  const navigate = useNavigate();
  const [status, setStatus] = useState<Status>(token ? 'checking' : 'invalid');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api
      .post<{ valid: boolean }>('/auth/reset-password/verify', { token })
      .then((r) => !cancelled && setStatus(r.data.valid ? 'ready' : 'invalid'))
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof ApiError ? e.message : 'Could not check the link.');
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const reqs = passwordRequirements(password, confirm);
  const strength = passwordStrength(password);
  const clientErrors = {
    newPassword: submitted && !meetsPolicy(password) ? 'Choose a password that meets the requirements below.' : undefined,
    confirmPassword: submitted && password !== confirm ? 'The passwords do not match.' : undefined,
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setError(null);
    setFieldErrors({});
    if (!meetsPolicy(password) || password !== confirm) return;
    setBusy(true);
    try {
      await api.post('/auth/reset-password', { token, newPassword: password, confirmPassword: confirm });
      setPassword('');
      setConfirm('');
      setStatus('done');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'INVALID_RESET_TOKEN') setStatus('invalid');
      else if (err instanceof ApiError && err.fieldErrors.length) setFieldErrors(Object.fromEntries(err.fieldErrors.map((f) => [f.field, f.message])));
      else setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const heading = 'mt-5 text-[26px] font-bold leading-8 tracking-[-0.02em] text-ink sm:text-[28px] sm:leading-9';

  return (
    <AuthShell>
      {status === 'checking' && (
        <div className="py-10 text-center" role="status">
          <span className="mx-auto block size-8 animate-spin rounded-full border-2 border-primary/25 border-t-primary" aria-hidden />
          <p className="mt-4 text-sm text-muted">Checking your reset link…</p>
        </div>
      )}

      {status === 'invalid' && (
        <div role="alert">
          <span className="grid size-12 place-items-center rounded-2xl bg-amber-50 text-warning-text ring-1 ring-white">
            <Icon name="clock" className="size-6" />
          </span>
          <h2 className={heading}>This link has expired</h2>
          <p className="mt-2 text-[15px] leading-6 text-muted">The reset link is invalid, has already been used, or has expired. Reset links work once and only for a short time.</p>
          <div className="mt-7 space-y-3">
            <Link to="/forgot-password" className={AUTH_BUTTON_CLASS}>
              <Icon name="mail" className="size-[18px]" />
              Request a new link
            </Link>
            <Link to="/login" className="flex items-center justify-center gap-1.5 py-2 text-sm font-medium text-primary-strong hover:underline">
              <Icon name="chevronLeft" className="size-4" />
              Back to sign in
            </Link>
          </div>
        </div>
      )}

      {status === 'error' && (
        <div>
          <h2 className={heading.replace('mt-5 ', '')}>Something went wrong</h2>
          <div className="mt-4">
            <Alert tone="red">{error ?? 'Could not check the link.'}</Alert>
          </div>
          <Link to="/login" className="mt-6 flex items-center justify-center gap-1.5 text-sm font-medium text-primary-strong hover:underline">
            <Icon name="chevronLeft" className="size-4" />
            Back to sign in
          </Link>
        </div>
      )}

      {status === 'done' && (
        <div role="status" aria-live="polite">
          <span className="grid size-12 place-items-center rounded-2xl bg-emerald-50 text-success ring-1 ring-white">
            <Icon name="checkCircle" className="size-6" />
          </span>
          <h2 className={heading}>Password updated</h2>
          <p className="mt-2 text-[15px] leading-6 text-muted">You can now sign in with your new password. For your security, any other signed-in sessions have been signed out.</p>
          <button type="button" onClick={() => navigate('/login', { replace: true })} className={cn(AUTH_BUTTON_CLASS, 'mt-7')}>
            <Icon name="logIn" className="size-[18px]" />
            Return to sign in
          </button>
        </div>
      )}

      {status === 'ready' && (
        <>
          <span className="grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary-strong ring-1 ring-white">
            <Icon name="lock" className="size-6" />
          </span>
          <h2 className={heading}>Choose a new password</h2>
          <p className="mt-2 text-[15px] leading-6 text-muted">Pick something you haven&apos;t used here before. You&apos;ll use it to sign in from now on.</p>

          <form className="mt-6 space-y-5" onSubmit={submit} noValidate aria-busy={busy}>
            {error && <Alert tone="red">{error}</Alert>}
            <div>
              <PasswordInput id="newPassword" label="New password" value={password} onChange={setPassword} error={fieldErrors.newPassword ?? clientErrors.newPassword} autoFocus />
              {/* Strength */}
              <div className="mt-2.5 flex items-center gap-3" aria-live="polite">
                <div className="grid flex-1 grid-cols-4 gap-1.5" aria-hidden>
                  {[1, 2, 3, 4].map((i) => (
                    <span key={i} className={cn('h-1.5 rounded-full transition-colors', password && strength.score >= i ? STRENGTH_COLOUR[strength.score] : 'bg-slate-200')} />
                  ))}
                </div>
                <span className={cn('w-16 text-right text-xs font-medium', password ? STRENGTH_TEXT[strength.score] : 'text-muted')}>{password ? strength.label : ' '}</span>
              </div>
            </div>
            <PasswordInput id="confirmPassword" label="Confirm new password" value={confirm} onChange={setConfirm} error={fieldErrors.confirmPassword ?? clientErrors.confirmPassword} />

            <ul className="grid gap-1.5 rounded-xl border border-white/90 bg-white/55 p-3.5 sm:grid-cols-2" aria-label="Password requirements">
              {reqs.map((r) => (
                <li key={r.key} className={cn('flex items-center gap-2 text-[13px]', r.met ? 'text-success' : 'text-muted')}>
                  <Icon name={r.met ? 'checkCircle' : 'clock'} className="size-4" />
                  <span>
                    {r.label}
                    <span className="sr-only">{r.met ? ' (met)' : ' (not met yet)'}</span>
                  </span>
                </li>
              ))}
            </ul>

            <button type="submit" disabled={busy} className={AUTH_BUTTON_CLASS}>
              {busy ? <span className="size-[18px] animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden /> : <Icon name="lock" className="size-[18px]" />}
              {busy ? 'Resetting…' : 'Reset password'}
            </button>
          </form>

          <Link to="/login" className="mt-6 flex items-center justify-center gap-1.5 text-sm font-medium text-primary-strong hover:underline">
            <Icon name="chevronLeft" className="size-4" />
            Back to sign in
          </Link>
        </>
      )}
    </AuthShell>
  );
}
