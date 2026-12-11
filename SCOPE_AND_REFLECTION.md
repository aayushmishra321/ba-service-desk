# 6. Scope and Reflection

## Version 1 (built)

| In V1 | Why |
|---|---|
| Manual registration of phone and WhatsApp complaints, with a unique reference | Fixes "complaints get lost" without depending on an integration |
| Customer, property and system hierarchy with warranty and AMC contracts | Coverage can't be decided without it |
| Automatic coverage proposal, frozen snapshot, manual override with a reason | Consistent charging decisions with an audit trail |
| Estimate and approval workflow (record only, no payments) | Stops chargeable work happening without consent |
| Backend state machine, status history, optimistic locking | Lifecycle integrity and accountability, the core of the brief |
| Assignment accept, reject and reassign; visits | Matches how field work actually happens |
| Customer confirmation before closure; reopening | Directly addresses premature closure and returning issues |
| Three roles with backend enforcement | Least privilege; technicians cannot close |
| Dashboard, timeline, SLA and overdue, repeat detection, reports and CSV | Management visibility. Kept to simple queries, no BI tool |

## Left for later versions

| Deferred | Reason |
|---|---|
| WhatsApp Business API intake and outbound notifications (SMS, WhatsApp, email) | Needs a vendor account, templates and consent handling. The manual source field keeps the data model ready |
| Customer self-service portal and digital sign-off | Needs customer authentication. Confirmation is coordinator-recorded in V1 |
| Auto-assignment by skill, area or calendar | Needs skills and territory data that the business must define first (Q9) |
| SLA pause on hold, business-hours calendars | Policy unknown (Q11). Simple wall-clock targets are transparent for V1 |
| Spare-parts inventory and purchase orders | A separate domain. V1 records parts as free text on visits |
| Billing, invoices, payments, GST | Explicitly out of scope in the brief |
| Photo and document attachments | Needs object storage. Useful for evidence of approval and work |
| Multi-technician visit table | Lead-technician accountability is enough to start |
| Offline mobile app for technicians | The responsive web UI covers V1 |
| Refresh tokens and SSO | 8-hour session tokens are acceptable for a small internal team |

## Reflection

The brief invites building a ticket tracker. The value is in three things a generic tracker does not enforce: (1) **closure needs customer confirmation**, (2) **chargeable work needs recorded approval**, and (3) **the coverage decision is frozen and explainable**. I kept those three rules in a small, dependency-free domain module. It is unit-tested and also used by the seed checker, and the most important invariants sit in the database as constraints. That way a bug in a controller cannot produce, say, a closed complaint without a closure date, or two active technicians.

The main trade-off was against complexity. One complaint covers exactly one system, priority and coverage are separate fields rather than extra statuses, the overdue rule is wall-clock, and the state machine has nine statuses. Each choice is documented as an assumption the business can change.

## Genuine AI mistake (for the submission)

Two real cases are recorded in `AI_REVIEW_LOG.md`, both found during this build:

1. A 64-character index name that PostgreSQL silently truncated, which would have caused Prisma schema drift. Caught by applying the migration to a real server.
2. A successful technician rejection that would have returned "404 Not Found". The AI-written test had also encoded the wrong expectation.

**Status: pending human review.** The assignment wants an instance *you* observed. Verify one of these yourself (reproduction steps are in the log) or replace it with something you find when you run the app.
