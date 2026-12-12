# API Documentation

Base URL: `/api`. JSON in and out. Every route except `/auth/login`, `/auth/forgot-password`, `/auth/reset-password*` and `/health` needs `Authorization: Bearer <JWT>`.

**Response envelope**

```json
{ "data": { }, "meta": { "page": 1, "pageSize": 20, "total": 57, "totalPages": 3 } }
{ "error": { "code": "INVALID_TRANSITION", "message": "Cannot move a complaint from OPEN to CLOSED.", "details": { "allowed": ["AWAITING_APPROVAL", "ASSIGNED", "CANCELLED"] } } }
```

| HTTP | Codes |
|---|---|
| 400 | `VALIDATION_ERROR` (details: `[{field, message}]`), `REASON_REQUIRED`, `INVALID_JSON`, `INVALID_RESET_TOKEN` |
| 401 | `UNAUTHENTICATED`, `INVALID_CREDENTIALS` |
| 403 | `FORBIDDEN`, `NOT_ASSIGNED_TECHNICIAN` |
| 404 | `NOT_FOUND`. Technicians also get 404 for complaints not assigned to them |
| 409 | `CONFLICT` (stale `version` or unique clash), `DUPLICATE_WARNING` (details: `duplicates[]`) |
| 422 | `INVALID_IMAGE` (content is not a real JPEG/PNG/WebP, does not match its declared type, or is under 32 px / over 8000 px), `INVALID_TRANSITION`, `COVERAGE_UNVERIFIED`, `APPROVAL_REQUIRED`, `TECHNICIAN_UNAVAILABLE`, `ASSIGNMENT_NOT_ACCEPTED`, `VISIT_REQUIRED`, `CONFIRMATION_REQUIRED`, `REOPEN_WINDOW_EXPIRED`, `BUSINESS_RULE` |
| 413 | `PAYLOAD_TOO_LARGE` (profile photo over 5 MB) |
| 415 | `UNSUPPORTED_MEDIA_TYPE` (profile photo not sent as `image/jpeg`, `image/png` or `image/webp`) |
| 429 | `RATE_LIMITED` (login: 10 failed attempts per 15 min per IP; password change: 5 attempts per 15 min per user; photo upload/removal: 20 per 15 min per user) |
| 502 | `STORAGE_UNAVAILABLE` (photo storage, e.g. Cloudinary, failed; the existing photo is unchanged) |
| 503 | `SERVICE_UNAVAILABLE` (database unreachable), `RECOVERY_UNAVAILABLE` (password recovery email not configured) |

**Concurrency.** Every complaint mutation must send the `version` from the last read. A stale version returns 409 and nothing is written. Mutations return the refreshed complaint with the new `version`. If the caller lost access because of their own action (a technician rejecting an assignment), the response is `200 { data: null, meta.message }`.

Roles: **A** = admin, **C** = coordinator, **T** = technician (own assignments only).

## Auth and users

| Method | Path | Roles | Body / query |
|---|---|---|---|
| POST | `/auth/login` | public | `{email, password}` returns `{token, user}` |
| GET | `/auth/me` | any | — |
| GET | `/users` | A | — |
| POST | `/users` | A | `{name, email, role, password, availability?}` |
| PATCH | `/users/:id` | A | `{name?, role?, isActive?}` (cannot deactivate a technician who has active work) |
| POST | `/users/:id/reset-password` | A | `{password}` |
| GET | `/technicians` | A, C | Includes `workload {assigned, inProgress, onHold, total}` |
| PATCH | `/technicians/:id/availability` | A, C | `{availability: AVAILABLE \| ON_LEAVE \| OFF_DUTY}` |
| GET | `/sla-targets` | A, C | — |
| PUT | `/sla-targets/:priority` | A | `{responseMinutes, resolutionMinutes}` |
| GET | `/health` | public | Database liveness |

## Password recovery (public)

| Method | Path | Body | Result |
|---|---|---|---|
| POST | `/auth/forgot-password` | `{email}` | Always `200 {message: "If an account exists with this email address, a password reset link will be sent."}` for known, unknown and disabled addresses alike. The email is sent after the response. 400 for a malformed email, 503 `RECOVERY_UNAVAILABLE` when SMTP is not configured, 429 when rate-limited (5 per 15 min per IP, 3 per hour per address) |
| POST | `/auth/reset-password/verify` | `{token}` | `200 {valid: boolean}`. Used by the reset page to show "expired" before the form. 10 per 15 min per IP |
| POST | `/auth/reset-password` | `{token, newPassword, confirmPassword}` | `200 {reset: true}`. Password policy: 10–128 characters with a letter and a number. 400 `INVALID_RESET_TOKEN` if the link is unknown, used, expired, superseded or belongs to a disabled account (one message for all). On success every existing login token for the user stops working. It does not sign the user in |

The link in the email is `${FRONTEND_URL}/reset-password?token=<43-char base64url>`. The page reads the token and immediately removes it from the address bar.

## My profile (any signed-in user, own record only)

The user is always taken from the verified token. There is no user ID in these paths, and none is accepted in the body.

| Method | Path | Body | Result |
|---|---|---|---|
| GET | `/users/me` | — | `{id, name, email, role, availability, isActive, createdAt, phone, bio, avatarUrl, passwordChangedAt}`. Never includes the password hash or the storage key |
| PATCH | `/users/me` | `{name?, phone?, bio?}` | Updated profile. **Strict allowlist:** any other key (`role`, `email`, `isActive`, `availability`, `id`, …) is a 400. Empty `phone`/`bio` clears the value. Phone: digits, spaces, hyphens, optional `+`, 7–20 chars. Bio: up to 280 chars |
| GET | `/users/me/overview` | — | `{role, availability?, metrics: [{key, label, value, hint}]}`. Counts only (see below) |
| PUT | `/users/me/avatar` | Raw image bytes, `Content-Type: image/jpeg \| image/png \| image/webp`, max 5 MB | Updated profile with the new `avatarUrl` (with Cloudinary: an `https://res.cloudinary.com/...webp` URL). Order: upload, then update the database, then delete the previous image. 502 if storage fails (nothing changes) |
| DELETE | `/users/me/avatar` | — | Updated profile with `avatarUrl: null`; the stored image is deleted from whichever provider holds it |
| POST | `/users/me/change-password` | `{currentPassword, newPassword, confirmPassword}` | `{changed: true, token}`. Wrong current password is a 400 on field `currentPassword`. All tokens issued before the change stop working; the returned token keeps this browser signed in |
| GET | `/uploads/avatars/<uuid>.<jpg\|png\|webp>` | — | Local storage only. Public by unguessable URL (an `<img>` cannot send a bearer token), served with `nosniff` and a sandboxing CSP |

**Overview metrics**

| Role | Metrics |
|---|---|
| Service manager | Active staff accounts; active technicians marked available; total complaints; open (open + reopened + awaiting approval); escalated and not closed/cancelled; closed |
| Coordinator | Complaints they registered; technician assignments they made (including reassignments); complaints they registered that are resolved and awaiting confirmation; times they closed a complaint |
| Technician | Current availability; complaints assigned/in progress/on hold; in progress; times they marked a complaint resolved; visits with a recorded outcome |

The admin password reset (`POST /users/:id/reset-password`) also signs that user out of existing sessions and voids any outstanding forgot-password links. It is admin-only and recorded in the activity log as `PASSWORD_RESET`. No endpoint returns a password or hash.

## Customers, properties, systems, contracts (A, C)

| Method | Path | Body / query |
|---|---|---|
| GET | `/customers` | `search, page, pageSize` |
| POST | `/customers` | `{name, phone, altPhone?, email?, notes?, property?: {label, addressLine, city, postcode?}}` |
| GET | `/customers/:id` | Properties, then systems, then contracts, plus complaint history |
| PATCH | `/customers/:id` | Partial customer |
| POST | `/customers/:id/properties` | `{label, addressLine, city, postcode?}` |
| PATCH | `/customers/:id/properties/:propertyId` | Partial |
| POST | `/customers/:id/properties/:propertyId/systems` | `{systemType, name, brand?, model?, serialNumber?, installedOn?: YYYY-MM-DD}` |
| GET | `/systems` | `search, systemType, page` (includes contracts active today) |
| PATCH | `/systems/:systemId` | Partial |
| POST | `/systems/:systemId/contracts` | `{contractType, contractRef?, startDate, endDate, coversLabour, coversParts, coversVisit, terms?}` |
| PATCH | `/contracts/:contractId` | Partial, validated after merging with the stored values. Existing complaints keep their snapshot |
| GET | `/contracts` | `state=active\|expiring\|expired\|all, days, contractType, search, page` |

## Complaints

| Method | Path | Roles | Body / query |
|---|---|---|---|
| GET | `/complaints` | A, C, T | `status (CSV), priority, coverage, technicianId, customerId, installedSystemId, search, overdue, escalated, sort=createdAt\|updatedAt\|priority, order, page, pageSize`. Each item includes `sla` |
| GET | `/complaints/precheck` | A, C | `installedSystemId`, returns `{coverage, duplicates[], recent[] (canReopen)}` |
| POST | `/complaints` | A, C | `{installedSystemId, source, category, priority, description, relatedComplaintId?, acknowledgeDuplicate?}`, returns `{complaint, coverage}` |
| GET | `/complaints/:id` | A, C, T* | Full record, `timeline[]`, `sla`, `allowedActions {actions[], blockers{}}` |
| PATCH | `/complaints/:id` | A, C | `{version, priority?, category?, description?, reason?}` (priority change needs a reason) |
| POST | `/:id/coverage` | A, C | `{version, classification, contractId?, reason}` |
| POST | `/:id/coverage/reevaluate` | A, C | `{version}` (re-runs the check for the date the complaint was registered) |
| POST | `/:id/estimates` | A, C | `{version, amount, description}` |
| POST | `/:id/estimates/:approvalId/decision` | A, C | `{version, decision: APPROVED\|REJECTED, method, remarks?}` |
| POST | `/:id/assign` | A, C | `{version, technicianId}` |
| POST | `/:id/reassign` | A, C | `{version, technicianId, reason}` |
| POST | `/:id/respond` | T | `{version, decision: ACCEPT\|REJECT, reason?}` |
| POST | `/:id/start` | T | `{version}` |
| POST | `/:id/hold` | A, C, T | `{version, holdReason, reason}` |
| POST | `/:id/resume` | A, C, T | `{version}` |
| POST | `/:id/resolve` | T | `{version}` (needs a completed visit with diagnosis and work performed) |
| POST | `/:id/confirmations` | A, C | `{version, outcome: ACCEPTED\|REJECTED\|NO_RESPONSE, method, feedback?, closeNow?}` |
| POST | `/:id/close` | A, C | `{version, adminOverrideReason?}` (override for admins only) |
| POST | `/:id/reopen` | A, C | `{version, reason}` |
| POST | `/:id/cancel` | A, C | `{version, reason}` |
| POST | `/:id/escalate` | A, C | `{version, reason}` |
| POST | `/:id/visits` | A, C, T | `{scheduledAt, technicianId?}` |
| PATCH | `/:id/visits/:visitId` | A, C, T (own visit, until completed) | `{outcome, diagnosis?, workPerformed?, partsRequired?, followUpRequired, followUpNotes?, scheduledAt?}` |

`/:id/...` means `/complaints/:id/...`.

## Dashboard and reports (A, C)

| Method | Path | Query |
|---|---|---|
| GET | `/dashboard` | `from, to` (YYYY-MM-DD, Asia/Kolkata; default last 30 days). Returns `current` (live counts), `period` (created, closed, average resolution hours, reopen events, by coverage, by priority, daily trend) and `technicianWorkload` |
| GET | `/reports/summary` | `from, to, format=json\|csv` |
| GET | `/reports/technicians` | `from, to, format` |
| GET | `/reports/coverage` | `from, to, format` |
| GET | `/reports/overdue` | `format` |
| GET | `/reports/recurring` | `days (default 90), format` |
