import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { PROFILE_COVER_IMAGE, PROFILE_COVER_IMAGE_SMALL } from '@/components/brand';
import { Icon, type IconName } from '@/components/icons';
import { Avatar, ErrorState, PageHeader, useToast } from '@/components/shared';
import { Dialog } from '@/components/ui/dialog';
import { Alert, Badge, Button, Card, CardBody, CardHeader, FormField, Input, Skeleton, Textarea } from '@/components/ui/primitives';
import { ApiError, api, tokenStore } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { prepareAvatar, type PreparedAvatar } from '@/lib/avatar';
import { AVAILABILITY_LABEL, ROLE_LABEL, fmtDate, fmtDateTime } from '@/lib/format';
import type { Profile, WorkOverview } from '@/lib/types';
import { useApi } from '@/lib/useApi';
import { cn } from '@/lib/utils';

const NOT_PROVIDED = <span className="text-muted">Not provided</span>;
const PHONE_RE = /^\+?[0-9][0-9 -]{5,18}[0-9]$/;

/** Shows field-level messages from a 400 response next to the right input. */
const fieldErrorsOf = (e: unknown) => (e instanceof ApiError ? Object.fromEntries(e.fieldErrors.map((f) => [f.field, f.message])) : {});

// ---------------------------------------------------------------------------
export function ProfilePage() {
  const profile = useApi<Profile>('/users/me');
  const overview = useApi<WorkOverview>('/users/me/overview');
  const { updateUser } = useAuth();
  const [editing, setEditing] = useState(false);

  const apply = (p: Profile) => {
    profile.setData(p);
    updateUser({ name: p.name, avatarUrl: p.avatarUrl });
  };

  return (
    <>
      <PageHeader title="My profile" description="Your personal details, work overview and sign-in security." />
      {profile.loading && !profile.data ? (
        <ProfileSkeleton />
      ) : profile.error ? (
        <Card>
          <ErrorState error={profile.error} onRetry={profile.reload} />
        </Card>
      ) : profile.data ? (
        <div className="space-y-5">
          <ProfileHeader profile={profile.data} onEdit={() => setEditing(true)} onChange={apply} />
          {/* Phones: personal info, work overview, security. Desktop: overview in its own right-hand column. */}
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <div className="min-w-0 lg:col-start-1">
              <PersonalInfo profile={profile.data} onEdit={() => setEditing(true)} />
            </div>
            <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
              <WorkOverviewCard state={overview} />
            </div>
            <div className="min-w-0 lg:col-start-1">
              <SecurityCard profile={profile.data} onChanged={() => void profile.reload()} />
            </div>
          </div>
          <EditProfileDialog open={editing} onOpenChange={setEditing} profile={profile.data} onSaved={apply} />
        </div>
      ) : null}
    </>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-5" role="status" aria-label="Loading profile">
      <div className="glass overflow-hidden rounded-[20px]">
        <Skeleton className="h-36 rounded-none sm:h-44" />
        <div className="flex items-end gap-4 px-6 pb-6">
          <Skeleton className="-mt-12 size-28 rounded-full" />
          <div className="flex-1 space-y-2 pb-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}

/** Profile banner: panoramic smart-home photo, navy overlay and curved glass layers. Decorative only. */
function ProfileCover() {
  return (
    <div className="relative h-[150px] overflow-hidden sm:h-[196px] lg:h-[228px]" aria-hidden>
      <img
        src={PROFILE_COVER_IMAGE}
        srcSet={`${PROFILE_COVER_IMAGE_SMALL} 800w, ${PROFILE_COVER_IMAGE} 1600w`}
        sizes="(min-width: 1024px) 70vw, 100vw"
        alt=""
        decoding="async"
        className="absolute inset-0 size-full object-cover object-[60%_48%] brightness-[0.95] saturate-[1.05]"
      />
      {/* Navy blend: deep on the left, opening up over the lit facade on the right */}
      <div className="absolute inset-0 bg-[linear-gradient(100deg,rgba(16,28,54,0.94)_0%,rgba(16,28,54,0.78)_30%,rgba(22,44,86,0.35)_58%,rgba(16,28,54,0.1)_80%,rgba(16,28,54,0.25)_100%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(60%_90%_at_12%_0%,rgba(91,124,246,0.30),transparent_70%)]" />
      <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-[#0b1428]/35 to-transparent" />

      {/* Fine wave lines in the navy area */}
      <svg className="absolute inset-y-0 left-0 h-full w-[62%] opacity-60" viewBox="0 0 600 230" preserveAspectRatio="none" fill="none">
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M-20 ${150 + i * 14}C120 ${96 + i * 12} 300 ${190 + i * 8} 640 ${110 + i * 16}`} stroke="#a5b4fc" strokeOpacity={0.16 - i * 0.025} strokeWidth="1" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>

      {/* Brand chip */}
      <div className="absolute left-5 top-4 flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#dbe3ff] backdrop-blur-md sm:left-7 sm:top-5">
        <span className="size-1.5 rounded-full bg-[#a5b4fc]" />
        <span className="hidden sm:inline">Beyond Alliance ·</span> Staff profile
      </div>

      {/* Curved glass layers leading into the information area */}
      <svg className="absolute inset-x-0 bottom-0 h-[78px] w-full sm:h-[92px]" viewBox="0 0 1200 92" preserveAspectRatio="none" fill="none">
        <path d="M0 40C220 8 420 70 700 46S1060 10 1200 26V92H0Z" fill="#ffffff" fillOpacity="0.10" />
        <path d="M0 58C260 30 470 86 760 62S1080 30 1200 44V92H0Z" fill="#ffffff" fillOpacity="0.16" />
        <path d="M0 58C260 30 470 86 760 62S1080 30 1200 44" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path d="M0 74C280 52 520 96 820 80S1100 58 1200 66V93H0Z" fill="#fbfcfe" />
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------------------
function ProfileHeader({ profile, onEdit, onChange }: { profile: Profile; onEdit: () => void; onChange: (p: Profile) => void }) {
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<PreparedAvatar | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  // Free the preview object URL when it is replaced or the dialog closes.
  useEffect(() => () => (pending ? URL.revokeObjectURL(pending.previewUrl) : undefined), [pending]);

  async function pick(file: File | undefined) {
    if (!file) return;
    setPhotoError(null);
    try {
      setPending(await prepareAvatar(file));
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'This image could not be used.');
      setPending(null);
    }
  }

  async function savePhoto() {
    if (!pending) return;
    setSaving(true);
    setPhotoError(null);
    try {
      const r = await api.putBinary<Profile>('/users/me/avatar', pending.blob, pending.type);
      onChange(r.data);
      setPending(null);
      toast('Profile photo updated.');
    } catch (e) {
      setPhotoError(e instanceof ApiError ? e.message : 'Upload failed. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function removePhoto() {
    setSaving(true);
    try {
      const r = await api.delete<Profile>('/users/me/avatar');
      onChange(r.data);
      setConfirmRemove(false);
      toast('Profile photo removed.');
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not remove the photo.', 'red');
    } finally {
      setSaving(false);
    }
  }

  const openPicker = () => {
    if (fileInput.current) {
      fileInput.current.value = ''; // allow choosing the same file again
      fileInput.current.click();
    }
  };

  return (
    <section className="relative overflow-hidden rounded-[20px] border border-white/85 bg-white/80 shadow-[var(--ba-shadow-lg)] backdrop-blur-xl" aria-label="Profile summary">
      <ProfileCover />

      <div className="relative -mt-px flex flex-col gap-4 bg-[#fbfcfe] px-5 pb-5 sm:flex-row sm:flex-wrap sm:items-end sm:gap-x-6 sm:px-7 lg:flex-nowrap lg:pb-6">
        {/* Avatar overlapping the cover and the information area */}
        <div className="relative z-10 -mt-[60px] w-fit shrink-0 sm:-mt-[72px]">
          <div className="rounded-full bg-white p-1.5 shadow-[0_12px_32px_-12px_rgba(16,28,54,0.45),0_2px_6px_rgba(16,28,54,0.08)]">
            <Avatar name={profile.name} src={profile.avatarUrl} size="xl" className="size-[104px] text-[32px] ring-0 sm:size-[124px] sm:text-[38px]" />
          </div>
          <button
            type="button"
            onClick={openPicker}
            className="ba-transition absolute bottom-2 right-1.5 grid size-9 place-items-center rounded-full bg-gradient-to-b from-[#4f6ff0] to-[#3451d1] text-white shadow-[0_6px_14px_-6px_rgba(52,81,209,0.8)] ring-[3px] ring-white hover:from-[#4565ea] hover:to-[#2d47c2] sm:size-10"
            aria-label={profile.avatarUrl ? 'Change profile photo' : 'Add profile photo'}
          >
            <Icon name="camera" className="size-[18px]" />
          </button>
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void pick(e.target.files?.[0])} />
        </div>

        <div className="min-w-0 flex-1 sm:pb-2 lg:pb-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 className="min-w-0 truncate text-[24px] font-bold leading-8 tracking-[-0.02em] text-ink sm:text-[26px]">{profile.name}</h2>
            <Badge tone="blue">
              <Icon name="shield" className="size-3.5" />
              {ROLE_LABEL[profile.role]}
            </Badge>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-muted">
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <Icon name="mail" className="size-3.5 shrink-0" />
              <span className="truncate">{profile.email}</span>
            </span>
            <span className={cn('inline-flex items-center gap-1.5 font-medium', profile.isActive ? 'text-success' : 'text-muted')}>
              <span className={cn('size-2 rounded-full', profile.isActive ? 'bg-success ring-4 ring-emerald-100' : 'bg-slate-400')} aria-hidden />
              {profile.isActive ? 'Active account' : 'Inactive account'}
            </span>
            {profile.role === 'TECHNICIAN' && profile.availability && (
              <span className={cn('inline-flex items-center gap-1.5 font-medium', profile.availability === 'AVAILABLE' ? 'text-teal-text' : 'text-warning-text')}>
                <Icon name="activity" className="size-3.5" />
                {AVAILABILITY_LABEL[profile.availability]}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 sm:basis-full lg:basis-auto lg:shrink-0 lg:pb-1">
          {profile.avatarUrl && (
            <Button variant="ghost" icon="close" onClick={() => setConfirmRemove(true)}>
              Remove photo
            </Button>
          )}
          <Button variant="secondary" icon="camera" onClick={openPicker}>
            {profile.avatarUrl ? 'Change photo' : 'Add photo'}
          </Button>
          <Button icon="edit" onClick={onEdit}>
            Edit profile
          </Button>
        </div>
      </div>

      {photoError && !pending && (
        <div className="px-5 pb-5 sm:px-7">
          <Alert tone="red">{photoError}</Alert>
        </div>
      )}

      <Dialog
        open={!!pending}
        onOpenChange={(o) => !o && !saving && setPending(null)}
        title="New profile photo"
        description="This is how your photo will appear across BA Service Desk."
        footer={
          <>
            <Button variant="secondary" onClick={() => setPending(null)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="secondary" icon="camera" onClick={openPicker} disabled={saving}>
              Choose another
            </Button>
            <Button onClick={() => void savePhoto()} disabled={saving}>
              {saving && <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />}
              {saving ? 'Saving…' : 'Save photo'}
            </Button>
          </>
        }
      >
        {pending && (
          <div className="flex flex-col items-center gap-4 py-2 sm:flex-row sm:justify-center sm:gap-8">
            <img src={pending.previewUrl} alt="Preview of your new profile photo" className="size-40 rounded-full object-cover ring-4 ring-white shadow-[var(--ba-shadow-md)]" />
            <div className="flex items-center gap-3">
              <img src={pending.previewUrl} alt="" aria-hidden className="size-9 rounded-full object-cover ring-1 ring-white" />
              <div className="text-sm leading-tight">
                <p className="font-medium text-ink">{profile.name}</p>
                <p className="text-xs text-muted">Top bar preview</p>
              </div>
            </div>
          </div>
        )}
        <p className="text-xs text-muted">Cropped to a square and resized to at most 512 pixels before upload. JPEG, PNG or WebP, up to 5 MB.</p>
        {photoError && <Alert tone="red">{photoError}</Alert>}
      </Dialog>

      <Dialog
        open={confirmRemove}
        onOpenChange={(o) => !saving && setConfirmRemove(o)}
        title="Remove profile photo?"
        description="Your initials will be shown instead. You can add a new photo at any time."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmRemove(false)} disabled={saving}>
              Keep photo
            </Button>
            <Button variant="destructive" onClick={() => void removePhoto()} disabled={saving}>
              {saving ? 'Removing…' : 'Remove photo'}
            </Button>
          </>
        }
      />
    </section>
  );
}

// ---------------------------------------------------------------------------
function InfoRow({ icon, label, children, note }: { icon: IconName; label: string; children: ReactNode; note?: string }) {
  return (
    <div className="flex gap-3 py-3 first:pt-0 last:pb-0">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-surface-muted text-muted ring-1 ring-line">
        <Icon name={icon} className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-medium text-muted">{label}</dt>
        <dd className="mt-0.5 break-words text-sm text-ink">{children}</dd>
        {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
      </div>
    </div>
  );
}

function PersonalInfo({ profile, onEdit }: { profile: Profile; onEdit: () => void }) {
  return (
    <Card>
      <CardHeader
        title="Personal information"
        description="Name, phone and bio are yours to edit."
        icon="user"
        actions={
          <Button variant="ghost" size="sm" icon="edit" onClick={onEdit}>
            Edit
          </Button>
        }
      />
      <CardBody>
        <dl className="divide-y divide-line/70">
          <InfoRow icon="user" label="Full name">
            {profile.name}
          </InfoRow>
          <InfoRow icon="mail" label="Email address" note="Used to sign in. Ask your service manager to change it.">
            {profile.email}
          </InfoRow>
          <InfoRow icon="phone" label="Phone number">
            {profile.phone ?? NOT_PROVIDED}
          </InfoRow>
          <InfoRow icon="file" label="Bio">
            {profile.bio ? <span className="whitespace-pre-line">{profile.bio}</span> : NOT_PROVIDED}
          </InfoRow>
          <InfoRow icon="shield" label="Role" note="Set by your service manager.">
            {ROLE_LABEL[profile.role]}
          </InfoRow>
          <InfoRow icon="checkCircle" label="Account status">
            {profile.isActive ? 'Active' : 'Inactive'}
          </InfoRow>
          <InfoRow icon="calendar" label="Member since">
            <span className="tabular">{fmtDate(profile.createdAt)}</span>
          </InfoRow>
        </dl>
      </CardBody>
    </Card>
  );
}

// ---------------------------------------------------------------------------
const METRIC_ICON: Record<string, IconName> = {
  teamSize: 'team',
  activeTechnicians: 'userCheck',
  totalComplaints: 'layers',
  openComplaints: 'folderOpen',
  escalated: 'flag',
  closed: 'checkCircle',
  registered: 'plusCircle',
  assignmentsMade: 'userCheck',
  awaitingConfirmation: 'hourglass',
  activeWork: 'wrench',
  inProgress: 'activity',
  resolved: 'checkCircle',
  visits: 'calendar',
};
const OVERVIEW_TITLE = { ADMIN: 'Service overview', COORDINATOR: 'Your coordination work', TECHNICIAN: 'Your field work' } as const;

function WorkOverviewCard({ state }: { state: ReturnType<typeof useApi<WorkOverview>> }) {
  const o = state.data;
  return (
    <Card variant="glass">
      <CardHeader
        title={o ? OVERVIEW_TITLE[o.role] : 'Work overview'}
        description="Live counts from service records"
        icon="chart"
        actions={
          o?.role === 'ADMIN' ? (
            <Link className="text-[13px] font-medium text-primary-strong hover:underline" to="/technicians">
              Manage team
            </Link>
          ) : o?.role === 'TECHNICIAN' ? (
            <Link className="text-[13px] font-medium text-primary-strong hover:underline" to="/my-complaints">
              My complaints
            </Link>
          ) : o ? (
            <Link className="text-[13px] font-medium text-primary-strong hover:underline" to="/complaints">
              All complaints
            </Link>
          ) : null
        }
      />
      <CardBody>
        {state.loading && !o ? (
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
        ) : state.error ? (
          <ErrorState error={state.error} onRetry={state.reload} />
        ) : o ? (
          <>
            {o.role === 'TECHNICIAN' && (
              <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-line/80 bg-white/70 px-4 py-3">
                <div>
                  <p className="text-xs font-medium text-muted">Availability</p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">{o.availability ? AVAILABILITY_LABEL[o.availability] : 'Not set'}</p>
                </div>
                <p className="max-w-[12rem] text-right text-xs text-muted">Updated by your coordinator or service manager</p>
              </div>
            )}
            <ul className="grid auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2">
              {o.metrics.map((m) => (
                <li key={m.key} className="flex h-full flex-col rounded-xl border border-white/90 bg-white/70 p-4 shadow-[var(--ba-shadow-sm)]">
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-8 place-items-center rounded-full bg-primary-soft text-primary-strong">
                      <Icon name={METRIC_ICON[m.key] ?? 'chart'} className="size-4" />
                    </span>
                    <p className="text-[13px] font-medium leading-5 text-ink">{m.label}</p>
                  </div>
                  <p className="tabular mt-3 text-[28px] font-bold leading-8 tracking-tight text-ink">{m.value}</p>
                  <p className="mt-1 text-xs leading-5 text-muted">{m.hint}</p>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </CardBody>
    </Card>
  );
}

// ---------------------------------------------------------------------------
function PasswordField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  autoComplete,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  autoComplete: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <FormField label={label} htmlFor={id} error={error} hint={hint}>
      <div className="relative">
        <Input id={id} type={show ? 'text' : 'password'} value={value} autoComplete={autoComplete} aria-invalid={!!error} onChange={(e) => onChange(e.target.value)} className="pr-11" />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="ba-transition absolute right-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-slate-900/5 hover:text-ink"
          aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={show}
        >
          <Icon name={show ? 'eyeOff' : 'eye'} className="size-4" />
        </button>
      </div>
    </FormField>
  );
}

/** Mirrors the server's password rules so problems show before submitting. */
function passwordProblems(current: string, next: string, confirm: string) {
  const e: Record<string, string> = {};
  if (!current) e.currentPassword = 'Enter your current password.';
  if (next.length < 10) e.newPassword = 'Use at least 10 characters.';
  else if (!/[A-Za-z]/.test(next)) e.newPassword = 'Include a letter.';
  else if (!/[0-9]/.test(next)) e.newPassword = 'Include a number.';
  else if (next === current) e.newPassword = 'Choose a password different from your current one.';
  if (confirm !== next) e.confirmPassword = 'The new passwords do not match.';
  return e;
}

function SecurityCard({ profile, onChanged }: { profile: Profile; onChanged: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  // After the first submit, re-check the fields as the user edits them.
  const [checked, setChecked] = useState('');
  const checkKey = submitted ? JSON.stringify([current, next, confirm]) : '';
  if (checkKey !== checked) {
    setChecked(checkKey);
    if (submitted) setErrors(passwordProblems(current, next, confirm));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setResult(null);
    const problems = passwordProblems(current, next, confirm);
    setErrors(problems);
    if (Object.keys(problems).length) return;
    setBusy(true);
    try {
      const r = await api.post<{ changed: boolean; token: string }>('/users/me/change-password', { currentPassword: current, newPassword: next, confirmPassword: confirm });
      tokenStore.set(r.data.token); // keep this browser signed in; older sessions are now invalid
      setCurrent('');
      setNext('');
      setConfirm('');
      setSubmitted(false);
      setErrors({});
      setResult({ ok: true, text: 'Password changed. You have been signed out on other browsers and devices.' });
      onChanged();
    } catch (err) {
      const fe = fieldErrorsOf(err);
      if (Object.keys(fe).length) setErrors(fe);
      setResult({ ok: false, text: err instanceof ApiError && !Object.keys(fe).length ? err.message : 'Your password was not changed. Check the highlighted fields.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Account security" description="Change the password you use to sign in." icon="lock" />
      <CardBody>
        <p className="mb-4 flex items-center gap-2 text-xs text-muted">
          <Icon name="clock" className="size-3.5" />
          {profile.passwordChangedAt ? (
            <>
              Password last changed <span className="tabular font-medium text-ink">{fmtDateTime(profile.passwordChangedAt)}</span>
            </>
          ) : (
            'Password not changed since the account was created.'
          )}
        </p>
        <form className="space-y-4" onSubmit={submit} noValidate aria-busy={busy}>
          {result && <Alert tone={result.ok ? 'green' : 'red'}>{result.text}</Alert>}
          <PasswordField id="currentPassword" label="Current password" value={current} onChange={setCurrent} error={errors.currentPassword} autoComplete="current-password" />
          <div className="grid gap-4 sm:grid-cols-2">
            <PasswordField id="newPassword" label="New password" value={next} onChange={setNext} error={errors.newPassword} hint="At least 10 characters, with a letter and a number." autoComplete="new-password" />
            <PasswordField id="confirmPassword" label="Confirm new password" value={confirm} onChange={setConfirm} error={errors.confirmPassword} autoComplete="new-password" />
          </div>
          <div className="flex justify-end">
            <Button type="submit" icon={busy ? undefined : 'lock'} disabled={busy}>
              {busy && <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />}
              {busy ? 'Changing…' : 'Change password'}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

// ---------------------------------------------------------------------------
function EditProfileDialog({ open, onOpenChange, profile, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; profile: Profile; onSaved: (p: Profile) => void }) {
  const toast = useToast();
  const initial = { name: profile.name, phone: profile.phone ?? '', bio: profile.bio ?? '' };
  const [form, setForm] = useState(initial);
  const [photo, setPhoto] = useState<PreparedAvatar | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Reset to the saved values each time the dialog opens.
  const [seen, setSeen] = useState({ open: false, profile });
  if (seen.open !== open || seen.profile !== profile) {
    setSeen({ open, profile });
    if (open) {
      setForm({ name: profile.name, phone: profile.phone ?? '', bio: profile.bio ?? '' });
      setPhoto(null);
      setPhotoError(null);
      setErrors({});
      setServerError(null);
      setConfirmDiscard(false);
    }
  }
  // Free the preview object URL when it is replaced or discarded.
  useEffect(() => () => (photo ? URL.revokeObjectURL(photo.previewUrl) : undefined), [photo]);

  const fieldsDirty = form.name.trim() !== initial.name || form.phone.trim() !== initial.phone || form.bio.trim() !== initial.bio;
  const dirty = fieldsDirty || !!photo;

  async function pick(file: File | undefined) {
    if (!file) return;
    setPhotoError(null);
    try {
      setPhoto(await prepareAvatar(file));
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'This image could not be used.');
    }
  }

  function validate() {
    const e: Record<string, string> = {};
    if (form.name.trim().length < 2) e.name = 'Enter at least 2 characters.';
    if (form.name.trim().length > 120) e.name = 'Keep the name to 120 characters.';
    if (form.phone.trim() && !PHONE_RE.test(form.phone.trim())) e.phone = 'Enter a valid phone number (digits, spaces, hyphens, optional +).';
    if (form.bio.trim().length > 280) e.bio = 'Keep the bio to 280 characters.';
    return e;
  }

  function requestClose(o: boolean) {
    if (o) return onOpenChange(true);
    if (busy) return;
    if (dirty && !confirmDiscard) return setConfirmDiscard(true);
    onOpenChange(false);
  }

  async function save(e?: FormEvent) {
    e?.preventDefault();
    const problems = validate();
    setErrors(problems);
    if (Object.keys(problems).length) return;
    if (!dirty) return onOpenChange(false);
    setBusy(true);
    setServerError(null);
    try {
      if (photo) {
        const r = await api.putBinary<Profile>('/users/me/avatar', photo.blob, photo.type);
        onSaved(r.data);
        setPhoto(null);
      }
      if (fieldsDirty) {
        // Only the allowlisted fields are ever sent.
        const r = await api.patch<Profile>('/users/me', { name: form.name.trim(), phone: form.phone.trim() || null, bio: form.bio.trim() || null });
        onSaved(r.data);
      }
      onOpenChange(false);
      toast('Profile updated.');
    } catch (err) {
      const fe = fieldErrorsOf(err);
      setErrors(fe);
      setServerError(Object.keys(fe).length ? null : err instanceof ApiError ? err.message : 'Could not save your changes.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={requestClose}
      title="Edit profile"
      description="Changes appear across BA Service Desk as soon as you save."
      footer={
        confirmDiscard ? (
          <>
            <span className="mr-auto self-center text-sm text-ink">Discard your unsaved changes?</span>
            <Button variant="secondary" onClick={() => setConfirmDiscard(false)}>
              Keep editing
            </Button>
            <Button variant="destructive" onClick={() => onOpenChange(false)}>
              Discard
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => requestClose(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={busy}>
              {busy && <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />}
              {busy ? 'Saving…' : 'Save changes'}
            </Button>
          </>
        )
      }
    >
      <form className="space-y-4" onSubmit={save} noValidate id="edit-profile">
        {serverError && <Alert tone="red">{serverError}</Alert>}
        <div className="flex items-center gap-4 rounded-xl border border-line/80 bg-surface-muted/60 p-3.5">
          {photo ? (
            <img src={photo.previewUrl} alt="Preview of your new profile photo" className="size-16 shrink-0 rounded-full object-cover ring-2 ring-white" />
          ) : (
            <Avatar name={form.name.trim() || profile.name} src={profile.avatarUrl} size="lg" className="size-16 text-lg ring-2" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-ink">Profile photo</p>
            <p className="text-xs text-muted">{photo ? 'New photo: saved when you select Save changes.' : 'JPEG, PNG or WebP, up to 5 MB.'}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon="camera"
                onClick={() => {
                  if (fileInput.current) {
                    fileInput.current.value = '';
                    fileInput.current.click();
                  }
                }}
              >
                {photo || profile.avatarUrl ? 'Choose another' : 'Choose photo'}
              </Button>
              {photo && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setPhoto(null)}>
                  Undo
                </Button>
              )}
            </div>
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden data-testid="edit-photo-input" onChange={(e) => void pick(e.target.files?.[0])} />
          </div>
        </div>
        {photoError && <Alert tone="red">{photoError}</Alert>}
        <FormField label="Full name" htmlFor="pf-name" error={errors.name}>
          <Input id="pf-name" value={form.name} maxLength={120} autoComplete="name" aria-invalid={!!errors.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </FormField>
        <FormField label="Phone number" htmlFor="pf-phone" error={errors.phone} hint="Optional. For example +91 98200 12345.">
          <Input id="pf-phone" type="tel" value={form.phone} maxLength={20} autoComplete="tel" aria-invalid={!!errors.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </FormField>
        <FormField label="Short bio" htmlFor="pf-bio" error={errors.bio} hint={`Optional. ${280 - form.bio.trim().length} characters left.`}>
          <Textarea id="pf-bio" value={form.bio} rows={3} maxLength={400} aria-invalid={!!errors.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="For example: Home theatre specialist covering Thane and Navi Mumbai." />
        </FormField>
        <div className={cn('rounded-xl border border-line/80 bg-surface-muted/70 px-3.5 py-3 text-xs text-muted')}>
          <p>
            <span className="font-medium text-ink">Email</span> {profile.email} · <span className="font-medium text-ink">Role</span> {ROLE_LABEL[profile.role]}
          </p>
          <p className="mt-1">Email, role and account status are managed by your service manager.</p>
        </div>
        <button type="submit" className="sr-only" tabIndex={-1}>
          Save
        </button>
      </form>
    </Dialog>
  );
}
