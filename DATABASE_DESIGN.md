# 4. Database Design (PostgreSQL)

Source of truth: `backend/prisma/schema.prisma` plus the migration `backend/prisma/migrations/20261212000000_init/migration.sql`. The migration adds what Prisma cannot model: CHECK constraints and the complaint-reference generator. `backend/prisma/tests/verify-schema.sh` checks the migration against a real PostgreSQL server. The 31 checks it runs are listed in `TEST_REPORT.md`.

## Entity relationship diagram

```mermaid
erDiagram
    users ||--o{ customers : "created_by"
    customers ||--|{ properties : owns
    properties ||--|{ installed_systems : contains
    installed_systems ||--o{ service_contracts : "warranty / AMC"
    installed_systems ||--o{ complaints : "affected system"
    service_contracts |o--o{ complaints : "coverage applied (snapshot)"
    complaints |o--o{ complaints : "related / repeat of"
    complaints ||--o{ complaint_assignments : "assignment history"
    users ||--o{ complaint_assignments : technician
    complaints ||--o{ service_visits : visits
    users ||--o{ service_visits : technician
    complaints ||--|{ complaint_status_history : "status audit"
    users ||--o{ complaint_status_history : changed_by
    complaints ||--o{ service_approvals : estimates
    complaints ||--o{ resolution_confirmations : "customer confirmation"
    complaints ||--o{ activity_log : "other actions"
    users ||--o{ activity_log : actor

    customers {
        uuid id PK
        varchar phone UK
        varchar name
    }
    properties {
        uuid id PK
        uuid customer_id FK
        varchar label
        varchar address_line
    }
    installed_systems {
        uuid id PK
        uuid property_id FK
        enum system_type
        varchar serial_number
    }
    service_contracts {
        uuid id PK
        uuid installed_system_id FK
        enum contract_type
        date start_date
        date end_date
        bool covers_labour_parts_visit
    }
    complaints {
        uuid id PK
        varchar reference UK
        uuid installed_system_id FK
        enum status
        enum priority
        enum coverage_classification
        enum approval_status
        enum hold_reason
        int version
        uuid current_technician_id FK
    }
    complaint_assignments {
        uuid id PK
        uuid complaint_id FK
        uuid technician_id FK
        enum status
        bool active_flag
    }
    service_visits {
        uuid id PK
        uuid complaint_id FK
        timestamptz scheduled_at
        enum outcome
        text diagnosis
        text work_performed
        text parts_required
    }
    complaint_status_history {
        bigint id PK
        uuid complaint_id FK
        enum from_status
        enum to_status
        uuid changed_by FK
        text reason
    }
    service_approvals {
        uuid id PK
        uuid complaint_id FK
        decimal estimated_amount
        enum status
        bool pending_flag
    }
    resolution_confirmations {
        uuid id PK
        uuid complaint_id FK
        enum outcome
        enum method
    }
    users {
        uuid id PK
        varchar email UK
        enum role
        enum availability
        varchar phone
        varchar avatar_url
        timestamptz password_changed_at
    }
    sla_targets {
        enum priority PK
        int response_minutes
        int resolution_minutes
    }
    activity_log {
        bigint id PK
        uuid actor_id FK
        uuid complaint_id FK
        varchar action
        jsonb details
    }
```

## Tables

All primary keys are UUIDs (`gen_random_uuid()`), except the two append-only logs, which use `BIGSERIAL`. Timestamps are `TIMESTAMPTZ(3)`, and contract dates are `DATE`. Foreign keys use `ON DELETE RESTRICT`: complaints and their history are never deleted, only cancelled.

| Table | Purpose | Key columns and types | Constraints and indexes |
|---|---|---|---|
| `users` | Internal staff: admin, coordinator, technician | `email varchar UK`, `password_hash text` (scrypt), `role user_role`, `availability technician_availability NULL`, `is_active bool` | Email unique and lowercase (CHECK). Availability is required for technicians and must be null for everyone else (CHECK). Index on `(role, is_active)`. **My Profile (migration `20261212170000_user_profile`, additive, all nullable):** `phone varchar(20)` (format CHECK), `bio varchar(280)`, `avatar_url varchar(500)` and `avatar_storage_key varchar(300)` (set together or not at all, CHECK), `password_changed_at timestamptz` (tokens issued earlier are rejected). Department, employee ID and skills are **not** stored, so the profile page does not show them |
| `customers` | People who own systems | `name`, `phone varchar(20) UK`, `alt_phone`, `email`, `created_by FK users` | Phone unique and format-checked, which supports duplicate-customer detection. Index on `name` |
| `properties` | One customer to many properties | `customer_id FK`, `label`, `address_line`, `city`, `postcode` | Index on `customer_id` |
| `installed_systems` | One property to many systems | `property_id FK`, `system_type enum`, `name`, `brand`, `model`, `serial_number`, `installed_on date` | Index on `property_id` |
| `service_contracts` | Warranty or AMC for one system | `installed_system_id FK`, `contract_type`, `start_date`, `end_date`, `covers_labour/parts/visit bool`, `terms` | `end_date >= start_date` (CHECK). Index on `(installed_system_id, contract_type, end_date)` for coverage lookup, and on `end_date` for the expiring-contracts list |
| `complaints` | The service case | `reference varchar UK` (default `next_complaint_reference()`, e.g. BA-2026-000042), `installed_system_id FK`, `related_complaint_id FK self`, `source`, `category`, `description`, `priority`, `status`, `hold_reason`, `approval_status`, **coverage snapshot columns**, `current_technician_id FK`, escalation fields, `reopen_count`, `first_responded_at`, `resolved_at`, `closed_at`, `cancelled_at`, `cancellation_reason`, `version int` | CHECK constraints: hold reason present exactly when ON_HOLD; `closed_at` set exactly when CLOSED; cancel time and reason set exactly when CANCELLED; a covered classification needs a contract snapshot; ASSIGNED and IN_PROGRESS need a technician; no self-relation. Indexes on `(status, priority)`, `(installed_system_id, created_at)` for duplicate and repeat lookup, `(current_technician_id, status)` for workload, `coverage_classification`, and `created_at` |
| `complaint_assignments` | Assignment history, many per complaint | `technician_id FK`, `assigned_by FK`, `status` (PENDING, ACCEPTED, REJECTED, REMOVED, COMPLETED), `active_flag bool NULL`, `responded_at`, `response_reason`, `ended_at`, `end_reason` | **UNIQUE `(complaint_id, active_flag)`**. The flag is TRUE while the assignment is current and NULL afterwards, which means only one active assignment can exist. CHECKs tie the flag to the status and require a reason on rejection |
| `service_visits` | Many visits per complaint | `technician_id FK`, `scheduled_at`, `outcome`, `diagnosis`, `work_performed`, `parts_required`, `follow_up_required`, `follow_up_notes`, `completed_at` | Indexes on `complaint_id` and `(technician_id, scheduled_at)` |
| `complaint_status_history` | Append-only status audit | `from_status NULL`, `to_status`, `changed_by FK`, `reason`, `created_at` | Index on `(complaint_id, created_at)`. Written in the same transaction as the status change |
| `service_approvals` | Estimate and approval history | `estimated_amount numeric(10,2)`, `currency char(3)`, `description`, `status` (PENDING, APPROVED, REJECTED, SUPERSEDED), `pending_flag`, `requested_by`, `decided_at`, `decision_recorded_by`, `decision_method`, `customer_remarks` | Amount ≥ 0. **UNIQUE `(complaint_id, pending_flag)`** allows only one pending estimate. A decision needs time, recorder and method (CHECK) |
| `resolution_confirmations` | Customer confirmation attempts | `outcome` (ACCEPTED, REJECTED, NO_RESPONSE), `method` (phone, WhatsApp, in person), `customer_feedback`, `recorded_by` | Index on `(complaint_id, created_at)`. The latest row decides whether closure is allowed |
| `sla_targets` *(added)* | Configurable response and resolution targets per priority | `priority PK`, `response_minutes`, `resolution_minutes` | Resolution must be at least the response time (CHECK). Demo values are ASSUMPTIONS |
| `password_reset_tokens` *(added, migration `20261213010000_password_reset_tokens`)* | Forgot-password links | `user_id FK users ON DELETE CASCADE`, `token_hash char(64) UK` (SHA-256 hex only, CHECK), `expires_at`, `used_at NULL`, `created_at` | Raw tokens are never stored. CHECK `expires_at > created_at`. Index on `(user_id, created_at)` |
| `activity_log` *(added)* | Accountability for actions that are not status changes: escalation, coverage override, priority change, edits to users, customers and contracts | `actor_id`, `complaint_id NULL`, `entity_type`, `entity_id`, `action`, `details jsonb` (never personal data or secrets) | Indexes on `(complaint_id, created_at)` and `(entity_type, entity_id)` |

## Design decisions

1. **Status, priority, coverage, approval and hold reason are separate columns.** Each one changes for its own reason and has its own owner, so combining them would multiply the status values. A paid complaint can be `IN_PROGRESS` with approval `APPROVED`. An AMC complaint can be `ON_HOLD` with hold reason `AWAITING_PARTS`.
2. **The complaint points only at `installed_system_id`.** The property and customer are found through the system, so a complaint can never name a customer who doesn't own the system. That is normal form 3NF, and the extra joins are cheap at this scale.
3. **The coverage decision is a snapshot.** The classification, the contract id, its type and dates, and its labour, parts and visit flags are copied onto the complaint when it is evaluated or overridden. Editing or expiring the contract later does not change how an earlier complaint was charged. The FK to the contract is kept only for traceability (`ON DELETE SET NULL`).
4. **History is append-only.** Assignments, visits, estimates, confirmations and status changes are separate rows, never overwritten, so each step records who did it and when. That covers the brief's "accountability for every important action".
5. **The database enforces the rules that must never break, even if the app has a bug**: one active assignment, one pending estimate, a closed date only when Closed, a cancellation reason, a technician on assigned work, and an availability value only for technicians. Rules that need context, such as "closure needs customer confirmation" or "assignment needs approval", live in the domain layer and run inside the same transaction.
6. **Optimistic concurrency** uses `complaints.version`. Every complaint mutation runs `UPDATE … WHERE id = $1 AND version = $2` and increments the version. With 0 rows updated the API returns 409, so two coordinators cannot silently overwrite each other. This was verified with two real concurrent sessions.
7. **Transactions**: every operation that touches several rows runs in one `prisma.$transaction`. That covers register (complaint and first history row), assign, reassign, reject, resolve, confirmation-reopen, estimate decision and cancel. The schema test shows that a failing insert rolls back the status change.
8. **Unique-with-NULL instead of partial indexes.** PostgreSQL treats NULLs as distinct in a UNIQUE constraint, so `(complaint_id, active_flag)` gives "one active row per complaint" in a form Prisma's schema language can express. Prisma would otherwise try to drop a partial index it doesn't know about.
9. **Not added deliberately**: a separate devices table (systems are the coverage unit), a separate addresses table, a billing or invoice table, and soft-delete columns (records are cancelled or deactivated instead).
