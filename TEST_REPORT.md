# Test Report

**Environment where tests were run:** Anthropic cloud workspace, 2026-12-12. Node 22.23.5, PostgreSQL **16.15** (local server), TypeScript 6.0.3 / 7.0.2.
**Limitation:** package installs (npm) were blocked in this environment. Express, Prisma, Vite, React Router, Tailwind and Radix could not be installed. As a result, **the API server, the Prisma client, the frontend build and the API integration tests have NOT been run.** Each result below says whether it was actually executed.

Legend: ✅ **Passed** (executed here) · 🟡 **Written, not executed** (needs `npm install` and a database) · ⛔ **Not covered**

## 1. What was actually executed

| Suite | Command | Result |
|---|---|---|
| Domain unit tests (state machine, guards, coverage, permissions, SLA) and password hashing | `npm run test:unit` | ✅ **32 passed, 0 failed** |
| Schema verification on real PostgreSQL: constraints, reference generator, one active assignment, one pending estimate, transaction rollback, **two concurrent sessions** | `npm run test:schema` | ✅ **31 passed, 0 failed** |
| Seed verification: migration and seed load; every one of 53 history rows is a legal transition for the role that made it; final history equals current status; SQL overdue filter equals domain `computeSla` for all 15 complaints; dashboard raw SQL runs | `npm run test:seed` | ✅ **all checks passed** |
| Strict type-check of `src/domain` | `tsc` (7.0.2) | ✅ no errors |
| Type-check of the whole backend with **real Zod 4 and @types/node** and *loose `any` stubs* for Express, Prisma client, jose, pino, helmet, cors | stub harness (described in §4) | ✅ no errors. Catches mistakes between my own modules and in Zod usage, but not Express or Prisma API misuse |
| Type-check of the whole frontend with real clsx and tailwind-merge types and loose stubs for React, React Router and Radix | stub harness | ✅ no errors. Same caveat |
| Syntax parse of all 56 backend and frontend TypeScript files | TypeScript `transpileModule` | ✅ 0 errors |
| Mermaid diagrams (state machine, process flow, ER) | `mmdc` render | ✅ all 3 render |
| API integration tests | `npm test` | 🟡 **skipped automatically** (`TEST_DATABASE_URL` not set, dependencies not installed) |
| `npm run build` (backend), `vite build` (frontend), ESLint | — | 🟡 not executed (dependencies not installed) |
| Browser or manual UI testing | — | 🟡 not executed (frontend could not be built) |

## 1a. My Profile feature (added 2026-12-12/13)

| Check | How | Result |
|---|---|---|
| Profile unit tests: image detection (PNG, JPEG, WebP lossy/lossless/extended), rejection of GIF, EXE, PHP, SVG, empty, >5 MB, mismatched type, too small or too large; strict field allowlist (role, email, isActive, availability, id, passwordHash all rejected); phone, name and bio validation; change-password rules; session cut-off by password-change time | `node --test src/modules/profile/profile.test.ts`, run with **both Zod 3.25 and Zod 4** | ✅ **11 passed, 0 failed** (both) |
| Existing unit tests after the change | `npm run test:unit` | ✅ **32 passed, 0 failed** |
| Image detector against real encoded files (baseline and progressive JPEG, PNG, lossy, lossless and alpha WebP, a GIF, an EXE renamed `.png`) | one-off script | ✅ 6 accepted with correct 1200×675 dimensions; GIF and fake PNG rejected |
| Migration on real PostgreSQL 16: init + seed, snapshot, profile migration, compare; new CHECK constraints | `bash prisma/tests/verify-profile-migration.sh` | ✅ **6 passed, 0 failed**: 7 users, 15 complaints, 6 customers, 53 history rows and all password hashes identical before and after |
| Backend and frontend type-check (stub harness, see §4) | `tsc` | ✅ no errors. The Prisma client is a loose stub, so model field names were checked by hand against `schema.prisma` |
| UI flows in Chromium against a **stateful mocked API** (React Router and Radix replaced by small stand-ins): edit with validation, unsaved-changes prompt, PATCH sends only allowlisted fields, top-bar name and photo update immediately, GIF rejected, real JPEG cropped and re-encoded to **512×512 WebP (21.8 KB)** before upload, photo removal, password rules, wrong current password on the field, show/hide toggle, new token stored, account-menu link | Playwright script | ✅ **24/24 checks for each role**: admin at 1440, coordinator at 1366, technician at 390 px. No overflow or console errors at 390, 768, 1024, 1280 and 1920 |
| Whole-app layout sweep after the sidebar change | 12 pages × 7 widths | ✅ 0 horizontal overflow, 0 console errors |
| **API integration tests for the profile endpoints** (five new tests in `src/tests/api.test.ts`): own-profile access for all roles, 401 without a token, persistence, role/email/status not changeable, 403 on another user, upload/replace/old file deleted, 415/422/413 for bad uploads, path traversal 404, removal, overview counts equal the database, change password signs out the old token and keeps the new one | `npm test` with `TEST_DATABASE_URL` | 🟡 **written, not executed** (needs `npm install` and a database) |
| Cloudinary client unit tests (fake `fetch`, no network): signature equals **Cloudinary's documented example** (`bfd09f95…583e`); signed upload goes to the configured folder with a fresh UUID public ID, WebP format and 512 px crop; the secret is never sent; HTTP errors, timeouts, network failures and non-HTTPS URLs become `CloudinaryError`; destroy only touches our folder (also rejects `..`); "not found" counts as deleted; invalid configuration rejected | `node --test src/lib/cloudinary.test.ts` | ✅ **8 passed, 0 failed** |
| All unit tests together (domain, password, profile, Cloudinary) | `npm run test:unit` | ✅ **51 passed, 0 failed** |
| **Cloudinary-mode API tests** (`src/tests/cloudinary.api.test.ts`, in-memory fake Cloudinary): all three roles upload; HTTPS URL and public ID stored; no unsigned preset; secret never sent; replacement deletes the old image only after the database switch; an outage returns 502 with the photo unchanged; invalid files never reach Cloudinary; removal clears both fields and deletes the asset; a pre-switch local photo is never sent to Cloudinary for deletion; 401 without a token | `npm test` with `TEST_DATABASE_URL` | 🟡 **written, not executed** (needs `npm install` and a database) |
| **Real Cloudinary upload with the project's account** | `npm run cloudinary:check` | 🟡 **not executed.** This workspace's network blocks `api.cloudinary.com` (HTTP 403 from the proxy). Run it locally after putting the credentials in `backend/.env` |
| Local-photo migration script | `npm run avatars:migrate -- --dry-run` | 🟡 not executed (needs installed dependencies and Cloudinary access) |
| Real browser with the real backend, `npm run build`, `vite build`, ESLint | — | 🟡 not executed |

## 1b. Forgot password / reset (added 2026-12-13)

| Check | How | Result |
|---|---|---|
| Unit tests: 2,000 generated tokens are 43-char base64url, unique and stored as a SHA-256 hash that differs from the token; email has branding, button link, expiry and ignore advice in HTML and text, and HTML-escapes the name; email normalisation; strict body; token format (rejects short, long, `!`, `../`); password policy and confirmation | `node --test src/modules/auth/passwordReset.test.ts` | ✅ **6 passed, 0 failed** |
| Environment schema tests: a copied `.env.example` with blank optional values loads; Cloudinary and partial SMTP settings name the missing variables; https `FRONTEND_URL` required in production; reset expiry bounded | `node --test src/config/env.test.ts` | ✅ **4 passed, 0 failed** |
| All unit tests | `npm run test:unit` | ✅ **61 passed, 0 failed** |
| Migration on PostgreSQL 16 (init + seed + profile, snapshot, reset migration): data unchanged; valid row accepted; duplicate hash, non-hash value, bad expiry and unknown user rejected; both indexes exist | `bash prisma/tests/verify-reset-migration.sh` | ✅ **7 passed, 0 failed**. Profile migration check still ✅ 6/6 |
| Backend and frontend type-check (stub harness; Nodemailer and Prisma are loose stubs) | `tsc` | ✅ no errors |
| Browser flow with a mocked API: login link, forgot validation, generic confirmation, "send another", not-configured error, missing/unknown token shows the expired state, token removed from the address bar, weak/strong meter, requirement checklist, policy and mismatch errors with no request sent, visibility toggle, success screen, return to sign in, link rejected at submit shows the expired state | Playwright | ✅ **29/29 at 1440, 1366, 768 and 390 px**; 84-view app sweep clean; profile flows still 24/24 |
| **API tests** (`src/tests/passwordReset.api.test.ts`, emails captured in memory): all three roles get a link; only the hash is stored; 15-minute expiry; unknown and disabled addresses get an identical response and no email; invalid/malformed/mismatch rejected; rejected attempts don't consume the token; success → old session 401, old password 401, new password 200; single use; a new request voids the old link; expired link rejected; account disabled after issue rejected; admin reset voids links; per-IP and per-email rate limits | `npm test` with `TEST_DATABASE_URL` | 🟡 **written, not executed** (needs `npm install` and a database) |
| **Real email delivery (Gmail SMTP)** | — | 🟡 **not executed.** Nodemailer is not installed and SMTP hosts are unreachable from this workspace. Verify by requesting a reset for an account whose email is your own inbox |
| Lint, `npm run build`, `vite build` | — | 🟡 not executed |

## 2. Required workflows (from the brief)

| # | Workflow | Domain / DB level | API level (`src/tests/api.test.ts`) |
|---|---|---|---|
| 1 | Registration to closure | ✅ transition table and closure guard; ✅ seed C10 lifecycle verified | 🟡 "warranty complaint: registration to closure…" |
| 2 | Warranty-covered complaint | ✅ `evaluateCoverage` warranty and end-date tests | 🟡 |
| 3 | AMC-covered complaint | ✅ warranty-expired-AMC-active test | 🟡 |
| 4 | Paid complaint needing approval | ✅ `guardAssign` APPROVAL_REQUIRED | 🟡 |
| 5 | Customer rejects charges | ✅ guard blocks assignment when REJECTED; ✅ DB requires a reason to cancel | 🟡 |
| 6 | Technician rejects assignment | ✅ reason required; return to OPEN or REOPENED | 🟡 (expectation corrected, see AI_REVIEW_LOG #2) |
| 7 | Reassignment | ✅ `guardTechnicianAssignable`; ✅ DB one-active-assignment constraint | 🟡 |
| 8 | Multiple visits | ✅ seed C7 (2 visits) loads | 🟡 |
| 9 | Waiting for spare parts | ✅ DB hold-reason constraint; ✅ seed C8 | 🟡 |
| 10 | Customer rejects resolution | ✅ guardClose rejects REJECTED; ✅ seed C11 history valid | 🟡 (also checks that a new visit is needed after reopening) |
| 11 | Reopening | ✅ 30-day window test | 🟡 |
| 12 | Overdue escalation | ✅ SLA tests; ✅ SQL filter equals domain on seed | 🟡 overdue filter and CSV; escalation once only |
| 13 | Duplicate warning | — | 🟡 |
| 14 | Invalid status transition | ✅ OPEN→CLOSED, IN_PROGRESS→CLOSED and others rejected | 🟡 |
| 15 | Unauthorised API access | ✅ permission matrix and resource rule | 🟡 401 / 403 / 404 cases |
| 16 | Concurrent updates | ✅ **two real PostgreSQL sessions**: the stale writer updates 0 rows | 🟡 two parallel PATCH requests give one 200 and one 409 |
| 17 | Dashboard metric accuracy | ✅ dashboard raw SQL runs on seed data (avg 60.0 h, daily trend) | 🟡 counts compared with DB |
| 18 | Form validation | ✅ DB CHECKs (dates, amount, phone, email) | 🟡 Zod 400 field errors |
| 19 | Database persistence | ✅ data persists across sessions; FK and RESTRICT checks | 🟡 |
| 20 | Build and startup | ⛔ not possible here | 🟡 run `npm run build` and `npm start` |

## 3. Defects found and fixed during verification

- Index name over 63 characters, which would have caused Prisma drift. Found by PostgreSQL; fixed. See AI_REVIEW_LOG #1.
- A technician's successful rejection would have returned 404. Found in review while writing the test; fixed. See AI_REVIEW_LOG #2.
- A loophole found during service implementation: a complaint reassigned while waiting for estimate approval could have been started by the new technician. `startWork` now also calls `guardResume`, so work cannot start while an estimate is pending.

## 4. How to reproduce

```bash
cd backend
npm run test:unit                                          # no database needed
PGHOST=localhost PGPORT=5432 PGUSER=postgres npm run test:schema   # needs psql and a server
PGHOST=localhost PGPORT=5432 PGUSER=postgres npm run test:seed
# API integration (after npm install and docker compose up -d):
DATABASE_URL=$TEST_DATABASE_URL npx prisma migrate deploy && npm test
```

The stub type-check harness was a temporary workspace-only setup. It copied `src`, pointed `zod` at the installed Zod 4 types, and declared the other packages as `any`. It is not part of the repo. Once dependencies are installed, `npm run typecheck` replaces it.

## 5. Recommended next steps before submission

1. `docker compose up -d`, then in `backend/` run `npm install`, `npx prisma migrate deploy`, `npm run db:seed` and `npm test`. Record the real result here.
2. `npx prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --script` should be empty, apart from CHECK constraints, which Prisma ignores.
3. In `frontend/`, run `npm install`, `npm run build` and `npm run lint`. Then click through each role with the demo accounts.
