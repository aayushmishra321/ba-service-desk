import { useState } from 'react';
import { Link } from 'react-router';
import { Icon, SYSTEM_ICON } from '@/components/icons';
import { Empty, ErrorState, Loading, PageHeader, Pagination } from '@/components/shared';
import { Badge, Button, Card, Input, Select, Table, Td, Th } from '@/components/ui/primitives';
import { qs } from '@/lib/api';
import { SYSTEM_TYPES, fmtDate, label } from '@/lib/format';
import { useApi } from '@/lib/useApi';

interface Row {
  id: string;
  name: string;
  systemType: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  property: { id: string; label: string; city: string; customer: { id: string; name: string } };
  contracts: { id: string; contractType: 'WARRANTY' | 'AMC'; endDate: string }[];
  _count: { complaints: number };
}

export function SystemsPage() {
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const { data, meta, error, loading, reload } = useApi<Row[]>(`/systems${qs({ search, systemType: type, page, pageSize: 25 })}`);

  return (
    <>
      <PageHeader title="Properties & installed systems" description="Every installed system with its property, owner and current coverage. Add systems from the customer page." />
      <Card>
        <form
          className="grid gap-2.5 border-b border-line p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(term.trim());
            setPage(1);
          }}
        >
          <Input aria-label="Search systems" placeholder="Search system, brand, serial number, property or customer" value={term} onChange={(e) => setTerm(e.target.value)} />
          <Select
            aria-label="System type"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All system types</option>
            {SYSTEM_TYPES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        {loading && !data ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data?.length ? (
          <Empty title="No systems found." />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>System</Th>
                  <Th>Customer / property</Th>
                  <Th>Current coverage</Th>
                  <Th>Complaints</Th>
                </tr>
              </thead>
              <tbody>
                {data.map((s) => (
                  <tr key={s.id}>
                    <Td>
                      <div className="flex items-start gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-strong">
                          <Icon name={SYSTEM_ICON[s.systemType] ?? 'cpu'} className="size-[18px]" />
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium text-ink">{s.name}</p>
                          <p className="text-xs text-muted">
                            {label(SYSTEM_TYPES, s.systemType)} · {[s.brand, s.model].filter(Boolean).join(' ') || '—'}
                            {s.serialNumber && ` · S/N ${s.serialNumber}`}
                          </p>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <Link to={`/customers/${s.property.customer.id}`} className="text-primary-strong hover:underline">
                        {s.property.customer.name}
                      </Link>
                      <p className="text-xs text-muted">
                        {s.property.label}, {s.property.city}
                      </p>
                    </Td>
                    <Td>
                      {s.contracts.length === 0 ? (
                        <Badge tone="amber">None active</Badge>
                      ) : (
                        s.contracts.map((k) => (
                          <div key={k.id} className="text-xs">
                            <Badge tone={k.contractType === 'WARRANTY' ? 'green' : 'teal'}>{k.contractType === 'AMC' ? 'AMC' : 'Warranty'}</Badge> until {fmtDate(k.endDate)}
                          </div>
                        ))
                      )}
                    </Td>
                    <Td>
                      {s._count.complaints > 0 ? (
                        <Link to={`/complaints?installedSystemId=${s.id}`} className="text-primary-strong hover:underline">
                          {s._count.complaints}
                        </Link>
                      ) : (
                        0
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            {meta?.totalPages !== undefined && <Pagination page={meta.page ?? 1} totalPages={meta.totalPages} total={meta.total ?? 0} onPage={setPage} />}
          </>
        )}
      </Card>
    </>
  );
}
