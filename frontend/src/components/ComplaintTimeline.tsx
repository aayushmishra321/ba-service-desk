import { Icon, type IconName } from '@/components/icons';
import { fmtDateTime } from '@/lib/format';
import type { TimelineEvent } from '@/lib/types';
import { cn } from '@/lib/utils';

const KIND: Record<string, { icon: IconName; chip: string; label: string }> = {
  created: { icon: 'plus', chip: 'bg-navy text-white', label: 'Registered' },
  assignment: { icon: 'user', chip: 'bg-teal-50 text-teal-text ring-1 ring-teal-200/70', label: 'Assignment' },
  status: { icon: 'arrowRight', chip: 'bg-primary-soft text-primary-strong ring-1 ring-accent-100', label: 'Status' },
  visit: { icon: 'wrench', chip: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200/70', label: 'Visit' },
  approval: { icon: 'file', chip: 'bg-amber-50 text-warning-text ring-1 ring-amber-200/80', label: 'Estimate' },
  confirmation: { icon: 'checkCircle', chip: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200/80', label: 'Customer' },
  reopened: { icon: 'refresh', chip: 'bg-red-50 text-danger ring-1 ring-red-200/80', label: 'Reopened' },
  activity: { icon: 'flag', chip: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200', label: 'Activity' },
};

/** Vertical timeline of the real complaint history returned by the API (newest last). */
export function ComplaintTimeline({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) return <p className="text-sm text-muted">No history yet.</p>;
  return (
    <ol className="relative">
      {events.map((e, i) => {
        const k = KIND[e.type] ?? KIND.activity!;
        const last = i === events.length - 1;
        return (
          <li key={i} className="relative flex gap-4 pb-6 last:pb-0">
            {!last && <span className="absolute left-[15px] top-9 bottom-1 w-px bg-line" aria-hidden />}
            <span className={cn('relative z-10 grid size-8 shrink-0 place-items-center rounded-full', k.chip)}>
              <Icon name={k.icon} className="size-4" />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p className="text-sm font-medium text-ink">
                  <span className="sr-only">{k.label}: </span>
                  {e.title}
                </p>
                <time className="tabular shrink-0 text-xs text-muted" dateTime={e.at}>
                  {fmtDateTime(e.at)}
                </time>
              </div>
              {e.detail && <p className="mt-1 rounded-lg bg-surface-muted px-3 py-2 text-[13px] leading-5 text-ink/80">{e.detail}</p>}
              {e.actor && <p className="mt-1 text-xs text-muted">by {e.actor}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
