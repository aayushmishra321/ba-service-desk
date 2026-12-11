import { z } from 'zod';
import { COVERAGE, COMPLAINT_STATUSES, HOLD_REASONS, PRIORITIES } from '../../domain/types.ts';
import { PaginationSchema, csvEnum, reasonText, uuid, version } from '../../lib/http.ts';

export const SOURCES = ['PHONE', 'WHATSAPP', 'OTHER'] as const;
export const CATEGORIES = [
  'NOT_WORKING',
  'INTERMITTENT_FAULT',
  'CONTROL_OR_APP_ISSUE',
  'CONNECTIVITY',
  'AUDIO_VIDEO_QUALITY',
  'MECHANICAL',
  'OTHER',
] as const;
export const CONTACT_METHODS = ['PHONE', 'WHATSAPP', 'IN_PERSON'] as const;
export const VISIT_OUTCOMES = [
  'SCHEDULED',
  'RESOLVED_ON_VISIT',
  'FOLLOW_UP_REQUIRED',
  'AWAITING_PARTS',
  'CANNOT_REPRODUCE',
  'CUSTOMER_UNAVAILABLE',
  'CANCELLED',
] as const;

const optionalText = z.string().trim().max(4000).optional().transform((v) => (v ? v : undefined));
const boolQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

export const ListComplaintsQuery = PaginationSchema.extend({
  status: csvEnum(COMPLAINT_STATUSES).optional(),
  priority: csvEnum(PRIORITIES).optional(),
  coverage: csvEnum(COVERAGE).optional(),
  technicianId: uuid.optional(),
  customerId: uuid.optional(),
  installedSystemId: uuid.optional(),
  search: z.string().trim().max(100).optional(),
  overdue: boolQuery.optional(),
  escalated: boolQuery.optional(),
  sort: z.enum(['createdAt', 'updatedAt', 'priority']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
});

export const PrecheckQuery = z.object({ installedSystemId: uuid });

export const CreateComplaintBody = z.object({
  installedSystemId: uuid,
  source: z.enum(SOURCES),
  category: z.enum(CATEGORIES),
  priority: z.enum(PRIORITIES),
  description: z.string().trim().min(10, 'Describe the problem in at least 10 characters.').max(4000),
  relatedComplaintId: uuid.optional(),
  acknowledgeDuplicate: z.boolean().default(false),
});

export const UpdateDetailsBody = z.object({
  version,
  priority: z.enum(PRIORITIES).optional(),
  category: z.enum(CATEGORIES).optional(),
  description: z.string().trim().min(10).max(4000).optional(),
  reason: z.string().trim().max(1000).optional(),
});

export const VersionBody = z.object({ version });
export const ReasonBody = z.object({ version, reason: reasonText });

export const CoverageOverrideBody = z.object({
  version,
  classification: z.enum(COVERAGE),
  contractId: uuid.optional(),
  reason: reasonText,
});

export const AssignBody = z.object({ version, technicianId: uuid });
export const ReassignBody = z.object({ version, technicianId: uuid, reason: reasonText });

export const RespondBody = z
  .object({ version, decision: z.enum(['ACCEPT', 'REJECT']), reason: z.string().trim().max(1000).optional() })
  .refine((b) => b.decision === 'ACCEPT' || (b.reason && b.reason.length >= 3), {
    message: 'Give a reason for rejecting the assignment.',
    path: ['reason'],
  });

export const HoldBody = z.object({ version, holdReason: z.enum(HOLD_REASONS), reason: reasonText });

export const EstimateBody = z.object({
  version,
  amount: z.coerce.number().min(0, 'Amount cannot be negative.').max(10_000_000),
  description: z.string().trim().min(3).max(2000),
});

export const DecideEstimateBody = z.object({
  version,
  decision: z.enum(['APPROVED', 'REJECTED']),
  method: z.enum(CONTACT_METHODS),
  remarks: optionalText,
});

export const ConfirmationBody = z
  .object({
    version,
    outcome: z.enum(['ACCEPTED', 'REJECTED', 'NO_RESPONSE']),
    method: z.enum(CONTACT_METHODS),
    feedback: optionalText,
    closeNow: z.boolean().default(true),
  })
  .refine((b) => b.outcome !== 'REJECTED' || (b.feedback && b.feedback.length >= 3), {
    message: 'Record what the customer said is still wrong.',
    path: ['feedback'],
  });

export const CloseBody = z.object({ version, adminOverrideReason: z.string().trim().max(1000).optional() });

export const ScheduleVisitBody = z.object({
  scheduledAt: z.coerce.date(),
  technicianId: uuid.optional(),
});

export const UpdateVisitBody = z
  .object({
    scheduledAt: z.coerce.date().optional(),
    outcome: z.enum(VISIT_OUTCOMES),
    diagnosis: optionalText,
    workPerformed: optionalText,
    partsRequired: optionalText,
    followUpRequired: z.boolean().default(false),
    followUpNotes: optionalText,
  })
  .superRefine((v, ctx) => {
    const needsDiagnosis = ['RESOLVED_ON_VISIT', 'FOLLOW_UP_REQUIRED', 'CANNOT_REPRODUCE', 'AWAITING_PARTS'];
    if (needsDiagnosis.includes(v.outcome) && !v.diagnosis) {
      ctx.addIssue({ code: 'custom', path: ['diagnosis'], message: 'Diagnosis is required for this outcome.' });
    }
    if (['RESOLVED_ON_VISIT', 'FOLLOW_UP_REQUIRED'].includes(v.outcome) && !v.workPerformed) {
      ctx.addIssue({ code: 'custom', path: ['workPerformed'], message: 'Work performed is required for this outcome.' });
    }
    if (v.outcome === 'AWAITING_PARTS' && !v.partsRequired) {
      ctx.addIssue({ code: 'custom', path: ['partsRequired'], message: 'List the parts required.' });
    }
  });
