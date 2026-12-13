import type { z } from 'zod';
import {
  REOPEN_WINDOW_DAYS,
  REPEAT_LOOKBACK_DAYS,
  allowedTransitions,
  assertTransition,
  guardAssign,
  guardClose,
  guardHoldAfterAcceptance,
  guardPaidWorkApproved,
  guardIsAssignedTechnician,
  guardReopenClosed,
  guardResolve,
  guardResume,
  guardStartWork,
  guardTechnicianAssignable,
  statusAfterRejection,
} from '../../domain/complaintStatus.ts';
import { evaluateCoverage, toBusinessDate, type ContractInput } from '../../domain/coverage.ts';
import { DomainError } from '../../domain/errors.ts';
import { canViewComplaint } from '../../domain/permissions.ts';
import { computeSla } from '../../domain/sla.ts';
import { UNFINISHED_STATUSES, type ComplaintStatus } from '../../domain/types.ts';
import type { Prisma } from '../../generated/prisma/client.ts';
import { logActivity } from '../../lib/activity.ts';
import { AppError, notFound, staleVersion } from '../../lib/errors.ts';
import { pageArgs, pageMeta } from '../../lib/http.ts';
import { prisma, type Tx } from '../../lib/prisma.ts';
import type { AuthUser } from '../../middleware/auth.ts';
import type * as S from './complaints.schemas.ts';
import { getSlaTargets, overdueWhere } from './sla.service.ts';

type Complaint = NonNullable<Awaited<ReturnType<typeof prisma.complaint.findUnique>>>;
type ServiceContractRow = { id: string; contractType: 'WARRANTY' | 'AMC'; startDate: Date; endDate: Date; coversLabour: boolean; coversParts: boolean; coversVisit: boolean };

const dateOnly = (d: Date) => d.toISOString().slice(0, 10);
const toContractInput = (c: ServiceContractRow): ContractInput => ({
  id: c.id,
  contractType: c.contractType,
  startDate: dateOnly(c.startDate),
  endDate: dateOnly(c.endDate),
  coversLabour: c.coversLabour,
  coversParts: c.coversParts,
  coversVisit: c.coversVisit,
});

function coverageSnapshot(contract: ServiceContractRow | null) {
  return {
    coverageContractId: contract?.id ?? null,
    coverageContractType: contract?.contractType ?? null,
    coverageStartDate: contract?.startDate ?? null,
    coverageEndDate: contract?.endDate ?? null,
    coverageCoversLabour: contract?.coversLabour ?? null,
    coverageCoversParts: contract?.coversParts ?? null,
    coverageCoversVisit: contract?.coversVisit ?? null,
  };
}

function businessRule(message: string, details?: Record<string, unknown>): never {
  throw new DomainError('BUSINESS_RULE', message, details);
}

// ---------------------------------------------------------------------------
// Core helpers: load with version check, then commit with optimistic lock + history
// ---------------------------------------------------------------------------

async function loadForUpdate(tx: Tx, id: string, expectedVersion: number, actor: AuthUser): Promise<Complaint> {
  const c = await tx.complaint.findUnique({ where: { id } });
  if (!c || !canViewComplaint(actor, c)) throw notFound('Complaint');
  if (c.version !== expectedVersion) throw staleVersion();
  return c;
}

async function commit(
  tx: Tx,
  c: Complaint,
  actor: AuthUser,
  opts: { to?: ComplaintStatus; reason?: string | null; data?: Prisma.ComplaintUncheckedUpdateManyInput } = {},
) {
  if (opts.to) assertTransition(c.status, opts.to, actor.role, opts.reason);
  const result = await tx.complaint.updateMany({
    where: { id: c.id, version: c.version },
    data: { ...opts.data, ...(opts.to ? { status: opts.to } : {}), version: { increment: 1 } },
  });
  if (result.count !== 1) throw staleVersion();
  if (opts.to) {
    await tx.complaintStatusHistory.create({
      data: { complaintId: c.id, fromStatus: c.status, toStatus: opts.to, changedById: actor.id, reason: opts.reason ?? null },
    });
  }
}

async function activeAssignment(tx: Tx, complaintId: string) {
  return tx.complaintAssignment.findFirst({ where: { complaintId, activeFlag: true } });
}

async function endActiveAssignment(tx: Tx, complaintId: string, status: 'REMOVED' | 'COMPLETED', reason: string) {
  await tx.complaintAssignment.updateMany({
    where: { complaintId, activeFlag: true },
    data: { status, activeFlag: null, endedAt: new Date(), endReason: reason },
  });
}

async function loadTechnician(tx: Tx, technicianId: string) {
  const t = await tx.user.findUnique({
    where: { id: technicianId },
    select: { id: true, name: true, role: true, isActive: true, availability: true },
  });
  if (!t) throw notFound('Technician');
  return t;
}

async function findDuplicates(tx: Tx | typeof prisma, installedSystemId: string) {
  return tx.complaint.findMany({
    where: { installedSystemId, status: { in: [...UNFINISHED_STATUSES] } },
    select: { id: true, reference: true, status: true, priority: true, description: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

const listSelect = {
  id: true,
  reference: true,
  status: true,
  priority: true,
  category: true,
  coverageClassification: true,
  approvalStatus: true,
  holdReason: true,
  isEscalated: true,
  reopenCount: true,
  firstRespondedAt: true,
  resolvedAt: true,
  createdAt: true,
  updatedAt: true,
  version: true,
  currentTechnician: { select: { id: true, name: true } },
  installedSystem: {
    select: {
      id: true,
      name: true,
      systemType: true,
      property: { select: { id: true, label: true, city: true, customer: { select: { id: true, name: true } } } },
    },
  },
} satisfies Prisma.ComplaintSelect;

export async function listComplaints(q: z.infer<typeof S.ListComplaintsQuery>, actor: AuthUser) {
  const now = new Date();
  const targets = await getSlaTargets();
  const and: Prisma.ComplaintWhereInput[] = [];
  if (actor.role === 'TECHNICIAN') and.push({ currentTechnicianId: actor.id });
  if (q.status?.length) and.push({ status: { in: q.status } });
  if (q.priority?.length) and.push({ priority: { in: q.priority } });
  if (q.coverage?.length) and.push({ coverageClassification: { in: q.coverage } });
  if (q.technicianId) and.push({ currentTechnicianId: q.technicianId });
  if (q.installedSystemId) and.push({ installedSystemId: q.installedSystemId });
  if (q.customerId) and.push({ installedSystem: { property: { customerId: q.customerId } } });
  if (q.escalated !== undefined) and.push({ isEscalated: q.escalated });
  if (q.overdue === true) and.push(overdueWhere(targets, now));
  if (q.overdue === false) and.push({ NOT: overdueWhere(targets, now) });
  if (q.search) {
    const contains = { contains: q.search, mode: 'insensitive' as const };
    and.push({
      OR: [
        { reference: contains },
        { description: contains },
        { installedSystem: { property: { customer: { name: contains } } } },
        { installedSystem: { property: { customer: { phone: { contains: q.search } } } } },
      ],
    });
  }
  const where: Prisma.ComplaintWhereInput = { AND: and };
  const orderBy: Prisma.ComplaintOrderByWithRelationInput[] = [{ [q.sort]: q.order }, { createdAt: 'desc' }];
  const [rows, total] = await prisma.$transaction([
    prisma.complaint.findMany({ where, select: listSelect, orderBy, ...pageArgs(q) }),
    prisma.complaint.count({ where }),
  ]);
  const items = rows.map((r) => ({ ...r, sla: computeSla(r, targets[r.priority], now) }));
  return { items, meta: pageMeta(q, total) };
}

export async function precheck(installedSystemId: string) {
  const system = await prisma.installedSystem.findUnique({
    where: { id: installedSystemId },
    include: { contracts: true, property: { include: { customer: { select: { id: true, name: true } } } } },
  });
  if (!system) throw notFound('Installed system');
  const now = new Date();
  const since = new Date(now.getTime() - REPEAT_LOOKBACK_DAYS * 86_400_000);
  const [duplicates, recent] = await Promise.all([
    findDuplicates(prisma, installedSystemId),
    prisma.complaint.findMany({
      where: { installedSystemId, status: { in: ['CLOSED', 'CANCELLED'] }, createdAt: { gte: since } },
      select: { id: true, reference: true, status: true, category: true, description: true, createdAt: true, closedAt: true, version: true },
      orderBy: { createdAt: 'desc' },
    }),
  ]);
  const coverage = evaluateCoverage(system.contracts.map(toContractInput), toBusinessDate(now));
  return {
    system: { id: system.id, name: system.name, systemType: system.systemType, property: system.property },
    coverage,
    duplicates,
    recent: recent.map((r) => ({
      ...r,
      canReopen: r.status === 'CLOSED' && !!r.closedAt && now.getTime() - r.closedAt.getTime() <= REOPEN_WINDOW_DAYS * 86_400_000,
    })),
  };
}

export async function getComplaint(id: string, actor: AuthUser) {
  const c = await prisma.complaint.findUnique({
    where: { id },
    include: {
      installedSystem: {
        include: {
          property: { include: { customer: true } },
          contracts: { orderBy: { endDate: 'desc' } },
        },
      },
      coverageEvaluatedBy: { select: { id: true, name: true } },
      currentTechnician: { select: { id: true, name: true, availability: true } },
      escalatedBy: { select: { id: true, name: true } },
      createdBy: { select: { id: true, name: true } },
      relatedComplaint: { select: { id: true, reference: true, status: true } },
      linkedComplaints: { select: { id: true, reference: true, status: true } },
      assignments: {
        orderBy: { assignedAt: 'asc' },
        include: { technician: { select: { id: true, name: true } }, assignedBy: { select: { id: true, name: true } } },
      },
      visits: { orderBy: { scheduledAt: 'asc' }, include: { technician: { select: { id: true, name: true } } } },
      statusHistory: { orderBy: { createdAt: 'asc' }, include: { changedBy: { select: { id: true, name: true } } } },
      approvals: {
        orderBy: { requestedAt: 'asc' },
        include: { requestedBy: { select: { id: true, name: true } }, decisionRecordedBy: { select: { id: true, name: true } } },
      },
      confirmations: { orderBy: { createdAt: 'asc' }, include: { recordedBy: { select: { id: true, name: true } } } },
      activities: { orderBy: { createdAt: 'asc' }, include: { actor: { select: { id: true, name: true } } } },
    },
  });
  if (!c || !canViewComplaint(actor, c)) throw notFound('Complaint');
  const targets = await getSlaTargets();
  const now = new Date();
  const active = c.assignments.find((a) => a.activeFlag === true) ?? null;

  // Technicians see what they need for the visit, not the customer's email or notes.
  const customer = c.installedSystem.property.customer;
  const customerView =
    actor.role === 'TECHNICIAN'
      ? { id: customer.id, name: customer.name, phone: customer.phone, altPhone: customer.altPhone }
      : customer;

  return {
    ...c,
    installedSystem: { ...c.installedSystem, property: { ...c.installedSystem.property, customer: customerView } },
    sla: computeSla(c, targets[c.priority], now),
    activeAssignment: active,
    allowedActions: allowedActions(c, active, actor, now),
    timeline: buildTimeline(c),
  };
}

type FullComplaint = NonNullable<Awaited<ReturnType<typeof prisma.complaint.findUnique>>> & {
  assignments: { status: string; activeFlag: boolean | null }[];
  approvals: { status: string }[];
};

function allowedActions(
  c: FullComplaint,
  active: { technicianId: string; status: string } | null,
  actor: AuthUser,
  now: Date,
) {
  const actions: string[] = [];
  const blockers: Record<string, string> = {};
  const transitions = allowedTransitions(c.status, actor.role);
  const terminal = c.status === 'CLOSED' || c.status === 'CANCELLED';
  const isStaff = actor.role !== 'TECHNICIAN';
  const isMine = c.currentTechnicianId === actor.id;

  if (isStaff) {
    if (!terminal && c.status !== 'RESOLVED') actions.push('updateDetails', 'overrideCoverage');
    if (['OPEN', 'AWAITING_APPROVAL', 'REOPENED'].includes(c.status)) actions.push('reevaluateCoverage');
    if (['OPEN', 'REOPENED', 'AWAITING_APPROVAL', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'].includes(c.status)) actions.push('raiseEstimate');
    if (c.approvals.some((a) => a.status === 'PENDING')) actions.push('decideEstimate');
    if (transitions.includes('ASSIGNED') && (c.status === 'OPEN' || c.status === 'REOPENED')) {
      actions.push('assign');
      try {
        guardAssign({
          coverage: c.coverageClassification,
          approvalStatus: c.approvalStatus,
          technician: { role: 'TECHNICIAN', isActive: true, availability: 'AVAILABLE' },
        });
      } catch (e) {
        if (e instanceof DomainError) blockers.assign = e.message;
      }
    }
    if (['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'].includes(c.status)) actions.push('reassign');
    if (c.status === 'RESOLVED') actions.push('recordConfirmation', 'close');
    if (c.status === 'RESOLVED') actions.push('reopen');
    if (c.status === 'CLOSED') {
      try {
        guardReopenClosed(c.closedAt, now);
        actions.push('reopen');
      } catch {
        blockers.reopen = `Closed more than ${REOPEN_WINDOW_DAYS} days ago — register a new linked complaint.`;
      }
    }
    if (transitions.includes('CANCELLED')) actions.push('cancel');
    if (!terminal && !c.isEscalated) actions.push('escalate');
  }
  const canWork = isStaff || isMine;
  if (canWork && ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'].includes(c.status)) actions.push('scheduleVisit');
  if (canWork && !terminal) actions.push('updateVisit');
  if (canWork && (c.status === 'IN_PROGRESS' || (c.status === 'ASSIGNED' && active?.status === 'ACCEPTED'))) actions.push('hold');
  if (canWork && c.status === 'ON_HOLD') actions.push('resume');
  if (actor.role === 'TECHNICIAN' && isMine) {
    if (c.status === 'ASSIGNED' && active?.status === 'PENDING') actions.push('acceptAssignment', 'rejectAssignment');
    if (c.status === 'ON_HOLD' && active?.status === 'PENDING') actions.push('acceptAssignment');
    if (c.status === 'ASSIGNED' && active?.status === 'ACCEPTED') actions.push('start');
    if (c.status === 'IN_PROGRESS') actions.push('resolve');
  }
  return { actions, blockers };
}

interface TimelineEvent {
  at: Date;
  type: string;
  title: string;
  detail?: string | null;
  actor?: string | null;
}

const named = { select: { name: true } } as const;
// Used only for its type below.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const timelineInclude = {
  statusHistory: { include: { changedBy: named } },
  assignments: { include: { technician: named, assignedBy: named } },
  visits: { include: { technician: named } },
  approvals: { include: { requestedBy: named, decisionRecordedBy: named } },
  confirmations: { include: { recordedBy: named } },
  activities: { include: { actor: named } },
} satisfies Prisma.ComplaintInclude;
type TimelineSource = Prisma.ComplaintGetPayload<{ include: typeof timelineInclude }>;

function buildTimeline(c: TimelineSource): TimelineEvent[] {
  const ev: TimelineEvent[] = [];
  for (const h of c.statusHistory) {
    ev.push({
      at: h.createdAt,
      type: h.fromStatus === null ? 'created' : h.toStatus === 'REOPENED' ? 'reopened' : 'status',
      title: h.fromStatus === null ? `Complaint registered (${h.toStatus})` : `Status ${h.fromStatus} → ${h.toStatus}`,
      detail: h.reason,
      actor: h.changedBy.name,
    });
  }
  for (const a of c.assignments) {
    ev.push({ at: a.assignedAt, type: 'assignment', title: `Assigned to ${a.technician.name}`, actor: a.assignedBy.name });
    if (a.respondedAt && (a.status === 'ACCEPTED' || a.status === 'REJECTED' || a.status === 'COMPLETED' || a.status === 'REMOVED')) {
      const accepted = a.status !== 'REJECTED';
      ev.push({
        at: a.respondedAt,
        type: 'assignment',
        title: `${a.technician.name} ${accepted ? 'accepted' : 'rejected'} the assignment`,
        detail: a.responseReason,
        actor: a.technician.name,
      });
    }
    if (a.endedAt && a.status === 'REMOVED') {
      ev.push({ at: a.endedAt, type: 'assignment', title: `${a.technician.name} removed from complaint`, detail: a.endReason });
    }
  }
  for (const v of c.visits) {
    ev.push({ at: v.createdAt, type: 'visit', title: `Visit scheduled for ${v.scheduledAt.toISOString()}`, actor: v.technician.name });
    if (v.completedAt) {
      ev.push({
        at: v.completedAt,
        type: 'visit',
        title: `Visit outcome: ${v.outcome}`,
        detail: [v.diagnosis && `Diagnosis: ${v.diagnosis}`, v.workPerformed && `Work: ${v.workPerformed}`, v.partsRequired && `Parts: ${v.partsRequired}`]
          .filter(Boolean)
          .join(' · '),
        actor: v.technician.name,
      });
    }
  }
  for (const a of c.approvals) {
    ev.push({
      at: a.requestedAt,
      type: 'approval',
      title: `Estimate ${a.currency} ${a.estimatedAmount.toString()} sent for approval`,
      detail: a.description,
      actor: a.requestedBy.name,
    });
    if (a.decidedAt) {
      ev.push({
        at: a.decidedAt,
        type: 'approval',
        title: `Customer ${a.status === 'APPROVED' ? 'approved' : 'rejected'} the estimate (${a.decisionMethod})`,
        detail: a.customerRemarks,
        actor: a.decisionRecordedBy?.name,
      });
    }
  }
  for (const r of c.confirmations) {
    ev.push({
      at: r.createdAt,
      type: 'confirmation',
      title: `Customer confirmation: ${r.outcome} (${r.method})`,
      detail: r.customerFeedback,
      actor: r.recordedBy.name,
    });
  }
  for (const a of c.activities) {
    ev.push({ at: a.createdAt, type: 'activity', title: a.action.replace(/_/g, ' ').toLowerCase(), detail: describeDetails(a.details), actor: a.actor.name });
  }
  return ev.sort((x, y) => x.at.getTime() - y.at.getTime());
}

function describeDetails(details: unknown): string | null {
  if (!details || typeof details !== 'object') return null;
  return Object.entries(details as Record<string, unknown>)
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(' · ');
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

export async function createComplaint(input: z.infer<typeof S.CreateComplaintBody>, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const system = await tx.installedSystem.findUnique({ where: { id: input.installedSystemId }, include: { contracts: true } });
    if (!system) throw notFound('Installed system');
    if (!input.acknowledgeDuplicate) {
      const duplicates = await findDuplicates(tx, system.id);
      if (duplicates.length > 0) {
        throw new AppError(409, 'DUPLICATE_WARNING', 'This system already has an unfinished complaint.', { duplicates });
      }
    }
    if (input.relatedComplaintId) {
      const related = await tx.complaint.findUnique({ where: { id: input.relatedComplaintId }, select: { id: true } });
      if (!related) throw notFound('Related complaint');
    }
    const now = new Date();
    const coverage = evaluateCoverage(system.contracts.map(toContractInput), toBusinessDate(now));
    const contract = coverage.contract ? system.contracts.find((c) => c.id === coverage.contract?.id) ?? null : null;
    const complaint = await tx.complaint.create({
      data: {
        installedSystemId: system.id,
        relatedComplaintId: input.relatedComplaintId ?? null,
        source: input.source,
        category: input.category,
        priority: input.priority,
        description: input.description,
        coverageClassification: coverage.classification,
        ...coverageSnapshot(contract),
        coverageNote: coverage.note,
        coverageEvaluatedAt: now,
        coverageEvaluatedById: actor.id,
        createdById: actor.id,
      },
    });
    await tx.complaintStatusHistory.create({
      data: { complaintId: complaint.id, fromStatus: null, toStatus: 'OPEN', changedById: actor.id, reason: `Registered via ${input.source}` },
    });
    return { complaint, coverage };
  });
}

export async function updateDetails(id: string, input: z.infer<typeof S.UpdateDetailsBody>, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, input.version, actor);
    if (['RESOLVED', 'CLOSED', 'CANCELLED'].includes(c.status)) businessRule('Details cannot be edited at this stage.');
    const priorityChanged = input.priority !== undefined && input.priority !== c.priority;
    if (priorityChanged && !input.reason?.trim()) throw new DomainError('REASON_REQUIRED', 'Give a reason for changing the priority.');
    await commit(tx, c, actor, {
      data: { priority: input.priority, category: input.category, description: input.description },
    });
    if (priorityChanged) {
      await logActivity(tx, {
        actorId: actor.id,
        complaintId: c.id,
        entityType: 'complaint',
        entityId: c.id,
        action: 'PRIORITY_CHANGED',
        details: { from: c.priority, to: input.priority ?? null, reason: input.reason ?? null },
      });
    }
  });
}

export async function overrideCoverage(id: string, input: z.infer<typeof S.CoverageOverrideBody>, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, input.version, actor);
    if (['RESOLVED', 'CLOSED', 'CANCELLED'].includes(c.status)) businessRule('Coverage cannot be changed at this stage.');
    let contract: ServiceContractRow | null = null;
    if (input.classification === 'UNDER_WARRANTY' || input.classification === 'UNDER_AMC') {
      if (!input.contractId) businessRule('Select the warranty or AMC contract that applies.');
      contract = await tx.serviceContract.findFirst({ where: { id: input.contractId, installedSystemId: c.installedSystemId } });
      if (!contract) throw notFound('Contract for this system');
      const expected = input.classification === 'UNDER_WARRANTY' ? 'WARRANTY' : 'AMC';
      if (contract.contractType !== expected) businessRule(`The selected contract is not a ${expected}.`);
    }
    await commit(tx, c, actor, {
      data: {
        coverageClassification: input.classification,
        ...coverageSnapshot(contract),
        coverageNote: `Manually set: ${input.reason}`,
        coverageOverridden: true,
        coverageEvaluatedAt: new Date(),
        coverageEvaluatedById: actor.id,
      },
    });
    await logActivity(tx, {
      actorId: actor.id,
      complaintId: c.id,
      entityType: 'complaint',
      entityId: c.id,
      action: 'COVERAGE_OVERRIDDEN',
      details: { from: c.coverageClassification, to: input.classification, reason: input.reason },
    });
  });
}

export async function reevaluateCoverage(id: string, expectedVersion: number, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, expectedVersion, actor);
    if (!['OPEN', 'AWAITING_APPROVAL', 'REOPENED'].includes(c.status)) businessRule('Coverage can only be re-evaluated before work starts.');
    const contracts = await tx.serviceContract.findMany({ where: { installedSystemId: c.installedSystemId } });
    // Coverage is judged on the date the complaint was registered.
    const result = evaluateCoverage(contracts.map(toContractInput), toBusinessDate(c.createdAt));
    const contract = result.contract ? contracts.find((x) => x.id === result.contract?.id) ?? null : null;
    await commit(tx, c, actor, {
      data: {
        coverageClassification: result.classification,
        ...coverageSnapshot(contract),
        coverageNote: result.note,
        coverageOverridden: false,
        coverageEvaluatedAt: new Date(),
        coverageEvaluatedById: actor.id,
      },
    });
    await logActivity(tx, {
      actorId: actor.id,
      complaintId: c.id,
      entityType: 'complaint',
      entityId: c.id,
      action: 'COVERAGE_REEVALUATED',
      details: { from: c.coverageClassification, to: result.classification },
    });
    return result;
  });
}

export async function raiseEstimate(id: string, input: z.infer<typeof S.EstimateBody>, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, input.version, actor);
    let to: ComplaintStatus | undefined;
    let reason: string | undefined;
    let holdReason: 'AWAITING_APPROVAL' | undefined;
    switch (c.status) {
      case 'OPEN':
      case 'REOPENED':
        to = 'AWAITING_APPROVAL';
        break;
      case 'AWAITING_APPROVAL':
        break; // revised estimate
      case 'ASSIGNED':
      case 'IN_PROGRESS':
        to = 'ON_HOLD';
        reason = 'Waiting for customer approval of an estimate';
        holdReason = 'AWAITING_APPROVAL';
        break;
      case 'ON_HOLD':
        holdReason = 'AWAITING_APPROVAL';
        break;
      default:
        businessRule(`An estimate cannot be raised while the complaint is ${c.status}.`);
    }
    await tx.serviceApproval.updateMany({
      where: { complaintId: c.id, pendingFlag: true },
      data: { status: 'SUPERSEDED', pendingFlag: null },
    });
    const approval = await tx.serviceApproval.create({
      data: { complaintId: c.id, estimatedAmount: input.amount, description: input.description, requestedById: actor.id },
    });
    await commit(tx, c, actor, { to, reason, data: { approvalStatus: 'PENDING', ...(holdReason ? { holdReason } : {}) } });
    return approval;
  });
}

export async function decideEstimate(
  id: string,
  approvalId: string,
  input: z.infer<typeof S.DecideEstimateBody>,
  actor: AuthUser,
) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, input.version, actor);
    const approval = await tx.serviceApproval.findFirst({ where: { id: approvalId, complaintId: c.id } });
    if (!approval) throw notFound('Estimate');
    if (approval.status !== 'PENDING') businessRule('This estimate has already been decided or replaced.');
    await tx.serviceApproval.update({
      where: { id: approval.id },
      data: {
        status: input.decision,
        pendingFlag: null,
        decidedAt: new Date(),
        decisionRecordedById: actor.id,
        decisionMethod: input.method,
        customerRemarks: input.remarks ?? null,
      },
    });
    const to = input.decision === 'APPROVED' && c.status === 'AWAITING_APPROVAL' ? ('OPEN' as const) : undefined;
    await commit(tx, c, actor, {
      to,
      reason: to ? 'Customer approved the estimate' : undefined,
      data: { approvalStatus: input.decision },
    });
  });
}

export async function assign(id: string, input: z.infer<typeof S.AssignBody>, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, input.version, actor);
    assertTransition(c.status, 'ASSIGNED', actor.role);
    if (c.status !== 'OPEN' && c.status !== 'REOPENED') businessRule('Use reassign for a complaint that already has a technician.');
    const tech = await loadTechnician(tx, input.technicianId);
    guardAssign({ coverage: c.coverageClassification, approvalStatus: c.approvalStatus, technician: tech });
    await tx.complaintAssignment.create({ data: { complaintId: c.id, technicianId: tech.id, assignedById: actor.id } });
    await commit(tx, c, actor, { to: 'ASSIGNED', reason: `Assigned to ${tech.name}`, data: { currentTechnicianId: tech.id } });
  });
}

export async function reassign(id: string, input: z.infer<typeof S.ReassignBody>, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, input.version, actor);
    assertTransition(c.status, 'ASSIGNED', actor.role, input.reason);
    if (!['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'].includes(c.status)) businessRule('Only complaints with a technician can be reassigned.');
    if (input.technicianId === c.currentTechnicianId) businessRule('This technician is already assigned.');
    const tech = await loadTechnician(tx, input.technicianId);
    guardTechnicianAssignable(tech);
    await endActiveAssignment(tx, c.id, 'REMOVED', input.reason);
    await tx.complaintAssignment.create({ data: { complaintId: c.id, technicianId: tech.id, assignedById: actor.id } });
    await commit(tx, c, actor, {
      to: 'ASSIGNED',
      reason: `Reassigned to ${tech.name}: ${input.reason}`,
      data: { currentTechnicianId: tech.id, holdReason: null },
    });
  });
}

export async function respondToAssignment(id: string, input: z.infer<typeof S.RespondBody>, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, input.version, actor);
    guardIsAssignedTechnician(actor.id, c.currentTechnicianId);
    const a = await activeAssignment(tx, c.id);
    if (!a || a.technicianId !== actor.id || a.status !== 'PENDING' || (c.status !== 'ASSIGNED' && c.status !== 'ON_HOLD')) {
      businessRule('There is no pending assignment for you on this complaint.');
    }
    const now = new Date();
    if (input.decision === 'REJECT' && c.status === 'ON_HOLD') {
      businessRule('This complaint is on hold. Ask the coordinator to reassign it.');
    }
    if (input.decision === 'ACCEPT') {
      await tx.complaintAssignment.update({ where: { id: a.id }, data: { status: 'ACCEPTED', respondedAt: now } });
      await commit(tx, c, actor, { data: { firstRespondedAt: c.firstRespondedAt ?? now } });
      return;
    }
    const to = statusAfterRejection(c.reopenCount);
    assertTransition(c.status, to, actor.role, input.reason);
    await tx.complaintAssignment.update({
      where: { id: a.id },
      data: { status: 'REJECTED', activeFlag: null, respondedAt: now, responseReason: input.reason, endedAt: now },
    });
    await commit(tx, c, actor, { to, reason: `Assignment rejected: ${input.reason}`, data: { currentTechnicianId: null } });
  });
}

export async function startWork(id: string, expectedVersion: number, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, expectedVersion, actor);
    assertTransition(c.status, 'IN_PROGRESS', actor.role);
    guardIsAssignedTechnician(actor.id, c.currentTechnicianId);
    const a = await activeAssignment(tx, c.id);
    guardStartWork(a?.status ?? null);
    guardResume(c.approvalStatus);
    guardPaidWorkApproved(c.coverageClassification, c.approvalStatus);
    await commit(tx, c, actor, { to: 'IN_PROGRESS' });
  });
}

export async function hold(id: string, input: z.infer<typeof S.HoldBody>, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, input.version, actor);
    assertTransition(c.status, 'ON_HOLD', actor.role, input.reason);
    if (actor.role === 'TECHNICIAN') guardIsAssignedTechnician(actor.id, c.currentTechnicianId);
    guardHoldAfterAcceptance((await activeAssignment(tx, c.id))?.status ?? null);
    await commit(tx, c, actor, { to: 'ON_HOLD', reason: input.reason, data: { holdReason: input.holdReason } });
  });
}

export async function resume(id: string, expectedVersion: number, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, expectedVersion, actor);
    assertTransition(c.status, 'IN_PROGRESS', actor.role);
    if (actor.role === 'TECHNICIAN') guardIsAssignedTechnician(actor.id, c.currentTechnicianId);
    guardResume(c.approvalStatus);
    guardPaidWorkApproved(c.coverageClassification, c.approvalStatus);
    const a = await activeAssignment(tx, c.id);
    guardStartWork(a?.status ?? null);
    await commit(tx, c, actor, { to: 'IN_PROGRESS', data: { holdReason: null } });
  });
}

export async function resolve(id: string, expectedVersion: number, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, expectedVersion, actor);
    assertTransition(c.status, 'RESOLVED', actor.role);
    guardIsAssignedTechnician(actor.id, c.currentTechnicianId);
    // A reopened complaint needs a new visit after it was reopened.
    const lastReopen = await tx.complaintStatusHistory.findFirst({
      where: { complaintId: c.id, toStatus: 'REOPENED' },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    const visits = await tx.serviceVisit.count({
      where: {
        complaintId: c.id,
        completedAt: { not: null, ...(lastReopen ? { gte: lastReopen.createdAt } : {}) },
        diagnosis: { not: null },
        workPerformed: { not: null },
      },
    });
    guardResolve(visits);
    await endActiveAssignment(tx, c.id, 'COMPLETED', 'Marked resolved by technician');
    await commit(tx, c, actor, { to: 'RESOLVED', reason: 'Technician marked the complaint resolved', data: { resolvedAt: new Date() } });
  });
}

export async function recordConfirmation(id: string, input: z.infer<typeof S.ConfirmationBody>, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, input.version, actor);
    if (c.status !== 'RESOLVED') businessRule('Customer confirmation is recorded after the technician marks the complaint resolved.');
    await tx.resolutionConfirmation.create({
      data: { complaintId: c.id, outcome: input.outcome, method: input.method, customerFeedback: input.feedback ?? null, recordedById: actor.id },
    });
    if (input.outcome === 'ACCEPTED' && input.closeNow) {
      await commit(tx, c, actor, { to: 'CLOSED', reason: 'Customer confirmed the resolution', data: { closedAt: new Date() } });
    } else if (input.outcome === 'REJECTED') {
      await commit(tx, c, actor, {
        to: 'REOPENED',
        reason: `Customer rejected the resolution: ${input.feedback}`,
        data: { reopenCount: { increment: 1 }, resolvedAt: null, currentTechnicianId: null },
      });
    } else {
      await commit(tx, c, actor); // bump version; stays RESOLVED and visible as awaiting confirmation
    }
  });
}

export async function close(id: string, input: z.infer<typeof S.CloseBody>, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, input.version, actor);
    assertTransition(c.status, 'CLOSED', actor.role);
    // Only a confirmation recorded since the technician last marked it resolved counts; an acceptance
    // from before a reopen must not close the complaint again.
    const latest = await tx.resolutionConfirmation.findFirst({
      where: { complaintId: c.id, ...(c.resolvedAt ? { createdAt: { gte: c.resolvedAt } } : {}) },
      orderBy: { createdAt: 'desc' },
    });
    const { overridden } = guardClose({ latestConfirmation: latest?.outcome ?? null, role: actor.role, overrideReason: input.adminOverrideReason });
    await commit(tx, c, actor, {
      to: 'CLOSED',
      reason: overridden ? `Closed by admin override: ${input.adminOverrideReason}` : 'Closed after customer confirmation',
      data: { closedAt: new Date() },
    });
    if (overridden) {
      await logActivity(tx, {
        actorId: actor.id,
        complaintId: c.id,
        entityType: 'complaint',
        entityId: c.id,
        action: 'CLOSE_OVERRIDE',
        details: { reason: input.adminOverrideReason ?? null, latestConfirmation: latest?.outcome ?? null },
      });
    }
  });
}

export async function reopen(id: string, input: z.infer<typeof S.ReasonBody>, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, input.version, actor);
    assertTransition(c.status, 'REOPENED', actor.role, input.reason);
    if (c.status === 'CLOSED') guardReopenClosed(c.closedAt, new Date());
    await endActiveAssignment(tx, c.id, 'REMOVED', 'Complaint reopened');
    await commit(tx, c, actor, {
      to: 'REOPENED',
      reason: input.reason,
      data: { reopenCount: { increment: 1 }, closedAt: null, resolvedAt: null, currentTechnicianId: null, holdReason: null },
    });
  });
}

export async function cancel(id: string, input: z.infer<typeof S.ReasonBody>, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, input.version, actor);
    assertTransition(c.status, 'CANCELLED', actor.role, input.reason);
    await endActiveAssignment(tx, c.id, 'REMOVED', `Complaint cancelled: ${input.reason}`);
    await tx.serviceApproval.updateMany({ where: { complaintId: c.id, pendingFlag: true }, data: { status: 'SUPERSEDED', pendingFlag: null } });
    await commit(tx, c, actor, {
      to: 'CANCELLED',
      reason: input.reason,
      data: {
        cancelledAt: new Date(),
        cancellationReason: input.reason,
        holdReason: null,
        currentTechnicianId: null,
        ...(c.approvalStatus === 'PENDING' ? { approvalStatus: 'NOT_REQUIRED' as const } : {}),
      },
    });
  });
}

export async function escalate(id: string, input: z.infer<typeof S.ReasonBody>, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadForUpdate(tx, id, input.version, actor);
    if (c.status === 'CLOSED' || c.status === 'CANCELLED') businessRule('Closed or cancelled complaints cannot be escalated.');
    if (c.isEscalated) businessRule('This complaint is already escalated.');
    await commit(tx, c, actor, {
      data: { isEscalated: true, escalatedAt: new Date(), escalatedById: actor.id, escalationReason: input.reason },
    });
    await logActivity(tx, {
      actorId: actor.id,
      complaintId: c.id,
      entityType: 'complaint',
      entityId: c.id,
      action: 'ESCALATED',
      details: { reason: input.reason, status: c.status },
    });
  });
}

// ---------------------------------------------------------------------------
// Visits (separate rows; no complaint version needed)
// ---------------------------------------------------------------------------

async function loadVisible(tx: Tx, id: string, actor: AuthUser) {
  const c = await tx.complaint.findUnique({ where: { id } });
  if (!c || !canViewComplaint(actor, c)) throw notFound('Complaint');
  return c;
}

export async function scheduleVisit(id: string, input: z.infer<typeof S.ScheduleVisitBody>, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadVisible(tx, id, actor);
    if (!['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'].includes(c.status)) businessRule('Visits can be scheduled once a technician is assigned.');
    let technicianId = c.currentTechnicianId;
    if (actor.role === 'TECHNICIAN') {
      guardIsAssignedTechnician(actor.id, c.currentTechnicianId);
      technicianId = actor.id;
    } else if (input.technicianId) {
      const tech = await loadTechnician(tx, input.technicianId);
      if (tech.role !== 'TECHNICIAN' || !tech.isActive) businessRule('Select an active technician.');
      technicianId = tech.id;
    }
    if (!technicianId) businessRule('Assign a technician first.');
    return tx.serviceVisit.create({
      data: { complaintId: c.id, technicianId, scheduledAt: input.scheduledAt, createdById: actor.id },
    });
  });
}

export async function updateVisit(id: string, visitId: string, input: z.infer<typeof S.UpdateVisitBody>, actor: AuthUser) {
  return prisma.$transaction(async (tx) => {
    const c = await loadVisible(tx, id, actor);
    if (c.status === 'CLOSED' || c.status === 'CANCELLED') businessRule('Visits on closed or cancelled complaints cannot be changed.');
    const visit = await tx.serviceVisit.findFirst({ where: { id: visitId, complaintId: c.id } });
    if (!visit) throw notFound('Visit');
    if (actor.role === 'TECHNICIAN') {
      if (visit.technicianId !== actor.id) throw new DomainError('NOT_ASSIGNED_TECHNICIAN', 'Only the visiting technician can update this visit.');
      if (visit.completedAt) businessRule('This visit is already completed. Ask a coordinator to correct it.');
    }
    const completing = input.outcome !== 'SCHEDULED';
    return tx.serviceVisit.update({
      where: { id: visit.id },
      data: {
        scheduledAt: input.scheduledAt ?? undefined,
        outcome: input.outcome,
        diagnosis: input.diagnosis ?? null,
        workPerformed: input.workPerformed ?? null,
        partsRequired: input.partsRequired ?? null,
        followUpRequired: input.followUpRequired,
        followUpNotes: input.followUpNotes ?? null,
        completedAt: completing ? (visit.completedAt ?? new Date()) : null,
      },
    });
  });
}
