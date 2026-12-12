import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ActionDialog } from '@/components/ActionDialog';
import { ComplaintTimeline } from '@/components/ComplaintTimeline';
import { Icon, SYSTEM_ICON, type IconName } from '@/components/icons';
import { Avatar, CoverageBadge, ErrorState, Loading, PriorityBadge, RefLink, SlaBadge, StatusBadge, useToast } from '@/components/shared';
import { Alert, Badge, Button, Card, CardBody, CardHeader, Dl } from '@/components/ui/primitives';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CATEGORIES, CONTACT_METHODS, HOLD_REASONS, SOURCES, SYSTEM_TYPES, VISIT_OUTCOMES, fmtDate, fmtDateTime, fmtMoney, label } from '@/lib/format';
import type { ComplaintDetail, Technician } from '@/lib/types';
import { useApi } from '@/lib/useApi';
import { cn } from '@/lib/utils';
import { buildActions, visitOutcomeAction, type ActionDef } from './complaintActions';

// Order and grouping of action buttons.
const PRIMARY = ['acceptAssignment', 'start', 'resolve', 'assign', 'recordConfirmation', 'close', 'decideEstimate', 'resume'];
const SECONDARY = ['rejectAssignment', 'reassign', 'scheduleVisit', 'hold', 'raiseEstimate', 'escalate', 'updateDetails', 'overrideCoverage', 'reevaluateCoverage', 'reopen', 'cancel'];
const BUTTON_LABEL: Record<string, string> = {
  acceptAssignment: 'Accept assignment',
  rejectAssignment: 'Reject assignment',
  start: 'Start work',
  resolve: 'Mark resolved',
  assign: 'Assign technician',
  reassign: 'Reassign',
  recordConfirmation: 'Record customer confirmation',
  close: 'Close',
  decideEstimate: 'Record estimate decision',
  resume: 'Resume work',
  scheduleVisit: 'Schedule visit',
  hold: 'Put on hold',
  raiseEstimate: 'Raise estimate',
  escalate: 'Escalate',
  updateDetails: 'Edit details',
  overrideCoverage: 'Set coverage',
  reevaluateCoverage: 'Re-check coverage',
  reopen: 'Reopen',
  cancel: 'Cancel complaint',
};


export function ComplaintDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: c, error, loading, reload, setData } = useApi<ComplaintDetail>(`/complaints/${id}`);
  const isStaff = user?.role !== 'TECHNICIAN';
  const techs = useApi<Technician[]>(isStaff ? '/technicians' : null);
  const [open, setOpen] = useState<ActionDef | null>(null);

  if (loading && !c) return <Loading />;
  if (error && !c) return <ErrorState error={error} onRetry={reload} />;
  if (!c || !user) return null;

  const actions = buildActions(c, user, techs.data ?? []);
  const allowed = c.allowedActions.actions;
  const blockers = c.allowedActions.blockers;
  const customer = c.installedSystem.property.customer;

  async function run(def: ActionDef, values: Record<string, string | boolean>) {
    if (!c) return;
    const { method, path, body } = def.request(values, c);
    try {
      const url = `/complaints/${c.id}${path ? `/${path}` : ''}`;
      const res = method === 'post' ? await api.post<ComplaintDetail | null>(url, body) : await api.patch<ComplaintDetail | null>(url, body);
      setOpen(null);
      toast(def.success);
      if (res.data) setData(res.data);
      else {
        // The action removed this user's access (e.g. technician rejected the assignment).
        navigate(user?.role === 'TECHNICIAN' ? '/my-complaints' : '/complaints');
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) void reload();
      throw e;
    }
  }

  const buttons = (keys: string[], variant: 'default' | 'secondary') =>
    keys
      .filter((k) => allowed.includes(k) && actions[k])
      .map((k) => (
        <Button
          key={k}
          size="sm"
          variant={k === 'cancel' || k === 'rejectAssignment' ? 'ghost' : variant}
          className={k === 'cancel' || k === 'rejectAssignment' ? 'text-danger hover:bg-red-50' : ''}
          disabled={!!blockers[k]}
          title={blockers[k]}
          onClick={() => setOpen(actions[k]!)}
        >
          {BUTTON_LABEL[k]}
        </Button>
      ));

  const latestConfirmation = c.confirmations.at(-1);
  const facts: { icon: IconName; label: string; value: ReactNode; sub?: ReactNode; danger?: boolean }[] = [
    { icon: 'user', label: 'Customer', value: customer.name, sub: c.installedSystem.property.label },
    { icon: SYSTEM_ICON[c.installedSystem.systemType] ?? 'cpu', label: 'System', value: c.installedSystem.name, sub: label(SYSTEM_TYPES, c.installedSystem.systemType) },
    { icon: 'wrench', label: 'Technician', value: c.currentTechnician?.name ?? 'Unassigned', sub: c.activeAssignment ? `Assignment ${c.activeAssignment.status.toLowerCase()}` : undefined },
    {
      icon: 'clock',
      label: c.sla.responseOverdue ? 'Response due' : 'Resolution due',
      value: fmtDateTime(c.sla.responseOverdue ? c.sla.responseDueAt : c.sla.resolutionDueAt),
      sub: c.sla.overdue ? 'Overdue' : 'Within target',
      danger: c.sla.overdue,
    },
  ];

  return (
    <>
      <Link to={isStaff ? '/complaints' : '/my-complaints'} className="mb-3 inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink">
        <Icon name="chevronLeft" className="size-4" />
        Back to list
      </Link>

      {/* Header */}
      <Card variant="glass" className="mb-4 overflow-hidden">
        <div className="px-5 pb-4 pt-5 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-mono text-[22px] font-semibold tracking-tight text-ink">{c.reference}</h1>
                <StatusBadge status={c.status} />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <PriorityBadge priority={c.priority} />
                <CoverageBadge coverage={c.coverageClassification} />
                <SlaBadge sla={c.sla} />
                {c.isEscalated && (
                  <Badge tone="red" dot>
                    Escalated
                  </Badge>
                )}
                {c.reopenCount > 0 && <Badge tone="amber">Reopened ×{c.reopenCount}</Badge>}
              </div>
            </div>
            <p className="text-[13px] text-muted">
              Registered {fmtDateTime(c.createdAt)} by {c.createdBy.name} · via {label(SOURCES, c.source)}
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-1 border-t border-white/70 bg-white/40 min-[520px]:grid-cols-2 xl:grid-cols-4">
          {facts.map((f, i) => (
            <div key={f.label} className={cn('flex min-w-0 items-start gap-3 px-5 py-4 sm:px-6', i > 0 && 'border-t border-line/60 min-[520px]:border-t-0', i % 2 === 1 && 'min-[520px]:border-l min-[520px]:border-line/60', i >= 2 && 'min-[520px]:max-xl:border-t xl:border-l xl:border-line/60')}>
              <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', f.danger ? 'bg-red-50 text-danger' : 'bg-white text-primary-strong ring-1 ring-line')}>
                <Icon name={f.icon} className="size-4" />
              </span>
              <div className="min-w-0">
                <dt className="text-xs text-muted">{f.label}</dt>
                <dd className="truncate text-sm font-medium text-ink">{f.value}</dd>
                {f.sub && <dd className={cn('truncate text-xs', f.danger ? 'font-medium text-danger' : 'text-muted')}>{f.sub}</dd>}
              </div>
            </div>
          ))}
        </dl>
        {allowed.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line/60 bg-white/60 px-5 py-3 sm:px-6">
            {buttons(PRIMARY, 'default')}
            {buttons(SECONDARY, 'secondary')}
          </div>
        )}
      </Card>

      {/* Next-step guidance */}
      <div className="mb-4 space-y-2 empty:hidden">
        {blockers.assign && <Alert title="Assignment blocked">{blockers.assign}</Alert>}
        {c.status === 'RESOLVED' && (
          <Alert tone="blue" title="Awaiting customer confirmation">
            The technician marked this resolved {fmtDateTime(c.resolvedAt)}. It closes only after the customer confirms.
            {latestConfirmation && ` Last attempt: ${latestConfirmation.outcome.replace('_', ' ').toLowerCase()} (${fmtDateTime(latestConfirmation.createdAt)}). Attempts: ${c.confirmations.length}.`}
          </Alert>
        )}
        {c.status === 'ON_HOLD' && <Alert title="On hold">{label(HOLD_REASONS, c.holdReason)}</Alert>}
        {c.isEscalated && (
          <Alert tone="red" title={`Escalated by ${c.escalatedBy?.name ?? '—'} · ${fmtDateTime(c.escalatedAt)}`}>
            {c.escalationReason}
          </Alert>
        )}
        {c.status === 'CANCELLED' && <Alert title="Cancelled">{c.cancellationReason}</Alert>}
        {blockers.reopen && <Alert tone="blue">{blockers.reopen}</Alert>}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Complaint" icon="file" />
            <CardBody className="space-y-4">
              <p className="whitespace-pre-wrap text-[15px] leading-7 text-ink">{c.description}</p>
              <Dl
                items={[
                  ['Category', label(CATEGORIES, c.category)],
                  ['Response due', <span key="r" className="tabular">{fmtDateTime(c.sla.responseDueAt)} {c.sla.responseOverdue && <Badge tone="red">overdue</Badge>}</span>],
                  ['Resolution due', <span key="s" className="tabular">{fmtDateTime(c.sla.resolutionDueAt)} {c.sla.resolutionOverdue && <Badge tone="red">overdue</Badge>}</span>],
                  ['Related to', c.relatedComplaint ? <RefLink key="rel" id={c.relatedComplaint.id} reference={c.relatedComplaint.reference} /> : '—'],
                  ...(c.linkedComplaints.length
                    ? ([['Later repeats', <span key="l" className="flex flex-wrap gap-2">{c.linkedComplaints.map((l) => <RefLink key={l.id} id={l.id} reference={l.reference} />)}</span>]] as [string, ReactNode][])
                    : []),
                ]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Service visits" description="Diagnosis, work performed and parts for each visit" icon="wrench" />
            <CardBody>
              {c.visits.length === 0 ? (
                <p className="text-sm text-muted">No visits yet.</p>
              ) : (
                <ul className="space-y-3">
                  {c.visits.map((v) => {
                    const canEdit = allowed.includes('updateVisit') && (isStaff || (v.technicianId === user.id && !v.completedAt));
                    return (
                      <li key={v.id} className="rounded-xl border border-line/80 bg-surface-muted/50 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar name={v.technician.name} size="sm" />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-ink">{v.technician.name}</p>
                              <p className="tabular text-xs text-muted">{fmtDateTime(v.scheduledAt)}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge tone={v.outcome === 'SCHEDULED' ? 'blue' : v.outcome === 'RESOLVED_ON_VISIT' ? 'green' : 'amber'} dot>
                              {label(VISIT_OUTCOMES, v.outcome)}
                            </Badge>
                            {canEdit && (
                              <Button size="sm" variant="secondary" onClick={() => setOpen(visitOutcomeAction(v.id, v))}>
                                {v.completedAt ? 'Edit' : 'Record outcome'}
                              </Button>
                            )}
                          </div>
                        </div>
                        {(v.diagnosis || v.workPerformed || v.partsRequired || v.followUpRequired) && (
                          <dl className="mt-3 grid gap-2 text-[13px] sm:grid-cols-[8rem_minmax(0,1fr)]">
                            {v.diagnosis && (<><dt className="text-muted">Diagnosis</dt><dd className="text-ink">{v.diagnosis}</dd></>)}
                            {v.workPerformed && (<><dt className="text-muted">Work performed</dt><dd className="text-ink">{v.workPerformed}</dd></>)}
                            {v.partsRequired && (<><dt className="text-muted">Parts required</dt><dd className="text-ink">{v.partsRequired}</dd></>)}
                            {v.followUpRequired && (<><dt className="text-warning-text">Follow-up</dt><dd className="text-warning-text">{v.followUpNotes ?? 'Required'}</dd></>)}
                          </dl>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card variant="glass">
            <CardHeader title="Activity timeline" description="Every status change, assignment, visit, approval and confirmation" icon="clock" />
            <CardBody>
              <ComplaintTimeline events={c.timeline} />
            </CardBody>
          </Card>
        </div>

        <aside className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Customer & site" icon="home" />
            <CardBody className="space-y-3 text-sm">
              <div>
                {isStaff ? (
                  <Link to={`/customers/${customer.id}`} className="text-[15px] font-semibold text-primary-strong hover:underline">
                    {customer.name}
                  </Link>
                ) : (
                  <p className="text-[15px] font-semibold text-ink">{customer.name}</p>
                )}
              </div>
              <a href={`tel:${customer.phone}`} className="ba-transition flex items-center gap-2.5 rounded-lg text-ink hover:text-primary-strong">
                <Icon name="phone" className="size-4 text-muted" />
                <span className="tabular">{customer.phone}</span>
                {customer.altPhone && <span className="tabular text-muted">· {customer.altPhone}</span>}
              </a>
              <p className="flex items-start gap-2.5 text-ink">
                <Icon name="pin" className="mt-0.5 size-4 text-muted" />
                <span>
                  {c.installedSystem.property.addressLine}, {c.installedSystem.property.city} {c.installedSystem.property.postcode}
                </span>
              </p>
              <div className="border-t border-line/70 pt-3">
                <Dl
                  items={[
                    ['Make / model', [c.installedSystem.brand, c.installedSystem.model].filter(Boolean).join(' ') || '—'],
                    ['Serial no.', c.installedSystem.serialNumber ?? '—'],
                  ]}
                />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Service coverage" description={`Evaluated ${fmtDateTime(c.coverageEvaluatedAt)} by ${c.coverageEvaluatedBy.name}${c.coverageOverridden ? ' (manual)' : ''}`} icon="shield" />
            <CardBody className="space-y-3">
              <CoverageBadge coverage={c.coverageClassification} />
              <p className="text-sm text-ink">{c.coverageNote}</p>
              {c.coverageContractType && (
                <>
                  <p className="tabular text-[13px] text-muted">
                    {c.coverageContractType === 'AMC' ? 'AMC' : 'Warranty'} · {fmtDate(c.coverageStartDate)} – {fmtDate(c.coverageEndDate)}
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {([['Labour', c.coverageCoversLabour], ['Parts', c.coverageCoversParts], ['Visit', c.coverageCoversVisit]] as [string, boolean | null][]).map(([k, v]) => (
                      <div key={k} className={cn('rounded-lg px-2.5 py-2 text-center text-xs font-medium ring-1 ring-inset', v ? 'bg-emerald-50 text-emerald-800 ring-emerald-200/80' : 'bg-slate-50 text-muted ring-line')}>
                        <Icon name={v ? 'check' : 'close'} className="mx-auto mb-0.5 size-3.5" />
                        {k} {v ? 'covered' : 'not covered'}
                      </div>
                    ))}
                  </div>
                </>
              )}
              <p className="text-xs text-muted">Frozen at evaluation. Later contract changes do not alter this record.</p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Estimates & approvals" description={`Approval status: ${c.approvalStatus.replace('_', ' ').toLowerCase()}`} icon="file" />
            <CardBody>
              {c.approvals.length === 0 ? (
                <p className="text-sm text-muted">No estimates.</p>
              ) : (
                <ul className="space-y-2.5">
                  {c.approvals.map((a) => (
                    <li key={a.id} className="rounded-xl border border-line/80 p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="tabular text-base font-semibold text-ink">{fmtMoney(a.estimatedAmount, a.currency)}</span>
                        <Badge tone={a.status === 'APPROVED' ? 'green' : a.status === 'REJECTED' ? 'red' : a.status === 'PENDING' ? 'amber' : 'slate'} dot>
                          {a.status.toLowerCase()}
                        </Badge>
                      </div>
                      <p className="mt-1 text-[13px] text-ink">{a.description}</p>
                      <p className="mt-1 text-xs text-muted">
                        Requested {fmtDateTime(a.requestedAt)} by {a.requestedBy.name}
                        {a.decidedAt && ` · decided ${fmtDateTime(a.decidedAt)} via ${label(CONTACT_METHODS, a.decisionMethod)}`}
                      </p>
                      {a.customerRemarks && <p className="mt-1.5 rounded-lg bg-surface-muted px-2.5 py-1.5 text-xs italic text-ink/80">“{a.customerRemarks}”</p>}
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Customer confirmation" icon="checkCircle" />
            <CardBody>
              {c.confirmations.length === 0 ? (
                <p className="text-sm text-muted">{c.status === 'RESOLVED' ? 'Not recorded yet.' : 'Recorded after the technician marks the complaint resolved.'}</p>
              ) : (
                <ul className="space-y-2.5">
                  {c.confirmations.map((r) => (
                    <li key={r.id} className="text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone={r.outcome === 'ACCEPTED' ? 'green' : r.outcome === 'REJECTED' ? 'red' : 'slate'} dot>
                          {r.outcome === 'ACCEPTED' ? 'Accepted' : r.outcome === 'REJECTED' ? 'Problem persists' : 'No response'}
                        </Badge>
                        <span className="tabular text-xs text-muted">{fmtDateTime(r.createdAt)}</span>
                      </div>
                      {r.customerFeedback && <p className="mt-1.5 text-[13px] text-ink">“{r.customerFeedback}”</p>}
                      <p className="mt-0.5 text-xs text-muted">
                        {label(CONTACT_METHODS, r.method)} · recorded by {r.recordedBy.name}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Assignment history" icon="team" />
            <CardBody>
              {c.assignments.length === 0 ? (
                <p className="text-sm text-muted">Not assigned yet.</p>
              ) : (
                <ul className="space-y-3 text-sm">
                  {c.assignments.map((a) => (
                    <li key={a.id} className="flex items-start gap-3">
                      <Avatar name={a.technician.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate font-medium text-ink">{a.technician.name}</p>
                          <Badge tone={a.status === 'REJECTED' ? 'red' : a.status === 'ACCEPTED' ? 'green' : a.status === 'PENDING' ? 'amber' : 'slate'} dot>
                            {a.status.toLowerCase()}
                          </Badge>
                        </div>
                        <p className="tabular text-xs text-muted">
                          {fmtDateTime(a.assignedAt)} by {a.assignedBy.name}
                        </p>
                        {(a.responseReason || a.endReason) && <p className="mt-1 text-[13px] text-ink/80">{a.responseReason ?? a.endReason}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </aside>
      </div>

      <ActionDialog action={open} onClose={() => setOpen(null)} onSubmit={(values) => run(open!, values)} />
    </>
  );
}
