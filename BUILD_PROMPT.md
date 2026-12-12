# 5. Exact AI Build Prompt

**Provenance (read first).** The AI assistant (Claude) wrote this prompt on 2026-12-12, in the same session as the Phase 1 analysis. It was written before any API or frontend code and then used as the implementation specification for `backend/src/modules`, `backend/prisma/seed.ts` and `frontend/`. The domain layer (`backend/src/domain`), the Prisma schema and the migration were written slightly earlier in that session, during the database design step; this prompt describes them as they already existed. The text below is the prompt as used. If it changes later, the change is noted in `AI_REVIEW_LOG.md` rather than rewritten here.

---

```text
Build "BA Service Desk", an internal complaint-management web app for Beyond Alliance
(smart-home / AV installer). Goal: no complaint is lost, coverage (warranty / AMC / paid)
is decided consistently, and no complaint is closed without customer confirmation.

STACK (latest stable): Node.js 24+ LTS, TypeScript, Express 5, Prisma ORM 7 with
@prisma/adapter-pg, PostgreSQL 18, Zod 4, jose (JWT HS256), node:crypto scrypt for
password hashing, pino logging, helmet, cors, express-rate-limit. Frontend: React 19,
Vite 8, Tailwind CSS 4, shadcn/ui-style components (Radix), React Router 8. Tests: node:test
(+ supertest for API). Docker Compose for local Postgres. Modular monolith, no
microservices/queues/Redis.

ROLES: ADMIN (everything + users + SLA targets), COORDINATOR (customers, complaints,
coverage, estimates, assignment, visits, confirmation, close/reopen/cancel, escalate),
TECHNICIAN (only complaints currently assigned to them: accept/reject, start, hold,
resume, record visits, resolve). Enforce on the backend: role check per route
(permission matrix in src/domain/permissions.ts) + resource check (technician sees
only complaints where current_technician_id = self; others get 404).

DATA: use backend/prisma/schema.prisma + migration exactly as provided (users,
customers, properties, installed_systems, service_contracts, complaints,
complaint_assignments, service_visits, complaint_status_history, service_approvals,
resolution_confirmations, sla_targets, activity_log). A complaint references one
installed system; customer/property are derived through it.

STATE MACHINE: implement with src/domain/complaintStatus.ts (TRANSITIONS table +
guards). Statuses OPEN, AWAITING_APPROVAL, ASSIGNED, IN_PROGRESS, ON_HOLD, RESOLVED
(awaiting customer confirmation), CLOSED, REOPENED, CANCELLED. Priority, coverage,
approval status, hold reason and escalation are separate fields. Expose
action endpoints, not a free "set status" endpoint:
  assign, reassign(reason), respond(accept|reject+reason), start, hold(holdReason+reason),
  resume, resolve, estimates (raise / decide), confirmations (ACCEPTED|REJECTED|NO_RESPONSE),
  close(adminOverrideReason?), reopen(reason), cancel(reason), escalate(reason),
  coverage override(reason), update details (priority change needs reason).
Every status change: assertTransition() -> guards -> UPDATE ... WHERE id AND version
(optimistic lock; 0 rows => 409 CONFLICT) -> insert complaint_status_history, all in
one prisma.$transaction. Clients send `version` with every mutation.

BUSINESS RULES:
- Register: evaluate coverage with evaluateCoverage(contracts, business date in
  Asia/Kolkata) and freeze the snapshot on the complaint. If another unfinished
  complaint exists on the same system, return 409 DUPLICATE_WARNING with matches
  unless acknowledgeDuplicate=true. Provide GET /complaints/precheck?installedSystemId
  returning duplicates, recent complaints on the system (90 days, with canReopen
  for closed ones within 30 days) and the coverage preview. Never auto-merge.
- MANUAL_VERIFICATION blocks assignment until coverage override with reason.
- PAID_SERVICE needs an APPROVED estimate before assignment. Raising an estimate:
  OPEN/REOPENED -> AWAITING_APPROVAL; IN_PROGRESS -> ON_HOLD(AWAITING_APPROVAL);
  revising supersedes the pending one. Approve -> AWAITING_APPROVAL becomes OPEN.
  Reject -> stays; coordinator revises or cancels. Resume blocked while PENDING.
- Technician must ACCEPT before start; first acceptance sets first_responded_at.
  Reject returns complaint to OPEN (or REOPENED if reopen_count>0).
- Reassign needs reason; ends active assignment (REMOVED) and creates a new PENDING one.
  Only AVAILABLE, active technicians can be assigned.
- Resolve needs >=1 completed visit with diagnosis and work performed.
- Confirmation: ACCEPTED -> close in same transaction (closeNow default true);
  REJECTED -> REOPENED (reopen_count+1, clear technician); NO_RESPONSE -> stays RESOLVED.
  Never auto-close. Close requires latest confirmation ACCEPTED; ADMIN may override
  with a reason (logged in activity_log).
- Reopen CLOSED only within 30 days; otherwise create a new complaint with
  related_complaint_id.
- SLA: computeSla() with targets from sla_targets (demo values = assumptions).
  Overdue filter must be a database query, not in-memory.
- Log escalation, coverage override, priority change, admin close override and
  user/customer/contract changes in activity_log (no personal data in details).

API (REST, JSON, prefix /api): consistent envelope { data, meta? } / { error: { code,
message, details? } }. Pagination page/pageSize (max 100) with meta.total. Endpoints:
auth (login rate-limited 10/15min, me), users (admin CRUD, reset password),
technicians (list with workload, availability), sla-targets, customers (+ properties,
systems, contracts nested create/update; search), systems list, contracts list
(expiring/expired filters), complaints (list with filters status/priority/coverage/
technician/search/overdue/escalated/sort, precheck, create, get with timeline +
allowedActions, all actions above, visits create/update), dashboard (date range),
reports (summary, technicians, coverage, overdue, recurring; ?format=csv).
Map errors: Zod 400, auth 401, permission 403, not found 404, conflict/duplicate 409,
business rule 422, rate limit 429, DB unavailable 503. Never log passwords, tokens or
customer contact details. Validate env with Zod at startup. CORS allow-list.

FRONTEND pages: Login, Dashboard, All Complaints, Create Complaint (customer search ->
property -> system -> precheck panel with duplicates/repeats/coverage), Complaint
Details (summary, coverage, actions available to this role only, assignment,
visits, estimates, confirmations, unified timeline), Customers, Customer Details,
Properties & Installed Systems, Warranty & AMC, Technicians (availability, workload,
admin user management), My Assigned Complaints, Reports (CSV export). Sidebar layout,
neutral palette, status/priority badges, loading/empty/error states, confirmation
dialogs for close/cancel/reopen/reassign. Every visible button must work.

SEED: fictional data: 1 admin, 2 coordinators, 4 technicians, 6+ customers with
multiple properties/systems, active/expired/overlapping/missing contracts, complaints
in every status incl. paid-awaiting-approval, rejected estimate, multiple visits,
on hold for parts, reopened, overdue/escalated. Demo password documented in README.

TESTS: domain unit tests; schema verification against real Postgres; API integration
tests (skip if TEST_DATABASE_URL unset) covering: registration->closure, warranty,
AMC, paid approval, customer rejects charges, technician rejects, reassignment,
multiple visits, parts hold, customer rejects resolution, reopen, escalation,
duplicate warning, invalid transition, unauthorised access, concurrent update (409),
dashboard counts, validation errors. Report passed / failed / not executed honestly.

DELIVERABLES: backend/, frontend/, docker-compose.yml, .env.example files,
render.yaml, frontend/vercel.json, README and docs listed in the brief.
```
