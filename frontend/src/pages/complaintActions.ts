import { CATEGORIES, CONTACT_METHODS, COVERAGE_LABEL, COVERAGES, HOLD_REASONS, PRIORITIES, PRIORITY_LABEL, VISIT_OUTCOMES, fmtDate } from '@/lib/format';
import type { ComplaintDetail, Technician, User } from '@/lib/types';

export type FieldType = 'text' | 'textarea' | 'select' | 'number' | 'datetime' | 'checkbox';
export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: [string, string][];
  hint?: string;
  initial?: string | boolean;
  showIf?: (values: Record<string, string | boolean>) => boolean;
}
export interface ActionDef {
  title: string;
  description?: string;
  confirmLabel: string;
  destructive?: boolean;
  fields: FieldDef[];
  /** Path relative to /api/complaints/:id and the request body. */
  request: (values: Record<string, string | boolean>, c: ComplaintDetail) => { method: 'post' | 'patch'; path: string; body: Record<string, unknown> };
  success: string;
}

const REASON: FieldDef = { name: 'reason', label: 'Reason', type: 'textarea', required: true };
const pairs = <T extends string>(list: readonly (readonly [T, string])[]) => list.map(([v, l]) => [v, l] as [string, string]);
const str = (v: string | boolean | undefined) => (typeof v === 'string' ? v.trim() : '');

export function buildActions(c: ComplaintDetail, user: User, technicians: Technician[]): Record<string, ActionDef> {
  const v = c.version;
  const techOptions = (excludeId?: string | null) =>
    technicians
      .filter((t) => t.isActive !== false && t.id !== excludeId)
      .map((t) => [t.id, `${t.name} — ${t.availability === 'AVAILABLE' ? `available, ${t.workload.total} active` : t.availability?.toLowerCase().replace('_', ' ')}`] as [string, string]);
  const pending = c.approvals.find((a) => a.status === 'PENDING');
  const contracts = c.installedSystem.contracts;

  return {
    assign: {
      title: 'Assign technician',
      description: 'Only available technicians can be assigned. The technician must accept before starting.',
      confirmLabel: 'Assign',
      fields: [{ name: 'technicianId', label: 'Technician', type: 'select', required: true, options: techOptions() }],
      request: (x) => ({ method: 'post', path: 'assign', body: { version: v, technicianId: x.technicianId } }),
      success: 'Technician assigned.',
    },
    reassign: {
      title: 'Reassign technician',
      description: `Currently: ${c.currentTechnician?.name ?? 'none'}. The current assignment is ended and recorded.`,
      confirmLabel: 'Reassign',
      fields: [{ name: 'technicianId', label: 'New technician', type: 'select', required: true, options: techOptions(c.currentTechnicianId) }, REASON],
      request: (x) => ({ method: 'post', path: 'reassign', body: { version: v, technicianId: x.technicianId, reason: str(x.reason) } }),
      success: 'Complaint reassigned.',
    },
    acceptAssignment: {
      title: 'Accept assignment',
      description: 'Confirms you will attend this complaint. This counts as the first response for the SLA.',
      confirmLabel: 'Accept',
      fields: [],
      request: () => ({ method: 'post', path: 'respond', body: { version: v, decision: 'ACCEPT' } }),
      success: 'Assignment accepted.',
    },
    rejectAssignment: {
      title: 'Reject assignment',
      description: 'The complaint returns to the coordinator for reassignment.',
      confirmLabel: 'Reject assignment',
      destructive: true,
      fields: [REASON],
      request: (x) => ({ method: 'post', path: 'respond', body: { version: v, decision: 'REJECT', reason: str(x.reason) } }),
      success: 'Assignment rejected.',
    },
    start: {
      title: 'Start work',
      confirmLabel: 'Start work',
      fields: [],
      request: () => ({ method: 'post', path: 'start', body: { version: v } }),
      success: 'Work started.',
    },
    hold: {
      title: 'Put on hold',
      description: 'The SLA clock keeps running while on hold (demo assumption).',
      confirmLabel: 'Put on hold',
      fields: [{ name: 'holdReason', label: 'Hold reason', type: 'select', required: true, options: pairs(HOLD_REASONS) }, { ...REASON, label: 'Details' }],
      request: (x) => ({ method: 'post', path: 'hold', body: { version: v, holdReason: x.holdReason, reason: str(x.reason) } }),
      success: 'Complaint put on hold.',
    },
    resume: {
      title: 'Resume work',
      confirmLabel: 'Resume',
      fields: [],
      request: () => ({ method: 'post', path: 'resume', body: { version: v } }),
      success: 'Work resumed.',
    },
    resolve: {
      title: 'Mark as resolved',
      description: 'The coordinator will confirm with the customer before the complaint is closed. A completed visit with diagnosis and work performed is required.',
      confirmLabel: 'Mark resolved',
      fields: [],
      request: () => ({ method: 'post', path: 'resolve', body: { version: v } }),
      success: 'Marked resolved — awaiting customer confirmation.',
    },
    raiseEstimate: {
      title: pending ? 'Revise estimate' : 'Raise estimate for customer approval',
      description: pending ? 'The pending estimate will be marked as superseded.' : 'Chargeable work cannot proceed until the customer approves.',
      confirmLabel: 'Send for approval',
      fields: [
        { name: 'amount', label: 'Estimated amount (INR)', type: 'number', required: true },
        { name: 'description', label: 'What the estimate covers', type: 'textarea', required: true },
      ],
      request: (x) => ({ method: 'post', path: 'estimates', body: { version: v, amount: Number(x.amount), description: str(x.description) } }),
      success: 'Estimate recorded — awaiting customer decision.',
    },
    decideEstimate: {
      title: "Record customer's decision on estimate",
      description: pending ? `${pending.currency} ${Number(pending.estimatedAmount).toLocaleString('en-IN')} — ${pending.description}` : undefined,
      confirmLabel: 'Record decision',
      fields: [
        { name: 'decision', label: 'Decision', type: 'select', required: true, options: [['APPROVED', 'Approved'], ['REJECTED', 'Rejected']] },
        { name: 'method', label: 'How it was received', type: 'select', required: true, options: pairs(CONTACT_METHODS) },
        { name: 'remarks', label: 'Customer remarks', type: 'textarea' },
      ],
      request: (x) => ({ method: 'post', path: `estimates/${pending?.id}/decision`, body: { version: v, decision: x.decision, method: x.method, remarks: str(x.remarks) || undefined } }),
      success: 'Decision recorded.',
    },
    recordConfirmation: {
      title: 'Record customer confirmation',
      description: 'Contact the customer and record what they said. If they report the problem persists, the complaint is reopened.',
      confirmLabel: 'Save',
      fields: [
        { name: 'outcome', label: 'Outcome', type: 'select', required: true, options: [['ACCEPTED', 'Customer confirms it is fixed'], ['REJECTED', 'Problem persists'], ['NO_RESPONSE', 'Could not reach customer']] },
        { name: 'method', label: 'Contact method', type: 'select', required: true, options: pairs(CONTACT_METHODS) },
        { name: 'feedback', label: 'Customer feedback / notes', type: 'textarea', hint: 'Required if the problem persists.' },
        { name: 'closeNow', label: 'Close the complaint now', type: 'checkbox', initial: true, showIf: (x) => x.outcome === 'ACCEPTED' },
      ],
      request: (x) => ({
        method: 'post',
        path: 'confirmations',
        body: { version: v, outcome: x.outcome, method: x.method, feedback: str(x.feedback) || undefined, closeNow: x.closeNow !== false },
      }),
      success: 'Confirmation recorded.',
    },
    close: {
      title: 'Close complaint',
      description:
        user.role === 'ADMIN'
          ? 'Requires an accepted customer confirmation. As service manager you may override with a documented reason (logged).'
          : 'Requires an accepted customer confirmation.',
      confirmLabel: 'Close complaint',
      fields: user.role === 'ADMIN' ? [{ name: 'adminOverrideReason', label: 'Override reason (only if the customer has not confirmed)', type: 'textarea' }] : [],
      request: (x) => ({ method: 'post', path: 'close', body: { version: v, adminOverrideReason: str(x.adminOverrideReason) || undefined } }),
      success: 'Complaint closed.',
    },
    reopen: {
      title: 'Reopen complaint',
      description: 'Use when the same issue persists or returns within 30 days of closure.',
      confirmLabel: 'Reopen',
      destructive: true,
      fields: [REASON],
      request: (x) => ({ method: 'post', path: 'reopen', body: { version: v, reason: str(x.reason) } }),
      success: 'Complaint reopened.',
    },
    cancel: {
      title: 'Cancel complaint',
      description: 'Cancelled complaints cannot be reopened.',
      confirmLabel: 'Cancel complaint',
      destructive: true,
      fields: [REASON],
      request: (x) => ({ method: 'post', path: 'cancel', body: { version: v, reason: str(x.reason) } }),
      success: 'Complaint cancelled.',
    },
    escalate: {
      title: 'Escalate to service manager',
      confirmLabel: 'Escalate',
      fields: [REASON],
      request: (x) => ({ method: 'post', path: 'escalate', body: { version: v, reason: str(x.reason) } }),
      success: 'Complaint escalated.',
    },
    overrideCoverage: {
      title: 'Set service coverage manually',
      description: 'Use after checking the contract or invoice. The reason is logged.',
      confirmLabel: 'Save coverage',
      fields: [
        { name: 'classification', label: 'Coverage', type: 'select', required: true, options: COVERAGES.map((k) => [k, COVERAGE_LABEL[k]]) },
        {
          name: 'contractId',
          label: 'Applicable contract',
          type: 'select',
          options: contracts.map((k) => [k.id, `${k.contractType} ${k.contractRef ?? ''} (${fmtDate(k.startDate)} – ${fmtDate(k.endDate)})`]),
          showIf: (x) => x.classification === 'UNDER_WARRANTY' || x.classification === 'UNDER_AMC',
          hint: contracts.length === 0 ? 'No contracts recorded for this system — add one on the customer page first.' : undefined,
        },
        REASON,
      ],
      request: (x) => ({
        method: 'post',
        path: 'coverage',
        body: { version: v, classification: x.classification, contractId: str(x.contractId) || undefined, reason: str(x.reason) },
      }),
      success: 'Coverage updated.',
    },
    reevaluateCoverage: {
      title: 'Re-check coverage',
      description: 'Re-runs the warranty/AMC check for the date the complaint was registered, using current contract records.',
      confirmLabel: 'Re-check',
      fields: [],
      request: () => ({ method: 'post', path: 'coverage/reevaluate', body: { version: v } }),
      success: 'Coverage re-checked.',
    },
    updateDetails: {
      title: 'Edit complaint details',
      confirmLabel: 'Save',
      fields: [
        { name: 'priority', label: 'Priority', type: 'select', required: true, initial: c.priority, options: PRIORITIES.map((p) => [p, PRIORITY_LABEL[p]]) },
        { name: 'category', label: 'Category', type: 'select', required: true, initial: c.category, options: pairs(CATEGORIES) },
        { name: 'description', label: 'Description', type: 'textarea', required: true, initial: c.description },
        { name: 'reason', label: 'Reason for priority change', type: 'textarea', showIf: (x) => x.priority !== c.priority },
      ],
      request: (x) => ({
        method: 'patch',
        path: '',
        body: { version: v, priority: x.priority, category: x.category, description: str(x.description), reason: str(x.reason) || undefined },
      }),
      success: 'Details updated.',
    },
    scheduleVisit: {
      title: 'Schedule a visit',
      confirmLabel: 'Schedule',
      fields: [
        { name: 'scheduledAt', label: 'Date and time', type: 'datetime', required: true },
        ...(user.role !== 'TECHNICIAN'
          ? [{ name: 'technicianId', label: 'Technician (defaults to assigned)', type: 'select' as const, options: techOptions() }]
          : []),
      ],
      request: (x) => ({
        method: 'post',
        path: 'visits',
        body: { scheduledAt: new Date(String(x.scheduledAt)).toISOString(), technicianId: str(x.technicianId) || undefined },
      }),
      success: 'Visit scheduled.',
    },
  };
}

export function visitOutcomeAction(visitId: string, initial: { outcome: string; diagnosis: string | null; workPerformed: string | null; partsRequired: string | null; followUpRequired: boolean; followUpNotes: string | null }): ActionDef {
  return {
    title: 'Record visit outcome',
    confirmLabel: 'Save visit',
    fields: [
      { name: 'outcome', label: 'Outcome', type: 'select', required: true, initial: initial.outcome, options: pairs(VISIT_OUTCOMES) },
      { name: 'diagnosis', label: 'Diagnosis', type: 'textarea', initial: initial.diagnosis ?? '' },
      { name: 'workPerformed', label: 'Work performed', type: 'textarea', initial: initial.workPerformed ?? '' },
      { name: 'partsRequired', label: 'Spare parts required', type: 'textarea', initial: initial.partsRequired ?? '' },
      { name: 'followUpRequired', label: 'Follow-up visit required', type: 'checkbox', initial: initial.followUpRequired },
      { name: 'followUpNotes', label: 'Follow-up notes', type: 'textarea', initial: initial.followUpNotes ?? '', showIf: (x) => x.followUpRequired === true },
    ],
    request: (x) => ({
      method: 'patch',
      path: `visits/${visitId}`,
      body: {
        outcome: x.outcome,
        diagnosis: str(x.diagnosis) || undefined,
        workPerformed: str(x.workPerformed) || undefined,
        partsRequired: str(x.partsRequired) || undefined,
        followUpRequired: x.followUpRequired === true,
        followUpNotes: str(x.followUpNotes) || undefined,
      },
    }),
    success: 'Visit updated.',
  };
}
