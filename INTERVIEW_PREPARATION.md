# Interview Preparation

Explanations written so you can defend the design in your own words. Each answer starts with the short version.

## 1. How it works end to end

A coordinator takes a call, finds or creates the customer, picks the property and the affected system, and registers the complaint. The backend then:

1. Checks for unfinished complaints on that system (duplicate warning).
2. Evaluates coverage from that system's contracts.
3. Saves the complaint with a frozen coverage snapshot.
4. Writes the first status-history row, all in one transaction.

If the work is paid, the coordinator records an estimate, and work is blocked until the customer approves. The coordinator then assigns an available technician. The technician accepts, starts work, records visits, and marks the complaint *Resolved*. The coordinator calls the customer. If the customer accepts, the complaint closes. If they say it still fails, it reopens. If they can't be reached, it stays visible as awaiting confirmation. The dashboard and reports read the same tables.

## 2. Why this architecture?

**Short:** a small team, one product, so a modular monolith is the simplest thing that is still well structured.

- Routes do validation and permissions, services do orchestration and transactions, and the `domain/` folder holds the business rules as pure functions.
- The pure domain layer can be unit-tested without a database, and the same rules ran against the seed data.
- Microservices, queues or Redis would add deployment and consistency problems without any need for them. The brief also explicitly says not to add them.

## 3. Why PostgreSQL?

**Short:** the data is relational and integrity matters more than flexibility.

- Customers own properties, properties own systems, and a complaint references a system. Foreign keys model that directly.
- **CHECK constraints** enforce rules like "closed only with a closed date" and "cancelled only with a reason".
- **UNIQUE with NULLs** allows only one active assignment and one pending estimate per complaint.
- **Transactions** and **row-level locking** give safe concurrent updates.
- Enums, `numeric` for money, `timestamptz`, and date and time-zone functions for the dashboard are all built in.

## 4. Why are status and coverage separate fields?

**Short:** they answer different questions and change for different reasons.

- Status means *where is the work?* Coverage means *who pays?* Approval means *has the customer agreed?* Priority means *how fast?*
- Combining them would need statuses like "In progress – paid – approved", which multiplies combinations and makes reports hard.
- Separate fields let you filter on any combination, and let the state machine stay at nine clear statuses.

## 5. Authentication and authorisation

- **Login:** the email and password are checked against a **scrypt** hash, from Node's built-in crypto, with a random salt and timing-safe comparison. A dummy hash is used for unknown emails, so response time doesn't reveal which emails exist. Logins are rate-limited to 10 failures per 15 minutes.
- **Token:** a JWT (HS256, 8 hours) carries the user id and role.
- **Every request:** the `authenticate` middleware verifies the token and *reloads the user*, so a deactivated user is locked out immediately.
- **Role check:** `requirePermission('complaints:manage')` checks a permission matrix.
- **Resource check:** technicians only see complaints currently assigned to them. Anything else returns 404, so they can't even discover that it exists.
- The frontend hides buttons, but **the backend is the security boundary**.

## 6. Duplicate complaints

- At registration, the API looks for unfinished complaints on the same installed system. If it finds any, it returns `409 DUPLICATE_WARNING` with the matches.
- The coordinator either opens the existing complaint or ticks "this is a different problem" and resubmits.
- It is a *warning* rather than a hard block, because a genuinely new fault on the same system is possible.
- Limitation: two coordinators registering at the same second could both get through. That is rare, and both complaints stay visible.

## 7. How status transitions are validated

- `TRANSITIONS` is a table: for each status it lists the allowed next statuses, which roles may make each move, and whether a reason is required.
- `assertTransition(from, to, role, reason)` throws `INVALID_TRANSITION` (422), `FORBIDDEN` (403) or `REASON_REQUIRED` (400).
- On top of that, **guards** check business preconditions. For example: coverage must be verified and paid work approved before assigning; the technician must accept before starting; a completed visit is needed before resolving; an accepted confirmation is needed before closing; reopening a closed complaint is limited to 30 days.
- There is no "set status" endpoint. Each action (assign, resolve, close…) runs its own checks.

## 8. How database transactions are used

Each action runs in one `prisma.$transaction`:

1. Load the complaint and compare its `version`.
2. Run the guards.
3. Change any related rows (assignment, estimate, confirmation…).
4. `UPDATE complaints … WHERE id = $1 AND version = $2`, incrementing the version. Zero rows updated means someone else changed it, so return **409**.
5. Insert the status-history row.

If any step fails, everything rolls back, so you can never get a status change without its history row. Both behaviours were verified on PostgreSQL. A failing history insert rolled back the status change. In the concurrency test, two sessions updated with the same version: the second waited for the first's row lock, then updated **0 rows**.

## 9. How customer confirmation prevents premature closure

- Technicians can only move a complaint to `RESOLVED`. Their role is not allowed to move it to `CLOSED`, and the unit tests check this for every status.
- `close` requires the latest `resolution_confirmations` row to be `ACCEPTED`.
- A `REJECTED` confirmation reopens the complaint in the same transaction. `NO_RESPONSE` keeps it in the awaiting-confirmation list.
- There is no automatic closure, because Beyond Alliance has no documented policy for it.
- The one exception is an *admin* override with a written reason, which is logged. It is flagged as a proposal needing business sign-off.

## 10. Recurring complaints

- The registration screen lists complaints on the same system from the last 90 days.
- Within 30 days of closure, the coordinator can **reopen** the original. Later, they **link** the new complaint as a repeat (`related_complaint_id`).
- The recurring report lists systems with two or more complaints in the period, with their reopen counts.
- Nothing is ever merged automatically, because similar text doesn't mean the same fault.

## 11. How it could scale

- **Data volume:** add indexes for new filters, paginate everything (already done), move dashboard aggregates to a nightly rollup or materialised view, and archive closed complaints.
- **Traffic:** the API is stateless (JWT), so you can run several instances behind a load balancer and use a connection pooler such as PgBouncer.
- **Features:** WhatsApp intake via a webhook into the same "register" service; notifications via a job queue *when they are actually needed*; attachments in object storage.
- **Organisation:** the module boundaries (complaints, customers, users, reports) are where you would split services if teams ever grew.

## 12. What AI contributed and what needed human review

- **AI (Claude) produced** the analysis drafts, schema, migration, domain rules, API, frontend, seed, tests and docs.
- **Caught by verification:** a 64-character index name that PostgreSQL truncated (would have caused Prisma drift); a successful technician rejection that would have returned 404; and a loophole where a reassigned complaint could start while an estimate was pending.
- **Needs your review:** every ASSUMPTION (SLA values, warranty-over-AMC precedence, the 30-day reopen window, the admin closure override); running the build and integration tests after `npm install`; and choosing which AI mistake you present as your own observed instance.

## 13. Trade-offs and limitations to admit openly

- The token is in `sessionStorage`, which is simpler across two domains but more exposed to XSS than an httpOnly cookie.
- The SLA clock doesn't pause on hold. That is simpler and more transparent, and may be unfair to technicians waiting for parts.
- One system per complaint keeps coverage clean, but means extra complaints when several systems fail together.
- The duplicate check is a warning and is not race-proof.
- The seed is SQL rather than TypeScript, so that it could be verified against PostgreSQL in the build environment.
- Prisma is pinned to 7, not the Prisma 8 release candidate, for stability.

## Likely interview questions

1. *Walk me through what happens when a technician clicks "Mark resolved".* Check role and transition, check they are the assigned technician, check a completed visit exists since the last reopen, end the assignment as COMPLETED, set `resolved_at`, increment the version, write history. All in one transaction.
2. *What if two coordinators assign different technicians at the same time?* Both send version N. The first commits and the version becomes N+1. The second's `UPDATE … WHERE version = N` matches 0 rows, so it gets 409 and reloads. Separately, the unique `(complaint_id, active_flag)` constraint makes a second active assignment impossible anyway.
3. *Why not let technicians close complaints when the customer is standing next to them?* The brief names technician-only closure as a root cause. If on-site confirmation is wanted, add a technician-recorded confirmation with evidence. It's a small change behind the same guard.
4. *A warranty is extended after a complaint was registered as paid. What happens?* The snapshot stays as it was. The coordinator can **re-check coverage**, which uses the registration date against the current contracts, or override it with a reason. Both are logged.
5. *How do you know the dashboard numbers are right?* They are database aggregates, not stored counters. The seed verification ran the raw SQL, and an integration test compares dashboard counts with direct counts.
6. *What is the hardest bug this design prevents?* "Resolved" being treated as "closed". Repeat issues and customer dissatisfaction become invisible.
7. *What would you build next?* WhatsApp intake, then customer digital confirmation, because both remove manual steps from the most error-prone part of the process.
