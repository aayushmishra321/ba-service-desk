import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ActionDialog, type FormSpec } from '@/components/ActionDialog';
import { Icon } from '@/components/icons';
import { Avatar, Empty, ErrorState, Loading, PageHeader, Pagination, useToast } from '@/components/shared';
import { Button, Card, Input, Table, Td, Th } from '@/components/ui/primitives';
import { api, qs } from '@/lib/api';
import { useApi } from '@/lib/useApi';

interface Row {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  properties: { id: string; label: string; city: string }[];
}

export const CUSTOMER_FORM: FormSpec = {
  title: 'New customer',
  description: 'Use fictional data in this demo. Phone numbers must be unique.',
  confirmLabel: 'Create customer',
  fields: [
    { name: 'name', label: 'Name', type: 'text', required: true },
    { name: 'phone', label: 'Mobile number', type: 'text', required: true, hint: 'e.g. +91 98000 00000' },
    { name: 'altPhone', label: 'Alternate number', type: 'text' },
    { name: 'email', label: 'Email', type: 'text' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
    { name: 'propertyLabel', label: 'First property name (optional)', type: 'text', hint: 'e.g. "Juhu apartment"' },
    { name: 'addressLine', label: 'Address', type: 'text', showIf: (v) => !!v.propertyLabel },
    { name: 'city', label: 'City', type: 'text', showIf: (v) => !!v.propertyLabel },
  ],
};

export function CustomersPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [term, setTerm] = useState(params.get('search') ?? '');
  const page = Number(params.get('page') ?? '1');
  const { data, meta, error, loading, reload } = useApi<Row[]>(`/customers${qs({ search: params.get('search'), page, pageSize: 20 })}`);
  const creating = params.get('new') === '1';
  const setParam = (k: string, v: string) => {
    const n = new URLSearchParams(params);
    if (v) n.set(k, v);
    else n.delete(k);
    setParams(n, { replace: true });
  };

  return (
    <>
      <PageHeader title="Customers" description="Customer contacts, their properties and installed systems." actions={<Button icon="plus" onClick={() => setParam('new', '1')}>New customer</Button>} />
      <Card>
        <form
          className="flex gap-2 border-b border-line p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const n = new URLSearchParams(params);
            if (term.trim()) n.set('search', term.trim());
            else n.delete('search');
            n.delete('page');
            setParams(n, { replace: true });
          }}
        >
          <Input aria-label="Search customers" placeholder="Search by name, phone, email, property or city" value={term} onChange={(e) => setTerm(e.target.value)} />
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        {loading && !data ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data?.length ? (
          <Empty title="No customers found." />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Phone</Th>
                  <Th>Properties</Th>
                </tr>
              </thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c.id} className="ba-transition hover:bg-primary-soft/40">
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar name={c.name} size="sm" />
                        <div className="min-w-0">
                          <Link to={`/customers/${c.id}`} className="font-medium text-ink hover:text-primary-strong hover:underline">
                            {c.name}
                          </Link>
                          {c.email && <div className="truncate text-xs text-muted">{c.email}</div>}
                        </div>
                      </div>
                    </Td>
                    <Td className="tabular whitespace-nowrap">{c.phone}</Td>
                    <Td>
                      <div className="flex flex-wrap gap-1.5">
                        {c.properties.length === 0 && <span className="text-muted">—</span>}
                        {c.properties.map((p) => (
                          <span key={p.id} className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-xs text-ink ring-1 ring-inset ring-line">
                            <Icon name="home" className="size-3 text-muted" />
                            {p.label} · {p.city}
                          </span>
                        ))}
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            {meta?.totalPages !== undefined && <Pagination page={meta.page ?? 1} totalPages={meta.totalPages} total={meta.total ?? 0} onPage={(p) => setParam('page', String(p))} />}
          </>
        )}
      </Card>
      <ActionDialog
        action={creating ? CUSTOMER_FORM : null}
        onClose={() => setParam('new', '')}
        onSubmit={async (v) => {
          const s = (k: string) => (typeof v[k] === 'string' ? (v[k] as string).trim() : '');
          const r = await api.post<{ id: string }>('/customers', {
            name: s('name'),
            phone: s('phone'),
            altPhone: s('altPhone') || undefined,
            email: s('email') || undefined,
            notes: s('notes') || undefined,
            property: s('propertyLabel') ? { label: s('propertyLabel'), addressLine: s('addressLine'), city: s('city') } : undefined,
          });
          toast('Customer created.');
          navigate(`/customers/${r.data.id}`);
        }}
      />
    </>
  );
}
