# 2. Process Flow

## Roles and responsibilities

| Role | Responsibilities | Cannot |
|---|---|---|
| **Customer** (no system login) | Reports the issue by phone or WhatsApp. Approves or rejects chargeable work. Is available for the visit. Confirms or rejects the resolution. | — |
| **Service coordinator** | Registers customers and complaints. Verifies customer, property and system. Checks coverage. Sets priority. Records estimates and approvals. Assigns and reassigns technicians and schedules visits. Obtains and records customer confirmation. Closes, reopens and cancels complaints. Escalates overdue ones. | Manage users. |
| **Technician** | Accepts or rejects assignments. Starts work. Records visits, diagnosis, work done and parts needed. Puts work on hold with a reason. Marks the complaint resolved. | Close, cancel, reopen or assign. Change coverage or approvals. See complaints not assigned to them. |
| **Administrator / service manager** | Everything a coordinator can do, plus user management, SLA targets, escalation review and all reports. | — |

## Lifecycle (happy path)

1. The customer reports by phone or WhatsApp. The coordinator registers the complaint, and the system generates a reference such as `BA-2026-000042`.
2. The coordinator searches for the customer, creating one if new, then picks the property and the affected installed system.
3. The system warns about **possible duplicates**: other unfinished complaints on the same system. It also lists **earlier complaints** on that system in the last 90 days. The coordinator decides whether to continue, link the new complaint or reopen an earlier one.
4. The system **evaluates coverage**: Under Warranty, Under AMC, Paid Service or Requires Manual Verification. The result and the contract terms are frozen on the complaint.
5. The coordinator sets the **priority**, which drives the SLA targets.
6. If the work is chargeable, the coordinator records an estimate and the status becomes **Awaiting Approval**. Once the customer approves, the complaint returns to **Open** and can be assigned. A rejection leads to a revised estimate or a cancellation.
7. The coordinator assigns an available technician, and the status becomes **Assigned**. The technician accepts or rejects; a rejection needs a reason and returns the complaint to the queue.
8. The technician starts work (**In Progress**) and records one or more **visits** with diagnosis, work performed and parts required.
9. If parts are missing, the customer is unavailable or extra chargeable work needs approval, the status becomes **On Hold** with a hold reason.
10. The technician marks the complaint **Resolved**. This needs at least one completed visit with diagnosis and work recorded. Resolved means "awaiting customer confirmation", not finished.
11. The coordinator contacts the customer and records the method, the outcome and any feedback.
    - Accepted: the coordinator can now **Close**.
    - Rejected: the complaint is **Reopened** and goes back for assignment.
    - No response: the attempt is logged and the complaint stays **Resolved** and visible.
12. If the same issue returns within 30 days of closure, the coordinator reopens the original complaint. After 30 days a new complaint is created and linked to the original.

## Status model

Status is one field. **Priority, coverage classification, approval status, hold reason and escalation are separate fields**, so a complaint can be "In Progress + Paid Service + Approved + Escalated" without inventing combined statuses.

| Status | Meaning | Who sets it | Allowed next statuses | Explicitly prevented |
|---|---|---|---|---|
| `OPEN` | Registered and ready, or waiting, for assignment. | System on creation; system after approval; technician rejection | ASSIGNED, AWAITING_APPROVAL, CANCELLED | RESOLVED, CLOSED (no work done) |
| `AWAITING_APPROVAL` | A chargeable estimate is pending a customer decision. | Coordinator or admin (raise estimate) | OPEN (on approval), CANCELLED | ASSIGNED (no chargeable work without approval) |
| `ASSIGNED` | A lead technician is assigned and may not have accepted yet. | Coordinator or admin (assign or reassign) | IN_PROGRESS (assigned technician after accepting), OPEN or REOPENED (technician rejects), ON_HOLD, CANCELLED, ASSIGNED (reassign) | RESOLVED, CLOSED |
| `IN_PROGRESS` | The accepted technician is working on it. | Assigned technician | ON_HOLD, RESOLVED, ASSIGNED (reassign), CANCELLED (coordinator or admin) | CLOSED (cannot skip confirmation) |
| `ON_HOLD` | Paused, with a `hold_reason` (parts, customer unavailable, approval pending, other). | Technician, coordinator or admin | IN_PROGRESS (blocked while approval is pending), ASSIGNED (reassign), CANCELLED | RESOLVED directly, CLOSED |
| `RESOLVED` | The technician reports it fixed. **Awaiting customer confirmation.** | Assigned technician (needs a completed visit) | CLOSED (needs an accepted confirmation), REOPENED (customer rejects) | IN_PROGRESS, CANCELLED |
| `CLOSED` | The customer confirmed. Terminal, except for reopening. | Coordinator or admin | REOPENED (within 30 days) | Any other |
| `REOPENED` | The issue persists or came back. Same handling as OPEN, but counted separately. | Coordinator or admin | ASSIGNED, AWAITING_APPROVAL, CANCELLED | RESOLVED, CLOSED |
| `CANCELLED` | Withdrawn, a duplicate, or chargeable work declined. Terminal. Needs a reason. | Coordinator or admin | none | All |

Rules that apply on top of the table, all enforced on the backend:

- Every status change writes `complaint_status_history` (from, to, who, when, reason) in the **same transaction** as the change.
- A reason is mandatory for cancel, reopen, hold, reject assignment, reassign, override coverage and admin override close.
- Assigning is blocked while coverage is `MANUAL_VERIFICATION` (the coordinator must confirm or override first) or while approval is `PENDING` or `REJECTED`.
- Every update carries the complaint `version`. A stale version returns **409 Conflict** and the change is not applied.

## State machine

```mermaid
stateDiagram-v2
    [*] --> OPEN: Coordinator registers
    OPEN --> AWAITING_APPROVAL: Estimate raised (chargeable)
    AWAITING_APPROVAL --> OPEN: Customer approves
    AWAITING_APPROVAL --> CANCELLED: Customer declines
    OPEN --> ASSIGNED: Assign technician
    REOPENED --> ASSIGNED: Assign technician
    REOPENED --> AWAITING_APPROVAL: New estimate
    ASSIGNED --> OPEN: Technician rejects (reason)
    ASSIGNED --> IN_PROGRESS: Accepted technician starts
    ASSIGNED --> ON_HOLD: Customer unavailable, etc.
    IN_PROGRESS --> ON_HOLD: Parts / approval / customer (reason)
    ON_HOLD --> IN_PROGRESS: Resume (approval must be cleared)
    IN_PROGRESS --> ASSIGNED: Reassign (reason)
    ON_HOLD --> ASSIGNED: Reassign (reason)
    IN_PROGRESS --> RESOLVED: Technician resolves (visit recorded)
    RESOLVED --> CLOSED: Customer accepted
    RESOLVED --> REOPENED: Customer rejects
    CLOSED --> REOPENED: Issue returns within 30 days
    OPEN --> CANCELLED
    ASSIGNED --> CANCELLED
    IN_PROGRESS --> CANCELLED
    ON_HOLD --> CANCELLED
    REOPENED --> CANCELLED
    CLOSED --> [*]
    CANCELLED --> [*]
```

## End-to-end process flow (normal and exception paths)

```mermaid
flowchart TD
    A[Customer reports by phone / WhatsApp] --> B[Coordinator searches customer]
    B -->|Not found| B2[Create customer, property, system]
    B -->|Found| C[Select property and affected system]
    B2 --> C
    C --> D{Unfinished complaint on same system?}
    D -->|Yes| D1[Show duplicate warning: open existing complaint or continue with acknowledgement]
    D -->|No| E
    D1 -->|Continue| E[Register complaint and generate reference]
    E --> E1{Recent closed complaint on this system?}
    E1 -->|Within 30 days| E2[Offer reopen or link as repeat]
    E1 -->|No| F
    E2 --> F[Evaluate coverage and freeze snapshot]
    F --> G{Classification}
    G -->|Warranty / AMC| H[Set priority]
    G -->|Manual verification| G1[Coordinator verifies contract and overrides with reason]
    G1 --> H
    G -->|Paid service| P[Record estimate: Awaiting Approval]
    P --> P1{Customer decision}
    P1 -->|Approves| H
    P1 -->|Rejects| P2{Revise estimate?}
    P2 -->|Yes| P
    P2 -->|No| X[Cancelled with reason]
    H --> I{Technician available?}
    I -->|No| I1[Stays Open, flagged as overdue risk and escalated]
    I1 --> I
    I -->|Yes| J[Assign: status Assigned]
    J --> K{Technician response}
    K -->|Rejects with reason| I
    K -->|Accepts| L[Start work: In Progress, record visit]
    L --> M{Outcome}
    M -->|Parts unavailable / customer away / extra charge| N[On Hold with reason]
    N -->|Cleared| L
    N -->|Technician absent| R[Reassign with reason] --> K
    M -->|Cannot resolve or reproduce| R2[Follow-up visit or reassign / escalate] --> L
    M -->|Fixed| O[Technician marks Resolved]
    O --> Q[Coordinator contacts customer]
    Q -->|No response| Q1[Log attempt, stays Resolved and visible] --> Q
    Q -->|Rejects| S[Reopened] --> I
    Q -->|Accepts| T[Closed]
    T -->|Issue returns within 30 days| S
    T -->|Returns later| U[New complaint linked as repeat]
```

## Escalation and overdue handling

- An SLA target per priority is held in table `sla_targets` (demo values, labelled ASSUMPTION).
- **Response overdue**: no accepted assignment within the response target.
- **Resolution overdue**: not yet Resolved, Closed or Cancelled within the resolution target.
- Overdue complaints are highlighted in lists and on the dashboard. A coordinator or admin can **escalate** one (with a reason). Escalation is a flag plus a timestamp; it does not change the status. It puts the complaint on the admin's escalation list and is recorded in the activity log.
