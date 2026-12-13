import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon, type IconName } from '@/components/icons';
import { Alert, Badge, Button, Skeleton, type Tone } from '@/components/ui/primitives';
import { COVERAGE_LABEL, PRIORITY_LABEL, STATUS_LABEL } from '@/lib/format';
import { assetUrl, type ApiError } from '@/lib/api';
import type { ComplaintStatus, Coverage, Priority, Sla } from '@/lib/types';
import { cn } from '@/lib/utils';

// ---------- Status indicators (text + dot, never colour alone) ----------
const STATUS_TONE: Record<ComplaintStatus, Tone> = {
  OPEN: 'blue',
  AWAITING_APPROVAL: 'violet',
  ASSIGNED: 'teal',
  IN_PROGRESS: 'teal',
  ON_HOLD: 'amber',
  RESOLVED: 'violet',
  CLOSED: 'green',
  REOPENED: 'red',
  CANCELLED: 'slate',
};
export const StatusBadge = ({ status }: { status: ComplaintStatus }) => (
  <Badge tone={STATUS_TONE[status]} dot>
    {STATUS_LABEL[status]}
  </Badge>
);

const PRIORITY_STYLE: Record<Priority, { tone: Tone; bars: number }> = { URGENT: { tone: 'red', bars: 4 }, HIGH: { tone: 'amber', bars: 3 }, MEDIUM: { tone: 'slate', bars: 2 }, LOW: { tone: 'slate', bars: 1 } };
/** Priority shows a 1–4 bar glyph as well as the word. */
export function PriorityBadge({ priority }: { priority: Priority }) {
  const s = PRIORITY_STYLE[priority];
  return (
    <Badge tone={s.tone} className="gap-1.5">
      <span className="inline-flex items-end gap-[2px]" aria-hidden>
        {[1, 2, 3, 4].map((b) => (
          <span key={b} className={cn('w-[3px] rounded-sm', b <= s.bars ? 'bg-current' : 'bg-current opacity-25')} style={{ height: 3 + b * 2 }} />
        ))}
      </span>
      {PRIORITY_LABEL[priority]}
    </Badge>
  );
}

const COVERAGE_STYLE: Record<Coverage, { tone: Tone; icon: IconName }> = {
  UNDER_WARRANTY: { tone: 'green', icon: 'shield' },
  UNDER_AMC: { tone: 'teal', icon: 'refresh' },
  PAID_SERVICE: { tone: 'violet', icon: 'file' },
  MANUAL_VERIFICATION: { tone: 'amber', icon: 'alert' },
};
export function CoverageBadge({ coverage }: { coverage: Coverage }) {
  const s = COVERAGE_STYLE[coverage];
  return (
    <Badge tone={s.tone}>
      <span className="inline-flex items-center gap-1">
        <Icon name={s.icon} className="size-3.5" />
        {COVERAGE_LABEL[coverage]}
      </span>
    </Badge>
  );
}

export function SlaBadge({ sla }: { sla: Sla }) {
  if (!sla.overdue) return null;
  return (
    <Badge tone="red">
      <span className="inline-flex items-center gap-1">
        <Icon name="clock" className="size-3.5" />
        {sla.responseOverdue ? 'Response overdue' : 'Overdue'}
      </span>
    </Badge>
  );
}

// ---------- Layout ----------
export function PageHeader({ title, description, actions, eyebrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-primary-strong">{eyebrow}</p>}
        <h1 className="text-[26px] font-semibold leading-8 text-ink">{title}</h1>
        {description && <p className="mt-1.5 max-w-3xl text-sm leading-6 text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-end gap-2">{actions}</div>}
    </header>
  );
}

export function Avatar({
  name,
  src,
  size = 'md',
  tone = 'light',
  className,
}: {
  name: string;
  /** Profile photo URL; initials are shown when missing or if the image fails to load. */
  src?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  tone?: 'light' | 'dark';
  className?: string;
}) {
  // Remember which URL failed so a new photo is tried again.
  const [failedSrc, setFailedSrc] = useState<string | null | undefined>(null);
  const failed = failedSrc === src;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  const dims = { sm: 'size-7 text-[11px]', md: 'size-9 text-xs', lg: 'size-11 text-sm', xl: 'size-28 text-3xl' }[size];
  const url = assetUrl(src);
  if (url && !failed) {
    return <img src={url} alt="" onError={() => setFailedSrc(src)} className={cn('shrink-0 rounded-full object-cover ring-1 ring-white', dims, className)} />;
  }
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-semibold tracking-wide',
        tone === 'dark' ? 'bg-white/12 text-white ring-1 ring-white/20' : 'bg-gradient-to-br from-accent-100 to-teal-100 text-navy ring-1 ring-white',
        dims,
        className,
      )}
      aria-hidden
    >
      {initials}
    </span>
  );
}

// ---------- Metrics ----------
interface MetricTone {
  chip: string;
  curve: string;
  value?: string;
}
const METRIC_TONES = {
  navy: { chip: 'bg-[#e6ebf5] text-navy', curve: 'text-navy' },
  blue: { chip: 'bg-primary-soft text-primary-strong', curve: 'text-primary' },
  teal: { chip: 'bg-teal-50 text-teal-text', curve: 'text-teal' },
  sky: { chip: 'bg-sky-50 text-sky-700', curve: 'text-sky-500' },
  green: { chip: 'bg-emerald-50 text-success', curve: 'text-success' },
  amber: { chip: 'bg-amber-50 text-warning-text', curve: 'text-warning', value: 'text-warning-text' },
  red: { chip: 'bg-red-50 text-danger', curve: 'text-danger', value: 'text-danger' },
} satisfies Record<string, MetricTone>;

/**
 * KPI card: circular tinted icon on the left, a label area reserved for two lines,
 * and the value underneath, so values line up across a row even when labels wrap.
 */
export function MetricCard({
  label,
  value,
  icon,
  tone = 'blue',
  to,
  title,
  emphasise = false,
}: {
  label: string;
  value: ReactNode;
  icon: IconName;
  tone?: keyof typeof METRIC_TONES;
  to?: string;
  /** Extra explanation shown on hover and read by screen readers. */
  title?: string;
  emphasise?: boolean;
}) {
  const t: MetricTone = METRIC_TONES[tone];
  const body = (
    <div title={title} className={cn('glass lift group relative flex h-full min-h-[104px] items-center gap-4 overflow-hidden rounded-2xl p-4 sm:min-h-[112px] sm:p-5', to && 'cursor-pointer hover:border-white')}>
      <svg viewBox="0 0 132 72" className={cn('metric-curve', t.curve)} fill="none" aria-hidden>
        <path d="M8 72C30 46 62 34 132 30" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1.5" />
        <path d="M40 72C62 54 92 48 132 47" stroke="currentColor" strokeOpacity="0.11" strokeWidth="1.5" />
        <path d="M70 72c20-10 38-13 62-12v12H70Z" fill="currentColor" fillOpacity="0.05" />
      </svg>
      <span className={cn('relative grid size-11 shrink-0 place-items-center rounded-full ring-4 ring-white/60', t.chip)}>
        <Icon name={icon} className="size-5" />
      </span>
      <div className="relative flex min-w-0 flex-1 flex-col">
        <p className="flex min-h-10 items-center text-[13px] font-medium leading-5 text-muted">
          <span className="line-clamp-2">{label}</span>
        </p>
        <p className={cn('tabular text-[28px] font-bold leading-9 tracking-tight sm:text-[32px] sm:leading-10', emphasise && t.value ? t.value : 'text-ink')}>{value}</p>
      </div>
      {to && <Icon name="arrowRight" className="absolute right-4 top-4 size-4 text-muted opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />}
      {title && <span className="sr-only">{title}</span>}
    </div>
  );
  return to ? (
    <Link to={to} className="block h-full rounded-2xl" aria-label={`${label}: ${typeof value === 'number' || typeof value === 'string' ? value : ''}${title ? `. ${title}` : ''}. Open list`}>
      {body}
    </Link>
  ) : (
    body
  );
}

// ---------- States ----------
export function LoadingSkeleton({ rows = 5, label = 'Loading…' }: { rows?: number; label?: string }) {
  return (
    <div className="space-y-3 px-5 py-5" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="hidden h-4 w-28 sm:block" />
        </div>
      ))}
    </div>
  );
}
export const Loading = ({ label }: { label?: string }) => <LoadingSkeleton label={label} />;

export function EmptyState({ title, children, icon = 'inbox' }: { title: string; children?: ReactNode; icon?: IconName }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="grid size-11 place-items-center rounded-2xl bg-surface-muted text-muted ring-1 ring-line">
        <Icon name={icon} className="size-5" />
      </span>
      <p className="mt-3 text-sm font-semibold text-ink">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-muted">{children}</div>}
    </div>
  );
}
export const Empty = EmptyState;

export function ErrorState({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  return (
    <div className="p-5">
      <Alert tone="red" title={error.status === 403 ? 'Not allowed' : error.status === 404 ? 'Not found' : 'Something went wrong'}>
        <p>{error.message}</p>
        {onRetry && error.status !== 403 && error.status !== 404 && (
          <Button variant="secondary" size="sm" className="mt-2" icon="refresh" onClick={onRetry}>
            Try again
          </Button>
        )}
      </Alert>
    </div>
  );
}

export function Pagination({ page, totalPages, total, onPage }: { page: number; totalPages: number; total: number; onPage: (p: number) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-[13px] text-muted">
      <span className="tabular">
        {total} result{total === 1 ? '' : 's'}
      </span>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" icon="chevronLeft" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <span className="tabular px-1">
          {page} / {totalPages}
        </span>
        <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
          Next
          <Icon name="chevronRight" className="size-4" />
        </Button>
      </div>
    </div>
  );
}

export const RefLink = ({ id, reference }: { id: string; reference: string }) => (
  <Link to={`/complaints/${id}`} className="ba-transition font-mono text-[13px] font-semibold text-primary-strong hover:text-navy hover:underline">
    {reference}
  </Link>
);

// ---------- Toasts ----------
interface Toast {
  id: number;
  tone: 'green' | 'red';
  text: string;
}
const ToastContext = createContext<(text: string, tone?: 'green' | 'red') => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: 'green' | 'red' = 'green') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, tone, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="glass-strong animate-in flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-sm text-ink">
            <Icon name={t.tone === 'green' ? 'checkCircle' : 'alert'} className={cn('mt-0.5 size-4', t.tone === 'green' ? 'text-success' : 'text-danger')} />
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
export const useToast = () => useContext(ToastContext);
