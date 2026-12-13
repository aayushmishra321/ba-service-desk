# 3. Edge cases

| What could go wrong | How the prototype handles it |
| --- | --- |
| The customer calls and sends a WhatsApp about the same fault. | The API warns about unfinished complaints on the selected system. The coordinator can use the existing record or acknowledge the warning and save a separate case. |
| The customer has two houses, or one house has several systems. | Staff select the property and affected system before saving. Two affected systems can have linked complaints so each keeps its own coverage decision. |
| Both warranty and AMC are active. | Warranty takes priority. The case stores the applied terms so later contract edits do not change the recorded decision. |
| There is no contract record, or the old contract has expired. | Missing records need manual verification. Expired coverage falls through to another active contract or to paid service. Staff can record an override with a reason. |
| The customer declines a quote or new work comes up mid-visit. | Staff can raise a revised estimate or cancel a declined case. If work has started, a new estimate puts it on hold. The approval rules prevent staff from resuming chargeable work without clearance. |
| Nobody is available, or a technician rejects the job. | The complaint stays visible in the queue, and the SLA clock continues. Rejection needs a reason and returns the case to Open or Reopened. Staff can escalate or reassign when needed. |
| The customer is out, a part is missing, or the technician can't reproduce the issue. | The technician records the visit outcome. Staff can put the job on hold with a reason, arrange another visit, reassign it or escalate it. |
| The technician says it is fixed but the customer disagrees or does not reply. | A rejection reopens the case. A missed call or unanswered message can be logged without closing it. |
| The fault comes back after closure. | Staff can reopen within 30 days. After that, a linked complaint keeps the new job visible while preserving the earlier record. |
| Two people try to update or assign the same complaint. | Updates check the complaint version, and a stale request gets a conflict response. PostgreSQL also limits each complaint to one active assignment. |
| Someone uses an old session or opens another technician's complaint. | The API checks active users, session validity, role and assignment ownership. Changing or resetting a password invalidates earlier sessions. |
| A password reset email is requested for an unknown address, or a link is reused. | The request gives the same public response for known and unknown addresses. Reset links expire and can only be used once. Requests are rate-limited. |

I would start a pilot with three cases: the same fault reported twice, a paid visit with a rejected quote, and a repair the customer says still fails. Each one tests a place where the current phone-and-WhatsApp process can lose track of the job.
