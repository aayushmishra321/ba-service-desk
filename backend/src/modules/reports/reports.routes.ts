import { Router, type Response } from 'express';
import { z } from 'zod';
import { REPEAT_LOOKBACK_DAYS } from '../../domain/complaintStatus.ts';
import { computeSla } from '../../domain/sla.ts';
import { ACTIVE_WORK_STATUSES, COMPLAINT_STATUSES, COVERAGE, PRIORITIES, type ComplaintStatus } from '../../domain/types.ts';
import { toCsv } from '../../lib/csv.ts';
import { ok, parse } from '../../lib/http.ts';
import { prisma } from '../../lib/prisma.ts';
import { requirePermission } from '../../middleware/auth.ts';
import { getSlaTargets, overdueWhere } from '../complaints/sla.service.ts';

export const reportsRouter = Router();

/** Date range on complaint creation; defaults to the last 30 days. `to` is inclusive (whole day). */
const RangeQuery = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    format: z.enum(['json', 'csv']).default('json'),
  })
  .transform((q) => {
    const to = q.to ? new Date(`${q.to}T23:59:59.999+05:30`) : new Date();
    const from = q.from ? new Date(`${q.from}T00:00:00+05:30`) : new Date(to.getTime() - 30 * 86_400_000);
    return { from, to, format: q.format };
  })
  .refine((q) => q.from <= q.to, { message: '"from" must be before "to".' });

const hours = (ms: number) => Math.round((ms / 3_600_000) * 10) / 10;

function send(res: Response, format: 'json' | 'csv', name: string, rows: Record<string, unknown>[], meta?: Record<string, unknown>) {
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(toCsv(rows));
    return;
  }
  ok(res, rows, meta);
}

// ---------- Dashboard ----------

reportsRouter.get('/dashboard', requirePermission('dashboard:view'), async (req, res) => {
  const range = parse(RangeQuery, req.query);
  const now = new Date();
  const targets = await getSlaTargets();
  const inRange = { createdAt: { gte: range.from, lte: range.to } };

  const [byStatus, overdue, escalated, createdInRange, closedInRange, byCoverage, byPriority, reopenEvents, avgRow, trend, workload, techs] =
    await Promise.all([
      prisma.complaint.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.complaint.count({ where: overdueWhere(targets, now) }),
      prisma.complaint.count({ where: { isEscalated: true, status: { notIn: ['CLOSED', 'CANCELLED'] } } }),
      prisma.complaint.count({ where: inRange }),
      prisma.complaint.count({ where: { closedAt: { gte: range.from, lte: range.to } } }),
      prisma.complaint.groupBy({ by: ['coverageClassification'], where: inRange, _count: { _all: true } }),
      prisma.complaint.groupBy({ by: ['priority'], where: inRange, _count: { _all: true } }),
      prisma.complaintStatusHistory.count({ where: { toStatus: 'REOPENED', createdAt: { gte: range.from, lte: range.to } } }),
      prisma.$queryRaw<{ avg_hours: number | null }[]>`
        SELECT AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600)::float8 AS avg_hours
        FROM complaints
        WHERE closed_at BETWEEN ${range.from} AND ${range.to} AND resolved_at IS NOT NULL`,
      prisma.$queryRaw<{ day: string; created: number; closed: number }[]>`
        WITH days AS (
          SELECT generate_series(
            (${range.from}::timestamptz AT TIME ZONE 'Asia/Kolkata')::date,
            (${range.to}::timestamptz AT TIME ZONE 'Asia/Kolkata')::date,
            interval '1 day')::date AS day
        )
        SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
          (SELECT COUNT(*) FROM complaints c WHERE (c.created_at AT TIME ZONE 'Asia/Kolkata')::date = d.day)::int AS created,
          (SELECT COUNT(*) FROM complaints c WHERE (c.closed_at AT TIME ZONE 'Asia/Kolkata')::date = d.day)::int AS closed
        FROM days d ORDER BY d.day`,
      prisma.complaint.groupBy({
        by: ['currentTechnicianId'],
        where: { currentTechnicianId: { not: null }, status: { in: [...ACTIVE_WORK_STATUSES] } },
        _count: { _all: true },
      }),
      prisma.user.findMany({ where: { role: 'TECHNICIAN', isActive: true }, select: { id: true, name: true, availability: true }, orderBy: { name: 'asc' } }),
    ]);

  const countByStatus = (status: ComplaintStatus) => byStatus.find((row) => row.status === status)?._count._all ?? 0;
  ok(res, {
    range: { from: range.from, to: range.to },
    current: {
      total: byStatus.reduce((n, r) => n + r._count._all, 0),
      byStatus: Object.fromEntries(COMPLAINT_STATUSES.map((status) => [status, countByStatus(status)])),
      open: countByStatus('OPEN') + countByStatus('REOPENED') + countByStatus('AWAITING_APPROVAL'),
      overdue,
      escalated,
      awaitingConfirmation: countByStatus('RESOLVED'),
    },
    period: {
      created: createdInRange,
      closed: closedInRange,
      reopenEvents,
      avgResolutionHours: avgRow[0]?.avg_hours == null ? null : Math.round(avgRow[0].avg_hours * 10) / 10,
      byCoverage: Object.fromEntries(COVERAGE.map((c) => [c, byCoverage.find((r) => r.coverageClassification === c)?._count._all ?? 0])),
      byPriority: Object.fromEntries(PRIORITIES.map((p) => [p, byPriority.find((r) => r.priority === p)?._count._all ?? 0])),
      trend,
    },
    technicianWorkload: techs.map((t) => ({
      ...t,
      active: workload.find((w) => w.currentTechnicianId === t.id)?._count._all ?? 0,
    })),
  });
});

// ---------- Reports ----------

reportsRouter.get('/reports/summary', requirePermission('reports:view'), async (req, res) => {
  const range = parse(RangeQuery, req.query);
  const targets = await getSlaTargets();
  const now = new Date();
  const rows = await prisma.complaint.findMany({
    where: { createdAt: { gte: range.from, lte: range.to } },
    orderBy: { createdAt: 'asc' },
    include: {
      currentTechnician: { select: { name: true } },
      installedSystem: { select: { name: true, systemType: true, property: { select: { label: true, customer: { select: { name: true } } } } } },
    },
  });
  send(
    res,
    range.format,
    'complaint-summary',
    rows.map((c) => ({
      reference: c.reference,
      createdAt: c.createdAt,
      customer: c.installedSystem.property.customer.name,
      property: c.installedSystem.property.label,
      system: c.installedSystem.name,
      systemType: c.installedSystem.systemType,
      category: c.category,
      priority: c.priority,
      status: c.status,
      coverage: c.coverageClassification,
      approval: c.approvalStatus,
      technician: c.currentTechnician?.name ?? '',
      reopenCount: c.reopenCount,
      escalated: c.isEscalated,
      overdue: computeSla(c, targets[c.priority], now).overdue,
      resolvedAt: c.resolvedAt,
      closedAt: c.closedAt,
    })),
  );
});

reportsRouter.get('/reports/technicians', requirePermission('reports:view'), async (req, res) => {
  const range = parse(RangeQuery, req.query);
  const during = { gte: range.from, lte: range.to };
  const [techs, assignments, resolutions, active] = await Promise.all([
    prisma.user.findMany({ where: { role: 'TECHNICIAN' }, select: { id: true, name: true, isActive: true, availability: true }, orderBy: { name: 'asc' } }),
    prisma.complaintAssignment.groupBy({ by: ['technicianId', 'status'], where: { assignedAt: during }, _count: { _all: true } }),
    prisma.complaintStatusHistory.findMany({
      where: { toStatus: 'RESOLVED', createdAt: during },
      select: { changedById: true, createdAt: true, complaint: { select: { createdAt: true } } },
    }),
    prisma.complaint.groupBy({
      by: ['currentTechnicianId'],
      where: { currentTechnicianId: { not: null }, status: { in: [...ACTIVE_WORK_STATUSES] } },
      _count: { _all: true },
    }),
  ]);
  const rows = techs.map((t) => {
    const mine = assignments.filter((a) => a.technicianId === t.id);
    const count = (...s: string[]) => mine.filter((a) => s.includes(a.status)).reduce((n, a) => n + a._count._all, 0);
    const received = count('PENDING', 'ACCEPTED', 'REJECTED', 'REMOVED', 'COMPLETED');
    const rejected = count('REJECTED');
    const res_ = resolutions.filter((r) => r.changedById === t.id);
    const avg = res_.length ? res_.reduce((n, r) => n + (r.createdAt.getTime() - r.complaint.createdAt.getTime()), 0) / res_.length : null;
    return {
      technician: t.name,
      active: t.isActive,
      availability: t.availability,
      assignmentsReceived: received,
      rejected,
      rejectionRatePct: received ? Math.round((rejected / received) * 100) : 0,
      resolved: res_.length,
      avgHoursToResolve: avg === null ? null : hours(avg),
      currentWorkload: active.find((a) => a.currentTechnicianId === t.id)?._count._all ?? 0,
    };
  });
  send(res, range.format, 'technician-performance', rows);
});

reportsRouter.get('/reports/coverage', requirePermission('reports:view'), async (req, res) => {
  const range = parse(RangeQuery, req.query);
  const complaints = await prisma.complaint.findMany({
    where: { createdAt: { gte: range.from, lte: range.to } },
    select: { coverageClassification: true, status: true, createdAt: true, resolvedAt: true, closedAt: true, approvals: { select: { status: true, estimatedAmount: true } } },
  });
  const rows = COVERAGE.map((cov) => {
    const set = complaints.filter((c) => c.coverageClassification === cov);
    const closed = set.filter((c) => c.status === 'CLOSED' && c.resolvedAt);
    const approvals = set.flatMap((c) => c.approvals);
    const approved = approvals.filter((a) => a.status === 'APPROVED');
    return {
      coverage: cov,
      complaints: set.length,
      closed: closed.length,
      cancelled: set.filter((c) => c.status === 'CANCELLED').length,
      avgHoursToResolve: closed.length
        ? hours(closed.reduce((n, c) => n + ((c.resolvedAt as Date).getTime() - c.createdAt.getTime()), 0) / closed.length)
        : null,
      estimatesApproved: approved.length,
      estimatesRejected: approvals.filter((a) => a.status === 'REJECTED').length,
      approvedValueINR: approved.reduce((n, a) => n + Number(a.estimatedAmount), 0),
    };
  });
  send(res, range.format, 'coverage-report', rows);
});

reportsRouter.get('/reports/overdue', requirePermission('reports:view'), async (req, res) => {
  const format = parse(z.object({ format: z.enum(['json', 'csv']).default('json') }), req.query).format;
  const targets = await getSlaTargets();
  const now = new Date();
  const rows = await prisma.complaint.findMany({
    where: overdueWhere(targets, now),
    orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    include: {
      currentTechnician: { select: { name: true } },
      installedSystem: { select: { name: true, property: { select: { customer: { select: { name: true } } } } } },
    },
  });
  send(
    res,
    format,
    'overdue-complaints',
    rows.map((c) => {
      const s = computeSla(c, targets[c.priority], now);
      return {
        id: c.id,
        reference: c.reference,
        customer: c.installedSystem.property.customer.name,
        system: c.installedSystem.name,
        priority: c.priority,
        status: c.status,
        technician: c.currentTechnician?.name ?? '',
        createdAt: c.createdAt,
        responseDueAt: s.responseDueAt,
        resolutionDueAt: s.resolutionDueAt,
        responseOverdue: s.responseOverdue,
        resolutionOverdue: s.resolutionOverdue,
        hoursOverdue: hours(now.getTime() - (s.resolutionOverdue ? s.resolutionDueAt : s.responseDueAt).getTime()),
        escalated: c.isEscalated,
      };
    }),
  );
});

reportsRouter.get('/reports/recurring', requirePermission('reports:view'), async (req, res) => {
  const q = parse(
    z.object({ days: z.coerce.number().int().min(7).max(365).default(REPEAT_LOOKBACK_DAYS), format: z.enum(['json', 'csv']).default('json') }),
    req.query,
  );
  const since = new Date(Date.now() - q.days * 86_400_000);
  const groups = await prisma.complaint.groupBy({
    by: ['installedSystemId'],
    where: { createdAt: { gte: since }, status: { not: 'CANCELLED' } },
    _count: { _all: true },
    _sum: { reopenCount: true },
    having: { installedSystemId: { _count: { gte: 2 } } },
  });
  const systems = await prisma.installedSystem.findMany({
    where: { id: { in: groups.map((g) => g.installedSystemId) } },
    include: {
      property: { select: { label: true, customer: { select: { name: true } } } },
      complaints: { where: { createdAt: { gte: since } }, orderBy: { createdAt: 'desc' }, select: { reference: true, category: true } },
    },
  });
  const rows = groups
    .map((g) => {
      const s = systems.find((x) => x.id === g.installedSystemId);
      return {
        installedSystemId: g.installedSystemId,
        customer: s?.property.customer.name ?? '',
        property: s?.property.label ?? '',
        system: s?.name ?? '',
        systemType: s?.systemType ?? '',
        complaints: g._count._all,
        reopenEvents: g._sum.reopenCount ?? 0,
        categories: [...new Set(s?.complaints.map((c) => c.category) ?? [])].join(' / '),
        references: s?.complaints.map((c) => c.reference).join(' ') ?? '',
      };
    })
    .sort((a, b) => b.complaints - a.complaints);
  send(res, q.format, 'recurring-complaints', rows, { days: q.days });
});
