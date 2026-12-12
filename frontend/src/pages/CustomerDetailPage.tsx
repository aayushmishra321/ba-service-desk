import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ActionDialog, type FormSpec } from '@/components/ActionDialog';
import { CoverageBadge, ErrorState, Loading, PageHeader, PriorityBadge, RefLink, StatusBadge, useToast } from '@/components/shared';
import { Icon, SYSTEM_ICON } from '@/components/icons';
import { Badge, Button, Card, CardBody, CardHeader } from '@/components/ui/primitives';
import { api } from '@/lib/api';
import { SYSTEM_TYPES, fmtDate, fmtDateTime, label, todayIso } from '@/lib/format';
import type { ComplaintStatus, Contract, Coverage, Priority } from '@/lib/types';
import { useApi } from '@/lib/useApi';

interface System {
  id: string;
  name: string;
  systemType: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  installedOn: string | null;
  contracts: Contract[];
}
interface Customer {
  id: string;
  name: string;
  phone: string;
  altPhone: string | null;
  email: string | null;
  notes: string | null;
  properties: { id: string; label: string; addressLine: string; city: string; postcode: string | null; systems: System[] }[];
  complaints: {
    id: string;
    reference: string;
    status: ComplaintStatus;
    priority: Priority;
    coverageClassification: Coverage;
    createdAt: string;
    reopenCount: number;
    installedSystem: { name: string; property: { label: string } };
  }[];
}

type Dialog = { spec: FormSpec; submit: (v: Record<string, string | boolean>) => Promise<unknown>; success: string } | null;
const s = (v: string | boolean | undefined) => (typeof v === 'string' ? v.trim() : '');
const contractState = (k: Contract) => {
  const today = todayIso();
  const end = k.endDate.slice(0, 10);
  if (end < today) return <Badge tone="slate">Expired</Badge>;
  if (k.startDate.slice(0, 10) > today) return <Badge tone="blue">Not started</Badge>;
  return <Badge tone="green">Active</Badge>;
};

export function CustomerDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const { data: c, error, loading, reload } = useApi<Customer>(`/customers/${id}`);
  const [dialog, setDialog] = useState<Dialog>(null);

  if (loading && !c) return <Loading />;
  if (error && !c) return <ErrorState error={error} onRetry={reload} />;
  if (!c) return null;

  const editCustomer = () =>
    setDialog({
      spec: {
        title: 'Edit customer',
        confirmLabel: 'Save',
        fields: [
          { name: 'name', label: 'Name', type: 'text', required: true, initial: c.name },
          { name: 'phone', label: 'Mobile number', type: 'text', required: true, initial: c.phone },
          { name: 'altPhone', label: 'Alternate number', type: 'text', initial: c.altPhone ?? '' },
          { name: 'email', label: 'Email', type: 'text', initial: c.email ?? '' },
          { name: 'notes', label: 'Notes', type: 'textarea', initial: c.notes ?? '' },
        ],
      },
      submit: (v) =>
        api.patch(`/customers/${c.id}`, { name: s(v.name), phone: s(v.phone), altPhone: s(v.altPhone) || null, email: s(v.email) || null, notes: s(v.notes) || undefined }),
      success: 'Customer updated.',
    });

  const propertyFields = (p?: Customer['properties'][number]): FormSpec['fields'] => [
    { name: 'label', label: 'Property name', type: 'text', required: true, initial: p?.label ?? '' },
    { name: 'addressLine', label: 'Address', type: 'text', required: true, initial: p?.addressLine ?? '' },
    { name: 'city', label: 'City', type: 'text', required: true, initial: p?.city ?? '' },
    { name: 'postcode', label: 'PIN code', type: 'text', initial: p?.postcode ?? '' },
  ];
  const propertyBody = (v: Record<string, string | boolean>) => ({ label: s(v.label), addressLine: s(v.addressLine), city: s(v.city), postcode: s(v.postcode) || undefined });

  const systemFields = (x?: System): FormSpec['fields'] => [
    { name: 'systemType', label: 'Type', type: 'select', required: true, initial: x?.systemType ?? '', options: SYSTEM_TYPES.map(([v, l]) => [v, l]) },
    { name: 'name', label: 'Name', type: 'text', required: true, initial: x?.name ?? '', hint: 'e.g. "Living room lighting"' },
    { name: 'brand', label: 'Brand', type: 'text', initial: x?.brand ?? '' },
    { name: 'model', label: 'Model', type: 'text', initial: x?.model ?? '' },
    { name: 'serialNumber', label: 'Serial number', type: 'text', initial: x?.serialNumber ?? '' },
    { name: 'installedOn', label: 'Installed on (YYYY-MM-DD)', type: 'text', initial: x?.installedOn?.slice(0, 10) ?? '' },
  ];
  const systemBody = (v: Record<string, string | boolean>) => ({
    systemType: v.systemType,
    name: s(v.name),
    brand: s(v.brand) || undefined,
    model: s(v.model) || undefined,
    serialNumber: s(v.serialNumber) || undefined,
    installedOn: s(v.installedOn) || undefined,
  });

  const contractFields = (k?: Contract): FormSpec['fields'] => [
    { name: 'contractType', label: 'Type', type: 'select', required: true, initial: k?.contractType ?? '', options: [['WARRANTY', 'Warranty'], ['AMC', 'Annual Maintenance Contract (AMC)']] },
    { name: 'contractRef', label: 'Contract reference', type: 'text', initial: k?.contractRef ?? '' },
    { name: 'startDate', label: 'Start date (YYYY-MM-DD)', type: 'text', required: true, initial: k?.startDate.slice(0, 10) ?? '' },
    { name: 'endDate', label: 'End date (YYYY-MM-DD, inclusive)', type: 'text', required: true, initial: k?.endDate.slice(0, 10) ?? '' },
    { name: 'coversLabour', label: 'Covers labour', type: 'checkbox', initial: k?.coversLabour ?? true },
    { name: 'coversParts', label: 'Covers spare parts', type: 'checkbox', initial: k?.coversParts ?? true },
    { name: 'coversVisit', label: 'Covers visit charges', type: 'checkbox', initial: k?.coversVisit ?? true },
    { name: 'terms', label: 'Terms / exclusions', type: 'textarea', initial: k?.terms ?? '' },
  ];
  const contractBody = (v: Record<string, string | boolean>) => ({
    contractType: v.contractType,
    contractRef: s(v.contractRef) || undefined,
    startDate: s(v.startDate),
    endDate: s(v.endDate),
    coversLabour: v.coversLabour === true,
    coversParts: v.coversParts === true,
    coversVisit: v.coversVisit === true,
    terms: s(v.terms) || undefined,
  });

  return (
    <>
      <PageHeader
        title={c.name}
        description={`${c.properties.length} propert${c.properties.length === 1 ? 'y' : 'ies'} · ${c.complaints.length} complaint${c.complaints.length === 1 ? '' : 's'}`}
        actions={
          <>
            <Button variant="secondary" onClick={editCustomer}>
              Edit customer
            </Button>
            <Link to={`/complaints/new?customerId=${c.id}`}>
              <Button icon="plus">Register complaint</Button>
            </Link>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {c.properties.map((p) => (
            <Card key={p.id}>
              <CardHeader
                title={p.label}
                description={`${p.addressLine}, ${p.city} ${p.postcode ?? ''}`}
                actions={
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setDialog({
                          spec: { title: 'Edit property', confirmLabel: 'Save', fields: propertyFields(p) },
                          submit: (v) => api.patch(`/customers/${c.id}/properties/${p.id}`, propertyBody(v)),
                          success: 'Property updated.',
                        })
                      }
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      onClick={() =>
                        setDialog({
                          spec: { title: `Add system at ${p.label}`, confirmLabel: 'Add system', fields: systemFields() },
                          submit: (v) => api.post(`/customers/${c.id}/properties/${p.id}/systems`, systemBody(v)),
                          success: 'System added.',
                        })
                      }
                    >
                      Add system
                    </Button>
                  </>
                }
              />
              {p.systems.length === 0 ? (
                <CardBody className="text-sm text-muted">No installed systems recorded.</CardBody>
              ) : (
                <div className="divide-y divide-line/80">
                  {p.systems.map((sys) => (
                    <div key={sys.id} className="px-5 py-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-strong">
                            <Icon name={SYSTEM_ICON[sys.systemType] ?? 'cpu'} className="size-[18px]" />
                          </span>
                          <div className="min-w-0">
                          <p className="font-medium text-ink">
                            {sys.name} <span className="font-normal text-muted">· {label(SYSTEM_TYPES, sys.systemType)}</span>
                          </p>
                          <p className="text-xs text-muted">
                            {[sys.brand, sys.model].filter(Boolean).join(' ') || 'Make not recorded'}
                            {sys.serialNumber && ` · S/N ${sys.serialNumber}`}
                            {sys.installedOn && ` · installed ${fmtDate(sys.installedOn)}`}
                          </p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setDialog({
                                spec: { title: 'Edit system', confirmLabel: 'Save', fields: systemFields(sys) },
                                submit: (v) => api.patch(`/systems/${sys.id}`, systemBody(v)),
                                success: 'System updated.',
                              })
                            }
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setDialog({
                                spec: { title: `Add warranty / AMC for ${sys.name}`, confirmLabel: 'Add contract', fields: contractFields() },
                                submit: (v) => api.post(`/systems/${sys.id}/contracts`, contractBody(v)),
                                success: 'Contract added.',
                              })
                            }
                          >
                            Add warranty / AMC
                          </Button>
                        </div>
                      </div>
                      {sys.contracts.length === 0 ? (
                        <p className="mt-2 text-xs text-amber-800">No warranty or AMC on record — complaints will need manual coverage verification.</p>
                      ) : (
                        <ul className="mt-2 space-y-1">
                          {sys.contracts.map((k) => (
                            <li key={k.id} className="flex flex-wrap items-center gap-2 text-xs">
                              {contractState(k)}
                              <span className="font-medium">{k.contractType === 'AMC' ? 'AMC' : 'Warranty'}</span>
                              <span>
                                {fmtDate(k.startDate)} – {fmtDate(k.endDate)}
                              </span>
                              <span className="text-muted">
                                {[k.coversLabour && 'labour', k.coversParts && 'parts', k.coversVisit && 'visits'].filter(Boolean).join(', ') || 'no cover flags'}
                              </span>
                              {k.contractRef && <span className="font-mono text-muted">{k.contractRef}</span>}
                              <Button
                                size="sm"
                                variant="link"
                                className="h-auto"
                                onClick={() =>
                                  setDialog({
                                    spec: {
                                      title: 'Edit contract',
                                      description: 'Existing complaints keep the coverage that was frozen when they were evaluated.',
                                      confirmLabel: 'Save',
                                      fields: contractFields(k),
                                    },
                                    submit: (v) => api.patch(`/contracts/${k.id}`, contractBody(v)),
                                    success: 'Contract updated.',
                                  })
                                }
                              >
                                Edit
                              </Button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ))}
          <Button
            variant="secondary"
            onClick={() =>
              setDialog({
                spec: { title: 'Add property', confirmLabel: 'Add property', fields: propertyFields() },
                submit: (v) => api.post(`/customers/${c.id}/properties`, propertyBody(v)),
                success: 'Property added.',
              })
            }
          >
            Add property
          </Button>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Contact" icon="phone" />
            <CardBody>
              <dl className="space-y-3 text-sm">
                {([['Phone', c.phone], ['Alternate', c.altPhone], ['Email', c.email], ['Notes', c.notes]] as [string, string | null][]).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-muted">{k}</dt>
                    <dd className={k === 'Email' ? 'break-all text-ink' : 'tabular text-ink'}>{v || '—'}</dd>
                  </div>
                ))}
              </dl>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Complaint history" icon="list" />
            {c.complaints.length === 0 ? (
              <CardBody className="text-sm text-muted">No complaints yet.</CardBody>
            ) : (
              <ul className="divide-y divide-line/80 border-t border-line">
                {c.complaints.map((x) => (
                  <li key={x.id} className="px-5 py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <RefLink id={x.id} reference={x.reference} />
                      <StatusBadge status={x.status} />
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {x.installedSystem.name} · {fmtDateTime(x.createdAt)}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      <PriorityBadge priority={x.priority} />
                      <CoverageBadge coverage={x.coverageClassification} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <ActionDialog
        action={dialog?.spec ?? null}
        onClose={() => setDialog(null)}
        onSubmit={async (v) => {
          if (!dialog) return;
          await dialog.submit(v);
          toast(dialog.success);
          setDialog(null);
          await reload();
        }}
      />
    </>
  );
}
