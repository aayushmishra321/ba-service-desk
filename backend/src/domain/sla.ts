import type { ComplaintStatus, Priority } from './types.ts';

export interface SlaTargetInput {
  responseMinutes: number;
  resolutionMinutes: number;
}

/** Demo SLA targets — ASSUMPTION Q11, not company policy. Seeded into `sla_targets`. */
export const DEMO_SLA_TARGETS: Record<Priority, SlaTargetInput> = {
  URGENT: { responseMinutes: 120, resolutionMinutes: 24 * 60 },
  HIGH: { responseMinutes: 240, resolutionMinutes: 48 * 60 },
  MEDIUM: { responseMinutes: 480, resolutionMinutes: 72 * 60 },
  LOW: { responseMinutes: 1440, resolutionMinutes: 120 * 60 },
};

export interface SlaInput {
  status: ComplaintStatus;
  createdAt: Date;
  firstRespondedAt: Date | null;
  resolvedAt: Date | null;
}

export interface SlaState {
  responseDueAt: Date;
  resolutionDueAt: Date;
  responseOverdue: boolean;
  resolutionOverdue: boolean;
  overdue: boolean;
}

const addMinutes = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);

/**
 * Response = a technician accepted the assignment. Resolution = technician marked it
 * resolved. The clock is not paused while ON_HOLD (ASSUMPTION Q11). Cancelled and
 * closed complaints are never overdue.
 */
export function computeSla(c: SlaInput, target: SlaTargetInput, now: Date): SlaState {
  const responseDueAt = addMinutes(c.createdAt, target.responseMinutes);
  const resolutionDueAt = addMinutes(c.createdAt, target.resolutionMinutes);
  const finished = c.status === 'CLOSED' || c.status === 'CANCELLED';
  const resolvedPending = c.status === 'RESOLVED';

  const respondedBy = c.firstRespondedAt ?? (finished ? c.createdAt : null);
  const responseOverdue = !finished && respondedBy === null && now > responseDueAt;
  const resolutionOverdue = !finished && !resolvedPending && now > resolutionDueAt;
  return { responseDueAt, resolutionDueAt, responseOverdue, resolutionOverdue, overdue: responseOverdue || resolutionOverdue };
}
