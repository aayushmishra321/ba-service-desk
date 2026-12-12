import { useState } from 'react';
import { Link } from 'react-router';
import { Empty, ErrorState, Loading, PageHeader, Pagination } from '@/components/shared';
import { Badge, Button, Card, Input, Select, Table, Td, Th } from '@/components/ui/primitives';
import { qs } from '@/lib/api';
import { SYSTEM_TYPES, fmtDate, label, todayIso } from '@/lib/format';
import type { Contract } from '@/lib/types';
import { useApi } from '@/lib/useApi';

interface Row extends Contract {
  installedSystem: { id: string; name: string; systemType: string; property: { label: string; customer: { id: string; name: string } } };
}

export function ContractsPage() {
  const [state, setState] = useState('expiring');
  const [type, setType] = useState('');
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const { data, meta, error, loading, reload } = useApi<Row[]>(`/contracts${qs({ state, contractType: type, search, days: 60, page, pageSize: 25 })}`);
  const today = todayIso();

  return (
    <>
      <PageHeader
        title="Warranty & AMC"
        description="Contracts drive the automatic coverage check. Add or edit contracts from the customer page; existing complaints keep the coverage frozen at evaluation."
      />
      <Card>
        <form
          className="grid gap-2.5 border-b border-line p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(term.trim());
            setPage(1);
          }}
        >
          <Select aria-label="Contract state" value={state} onChange={(e) => { setState(e.target.value); setPage(1); }}>
            <option value="expiring">Expiring in 60 days</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="all">All</option>
          </Select>
          <Select aria-label="Contract type" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
            <option value="">Warranty and AMC</option>
            <option value="WARRANTY">Warranty</option>
            <option value="AMC">AMC</option>
          </Select>
          <Input aria-label="Search contracts" placeholder="Search customer, system or contract reference" value={term} onChange={(e) => setTerm(e.target.value)} />
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        {loading && !data ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data?.length ? (
          <Empty title="No contracts match." />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Customer / system</Th>
                  <Th>Type</Th>
                  <Th>Period</Th>
                  <Th>Covers</Th>
                  <Th>State</Th>
                </tr>
              </thead>
              <tbody>
                {data.map((k) => {
                  const end = k.endDate.slice(0, 10);
                  const daysLeft = Math.round((new Date(end).getTime() - new Date(today).getTime()) / 86_400_000);
                  return (
                    <tr key={k.id}>
                      <Td>
                        <Link to={`/customers/${k.installedSystem.property.customer.id}`} className="font-medium text-primary-strong hover:underline">
                          {k.installedSystem.property.customer.name}
                        </Link>
                        <p className="text-xs text-muted">
                          {k.installedSystem.name} ({label(SYSTEM_TYPES, k.installedSystem.systemType)}) · {k.installedSystem.property.label}
                        </p>
                      </Td>
                      <Td>
                        {k.contractType === 'AMC' ? 'AMC' : 'Warranty'}
                        {k.contractRef && <div className="font-mono text-xs text-muted">{k.contractRef}</div>}
                      </Td>
                      <Td className="whitespace-nowrap text-xs">
                        {fmtDate(k.startDate)} – {fmtDate(k.endDate)}
                      </Td>
                      <Td className="text-xs">{[k.coversLabour && 'Labour', k.coversParts && 'Parts', k.coversVisit && 'Visits'].filter(Boolean).join(', ') || '—'}</Td>
                      <Td>
                        {end < today ? (
                          <Badge tone="slate" dot>Expired</Badge>
                        ) : k.startDate.slice(0, 10) > today ? (
                          <Badge tone="blue" dot>Upcoming</Badge>
                        ) : daysLeft <= 60 ? (
                          <Badge tone="amber" dot>Expires in {daysLeft} d</Badge>
                        ) : (
                          <Badge tone="green" dot>Active</Badge>
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            {meta?.totalPages !== undefined && <Pagination page={meta.page ?? 1} totalPages={meta.totalPages} total={meta.total ?? 0} onPage={setPage} />}
          </>
        )}
      </Card>
    </>
  );
}
