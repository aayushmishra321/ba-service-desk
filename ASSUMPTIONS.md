# 1. Questions and Assumptions

Beyond Alliance has confirmed none of the assumptions below. Each one is labelled **ASSUMPTION**, and the system keeps it in configuration or behind a single code path so that a different answer from the business means a small change. The source brief stated only the facts under "Confirmed facts". Everything else in this file is a proposal.

## Confirmed facts (from the brief)

- Beyond Alliance installs lighting automation, home theatres, audio systems and motorised curtains in premium homes.
- Customers report problems by phone or WhatsApp. Employees forward complaints to technicians by hand.
- At present a complaint counts as closed when the technician says the problem is resolved.
- Known problems: lost complaints, no central tracking, issues that come back after being "resolved", little visibility for management, mixed coverage (warranty, AMC, paid visits), and closure without customer confirmation.

## Questions to ask, with working assumptions

| # | Question for Beyond Alliance | Working assumption (ASSUMPTION) | Impact if the assumption is wrong |
|---|---|---|---|
| Q1 | How do complaints arrive today, and through which numbers or WhatsApp accounts? Is there a central line? | Phone and WhatsApp reach a coordinator, who registers every complaint by hand. V1 has no WhatsApp integration. | If technicians also receive direct calls, they need a "log on behalf of customer" path, and the duplicate check matters more. |
| Q2 | Who registers complaints? Can customers self-register? | Only internal staff (coordinator or admin). Customers have no login in V1. | A customer portal would need customer authentication and a separate access model. |
| Q3 | What minimum information is required at registration? | Customer, property, affected installed system, description, source, category and priority. | Missing data blocks registration. If the business accepts "unknown system", the system must be optional and coverage defaults to Manual Verification. |
| Q4 | Can a customer have several properties (city flat, farmhouse)? | Yes, one customer to many properties. | Already supported. |
| Q5 | Does a property contain several installed systems, and are they tracked by serial number? | Yes, one property to many systems. Serial number is optional. | If coverage is per device rather than per system, a device table sits below systems. |
| Q6 | How is warranty and AMC coverage determined, and who keeps the records? | Each contract is attached to one installed system with a start date, an end date and coverage flags. The coordinator keeps the records. | If a single AMC covers a whole property, contracts would attach to properties. The evaluation function changes in one place. |
| Q7 | Does coverage include labour, spare parts and visit charges? Are there exclusions such as physical damage? | Each contract has three flags: `covers_labour`, `covers_parts` and `covers_visit`. Exclusions are free text, and the coordinator judges them. | Detailed exclusion rules would need a rules table. V1 relies on coordinator judgement with an override reason. |
| Q8 | When warranty and AMC overlap, which applies? | Warranty takes precedence over AMC, so the AMC is not consumed while the warranty is valid. | If AMC should take priority, change one rule in `coverage.ts`. |
| Q9 | How are technicians assigned: by skill, area or rotation? | The coordinator or admin assigns manually and sees each technician's availability and current workload. There is no auto-assignment. | Auto-assignment by skill or area is a future feature and would need skills and area tables. |
| Q10 | How is urgency defined? | Four priorities: Urgent (for example a whole-home lighting or safety issue), High, Medium and Low. The coordinator sets the priority and can change it with a reason. | Definitions belong to the business. Labels live in one enum. |
| Q11 | What response and resolution times are expected? | Demo SLA targets, labelled as assumptions and editable by the admin. Response: Urgent 2 h, High 4 h, Medium 8 h, Low 24 h. Resolution: 24 h, 48 h, 72 h and 120 h. The SLA clock does not pause while a complaint is on hold. | Real SLA values, and whether holds pause the clock, change overdue figures. The values are table-driven. |
| Q12 | How do customers approve chargeable visits (verbally, by WhatsApp, in writing)? | The coordinator records an estimate and later the customer's decision, plus how it was received (phone, WhatsApp or in person). No digital signature. | If written approval is legally required, an attachment would be needed (future). |
| Q13 | How is resolution confirmation obtained? | The coordinator contacts the customer after the technician marks the complaint resolved. They record the method, the outcome and any feedback. | If technicians may collect confirmation on site, add a technician-recorded confirmation with proof. |
| Q14 | What happens when the customer cannot be reached? | Each attempt is logged as "no response". The complaint stays in Resolved (awaiting confirmation) and appears on the coordinator's list. **There is no auto-closure.** | If Beyond Alliance adopts an auto-close policy (for example after 3 attempts over 7 days), it can be added as a documented, configurable rule. |
| Q15 | How are repeat complaints handled, and within what window? | A closed complaint can be reopened within 30 days. After that a new complaint is created and linked to the earlier one. The system shows earlier complaints for the same system but never merges them automatically. | The window is a single constant. |
| Q16 | Who may escalate, reassign, reopen, cancel or close? | Close, reopen and cancel: coordinator or admin. Reassign: coordinator or admin, with a mandatory reason. Escalate: coordinator or admin. Technicians can never close, cancel or reopen. | The permission matrix lives in `permissions.ts`. |
| Q17 | What does management need to monitor? | Open and overdue counts, status mix, coverage mix, technician workload, average resolution time, reopen rate and recurring systems. | KPIs can change without schema changes. |
| Q18 | Can one complaint involve several systems or several technicians? | One complaint covers one installed system, because coverage is decided per system. Problems across systems become separate, linked complaints. One lead technician is accountable at a time, and other technicians appear as visit notes. | If multi-system tickets are common, add a `complaint_systems` join table. |
| Q19 | What currency and tax rules apply to estimates? | INR. The estimate is a single amount and tax is not calculated. Invoicing and payments are out of scope. | A billing module would be separate. |
| Q20 | Which data is sensitive, and who may see it? | Customer phone, email and address are visible to coordinators and admins, and to technicians only for complaints assigned to them. | Stricter rules would add field-level masking. |

## Assumptions that most affect the design

1. **Customer confirmation is required to close.** Closing needs an "accepted" confirmation record, enforced on the backend. The only exception is an admin override with a mandatory reason; that is a proposal, not company policy, and it is recorded in the activity log.
2. **No auto-closure.** Beyond Alliance has no documented closure policy, so the system never closes a complaint automatically.
3. **Coverage is evaluated once and then frozen.** The classification and the contract terms in force at that moment are copied onto the complaint, so a later contract change or expiry does not rewrite history.
4. **One complaint maps to one installed system and one coverage decision.**
