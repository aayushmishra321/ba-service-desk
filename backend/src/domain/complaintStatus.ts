import { DomainError } from './errors.ts';
import type {
  ApprovalStatus,
  AssignmentStatus,
  ComplaintStatus,
  ConfirmationOutcome,
  CoverageClassification,
  Role,
  TechnicianAvailability,
} from './types.ts';

const STAFF: readonly Role[] = ['ADMIN', 'COORDINATOR'];
const TECH: readonly Role[] = ['TECHNICIAN'];
const ANY: readonly Role[] = ['ADMIN', 'COORDINATOR', 'TECHNICIAN'];

export interface TransitionRule {
  to: ComplaintStatus;
  roles: readonly Role[];
  reasonRequired: boolean;
}

/**
 * The complaint state machine. Anything not listed is an invalid transition.
 * ASSIGNED -> ASSIGNED etc. represent reassignment (new technician).
 */
export const TRANSITIONS: Readonly<Record<ComplaintStatus, readonly TransitionRule[]>> = {
  OPEN: [
    { to: 'AWAITING_APPROVAL', roles: STAFF, reasonRequired: false },
    { to: 'ASSIGNED', roles: STAFF, reasonRequired: false },
    { to: 'CANCELLED', roles: STAFF, reasonRequired: true },
  ],
  AWAITING_APPROVAL: [
    { to: 'OPEN', roles: STAFF, reasonRequired: false },
    { to: 'CANCELLED', roles: STAFF, reasonRequired: true },
  ],
  ASSIGNED: [
    { to: 'IN_PROGRESS', roles: TECH, reasonRequired: false },
    { to: 'OPEN', roles: TECH, reasonRequired: true }, // technician rejects
    { to: 'REOPENED', roles: TECH, reasonRequired: true }, // technician rejects a reopened complaint
    { to: 'ON_HOLD', roles: ANY, reasonRequired: true },
    { to: 'ASSIGNED', roles: STAFF, reasonRequired: true }, // reassign
    { to: 'CANCELLED', roles: STAFF, reasonRequired: true },
  ],
  IN_PROGRESS: [
    { to: 'ON_HOLD', roles: ANY, reasonRequired: true },
    { to: 'RESOLVED', roles: TECH, reasonRequired: false },
    { to: 'ASSIGNED', roles: STAFF, reasonRequired: true }, // reassign
    { to: 'CANCELLED', roles: STAFF, reasonRequired: true },
  ],
  ON_HOLD: [
    { to: 'IN_PROGRESS', roles: ANY, reasonRequired: false },
    { to: 'ASSIGNED', roles: STAFF, reasonRequired: true }, // reassign
    { to: 'CANCELLED', roles: STAFF, reasonRequired: true },
  ],
  RESOLVED: [
    { to: 'CLOSED', roles: STAFF, reasonRequired: false },
    { to: 'REOPENED', roles: STAFF, reasonRequired: true },
  ],
  CLOSED: [{ to: 'REOPENED', roles: STAFF, reasonRequired: true }],
  REOPENED: [
    { to: 'ASSIGNED', roles: STAFF, reasonRequired: false },
    { to: 'AWAITING_APPROVAL', roles: STAFF, reasonRequired: false },
    { to: 'CANCELLED', roles: STAFF, reasonRequired: true },
  ],
  CANCELLED: [],
};

export function allowedTransitions(from: ComplaintStatus, role: Role): ComplaintStatus[] {
  return TRANSITIONS[from].filter((r) => r.roles.includes(role)).map((r) => r.to);
}

/** Validates the structural transition: exists, role permitted, reason present when required. */
export function assertTransition(
  from: ComplaintStatus,
  to: ComplaintStatus,
  role: Role,
  reason?: string | null,
): TransitionRule {
  const rule = TRANSITIONS[from].find((r) => r.to === to);
  if (!rule) {
    throw new DomainError('INVALID_TRANSITION', `Cannot move a complaint from ${from} to ${to}.`, {
      from,
      to,
      allowed: TRANSITIONS[from].map((r) => r.to),
    });
  }
  if (!rule.roles.includes(role)) {
    throw new DomainError('FORBIDDEN', `Role ${role} cannot move a complaint from ${from} to ${to}.`, {
      from,
      to,
    });
  }
  if (rule.reasonRequired && !reason?.trim()) {
    throw new DomainError('REASON_REQUIRED', `A reason is required to move from ${from} to ${to}.`);
  }
  return rule;
}

// ---------- Action guards (business preconditions beyond the transition table) ----------

export interface AssignGuardInput {
  coverage: CoverageClassification;
  approvalStatus: ApprovalStatus;
  technician: { role: Role; isActive: boolean; availability: TechnicianAvailability | null };
}

/** First assignment: coverage must be settled and chargeable work approved. */
export function guardAssign({ coverage, approvalStatus, technician }: AssignGuardInput): void {
  if (coverage === 'MANUAL_VERIFICATION') {
    throw new DomainError('COVERAGE_UNVERIFIED', 'Verify the service coverage before assigning a technician.');
  }
  if (coverage === 'PAID_SERVICE' && approvalStatus !== 'APPROVED') {
    throw new DomainError('APPROVAL_REQUIRED', 'Paid service needs an approved estimate before assignment.');
  }
  if (approvalStatus === 'PENDING' || approvalStatus === 'REJECTED') {
    throw new DomainError('APPROVAL_REQUIRED', `The customer's approval is ${approvalStatus.toLowerCase()}.`);
  }
  guardTechnicianAssignable(technician);
}

/** Reassignment mid-job only checks the new technician (approval state belongs to the job). */
export function guardTechnicianAssignable(technician: AssignGuardInput['technician']): void {
  if (technician.role !== 'TECHNICIAN' || !technician.isActive) {
    throw new DomainError('TECHNICIAN_UNAVAILABLE', 'The selected user is not an active technician.');
  }
  if (technician.availability !== 'AVAILABLE') {
    throw new DomainError('TECHNICIAN_UNAVAILABLE', 'The selected technician is not available.');
  }
}

export function guardIsAssignedTechnician(actorId: string, currentTechnicianId: string | null): void {
  if (!currentTechnicianId || actorId !== currentTechnicianId) {
    throw new DomainError('NOT_ASSIGNED_TECHNICIAN', 'Only the assigned technician can do this.');
  }
}

export function guardStartWork(assignmentStatus: AssignmentStatus | null): void {
  if (assignmentStatus !== 'ACCEPTED') {
    throw new DomainError('ASSIGNMENT_NOT_ACCEPTED', 'Accept the assignment before starting work.');
  }
}

/**
 * Work cannot resume while an estimate awaits the customer's decision. If the customer
 * rejected an additional charge, work may resume on the covered/approved scope only.
 */
export function guardResume(approvalStatus: ApprovalStatus): void {
  if (approvalStatus === 'PENDING') {
    throw new DomainError('APPROVAL_REQUIRED', "Work cannot resume until the customer's decision on the estimate is recorded.");
  }
}

/**
 * Chargeable work needs an approved estimate even if coverage was changed to paid after the
 * complaint was assigned. Covered work is not blocked here (see guardResume for pending estimates).
 */
export function guardPaidWorkApproved(coverage: CoverageClassification, approvalStatus: ApprovalStatus): void {
  if (coverage === 'PAID_SERVICE' && approvalStatus !== 'APPROVED') {
    throw new DomainError('APPROVAL_REQUIRED', 'Paid service needs an approved estimate before work can start.');
  }
}

/** A technician can only put work on hold after accepting the assignment. */
export function guardHoldAfterAcceptance(assignmentStatus: AssignmentStatus | null): void {
  if (assignmentStatus !== 'ACCEPTED') {
    throw new DomainError('ASSIGNMENT_NOT_ACCEPTED', 'The technician must accept the assignment before work is put on hold.');
  }
}

export function guardResolve(completedVisitsWithWorkNotes: number): void {
  if (completedVisitsWithWorkNotes < 1) {
    throw new DomainError(
      'VISIT_REQUIRED',
      'Record at least one completed visit with diagnosis and work performed before resolving.',
    );
  }
}

/**
 * Closing requires the latest confirmation to be ACCEPTED. An ADMIN may override
 * with a reason (PROPOSED rule, not company policy; logged in activity_log).
 */
export function guardClose(input: {
  latestConfirmation: ConfirmationOutcome | null;
  role: Role;
  overrideReason?: string | null;
}): { overridden: boolean } {
  if (input.latestConfirmation === 'ACCEPTED') return { overridden: false };
  if (input.role === 'ADMIN' && input.overrideReason?.trim()) return { overridden: true };
  throw new DomainError(
    'CONFIRMATION_REQUIRED',
    'A complaint can only be closed after the customer confirms the resolution.',
    { latestConfirmation: input.latestConfirmation },
  );
}

export const REOPEN_WINDOW_DAYS = 30; // ASSUMPTION Q15
export const REPEAT_LOOKBACK_DAYS = 90; // ASSUMPTION Q15

export function guardReopenClosed(closedAt: Date | null, now: Date): void {
  if (!closedAt) return;
  const ageDays = (now.getTime() - closedAt.getTime()) / 86_400_000;
  if (ageDays > REOPEN_WINDOW_DAYS) {
    throw new DomainError(
      'REOPEN_WINDOW_EXPIRED',
      `Closed more than ${REOPEN_WINDOW_DAYS} days ago. Register a new complaint and link it to this one.`,
    );
  }
}

/** Status a complaint returns to when the technician rejects the assignment. */
export function statusAfterRejection(reopenCount: number): ComplaintStatus {
  return reopenCount > 0 ? 'REOPENED' : 'OPEN';
}
