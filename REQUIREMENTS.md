# Requirements

**Source.** The assignment brief as pasted (text). The original assignment PDF it refers to was **not provided** to the AI. ⚠ Check the PDF for any requirement missing from the brief before you submit.

Labels: **[REQ]** stated in the brief · **[PROP]** proposed feature · **[ASSUMPTION]** see `ASSUMPTIONS.md`.

## Business problem [REQ]

Complaints arrive by phone or WhatsApp and are forwarded by hand. They get lost, there is no central tracking, "resolved" issues return, management has little visibility, coverage varies (warranty, AMC, paid), and technicians close complaints without customer confirmation.

## Functional requirements

| ID | Requirement | Type | Status |
|---|---|---|---|
| F1 | Register complaints with an automatic unique reference | REQ | Implemented, generator verified on PostgreSQL |
| F2 | Customer, property and installed system; several properties per customer and systems per property | REQ | Implemented |
| F3 | Evaluate warranty, AMC or paid coverage, with manual verification when data is missing | REQ | Implemented, unit-tested |
| F4 | Preserve the coverage decision even if contracts change later | REQ | Snapshot columns, DB check |
| F5 | Estimate and approval for paid work; block work without approval; approval history | REQ | Implemented, unit-tested |
| F6 | Assign, accept, reject and reassign technicians (reason required), with history and workload | REQ | Implemented |
| F7 | Backend-validated state machine; every change recorded (from, to, who, when, reason) | REQ | Implemented, unit- and DB-tested |
| F8 | Several service visits with diagnosis, work done, parts and follow-up | REQ | Implemented |
| F9 | Close only after customer confirmation; reopen when rejected; no-response stays visible; no auto-close | REQ | Implemented, unit-tested |
| F10 | Roles: admin, coordinator, technician; enforced on the backend; technicians cannot close | REQ | Implemented, unit-tested |
| F11 | Dashboard with real metrics and date filters | REQ (Phase 3) | Implemented; raw SQL tested |
| F12 | Unified complaint timeline | REQ (Phase 3) | Implemented |
| F13 | Configurable SLA targets, overdue highlighting, escalation | REQ (Phase 3) | Implemented; demo values are ASSUMPTIONS |
| F14 | Repeat detection by system and history; link or reopen; never auto-merge | REQ (Phase 3) | Implemented (precheck and recurring report) |
| F15 | Five reports with CSV export | REQ (Phase 3) | Implemented |
| F16 | Duplicate warning with acknowledgement | PROP (edge case) | Implemented |
| F17 | Admin override of closure with a logged reason | PROP | Implemented; **needs business sign-off** |
| F18 | Activity log for actions that are not status changes | PROP | Implemented |

## Non-functional requirements

| ID | Requirement | Type |
|---|---|---|
| N1 | Stack: React, TypeScript, Vite, Tailwind, shadcn/ui, React Router / Node, Express, PostgreSQL, Prisma, JWT. Latest stable versions requested by the user | REQ |
| N2 | Modular monolith; no microservices, Redis or queues | REQ |
| N3 | Security: hashed passwords, JWT, RBAC plus resource checks, rate-limited login, CORS allow-list, validated env, no secrets or personal data in logs | REQ |
| N4 | Integrity: DB constraints, transactions, optimistic locking | REQ |
| N5 | Usability: sidebar layout, accessible forms, loading, empty and error states, confirmation dialogs, responsive layout | REQ |
| N6 | Honest reporting: no fabricated tests, deployments or AI mistakes | REQ |

## Version choices (user asked for the latest of each part of the stack)

Searched on 2026-12-12: Node 24/26 LTS, Express 5, **Prisma ORM 7** (Prisma 8 is still a release candidate with a different API, so the latest *stable* major was used), PostgreSQL 18, Zod 4, React 19.2, Vite 8 with @vitejs/plugin-react 6, Tailwind CSS 4, React Router 8, ESLint 10, unified `radix-ui` for shadcn/ui. **TypeScript is pinned to 6.x** even though 7.0 exists. ESLint and other tooling may not yet support TypeScript 7's changed compiler API; move to 7 once typescript-eslint supports it. Exact patch versions could not be resolved from this offline workspace, so `package.json` uses caret ranges. Run `npm install` and commit the lockfile.
