# 2. Process flow

The customer reports the issue by phone or WhatsApp. The coordinator owns the record and the customer follow-up. The technician owns the visit and repair notes. The service manager can do the coordinator's work and manage staff accounts.

1. **Register.** The coordinator finds or creates the customer, property and system. The form shows unfinished complaints and recent history for that system. Staff can open an existing case, reopen an eligible closed case, or continue with a new complaint. The system creates a reference and saves a copy of the coverage decision.
2. **Check coverage.** Staff verify missing coverage before assigning. If the visit is chargeable, they record an estimate and the customer's decision. An approved estimate moves an Awaiting Approval complaint back to Open. If it is declined, staff can revise the estimate or cancel with a reason.
3. **Assign and visit.** The coordinator chooses an available technician. The technician accepts and starts work or rejects with a reason. Rejection returns the complaint to the queue. The technician records the visit, diagnosis and work done. Delays can be put on hold with a reason. If a new estimate is needed during work, the complaint goes on hold until the approval issue is cleared.
4. **Resolve and follow up.** The technician can mark the complaint Resolved after recording a completed visit with diagnosis and work done. Staff log the customer's reply. Acceptance lets staff close the case. Rejection reopens it. No reply leaves it in Resolved. An admin can close without acceptance only by recording a reason.
5. **Handle a repeat.** If the issue returns within 30 days of closure, staff can reopen the original. After that, they can register a new complaint and link it to the old reference.

![Complaint process from intake to customer confirmation](docs/diagrams/process-flow.png)

## Status changes

| Status | Allowed next statuses |
| --- | --- |
| Open | Awaiting Approval, Assigned, Cancelled |
| Awaiting Approval | Open after approval, Cancelled |
| Assigned | In Progress, On Hold, Assigned after reassignment, Open or Reopened after rejection, Cancelled |
| In Progress | On Hold, Resolved, Assigned after reassignment, Cancelled |
| On Hold | In Progress, Assigned after reassignment, Cancelled |
| Resolved | Closed or Reopened |
| Closed | Reopened within 30 days |
| Reopened | Assigned, Awaiting Approval, Cancelled |
| Cancelled | None |

![Complaint status transitions](docs/diagrams/state-machine.png)

Response time runs until the first accepted assignment. Resolution time keeps running while a case is on hold. The dashboard highlights overdue work, and staff can record a manual escalation without changing the status.
