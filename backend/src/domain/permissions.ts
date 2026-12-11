import type { Role } from './types.ts';

/** Role -> capability matrix. Enforced by the `requirePermission` middleware. */
export const PERMISSIONS = {
  'users:manage': ['ADMIN'],
  'users:listTechnicians': ['ADMIN', 'COORDINATOR'],
  'technicians:setAvailability': ['ADMIN', 'COORDINATOR'],
  'sla:manage': ['ADMIN'],
  'customers:read': ['ADMIN', 'COORDINATOR'],
  'customers:write': ['ADMIN', 'COORDINATOR'],
  'contracts:write': ['ADMIN', 'COORDINATOR'],
  'complaints:create': ['ADMIN', 'COORDINATOR'],
  'complaints:readAll': ['ADMIN', 'COORDINATOR'],
  'complaints:readAssigned': ['ADMIN', 'COORDINATOR', 'TECHNICIAN'],
  'complaints:manage': ['ADMIN', 'COORDINATOR'], // assign, estimate, confirm, close, reopen, cancel, escalate
  'complaints:work': ['TECHNICIAN'], // accept/reject, start, resolve
  'complaints:hold': ['ADMIN', 'COORDINATOR', 'TECHNICIAN'],
  'visits:write': ['ADMIN', 'COORDINATOR', 'TECHNICIAN'],
  'dashboard:view': ['ADMIN', 'COORDINATOR'],
  'reports:view': ['ADMIN', 'COORDINATOR'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

/** Resource-level rule: technicians may only see complaints currently assigned to them. */
export function canViewComplaint(
  user: { id: string; role: Role },
  complaint: { currentTechnicianId: string | null },
): boolean {
  if (user.role === 'ADMIN' || user.role === 'COORDINATOR') return true;
  return complaint.currentTechnicianId === user.id;
}
