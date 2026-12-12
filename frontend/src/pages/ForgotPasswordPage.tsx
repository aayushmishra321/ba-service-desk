import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { AUTH_BUTTON_CLASS, AUTH_FIELD_CLASS, AuthShell } from '@/components/AuthShell';
import { Icon } from '@/components/icons';
import { Alert, FormField, Input } from '@/components/ui/primitives';
import { ApiError, api } from '@/lib/api';

const GENERIC = 'If an account exists with this email address, a password reset link will be sent.';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const emailError = touched ? (!email.trim() ? 'Email is required.' : !/^\S+@\S+\.\S+$/.test(email.trim()) ? 'Enter a valid email address.' : undefined) : undefined;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setTouched(true);
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) return;
    setBusy(true);
    setError(null);
    try {
      await api.post('/auth/forgot-password', { email: email.trim() });
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <span className="grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary-strong ring-1 ring-white">
        <Icon name="mail" className="size-6" />
      </span>

      {sent ? (
        <div className="mt-5" role="status" aria-live="polite">
          <h2 className="text-[26px] font-bold leading-8 tracking-[-0.02em] text-ink sm:text-[28px] sm:leading-9">Check your email</h2>
          <div className="mt-4 flex gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/80 p-4 text-sm leading-6 text-emerald-950">
            <Icon name="checkCircle" className="mt-0.5 size-5 text-success" />
            <p>{GENERIC}</p>
          </div>
          <p className="mt-4 text-sm leading-6 text-muted">The link works once and expires after a short time. If nothing arrives within a few minutes, check your spam folder or request another link.</p>
          <div className="mt-7 space-y-3">
            <Link to="/login" className={AUTH_BUTTON_CLASS}>
              <Icon name="logIn" className="size-[18px]" />
              Back to sign in
            </Link>
            <button
              type="button"
              onClick={() => setSent(false)}
              className="ba-transition w-full rounded-xl py-2.5 text-sm font-medium text-primary-strong hover:bg-primary-soft"
            >
              Send another link
            </button>
          </div>
        </div>
      ) : (
        <>
          <h2 className="mt-5 text-[26px] font-bold leading-8 tracking-[-0.02em] text-ink sm:text-[28px] sm:leading-9">Forgot your password?</h2>
          <p className="mt-2 text-[15px] leading-6 text-muted">Enter your registered email address to receive a password reset link.</p>

          <form className="mt-7 space-y-5" onSubmit={submit} noValidate aria-busy={busy}>
            {error && <Alert tone="red">{error}</Alert>}
            <FormField label="Email address" htmlFor="email" error={emailError}>
              <div className="relative">
                <Icon name="mail" className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-muted" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  autoFocus
                  value={email}
                  aria-invalid={!!emailError}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className={AUTH_FIELD_CLASS}
                />
              </div>
            </FormField>
            <button type="submit" disabled={busy} className={AUTH_BUTTON_CLASS}>
              {busy ? <span className="size-[18px] animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden /> : <Icon name="mail" className="size-[18px]" />}
              {busy ? 'Sending…' : 'Send reset link'}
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
