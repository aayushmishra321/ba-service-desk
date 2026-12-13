# 4. Database design

I used PostgreSQL because the records have clear relationships and several updates need to succeed together. For example, reassigning a complaint ends the old assignment and creates the new one in the same transaction.

![Main PostgreSQL tables and their relationships](docs/diagrams/er-diagram.png)

The diagram shows the main foreign keys. Some records also point to the staff member who created, assigned or reviewed them. Those audit fields are in the Prisma schema.

| Table | Key fields and relationship |
| --- | --- |
| `users` | Unique email, password hash, role, active flag and technician availability. Also stores profile data and the last password change time. |
| `customers` | Name, unique phone and the staff member who created the record. A customer can have several properties. |
| `properties` | Customer ID, label and address. A property can have several installed systems. |
| `installed_systems` | Property ID, system type, name and optional serial number. This is where contracts and complaints attach. |
| `service_contracts` | System ID, warranty or AMC, start and end dates, and separate flags for labour, parts and visits. |
| `complaints` | Unique reference, system ID, status, priority, coverage snapshot, approval and hold fields, current technician, version and optional related complaint. |
| `complaint_assignments` | Complaint ID, technician and assigning staff member, status and response history. |
| `service_visits` | Complaint and technician IDs, visit schedule and outcome, diagnosis, work done and parts. |
| `complaint_status_history` | Complaint ID, old and new status, staff member, timestamp and reason. |
| `service_approvals` | Complaint ID, estimate amount, approval status, and who requested or recorded the decision. |
| `resolution_confirmations` | Complaint ID, contact method, response, customer feedback and who recorded it. |
| `sla_targets` | One row per priority, with response and resolution times in minutes. |
| `activity_log` | Actor, action, entity and optional complaint ID. Used for changes such as escalation and coverage override. |
| `password_reset_tokens` | User ID, unique token hash, expiry and time used. The database stores the hash only. |

A complaint keeps a snapshot of the coverage that applied when it was assessed. That lets staff explain an old charge even after a contract changes. Assignment history is separate from the current technician, and estimates are separate from the complaint, so both retain their earlier records. Unique constraints allow at most one active assignment and one pending estimate per complaint. A version field prevents a stale update from overwriting someone else's work.

The [Prisma schema](backend/prisma/schema.prisma) defines the tables and relations. The [SQL migrations](backend/prisma/migrations) add checks such as requiring a reason while a complaint is on hold and generating its reference.
