// shadcn/ui-style primitives customised for the BA Service Desk design system.
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps, ReactNode } from 'react';
import { Icon, type IconName } from '@/components/icons';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'ba-transition inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-[10px] text-sm font-medium active:translate-y-px disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-primary text-white shadow-[0_1px_2px_rgba(20,36,61,0.12),inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-primary-strong',
        secondary: 'border border-line bg-white/90 text-ink shadow-[0_1px_2px_rgba(20,36,61,0.05)] hover:border-line-strong hover:bg-white',
        destructive: 'bg-danger text-white hover:bg-red-700',
        ghost: 'text-ink hover:bg-slate-900/[0.05]',
        subtle: 'bg-primary-soft text-primary-strong hover:bg-accent-100',
        link: 'h-auto px-0 text-primary-strong underline-offset-4 hover:underline',
      },
      size: { default: 'h-9 px-3.5', sm: 'h-8 px-2.5 text-[13px]', lg: 'h-11 px-5 text-[15px]', icon: 'size-9' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export function Button({
  className,
  variant,
  size,
  type = 'button',
  icon,
  children,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { icon?: IconName }) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props}>
      {icon && <Icon name={icon} className="size-4" />}
      {children}
    </button>
  );
}

const field =
  'ba-transition w-full rounded-[10px] border border-line bg-white px-3 text-base text-ink sm:text-sm shadow-[0_1px_1px_rgba(20,36,61,0.03)] placeholder:text-slate-400 hover:border-line-strong focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted aria-invalid:border-danger aria-invalid:ring-danger/15';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(field, 'h-10', className)} {...props} />;
}
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(field, 'min-h-24 py-2.5 leading-6', className)} {...props} />;
}
export function Select({ className, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        field,
        'h-10 appearance-none bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-9',
        "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2356657c' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='m6 9.5 6 6 6-6'/%3E%3C/svg%3E\")]",
        className,
      )}
      {...props}
    />
  );
}
export function Label({ className, ...props }: ComponentProps<'label'>) {
  return <label className={cn('mb-1.5 block text-[13px] font-medium text-ink', className)} {...props} />;
}

export function FormField({
  label,
  htmlFor,
  error,
  hint,
  labelAside,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  /** Optional element shown at the right of the label (e.g. a "Forgot password?" link). */
  labelAside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      {labelAside ? (
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <Label htmlFor={htmlFor} className="mb-0">
            {label}
          </Label>
          {labelAside}
        </div>
      ) : (
        <Label htmlFor={htmlFor}>{label}</Label>
      )}
      {children}
      {hint && !error && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
      {error && (
        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-danger" role="alert">
          <Icon name="alert" className="size-3.5" />
          {error}
        </p>
      )}
    </div>
  );
}

/** Card surfaces: `glass` for summaries and panels, `solid` (default) for dense data. */
export function Card({ className, variant = 'solid', ...props }: ComponentProps<'section'> & { variant?: 'solid' | 'glass' }) {
  return <section className={cn('min-w-0 rounded-2xl', variant === 'glass' ? 'glass' : 'surface', className)} {...props} />;
}

export function CardHeader({ title, actions, description, icon }: { title: ReactNode; actions?: ReactNode; description?: ReactNode; icon?: IconName }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 pb-3 pt-4">
      <div className="flex min-w-0 items-start gap-3">
        {icon && (
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-strong">
            <Icon name={icon} className="size-4" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold leading-6 text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-[13px] leading-5 text-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('px-5 pb-5', className)} {...props} />;
}

const badgeTone = {
  slate: 'bg-slate-100 text-slate-700 ring-slate-200/80',
  blue: 'bg-primary-soft text-primary-strong ring-accent-100',
  teal: 'bg-teal-50 text-teal-text ring-teal-200/70',
  green: 'bg-emerald-50 text-emerald-800 ring-emerald-200/80',
  amber: 'bg-amber-50 text-warning-text ring-amber-200/80',
  red: 'bg-red-50 text-red-700 ring-red-200/80',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200/80',
  navy: 'bg-navy text-white ring-navy',
} as const;
const dotTone: Record<keyof typeof badgeTone, string> = {
  slate: 'bg-slate-400',
  blue: 'bg-primary',
  teal: 'bg-teal',
  green: 'bg-success',
  amber: 'bg-warning',
  red: 'bg-danger',
  violet: 'bg-violet-500',
  navy: 'bg-white',
};
export type Tone = keyof typeof badgeTone;

/** Badges always carry text; the optional dot adds a shape cue so state never relies on colour alone. */
export function Badge({ tone = 'slate', dot = false, className, children, ...props }: ComponentProps<'span'> & { tone?: Tone; dot?: boolean }) {
  return (
    <span
      className={cn('inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium leading-5 ring-1 ring-inset', badgeTone[tone], className)}
      {...props}
    >
      {dot && <span className={cn('size-1.5 shrink-0 rounded-full', dotTone[tone])} aria-hidden />}
      <span className="inline-flex min-w-0 items-center gap-1 overflow-hidden">{children}</span>
    </span>
  );
}

export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div className="relative min-w-0 overflow-x-auto">
      <table className={cn('w-full border-collapse text-left text-sm', className)} {...props} />
    </div>
  );
}
export function Th({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      scope="col"
      className={cn('whitespace-nowrap border-y border-line bg-surface-muted px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.04em] text-muted first:pl-5 last:pr-5', className)}
      {...props}
    />
  );
}
export function Td({ className, ...props }: ComponentProps<'td'>) {
  return <td className={cn('border-b border-line/70 px-4 py-3 align-top first:pl-5 last:pr-5', className)} {...props} />;
}

const alertTone = {
  amber: { box: 'border-amber-200 bg-amber-50/80 text-amber-950', icon: 'text-warning-text', name: 'alert' as IconName },
  red: { box: 'border-red-200 bg-red-50/80 text-red-950', icon: 'text-danger', name: 'alert' as IconName },
  blue: { box: 'border-accent-100 bg-primary-soft/80 text-navy', icon: 'text-primary-strong', name: 'clock' as IconName },
  green: { box: 'border-emerald-200 bg-emerald-50/80 text-emerald-950', icon: 'text-success', name: 'checkCircle' as IconName },
};
export function Alert({ tone = 'amber', title, children }: { tone?: keyof typeof alertTone; title?: string; children: ReactNode }) {
  const t = alertTone[tone];
  return (
    <div className={cn('flex gap-3 rounded-xl border px-3.5 py-3 text-sm', t.box)} role={tone === 'red' ? 'alert' : 'status'}>
      <Icon name={t.name} className={cn('mt-0.5 size-4', t.icon)} />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        <div className={title ? 'mt-0.5 opacity-90' : ''}>{children}</div>
      </div>
    </div>
  );
}

export function Dl({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(7rem,auto)_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
      {items.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="min-w-0 break-words text-ink">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton h-4', className)} aria-hidden />;
}
