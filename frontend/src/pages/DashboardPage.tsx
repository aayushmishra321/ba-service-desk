import { useState } from 'react';
import { Link } from 'react-router';
import { ResidenceLines } from '@/components/brand';
import { BarList, TrendChart } from '@/components/charts';
import { Icon } from '@/components/icons';
import { Avatar, ErrorState, MetricCard, PriorityBadge, RefLink, StatusBadge } from '@/components/shared';
import { Badge, Button, Card, CardBody, CardHeader, Input, Skeleton } from '@/components/ui/primitives';
import { qs } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { COVERAGE_LABEL, COVERAGES, PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL, daysAgoIso, fmtDate, todayIso } from '@/lib/format';
import type { ComplaintStatus, Coverage, Priority } from '@/lib/types';
import { useApi } from '@/lib/useApi';
import { cn } from '@/lib/utils';

interface Dashboard {
  current: { total: number; byStatus: Record<ComplaintStatus, number>; open: number; overdue: number; escalated: number; awaitingConfirmation: number };
  period: {
    created: number;
    closed: number;
    reopenEvents: number;
    avgResolutionHours: number | null;
    byCoverage: Record<Coverage, number>;
    byPriority: Record<Priority, number>;
    trend: { day: string; created: number; closed: number }[];
  };
  technicianWorkload: { id: string; name: string; availability: string; active: number }[];
}
interface OverdueRow {
  id: string;
  reference: string;
  customer: string;
  priority: Priority;
  status: ComplaintStatus;
  hoursOverdue: number;
  responseOverdue: boolean;
  escalated: boolean;
}

const fmtHours = (h: number) => (h >= 48 ? `${Math.round(h / 24)} d` : `${Math.round(h)} h`);

function DashboardSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading dashboard">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="glass flex min-h-[112px] items-center gap-4 rounded-2xl p-5">
            <Skeleton className="size-11 shrink-0 rounded-full" />
            <div className="flex-1">
              <Skeleton className="w-2/3" />
              <Skeleton className="mt-3 h-8 w-16" />
            </div>
          </div>
        ))}
      </div>
      <Skeleton className="h-20 rounded-2xl" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const [from, setFrom] = useState(daysAgoIso(30));
  const [to, setTo] = useState(todayIso());
  const { data, error, loading, reload } = useApi<Dashboard>(`/dashboard${qs({ from, to })}`);
  const overdue = useApi<OverdueRow[]>('/reports/overdue');
  const firstName = user?.name.split(' ')[0] ?? '';

  return (
    <>
      <section className="glass relative mb-6 overflow-hidden rounded-[20px] px-5 py-6 sm:px-7 sm:py-7" aria-labelledby="welcome-h">
        {/* Architectural watermark, faded towards the text so it never competes with it */}
        <div
          className="pointer-events-none absolute right-6 top-4 hidden h-[118px] w-[340px] text-primary opacity-[0.22] md:block"
          style={{ maskImage: 'linear-gradient(to right, transparent, #000 40%)', WebkitMaskImage: 'linear-gradient(to right, transparent, #000 40%)' }}
          aria-hidden
        >
          <ResidenceLines className="size-full" />
        </div>
        <div className="relative flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
          <div className="min-w-0">
            <h1 id="welcome-h" className="text-[28px] font-bold leading-9 tracking-[-0.02em] text-ink sm:text-[32px] sm:leading-10">
              Welcome back, {firstName}!
            </h1>
            <p className="mt-1.5 text-[15px] text-muted">Here&apos;s the latest service overview for Beyond Alliance.</p>
            {data && (
              <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-ink">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-primary" aria-hidden />
                  <span className="tabular font-semibold">{data.current.open}</span> waiting for action
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-danger" aria-hidden />
                  <span className="tabular font-semibold">{data.current.overdue}</span> overdue
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-teal" aria-hidden />
                  <span className="tabular font-semibold">{data.current.awaitingConfirmation}</span> awaiting customer confirmation
                </span>
              </p>
            )}
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="flex w-full items-center gap-2 rounded-xl border border-line bg-white/85 px-2 py-1.5 shadow-[var(--ba-shadow-sm)] sm:w-auto" role="group" aria-label="Period">
              <Icon name="calendar" className="ml-1 size-4 text-muted" />
              <label htmlFor="from" className="sr-only">
                From
              </label>
              <Input id="from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-8 w-full min-w-0 border-transparent bg-transparent px-1.5 shadow-none sm:w-[9.5rem]" />
              <span className="text-muted" aria-hidden>
                –
              </span>
              <label htmlFor="to" className="sr-only">
                To
              </label>
              <Input id="to" type="date" value={to} min={from} max={todayIso()} onChange={(e) => setTo(e.target.value)} className="h-8 w-full min-w-0 border-transparent bg-transparent px-1.5 shadow-none sm:w-[9.5rem]" />
            </div>
            <Link to="/complaints/new" className="w-full sm:w-auto">
              <Button size="lg" icon="plus" className="w-full sm:w-auto">
                New complaint
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {loading && !data ? (
        <DashboardSkeleton />
      ) : error ? (
        <Card>
          <ErrorState error={error} onRetry={reload} />
        </Card>
      ) : data ? (
        <div className="space-y-6">
          <section aria-labelledby="current-h">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 id="current-h" className="text-[17px] font-semibold text-ink">
                Current workload
              </h2>
              <p className="text-xs text-muted">Live · not affected by the date range</p>
            </div>
            <div className="grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="Total complaints" value={data.current.total} icon="layers" tone="navy" to="/complaints" />
              <MetricCard label="Open complaints" title="Includes reopened and awaiting-approval complaints" value={data.current.open} icon="folderOpen" tone="blue" to="/complaints?status=OPEN,REOPENED,AWAITING_APPROVAL" />
              <MetricCard label="Assigned" value={data.current.byStatus.ASSIGNED} icon="userCheck" tone="teal" to="/complaints?status=ASSIGNED" />
              <MetricCard label="In progress / on hold" value={data.current.byStatus.IN_PROGRESS + data.current.byStatus.ON_HOLD} icon="activity" tone="sky" to="/complaints?status=IN_PROGRESS,ON_HOLD" />
              <MetricCard label="Awaiting confirmation" value={data.current.awaitingConfirmation} icon="hourglass" tone="blue" to="/complaints?status=RESOLVED" />
              <MetricCard label="Closed" value={data.current.byStatus.CLOSED} icon="checkCircle" tone="green" to="/complaints?status=CLOSED" />
              <MetricCard label="Reopened" value={data.current.byStatus.REOPENED} icon="rotateCcw" tone="amber" emphasise={data.current.byStatus.REOPENED > 0} to="/complaints?status=REOPENED" />
              <MetricCard label="Overdue" value={data.current.overdue} icon="alert" tone="red" emphasise={data.current.overdue > 0} to="/complaints?overdue=true" />
            </div>
          </section>

          <section aria-labelledby="period-h" className="glass overflow-hidden rounded-2xl lg:flex">
            <div className="flex items-center gap-3 border-b border-line/70 px-5 py-4 lg:w-[250px] lg:shrink-0 lg:border-b-0 lg:border-r">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-strong">
                <Icon name="calendar" className="size-5" />
              </span>
              <div className="min-w-0">
                <h2 id="period-h" className="text-[15px] font-semibold text-ink">
                  Period summary
                </h2>
                <p className="tabular text-xs text-muted">
                  {fmtDate(from)} – {fmtDate(to)}
                </p>
              </div>
            </div>
            <dl className="grid flex-1 grid-cols-2 md:grid-cols-4">
              {[
                ['Registered in period', data.period.created],
                ['Closed in period', data.period.closed],
                ['Avg. resolution time', data.period.avgResolutionHours === null ? '—' : `${data.period.avgResolutionHours} h`],
                ['Reopen events', data.period.reopenEvents],
              ].map(([k, v], i) => (
                <div
                  key={k as string}
                  className={cn('min-w-0 px-5 py-4', i > 0 && 'md:border-l md:border-line/70', i % 2 === 1 && 'max-md:border-l max-md:border-line/70', i >= 2 && 'max-md:border-t max-md:border-line/70')}
                >
                  <dt className="truncate text-[13px] text-muted">{k}</dt>
                  <dd className="tabular mt-1 text-[24px] font-semibold leading-8 text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="min-w-0 space-y-4">
              <Card variant="glass">
                <CardHeader title="Registered vs closed" description="Complaints per day in the selected period" icon="chart" />
                <CardBody>
                  <TrendChart data={data.period.trend} />
                </CardBody>
              </Card>
              <div className="grid items-start gap-4 sm:grid-cols-2">
                <Card>
                  <CardHeader title="By coverage" description="Registered in period" />
                  <CardBody>
                    <BarList rows={COVERAGES.map((c) => ({ label: COVERAGE_LABEL[c], value: data.period.byCoverage[c] }))} />
                  </CardBody>
                </Card>
                <Card>
                  <CardHeader title="By priority" description="Registered in period" />
                  <CardBody>
                    <BarList rows={PRIORITIES.map((p) => ({ label: PRIORITY_LABEL[p], value: data.period.byPriority[p] }))} />
                  </CardBody>
                </Card>
              </div>
              <Card>
                <CardHeader
                  title="Technician workload"
                  description="Assigned, in progress and on hold"
                  icon="team"
                  actions={
                    <Link className="text-[13px] font-medium text-primary-strong hover:underline" to="/technicians">
                      Manage team
                    </Link>
                  }
                />
                <CardBody>
                  {data.technicianWorkload.length === 0 ? (
                    <p className="text-sm text-muted">No active technicians.</p>
                  ) : (
                    <ul className="grid gap-3 sm:grid-cols-2">
                      {data.technicianWorkload.map((t) => {
                        const max = Math.max(5, ...data.technicianWorkload.map((x) => x.active));
                        return (
                          <li key={t.id} className="rounded-xl border border-line/80 bg-surface-muted/60 p-3.5">
                            <div className="flex items-center gap-3">
                              <Avatar name={t.name} size="sm" />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-ink">{t.name}</p>
                                <p className={cn('text-xs', t.availability === 'AVAILABLE' ? 'text-success' : 'text-muted')}>{t.availability === 'AVAILABLE' ? 'Available' : t.availability === 'ON_LEAVE' ? 'On leave' : 'Off duty'}</p>
                              </div>
                              <span className="tabular text-lg font-semibold text-ink">{t.active}</span>
                            </div>
                            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200/70">
                              <div className="bar-grow-x h-full rounded-full bg-primary" style={{ width: `${(t.active / max) * 100}%` }} />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </CardBody>
              </Card>
            </div>
            <div className="min-w-0 space-y-4">
              <Card variant="glass">
                <CardHeader
                  title="Overdue alerts"
                  description="Past SLA target (demo values)"
                  icon="alert"
                  actions={
                    <Link className="inline-flex items-center gap-1 text-[13px] font-medium text-primary-strong hover:underline" to="/complaints?overdue=true">
                      View all
                      <Icon name="arrowRight" className="size-3.5" />
                    </Link>
                  }
                />
                <div className="pb-2">
                  {overdue.loading && !overdue.data && (
                    <div className="space-y-2 px-5 pb-3">
                      <Skeleton className="h-14" />
                      <Skeleton className="h-14" />
                    </div>
                  )}
                  {overdue.data?.length === 0 && (
                    <p className="flex items-center gap-2 px-5 pb-3 text-sm text-success">
                      <Icon name="checkCircle" className="size-4" />
                      Nothing overdue.
                    </p>
                  )}
                  <ul className="divide-y divide-line/70 border-t border-line/70">
                    {overdue.data?.slice(0, 5).map((o) => (
                      <li key={o.id} className="relative px-5 py-3">
                        <span className={cn('absolute inset-y-3 left-0 w-[3px] rounded-r-full', o.priority === 'URGENT' || o.priority === 'HIGH' ? 'bg-danger' : 'bg-warning')} aria-hidden />
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-baseline gap-2">
                            <RefLink id={o.id} reference={o.reference} />
                            <span className="truncate text-[13px] text-muted">{o.customer}</span>
                          </div>
                          <PriorityBadge priority={o.priority} />
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                          <StatusBadge status={o.status} />
                          <span className="tabular inline-flex items-center gap-1 text-xs font-medium text-danger">
                            <Icon name="clock" className="size-3.5" />
                            {o.responseOverdue ? 'No response' : 'Unresolved'} · {fmtHours(o.hoursOverdue)} over
                          </span>
                          {o.escalated ? (
                            <Badge tone="red" dot>
                              Escalated
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted">Not escalated</span>
                          )}
                          <Link to={`/complaints/${o.id}`} className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-primary-strong hover:underline">
                            {o.escalated ? 'Open' : 'Review & escalate'}
                            <Icon name="arrowRight" className="size-3.5" />
                          </Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                  {data.current.escalated > 0 && (
                    <p className="border-t border-line/70 px-5 pt-2.5 text-xs text-muted">
                      {data.current.escalated} open complaint{data.current.escalated === 1 ? ' is' : 's are'} escalated in total.
                    </p>
                  )}
                </div>
              </Card>
              <Card>
                <CardHeader title="By status" description="Current" />
                <CardBody>
                  <BarList rows={STATUSES.map((s) => ({ label: STATUS_LABEL[s], value: data.current.byStatus[s], href: `/complaints?status=${s}` }))} />
                </CardBody>
              </Card>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
