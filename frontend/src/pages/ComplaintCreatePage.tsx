import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { CoverageBadge, PageHeader, RefLink, StatusBadge, useToast } from '@/components/shared';
import { Alert, Button, Card, CardBody, CardHeader, FormField, Input, Select, Textarea } from '@/components/ui/primitives';
import { ApiError, api, qs } from '@/lib/api';
import { CATEGORIES, PRIORITIES, PRIORITY_LABEL, SOURCES, SYSTEM_TYPES, fmtDateTime, label } from '@/lib/format';
import type { ComplaintStatus, Coverage, Priority } from '@/lib/types';
import { useApi } from '@/lib/useApi';

interface CustomerOption {
  id: string;
  name: string;
  phone: string;
  properties: { id: string; label: string; city: string }[];
}
interface CustomerDetail {
  id: string;
  name: string;
  properties: { id: string; label: string; city: string; systems: { id: string; name: string; systemType: string }[] }[];
}
interface Precheck {
  coverage: { classification: Coverage; note: string; approvalRequired: boolean };
  duplicates: { id: string; reference: string; status: ComplaintStatus; description: string; createdAt: string }[];
  recent: { id: string; reference: string; status: ComplaintStatus; description: string; createdAt: string; closedAt: string | null; canReopen: boolean; version: number }[];
}

export function ComplaintCreatePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const [term, setTerm] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [customerId, setCustomerId] = useState(params.get('customerId') ?? '');
  const [pickedPropertyId, setPropertyId] = useState('');
  const [pickedSystemId, setPickedSystemId] = useState('');
  const [form, setForm] = useState({ source: 'PHONE', category: 'NOT_WORKING', priority: 'MEDIUM' as Priority, description: '' });
  const [relatedId, setRelatedId] = useState('');
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const customers = useApi<CustomerOption[]>(searchTerm ? `/customers${qs({ search: searchTerm, pageSize: 10 })}` : null);
  const customer = useApi<CustomerDetail>(customerId ? `/customers/${customerId}` : null);
  // Pre-select when the customer has only one property / one system.
  const properties = customer.data?.id === customerId ? customer.data.properties : [];
  const propertyId = pickedPropertyId || (properties.length === 1 ? properties[0]!.id : '');
  const property = properties.find((p) => p.id === propertyId);
  const systemId = pickedSystemId || (property?.systems.length === 1 ? property.systems[0]!.id : '');
  const precheck = useApi<Precheck>(systemId ? `/complaints/precheck?installedSystemId=${systemId}` : null);
  // A different system starts with a clean duplicate acknowledgement and no repeat link.
  const [ackSystemId, setAckSystemId] = useState(systemId);
  if (ackSystemId !== systemId) {
    setAckSystemId(systemId);
    setAck(false);
    setRelatedId('');
  }

  const duplicates = precheck.data?.duplicates ?? [];
  const fieldError = (f: string) => error?.fieldErrors.find((e) => e.field === f)?.message;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<{ complaint: { id: string; reference: string } }>('/complaints', {
        installedSystemId: systemId,
        ...form,
        relatedComplaintId: relatedId || undefined,
        acknowledgeDuplicate: ack,
      });
      toast(`Complaint ${r.data.complaint.reference} registered.`);
      navigate(`/complaints/${r.data.complaint.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, 'ERROR', 'Could not register the complaint.'));
      if (err instanceof ApiError && err.code === 'DUPLICATE_WARNING') void precheck.reload();
    } finally {
      setBusy(false);
    }
  }

  async function reopen(id: string, version: number) {
    const reason = form.description.trim().length >= 3 ? form.description.trim() : 'Customer reports the same issue again';
    try {
      await api.post(`/complaints/${id}/reopen`, { version, reason });
      toast('Earlier complaint reopened.');
      navigate(`/complaints/${id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, 'ERROR', 'Could not reopen.'));
    }
  }

  return (
    <>
      <PageHeader title="Register complaint" description="Record a complaint received by phone or WhatsApp. Coverage is checked automatically." />
      <form onSubmit={submit} className="grid gap-4 lg:grid-cols-[1fr_22rem]" noValidate>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Customer, property and system" description="Step 1 · who reported it and what is affected" icon="user" />
            <CardBody className="space-y-3">
              {!customerId ? (
                <>
                  <div className="flex gap-2">
                    <Input
                      aria-label="Search customers"
                      placeholder="Search by name, phone or property"
                      value={term}
                      onChange={(e) => setTerm(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          setSearchTerm(term.trim());
                        }
                      }}
                    />
                    <Button variant="secondary" onClick={() => setSearchTerm(term.trim())} disabled={!term.trim()}>
                      Find
                    </Button>
                  </div>
                  {customers.loading && <p className="text-sm text-muted">Searching…</p>}
                  {customers.data && customers.data.length === 0 && (
                    <Alert tone="blue">
                      No customer found.{' '}
                      <Link className="font-medium underline" to="/customers?new=1">
                        Create the customer first
                      </Link>
                      , then return here.
                    </Alert>
                  )}
                  <ul className="divide-y divide-line/80">
                    {customers.data?.map((c) => (
                      <li key={c.id} className="flex items-center justify-between py-2">
                        <div>
                          <p className="font-medium">{c.name}</p>
                          <p className="text-xs text-muted">
                            {c.phone} · {c.properties.map((p) => p.label).join(', ') || 'No properties'}
                          </p>
                        </div>
                        <Button size="sm" variant="secondary" onClick={() => setCustomerId(c.id)}>
                          Select
                        </Button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between rounded-xl bg-surface-muted px-3 py-2.5 ring-1 ring-line">
                    <span className="font-medium">{customer.data?.name ?? 'Loading…'}</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setCustomerId('');
                        setPropertyId('');
                        setPickedSystemId('');
                      }}
                    >
                      Change customer
                    </Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField label="Property" htmlFor="property">
                      <Select
                        id="property"
                        value={propertyId}
                        onChange={(e) => {
                          setPropertyId(e.target.value);
                          setPickedSystemId('');
                        }}
                      >
                        <option value="">Select property…</option>
                        {customer.data?.properties.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label} ({p.city})
                          </option>
                        ))}
                      </Select>
                    </FormField>
                    <FormField label="Affected system" htmlFor="system" error={fieldError('installedSystemId')}>
                      <Select id="system" value={systemId} onChange={(e) => setPickedSystemId(e.target.value)} disabled={!property}>
                        <option value="">Select system…</option>
                        {property?.systems.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} — {label(SYSTEM_TYPES, s.systemType)}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                  </div>
                  {customer.data && customer.data.properties.length === 0 && (
                    <Alert>
                      This customer has no properties yet.{' '}
                      <Link className="underline" to={`/customers/${customerId}`}>
                        Add a property and system
                      </Link>
                      .
                    </Alert>
                  )}
                  {property && property.systems.length === 0 && (
                    <Alert>
                      No systems recorded at this property.{' '}
                      <Link className="underline" to={`/customers/${customerId}`}>
                        Add the installed system
                      </Link>
                      .
                    </Alert>
                  )}
                  <p className="text-xs text-muted">One complaint covers one system because coverage is decided per system. Register separate complaints for other systems and link them.</p>
                </>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Complaint details" description="Step 2 · what the customer reported" icon="file" />
            <CardBody className="grid gap-3 sm:grid-cols-3">
              <FormField label="Received via" htmlFor="source">
                <Select id="source" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
                  {SOURCES.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Category" htmlFor="category">
                <Select id="category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {CATEGORIES.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Priority" htmlFor="priority" hint="Drives the SLA target.">
                <Select id="priority" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}>
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_LABEL[p]}
                    </option>
                  ))}
                </Select>
              </FormField>
              <div className="sm:col-span-3">
                <FormField label="Description of the problem" htmlFor="description" error={fieldError('description')}>
                  <Textarea
                    id="description"
                    rows={4}
                    value={form.description}
                    aria-invalid={!!fieldError('description')}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="What the customer reported, when it started, what they have tried."
                  />
                </FormField>
              </div>
            </CardBody>
          </Card>

          {error && error.code !== 'DUPLICATE_WARNING' && <Alert tone="red">{error.message}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !systemId || form.description.trim().length < 10 || (duplicates.length > 0 && !ack)}>
              {busy ? 'Registering…' : 'Register complaint'}
            </Button>
          </div>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader title="Coverage check" description="Proposed automatically; frozen on the complaint when registered." icon="shield" />
            <CardBody>
              {!systemId ? (
                <p className="text-sm text-muted">Select a system to check warranty and AMC.</p>
              ) : precheck.loading ? (
                <p className="text-sm text-muted">Checking…</p>
              ) : precheck.data ? (
                <div className="space-y-2">
                  <CoverageBadge coverage={precheck.data.coverage.classification} />
                  <p className="text-sm text-ink">{precheck.data.coverage.note}</p>
                  {precheck.data.coverage.approvalRequired && <Alert>Chargeable: record an estimate and get the customer's approval before assigning a technician.</Alert>}
                  {precheck.data.coverage.classification === 'MANUAL_VERIFICATION' && <Alert>Assignment stays blocked until a coordinator verifies coverage.</Alert>}
                </div>
              ) : null}
            </CardBody>
          </Card>

          {duplicates.length > 0 && (
            <Card className="border-amber-300">
              <CardHeader title="Possible duplicate" description="This system already has an unfinished complaint." />
              <CardBody className="space-y-2">
                {duplicates.map((d) => (
                  <div key={d.id} className="rounded border border-line p-2">
                    <div className="flex items-center justify-between">
                      <RefLink id={d.id} reference={d.reference} />
                      <StatusBadge status={d.status} />
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted">{d.description}</p>
                  </div>
                ))}
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-0.5" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                  This is a different problem — register a new complaint anyway.
                </label>
              </CardBody>
            </Card>
          )}

          {precheck.data && precheck.data.recent.length > 0 && (
            <Card>
              <CardHeader title="Earlier complaints on this system" description="Last 90 days. Reopen if it is the same issue; never merged automatically." />
              <CardBody className="space-y-2">
                {precheck.data.recent.map((r) => (
                  <div key={r.id} className="rounded border border-line p-2 text-sm">
                    <div className="flex items-center justify-between">
                      <RefLink id={r.id} reference={r.reference} />
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted">{r.description}</p>
                    <p className="text-xs text-muted">Closed {fmtDateTime(r.closedAt)}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {r.canReopen && (
                        <Button size="sm" variant="secondary" onClick={() => reopen(r.id, r.version)}>
                          Reopen this complaint
                        </Button>
                      )}
                      <Button size="sm" variant={relatedId === r.id ? 'default' : 'ghost'} onClick={() => setRelatedId(relatedId === r.id ? '' : r.id)}>
                        {relatedId === r.id ? 'Linked as repeat ✓' : 'Link new complaint as repeat'}
                      </Button>
                    </div>
                  </div>
                ))}
              </CardBody>
            </Card>
          )}
        </aside>
      </form>
    </>
  );
}
