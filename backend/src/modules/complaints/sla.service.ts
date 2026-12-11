import { DEMO_SLA_TARGETS, type SlaTargetInput } from '../../domain/sla.ts';
import { PRIORITIES, type Priority } from '../../domain/types.ts';
import { prisma } from '../../lib/prisma.ts';
import type { Prisma } from '../../generated/prisma/client.ts';

export async function getSlaTargets(): Promise<Record<Priority, SlaTargetInput>> {
  const rows = await prisma.slaTarget.findMany();
  const targets = { ...DEMO_SLA_TARGETS };
  for (const r of rows) targets[r.priority] = { responseMinutes: r.responseMinutes, resolutionMinutes: r.resolutionMinutes };
  return targets;
}

/** Database-side overdue filter (mirrors domain/sla.ts computeSla). */
export function overdueWhere(targets: Record<Priority, SlaTargetInput>, now: Date): Prisma.ComplaintWhereInput {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
  return {
    OR: PRIORITIES.flatMap((p) => [
      // response overdue: nobody has accepted yet
      {
        priority: p,
        firstRespondedAt: null,
        status: { notIn: ['CLOSED', 'CANCELLED'] },
        createdAt: { lt: ago(targets[p].responseMinutes) },
      },
      // resolution overdue: still being worked on
      {
        priority: p,
        status: { notIn: ['RESOLVED', 'CLOSED', 'CANCELLED'] },
        createdAt: { lt: ago(targets[p].resolutionMinutes) },
      },
    ]),
  };
}
