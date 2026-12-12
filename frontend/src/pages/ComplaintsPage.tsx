import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CoverageBadge, Empty, ErrorState, Loading, PageHeader, Pagination, PriorityBadge, RefLink, SlaBadge, StatusBadge } from '@/components/shared';
import { Icon, SYSTEM_ICON } from '@/components/icons';
import { Badge, Button, Card, Input, Select, Table, Td, Th } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import { qs } from '@/lib/api';
import { COVERAGE_LABEL, COVERAGES, PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL, relative } from '@/lib/format';
import type { ComplaintListItem } from '@/lib/types';
import { useApi } from '@/lib/useApi';

const QUICK = [
  { key: 'unassigned', label: 'Needs assignment', params: { status: 'OPEN,REOPENED' } },
  { key: 'confirm', label: 'Awaiting confirmation', params: { status: 'RESOLVED' } },
  { key: 'approval', label: 'Awaiting approval', params: { status: 'AWAITING_APPROVAL' } },
  { key: 'overdue', label: 'Overdue', params: { overdue: 'true' } },
  { key: 'escalated', label: 'Escalated', params: { escalated: 'true' } },
] as const;

export function ComplaintsPage({ scope }: { scope: 'all' | 'mine' }) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') ?? '');
  const get = (k: string) => params.get(k) ?? '';
  const page = Number(params.get('page') ?? '1');

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  const query = qs({
    page,
    pageSize: 20,
    status: get('status') || (scope === 'mine' && !get('status') ? 'ASSIGNED,IN_PROGRESS,ON_HOLD' : undefined),
    priority: get('priority'),
    coverage: get('coverage'),
    overdue: get('overdue'),
    escalated: get('escalated'),
    search: get('search'),
    installedSystemId: get('installedSystemId'),
    technicianId: get('technicianId'),
    sort: get('sort') || 'createdAt',
    order: get('order') || 'desc',
  });
  const { data, meta, error, loading, reload } = useApi<ComplaintListItem[]>(`/complaints${query}`);
  const clearable = ['status', 'priority', 'coverage', 'overdue', 'escalated', 'search', 'installedSystemId', 'technicianId'].some((k) => params.get(k));

  return (
    <>
      <PageHeader
        title={scope === 'mine' ? 'My assigned complaints' : 'All complaints'}
        description={scope === 'mine' ? 'Complaints currently assigned to you. Accept new assignments promptly.' : 'Every complaint, filterable by status, priority and coverage.'}
        actions={
          scope === 'all' && (
            <Link to="/complaints/new">
              <Button icon="plus">Register complaint</Button>
            </Link>
          )
        }
      />

      {scope === 'all' && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Quick filters">
          {QUICK.map((q) => {
            const active = Object.entries(q.params).every(([k, v]) => params.get(k) === v);
            return (
              <Button key={q.key} size="sm" aria-pressed={active} className="rounded-full" variant={active ? 'default' : 'secondary'} onClick={() => update(active ? { status: '', overdue: '', escalated: '' } : { status: '', overdue: '', escalated: '', ...q.params })}>
                {q.label}
              </Button>
            );
          })}
        </div>
      )}

      <Card>
        <form
          className="grid grid-cols-2 gap-2.5 border-b border-line p-4 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            update({ search });
          }}
        >
          <div className="relative col-span-2 lg:col-span-1">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input aria-label="Search" className="pl-9" placeholder="Search reference, customer, phone or description" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select aria-label="Status" value={get('status')} onChange={(e) => update({ status: e.target.value })}>
            <option value="">{scope === 'mine' ? 'Active work' : 'All statuses'}</option>
            {get('status').includes(',') && (
              <option value={get('status')}>{get('status').split(',').map((x) => STATUS_LABEL[x as keyof typeof STATUS_LABEL] ?? x).join(' / ')}</option>
            )}
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
          <Select aria-label="Priority" value={get('priority')} onChange={(e) => update({ priority: e.target.value })}>
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABEL[p]}
              </option>
            ))}
          </Select>
          <Select aria-label="Coverage" value={get('coverage')} onChange={(e) => update({ coverage: e.target.value })}>
            <option value="">All coverage</option>
            {COVERAGES.map((c) => (
              <option key={c} value={c}>
                {COVERAGE_LABEL[c]}
              </option>
            ))}
          </Select>
          <Select aria-label="Sort" value={`${get('sort') || 'createdAt'}:${get('order') || 'desc'}`} onChange={(e) => {
            const [sort, order] = e.target.value.split(':') as [string, string];
            update({ sort, order });
          }}>
            <option value="createdAt:desc">Newest first</option>
            <option value="createdAt:asc">Oldest first</option>
            <option value="priority:desc">Highest priority</option>
            <option value="updatedAt:desc">Recently updated</option>
          </Select>
          <div className="col-span-2 flex gap-2 lg:col-span-1">
            <Button type="submit" variant="secondary" className="flex-1 lg:flex-none">
              Search
            </Button>
            {clearable && (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch('');
                  setParams(new URLSearchParams(), { replace: true });
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </form>

        {loading && !data ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data || data.length === 0 ? (
          <Empty title={scope === 'mine' ? 'Nothing assigned to you right now.' : 'No complaints match these filters.'} />
        ) : (
          <>
            {/* Phones and small tablets: touch-friendly cards (technicians on site) */}
            <ul className={cn('divide-y divide-line/80 md:hidden', loading && 'opacity-60')}>
              {data.map((c) => (
                <li key={c.id}>
                  <Link to={`/complaints/${c.id}`} className="ba-transition block px-4 py-4 active:bg-surface-muted">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-[13px] font-semibold text-primary-strong">{c.reference}</p>
                        <p className="mt-0.5 truncate text-[15px] font-medium text-ink">{c.installedSystem.property.customer.name}</p>
                        <p className="flex items-center gap-1.5 truncate text-[13px] text-muted">
                          <Icon name={SYSTEM_ICON[c.installedSystem.systemType] ?? 'cpu'} className="size-3.5" />
                          {c.installedSystem.name} · {c.installedSystem.property.label}
                        </p>
                      </div>
                      <Icon name="chevronRight" className="mt-1 size-5 text-muted" />
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      <StatusBadge status={c.status} />
                      <PriorityBadge priority={c.priority} />
                      <SlaBadge sla={c.sla} />
                      {c.isEscalated && <Badge tone="red" dot>Escalated</Badge>}
                    </div>
                    <p className="mt-2 text-xs text-muted">
                      {c.currentTechnician ? `Technician: ${c.currentTechnician.name}` : 'Unassigned'} · registered {relative(c.createdAt)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="hidden md:block">
            <Table>
              <thead>
                <tr>
                  <Th>Reference</Th>
                  <Th>Customer / system</Th>
                  <Th>Status</Th>
                  <Th>Priority</Th>
                  <Th className="hidden 2xl:table-cell">Coverage</Th>
                  <Th>Technician</Th>
                  <Th className="hidden xl:table-cell">Registered</Th>
                  <Th><span className="sr-only">Actions</span></Th>
                </tr>
              </thead>
              <tbody className={loading ? 'opacity-60' : ''}>
                {data.map((c) => (
                  <tr key={c.id} className="ba-transition group hover:bg-primary-soft/40">
                    <Td>
                      <RefLink id={c.id} reference={c.reference} />
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        <SlaBadge sla={c.sla} />
                        {c.isEscalated && <Badge tone="red" dot>Escalated</Badge>}
                        {c.reopenCount > 0 && <Badge tone="amber">Reopened ×{c.reopenCount}</Badge>}
                      </div>
                    </Td>
                    <Td className="min-w-[12rem]">
                      <div className="font-medium text-ink">{c.installedSystem.property.customer.name}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted">
                        <Icon name={SYSTEM_ICON[c.installedSystem.systemType] ?? 'cpu'} className="size-3.5" />
                        <span>
                          {c.installedSystem.name} · {c.installedSystem.property.label}
                        </span>
                      </div>
                    </Td>
                    <Td>
                      <StatusBadge status={c.status} />
                    </Td>
                    <Td>
                      <PriorityBadge priority={c.priority} />
                    </Td>
                    <Td className="hidden 2xl:table-cell">
                      <CoverageBadge coverage={c.coverageClassification} />
                      {c.approvalStatus !== 'NOT_REQUIRED' && <div className="mt-1 text-xs text-muted">Approval: {c.approvalStatus.toLowerCase()}</div>}
                    </Td>
                    <Td className="whitespace-nowrap">{c.currentTechnician?.name ?? <span className="text-muted">Unassigned</span>}</Td>
                    <Td className="tabular hidden whitespace-nowrap text-[13px] text-muted xl:table-cell">{relative(c.createdAt)}</Td>
                    <Td className="text-right">
                      <Link to={`/complaints/${c.id}`} className="ba-transition inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[13px] font-medium text-primary-strong hover:bg-primary-soft" aria-label={`Open ${c.reference}`}>
                        Open
                        <Icon name="arrowRight" className="size-3.5" />
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            </div>
            {meta?.totalPages !== undefined && (
              <Pagination page={meta.page ?? 1} totalPages={meta.totalPages} total={meta.total ?? 0} onPage={(p) => update({ page: String(p) })} />
            )}
          </>
        )}
      </Card>
    </>
  );
}
