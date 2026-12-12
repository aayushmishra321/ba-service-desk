# 3. Edge Cases and Failure Handling

Priority: **P1** means it happens often or causes lost or wrong service. **P2** is regular but contained. **P3** is rare or technical. "Status in prototype" says whether the prototype implements the handling. The test report says whether that was verified.

## Business edge cases

| Pri | Edge case | Detection | Handling | Responsible | Expected outcome |
|---|---|---|---|---|---|
| P1 | Duplicate registration (customer calls twice, or calls and also sends a WhatsApp) | At registration the system looks for unfinished complaints on the same installed system | The API returns `409 DUPLICATE_WARNING` listing the matches. The coordinator opens the existing complaint or resubmits with `acknowledgeDuplicate=true` | Coordinator | No silent duplicates; a deliberate second complaint is still possible |
| P1 | Customer not in the system | Search by phone or name returns nothing | Coordinator creates customer, property and system, then registers the complaint. Phone is unique | Coordinator | One customer record per phone number |
| P1 | Customer has several properties | Customer has more than one property | Property selection is required, and system choices are filtered to that property | Coordinator | Visit goes to the right address |
| P1 | Several devices affected | Description, or coordinator judgement | One complaint per installed system, because coverage is per system. Several devices within one system stay in one complaint. Problems in other systems get linked complaints (`related_complaint_id`) | Coordinator | Each complaint has one clear coverage decision |
| P1 | Warranty expired | No active warranty on the complaint date | Classification falls to AMC if one is active, otherwise Paid Service | System; coordinator reviews | Correct charging |
| P1 | AMC expired | No active AMC on the complaint date | Same rule as above | System | Paid Service unless another contract is active |
| P2 | Warranty and AMC overlap | Both active on the complaint date | Warranty is used (ASSUMPTION Q8). The decision is recorded in the coverage snapshot | System | Consistent and explainable |
| P1 | Coverage data missing or wrong | No contract on record for the system | Classified `MANUAL_VERIFICATION`. **Assignment is blocked** until the coordinator confirms a classification with a reason, which goes to the activity log | Coordinator | Coverage is never guessed silently |
| P1 | Not covered (Paid Service) | Classification is PAID | Coordinator must raise an estimate. Status becomes Awaiting Approval, and assignment is blocked until the customer approves | Coordinator | No chargeable work without approval |
| P1 | Customer refuses chargeable service | Approval decision recorded as rejected | Coordinator issues a revised estimate (the old one is marked superseded) or cancels with reason "Customer declined charges" | Coordinator | Clear record of the refusal |
| P2 | Customer disputes an estimate amount | Rejection remarks | Same as above; the approval history keeps every estimate | Coordinator | Audit trail of the negotiation |
| P1 | No technician available | Assign list shows no AVAILABLE technician | Complaint stays Open and the SLA clock keeps running. It becomes overdue and the coordinator or admin escalates it. On-leave or off-duty technicians cannot be assigned | Coordinator, admin | Backlog is visible, not lost |
| P1 | Technician rejects the assignment | Reject action | Reason required. The assignment closes as REJECTED and the complaint returns to Open (or Reopened). It appears in the unassigned queue | Technician, then coordinator | Reassigned without losing history |
| P1 | Technician absent mid-job | Coordinator marks the technician On Leave | Reassign with a mandatory reason. The old assignment is ended (REMOVED) and the new one starts as PENDING | Coordinator | Continuity, with an assignment history |
| P2 | Needs reassignment (skills, workload) | Coordinator decision | Reassign action. Only one active assignment per complaint is allowed (DB constraint) | Coordinator, admin | One accountable technician |
| P1 | Spare parts unavailable | Technician records the parts needed | On Hold with reason `AWAITING_PARTS`. The resolution clock keeps running (ASSUMPTION) so delays stay visible | Technician, coordinator | Clear waiting state |
| P2 | Technician cannot reproduce the issue | Visit outcome `CANNOT_REPRODUCE` | Visit recorded. The complaint stays In Progress, and a follow-up visit can be scheduled or the coordinator agrees with the customer to resolve and confirm | Technician, coordinator | Decided with the customer, not unilaterally |
| P1 | Technician cannot resolve it | Visit outcome `FOLLOW_UP_REQUIRED` plus notes | Follow-up visit, reassignment to a senior technician, or escalation | Technician, coordinator | Escalated, not abandoned |
| P1 | Customer unavailable at the visit | Visit outcome `CUSTOMER_UNAVAILABLE` | On Hold with reason `CUSTOMER_UNAVAILABLE`, then reschedule | Technician, coordinator | Visit attempts recorded |
| P1 | Customer rejects the resolution | Confirmation outcome REJECTED | Complaint moves to **Reopened** in the same transaction, `reopen_count` goes up, and it goes back for assignment | Coordinator | No premature closure |
| P1 | Customer does not respond after resolution | Confirmation outcome NO_RESPONSE | Attempt logged; status stays Resolved and appears in "awaiting confirmation" with an attempt count. **Never auto-closed** | Coordinator | Visible and not forgotten |
| P1 | Same issue returns after closure | Coordinator registers a new complaint on the same system | Within 30 days of closure: **reopen** the original. Later: a new complaint linked through `related_complaint_id`. Earlier complaints on the system are shown, never auto-merged | Coordinator | Recurrence is measurable |
| P2 | Several technicians needed | Technician or coordinator judgement | One lead technician (the active assignment) is accountable. Helpers are named in visit notes. A multi-technician visit table is a future feature | Coordinator | Clear accountability |
| P1 | Expected resolution time exceeded | Overdue query against SLA targets | Highlighted in lists and on the dashboard. Coordinator escalates with a reason | Coordinator, admin | Management visibility |
| P2 | Complaint cancelled | Cancel action | Reason required. Allowed from any non-terminal status except Resolved (confirm or reopen instead). Terminal | Coordinator, admin | Audit trail kept |
| P2 | Technician tries to close a complaint | Permission check on the transition | `403 FORBIDDEN`. Technicians can never close, cancel or reopen | System | Closure needs customer confirmation |

## Technical edge cases

| Pri | Edge case | Detection | Handling | Responsible | Expected outcome |
|---|---|---|---|---|---|
| P1 | Invalid status transition (for example Open to Closed) | State-machine table in `domain/complaintStatus.ts` | `422 INVALID_TRANSITION` with the allowed transitions; nothing written | System | Lifecycle integrity |
| P1 | Two employees update the same complaint | `version` column (optimistic locking): `UPDATE ... WHERE id=? AND version=?` | The second writer gets `409 CONFLICT` and must reload. Each multi-row change runs in one transaction | System | No lost updates |
| P2 | Two assignments created at once | DB unique constraint on `(complaint_id, active_flag)` | The second insert fails with a unique violation and returns `409` | Database | At most one active assignment |
| P2 | Database or network failure | Prisma error or connection failure | The transaction rolls back, so there are no half-written changes. Centralised error handler returns `503`/`500` without leaking details. The UI shows an error and keeps the form so the user can retry | System | Consistent data |
| P2 | Unauthorised access to customer data | JWT plus role check plus resource check | `401` without a token. `403` for a wrong role. Technicians only see complaints assigned to them (resource-level check) and cannot browse the customer list. Passwords and tokens are never logged | System | Least privilege |
| P3 | Brute-force login | Rate limiter on `/auth/login` | `429` after 10 attempts in 15 minutes per IP | System | Slows attackers |
| P3 | Deactivated user with a valid token | User `is_active` checked on each request | `401` | System | Immediate revocation |
| P3 | Invalid input (negative estimate, end date before start date, bad phone number) | Zod validation in the API plus DB CHECK constraints | `400 VALIDATION_ERROR` with field messages | System | Clean data |
