import type { Availability, Role, ComplaintStatus, Coverage, Priority } from './types';

export const STATUS_LABEL: Record<ComplaintStatus, string> = {
  OPEN: 'Open',
  AWAITING_APPROVAL: 'Awaiting approval',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In progress',
  ON_HOLD: 'On hold',
  RESOLVED: 'Resolved – awaiting confirmation',
  CLOSED: 'Closed',
  REOPENED: 'Reopened',
  CANCELLED: 'Cancelled',
};
export const STATUSES = Object.keys(STATUS_LABEL) as ComplaintStatus[];

export const PRIORITY_LABEL: Record<Priority, string> = { URGENT: 'Urgent', HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' };
export const PRIORITIES: Priority[] = ['URGENT', 'HIGH', 'MEDIUM', 'LOW'];

export const COVERAGE_LABEL: Record<Coverage, string> = {
  UNDER_WARRANTY: 'Under warranty',
  UNDER_AMC: 'Under AMC',
  PAID_SERVICE: 'Paid service',
  MANUAL_VERIFICATION: 'Requires manual verification',
};
export const COVERAGES = Object.keys(COVERAGE_LABEL) as Coverage[];

export const SOURCES = [
  ['PHONE', 'Phone'],
  ['WHATSAPP', 'WhatsApp'],
  ['OTHER', 'Other'],
] as const;
export const CATEGORIES = [
  ['NOT_WORKING', 'Not working'],
  ['INTERMITTENT_FAULT', 'Intermittent fault'],
  ['CONTROL_OR_APP_ISSUE', 'Control / app issue'],
  ['CONNECTIVITY', 'Connectivity'],
  ['AUDIO_VIDEO_QUALITY', 'Audio / video quality'],
  ['MECHANICAL', 'Mechanical'],
  ['OTHER', 'Other'],
] as const;
export const SYSTEM_TYPES = [
  ['LIGHTING_AUTOMATION', 'Lighting automation'],
  ['HOME_THEATRE', 'Home theatre'],
  ['AUDIO', 'Audio system'],
  ['MOTORISED_CURTAINS', 'Motorised curtains'],
  ['OTHER', 'Other'],
] as const;
export const HOLD_REASONS = [
  ['AWAITING_PARTS', 'Awaiting spare parts'],
  ['CUSTOMER_UNAVAILABLE', 'Customer unavailable'],
  ['AWAITING_APPROVAL', 'Awaiting customer approval'],
  ['OTHER', 'Other'],
] as const;
export const CONTACT_METHODS = [
  ['PHONE', 'Phone call'],
  ['WHATSAPP', 'WhatsApp'],
  ['IN_PERSON', 'In person'],
] as const;
export const VISIT_OUTCOMES = [
  ['SCHEDULED', 'Scheduled (not yet visited)'],
  ['RESOLVED_ON_VISIT', 'Resolved on visit'],
  ['FOLLOW_UP_REQUIRED', 'Follow-up visit required'],
  ['AWAITING_PARTS', 'Awaiting spare parts'],
  ['CANNOT_REPRODUCE', 'Could not reproduce'],
  ['CUSTOMER_UNAVAILABLE', 'Customer unavailable'],
  ['CANCELLED', 'Visit cancelled'],
] as const;

export const label = (pairs: readonly (readonly [string, string])[], value: string | null | undefined) =>
  pairs.find(([v]) => v === value)?.[1] ?? value ?? '—';

const dtf = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const df = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });
export const fmtDateTime = (v: string | null | undefined) => (v ? dtf.format(new Date(v)) : '—');
/** For DATE columns (stored as UTC midnight). */
export const fmtDate = (v: string | null | undefined) => (v ? df.format(new Date(v)) : '—');
export const fmtMoney = (amount: string | number, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(amount));

export function relative(v: string) {
  const mins = Math.round((Date.now() - new Date(v).getTime()) / 60_000);
  if (Math.abs(mins) < 60) return mins >= 0 ? `${mins} min ago` : `in ${-mins} min`;
  const hrs = Math.round(mins / 60);
  if (Math.abs(hrs) < 48) return hrs >= 0 ? `${hrs} h ago` : `in ${-hrs} h`;
  const days = Math.round(hrs / 24);
  return days >= 0 ? `${days} d ago` : `in ${-days} d`;
}

export const todayIso = () => new Date().toISOString().slice(0, 10);
export const daysAgoIso = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

export const ROLE_LABEL: Record<Role, string> = { ADMIN: 'Service manager', COORDINATOR: 'Service coordinator', TECHNICIAN: 'Technician' };
export const AVAILABILITY_LABEL: Record<Availability, string> = { AVAILABLE: 'Available', ON_LEAVE: 'On leave', OFF_DUTY: 'Off duty' };
