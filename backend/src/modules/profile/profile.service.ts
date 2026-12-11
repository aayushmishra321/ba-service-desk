// Role-specific "work overview" for the profile page. Every figure is a plain count over existing
// records (complaints, assignments, status history, visits) for the signed-in user. No ratings,
// targets or percentages are derived.
import { ACTIVE_WORK_STATUSES, UNFINISHED_STATUSES, type Role } from '../../domain/types.ts';
import { prisma } from '../../lib/prisma.ts';

export interface OverviewMetric {
  key: string;
  label: string;
  value: number;
  /** Plain-language definition, shown in the UI so each number is unambiguous. */
  hint: string;
}

export interface WorkOverview {
  role: Role;
  availability?: string | null;
  metrics: OverviewMetric[];
}

export async function workOverview(userId: string, role: Role): Promise<WorkOverview> {
  if (role === 'ADMIN') {
    const [team, activeTechs, total, statusCounts, escalated] = await Promise.all([
      prisma.user.count({ where: { isActive: true } }),
      prisma.user.count({ where: { role: 'TECHNICIAN', isActive: true, availability: 'AVAILABLE' } }),
      prisma.complaint.count(),
      prisma.complaint.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.complaint.count({ where: { isEscalated: true, status: { notIn: ['CLOSED', 'CANCELLED'] } } }),
    ]);
    const by = (s: string) => statusCounts.find((r) => r.status === s)?._count._all ?? 0;
    return {
      role,
      metrics: [
        { key: 'teamSize', label: 'Team size', value: team, hint: 'Active staff accounts' },
        { key: 'activeTechnicians', label: 'Available technicians', value: activeTechs, hint: 'Active technicians marked available' },
        { key: 'totalComplaints', label: 'Total complaints', value: total, hint: 'All complaints on record' },
        { key: 'openComplaints', label: 'Open complaints', value: by('OPEN') + by('REOPENED') + by('AWAITING_APPROVAL'), hint: 'Open, reopened or awaiting approval' },
        { key: 'escalated', label: 'Escalated', value: escalated, hint: 'Escalated and not yet closed or cancelled' },
        { key: 'closed', label: 'Closed', value: by('CLOSED'), hint: 'Closed after customer confirmation' },
      ],
    };
  }

  if (role === 'COORDINATOR') {
    const [registered, assignmentsMade, awaiting, closedByMe] = await Promise.all([
      prisma.complaint.count({ where: { createdById: userId } }),
      prisma.complaintAssignment.count({ where: { assignedById: userId } }),
      prisma.complaint.count({ where: { createdById: userId, status: 'RESOLVED' } }),
      prisma.complaintStatusHistory.count({ where: { changedById: userId, toStatus: 'CLOSED' } }),
    ]);
    return {
      role,
      metrics: [
        { key: 'registered', label: 'Complaints registered', value: registered, hint: 'Registered by you' },
        { key: 'assignmentsMade', label: 'Assignments made', value: assignmentsMade, hint: 'Technician assignments you made, including reassignments' },
        { key: 'awaitingConfirmation', label: 'Awaiting confirmation', value: awaiting, hint: 'Registered by you, resolved, waiting for the customer' },
        { key: 'closed', label: 'Closed by you', value: closedByMe, hint: 'Times you closed a complaint' },
      ],
    };
  }

  const [me, statusCounts, resolvedEvents, completedVisits] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { availability: true } }),
    prisma.complaint.groupBy({
      by: ['status'],
      where: { currentTechnicianId: userId, status: { in: [...UNFINISHED_STATUSES] } },
      _count: { _all: true },
    }),
    prisma.complaintStatusHistory.count({ where: { changedById: userId, toStatus: 'RESOLVED' } }),
    prisma.serviceVisit.count({ where: { technicianId: userId, completedAt: { not: null }, outcome: { notIn: ['SCHEDULED', 'CANCELLED'] } } }),
  ]);
  const by = (s: string) => statusCounts.find((r) => r.status === s)?._count._all ?? 0;
  const active = ACTIVE_WORK_STATUSES.reduce((n, s) => n + by(s), 0);
  return {
    role,
    availability: me?.availability ?? null,
    metrics: [
      { key: 'activeWork', label: 'Assigned to you', value: active, hint: 'Assigned, in progress or on hold' },
      { key: 'inProgress', label: 'In progress', value: by('IN_PROGRESS'), hint: 'Work started, not yet resolved' },
      { key: 'resolved', label: 'Resolutions recorded', value: resolvedEvents, hint: 'Times you marked a complaint resolved' },
      { key: 'visits', label: 'Completed visits', value: completedVisits, hint: 'Visits with a recorded outcome' },
    ],
  };
}
