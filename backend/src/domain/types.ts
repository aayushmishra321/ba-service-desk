// Domain value types. Kept identical to the Prisma enums so the domain layer
// has no dependency on generated code and can be unit-tested in isolation.

export const ROLES = ['ADMIN', 'COORDINATOR', 'TECHNICIAN'] as const;
export type Role = (typeof ROLES)[number];

export const COMPLAINT_STATUSES = [
  'OPEN',
  'AWAITING_APPROVAL',
  'ASSIGNED',
  'IN_PROGRESS',
  'ON_HOLD',
  'RESOLVED',
  'CLOSED',
  'REOPENED',
  'CANCELLED',
] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const COVERAGE = ['UNDER_WARRANTY', 'UNDER_AMC', 'PAID_SERVICE', 'MANUAL_VERIFICATION'] as const;
export type CoverageClassification = (typeof COVERAGE)[number];

export const APPROVAL_STATUSES = ['NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const HOLD_REASONS = ['AWAITING_PARTS', 'CUSTOMER_UNAVAILABLE', 'AWAITING_APPROVAL', 'OTHER'] as const;
export type HoldReason = (typeof HOLD_REASONS)[number];

export type ContractType = 'WARRANTY' | 'AMC';
export type AssignmentStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'REMOVED' | 'COMPLETED';
export type TechnicianAvailability = 'AVAILABLE' | 'ON_LEAVE' | 'OFF_DUTY';
export type ConfirmationOutcome = 'ACCEPTED' | 'REJECTED' | 'NO_RESPONSE';

/** Statuses in which a complaint still needs work (used for duplicate checks and workload). */
export const UNFINISHED_STATUSES: readonly ComplaintStatus[] = [
  'OPEN',
  'AWAITING_APPROVAL',
  'ASSIGNED',
  'IN_PROGRESS',
  'ON_HOLD',
  'RESOLVED',
  'REOPENED',
];

/** Statuses that count against a technician's workload. */
export const ACTIVE_WORK_STATUSES: readonly ComplaintStatus[] = ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'];
