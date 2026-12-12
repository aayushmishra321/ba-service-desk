import { useState } from 'react';
import { Icon, type IconName } from '@/components/icons';
import { EmptyState, ErrorState, LoadingSkeleton, PageHeader, useToast } from '@/components/shared';
import { Button, Card, CardHeader, FormField, Input, Table, Td, Th } from '@/components/ui/primitives';
import { downloadCsv, qs } from '@/lib/api';
import { daysAgoIso, todayIso } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import { cn } from '@/lib/utils';

type Row = Record<string, unknown>;
const REPORTS: { key: string; label: string; icon: IconName; ranged: boolean; description: string; summary: (rows: Row[]) => [string, number][] }[] = [
  {
    key: 'summary',
    label: 'Complaint summary',
    icon: 'list',
    ranged: true,
    description: 'Every complaint registered in the period with status, coverage and technician.',
    summary: (r) => [
      ['Complaints', r.length],
      ['Closed', r.filter((x) => x.status === 'CLOSED').length],
      ['Overdue now', r.filter((x) => x.overdue === true).length],
      ['Escalated', r.filter((x) => x.escalated === true).length],
    ],
  },
  {
    key: 'technicians',
    label: 'Technician performance',
    icon: 'team',
    ranged: true,
    description: 'Assignments received, rejected, resolved and average hours to resolve.',
    summary: (r) => [
      ['Technicians', r.length],
      ['Assignments', r.reduce((n, x) => n + Number(x.assignmentsReceived ?? 0), 0)],
      ['Resolved', r.reduce((n, x) => n + Number(x.resolved ?? 0), 0)],
      ['Active workload', r.reduce((n, x) => n + Number(x.currentWorkload ?? 0), 0)],
    ],
  },
  {
    key: 'coverage',
    label: 'Warranty vs AMC vs paid',
    icon: 'shield',
    ranged: true,
    description: 'Volume, resolution time and estimates by coverage type.',
    summary: (r) => [
      ['Complaints', r.reduce((n, x) => n + Number(x.complaints ?? 0), 0)],
      ['Closed', r.reduce((n, x) => n + Number(x.closed ?? 0), 0)],
      ['Estimates approved', r.reduce((n, x) => n + Number(x.estimatesApproved ?? 0), 0)],
      ['Estimates rejected', r.reduce((n, x) => n + Number(x.estimatesRejected ?? 0), 0)],
    ],
  },
  {
    key: 'overdue',
    label: 'Overdue complaints',
    icon: 'alert',
    ranged: false,
    description: 'Currently past their response or resolution target.',
    summary: (r) => [
      ['Overdue', r.length],
      ['No response yet', r.filter((x) => x.responseOverdue === true).length],
      ['Escalated', r.filter((x) => x.escalated === true).length],
    ],
  },
  {
    key: 'recurring',
    label: 'Recurring complaints',
    icon: 'refresh',
    ranged: false,
    description: 'Systems with two or more complaints in the last 90 days.',
    summary: (r) => [
      ['Systems', r.length],
      ['Complaints', r.reduce((n, x) => n + Number(x.complaints ?? 0), 0)],
      ['Reopen events', r.reduce((n, x) => n + Number(x.reopenEvents ?? 0), 0)],
    ],
  },
];

const header = (k: string) => k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const cell = (v: unknown) => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return new Date(v).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
  return String(v);
};

export function ReportsPage() {
  const toast = useToast();
  const [report, setReport] = useState('summary');
  const [from, setFrom] = useState(daysAgoIso(30));
  const [to, setTo] = useState(todayIso());
  const [downloading, setDownloading] = useState(false);
  const def = REPORTS.find((r) => r.key === report)!;
  const path = `/reports/${report}${def.ranged ? qs({ from, to }) : ''}`;
  const { data, error, loading, reload } = useApi<Row[]>(path);
  const columns = data?.[0] ? Object.keys(data[0]).filter((k) => k !== 'id' && k !== 'installedSystemId') : [];

  async function exportCsv() {
    setDownloading(true);
    try {
      await downloadCsv(path, `${report}-report.csv`);
    } catch {
      toast('Could not download the report.', 'red');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <>
      <PageHeader title="Reports" description="Operational reports from live data. Every report exports as CSV." />

      <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5" role="group" aria-label="Report type">
        {REPORTS.map((r) => (
          <button
            key={r.key}
            aria-pressed={report === r.key}
            onClick={() => setReport(r.key)}
            className={cn(
              'ba-transition flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-[13px] font-medium',
              report === r.key ? 'border-primary/30 bg-white text-ink shadow-card ring-2 ring-primary/15' : 'border-line bg-white/60 text-muted hover:bg-white hover:text-ink',
            )}
          >
            <span className={cn('grid size-7 shrink-0 place-items-center rounded-lg', report === r.key ? 'bg-primary text-white' : 'bg-surface-muted text-muted')}>
              <Icon name={r.icon} className="size-4" />
            </span>
            <span className="min-w-0 leading-tight">{r.label}</span>
          </button>
        ))}
      </div>

      <Card>
        <CardHeader
          title={def.label}
          description={def.description}
          actions={
            <Button variant="secondary" icon="download" disabled={!data?.length || downloading} onClick={exportCsv}>
              {downloading ? 'Preparing…' : 'Export CSV'}
            </Button>
          }
        />
        {def.ranged && (
          <div className="flex flex-wrap items-end gap-3 px-5 pb-4">
            <FormField label="From" htmlFor="rfrom">
              <Input id="rfrom" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="w-44" />
            </FormField>
            <FormField label="To" htmlFor="rto">
              <Input id="rto" type="date" value={to} min={from} max={todayIso()} onChange={(e) => setTo(e.target.value)} className="w-44" />
            </FormField>
          </div>
        )}
        {data && data.length > 0 && (
          <dl className="grid grid-cols-2 border-t border-line md:grid-cols-4">
            {def.summary(data).map(([k, v], i) => (
              <div key={k} className={cn('px-5 py-3.5', i % 2 === 1 && 'border-l border-line', i >= 2 && 'max-md:border-t max-md:border-line', i >= 1 && 'md:border-l md:border-line')}>
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="tabular mt-0.5 text-xl font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {loading && !data ? (
          <LoadingSkeleton />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data?.length ? (
          <EmptyState title="No rows for this report" icon="chart">
            {def.ranged ? 'Try a wider date range.' : 'Nothing matches right now.'}
          </EmptyState>
        ) : (
          <Table className={loading ? 'opacity-60' : ''}>
            <thead>
              <tr>
                {columns.map((c) => (
                  <Th key={c}>{header(c)}</Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((row, i) => (
                <tr key={i} className="ba-transition hover:bg-primary-soft/30">
                  {columns.map((c) => (
                    <Td key={c} className="tabular whitespace-nowrap text-[13px]">
                      {cell(row[c])}
                    </Td>
                  ))}
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
