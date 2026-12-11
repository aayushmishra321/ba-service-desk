import type { Tx } from './prisma.ts';

/**
 * Records a non-status action for accountability. `details` must never contain
 * passwords, tokens or customer contact details.
 */
export function logActivity(
  tx: Tx,
  entry: {
    actorId: string;
    action: string;
    entityType: string;
    entityId: string;
    complaintId?: string | null;
    details?: Record<string, string | number | boolean | null>;
  },
) {
  return tx.activityLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      complaintId: entry.complaintId ?? null,
      details: entry.details ?? undefined,
    },
  });
}
