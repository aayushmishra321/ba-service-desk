# BA Service Desk: Service Complaint Management

An internal tool for Beyond Alliance's service team, which installs smart-home and AV systems (lighting automation, home theatres, audio, motorised curtains). Complaints arrive by phone or WhatsApp. The tool makes sure that none is lost, that warranty, AMC or paid coverage is decided consistently, and that **no complaint is closed until the customer confirms the fix**.

> **Status (honest):** Phase 1 documents are complete. The full-stack prototype source is complete. Business rules and database are **verified** (32 unit tests, 31 PostgreSQL schema checks, seed and rule cross-check). The API server, frontend build and API integration tests are **not yet executed**, because package installs were blocked in the workspace where this was written. See `TEST_REPORT.md`. **Not deployed.**

## Business problem → solution

| Problem | How the tool addresses it |
|---|---|
| Complaints get lost | Every complaint is registered with a reference (`BA-2026-000042`). Lists for unassigned, overdue and awaiting-confirmation complaints |
| No central tracking | One database. Timeline of every status change, assignment, visit, estimate and confirmation |
| Resolved complaints return | Reopening within 30 days; repeat detection on the same system; recurring-complaints report |
| Little management visibility | Dashboard, SLA overdue alerts, escalation, technician workload, five CSV reports |
| Mixed coverage | Automatic Warranty / AMC / Paid / Manual-verification proposal, frozen on the complaint |
| Closed without the customer | Technicians can only mark *Resolved*. Closing needs a recorded customer acceptance |

## Features

- **Roles:** Service manager (admin), Service coordinator, Technician. Enforced on the backend for each route and each complaint.
- Customers, several properties per customer, installed systems, warranty and AMC contracts; search and filters.
- Complaint registration with a duplicate warning and an earlier-complaint panel (link or reopen, never auto-merge).
- Coverage evaluation and override with a reason; estimates and approval history; paid work blocked until approved.
- Assign, accept, reject, reassign (reason required); availability; workload.
- State machine with 9 statuses; every change recorded; optimistic locking (409 on conflicting edits).
- Visits (several per complaint) with diagnosis, work done, parts and follow-up.
- Customer confirmation (accepted, rejected or no response); close; reopen; cancel; escalate.
- Dashboard, timeline, configurable demo SLA targets, overdue alerts, reports with CSV export.
- **Forgot password** for every role: email link (15 minutes, single use), strength meter, other sessions signed out after a reset.
- **My profile** for every role: edit name, phone and bio; upload, replace or remove a profile photo; change password (signs out other sessions); role-specific work counts.

## Technology stack

| Layer | Choice |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4, shadcn/ui-style components on `radix-ui`, React Router 8 |
| Backend | Node.js 24+ LTS, Express 5, TypeScript, Zod 4, jose (JWT HS256), node:crypto scrypt, pino, helmet, express-rate-limit |
| Database | PostgreSQL 18, Prisma ORM 7 with `@prisma/adapter-pg` |
| Tooling | Docker Compose, ESLint 10, node:test and supertest, Mermaid |

Version notes are in `REQUIREMENTS.md`. Prisma 8 is still a release candidate, so the latest stable Prisma 7 is used. TypeScript is pinned to 6.x for tooling compatibility.

## Architecture

```
React SPA (Vercel) ──HTTPS/JSON──▶ Express API (Render) ──Prisma──▶ PostgreSQL
                                    routes → services → domain rules
                                    middleware: auth (JWT + RBAC), validation (Zod), errors, logging
```

It is a modular monolith. `backend/src/domain` holds the business rules (state machine, coverage, permissions, SLA) as pure functions with no framework dependency. They are unit-tested and reused everywhere. Prisma is the data-access layer, so there is no extra repository wrapper. Every multi-row change runs in one transaction with a `version` check.

## Folder structure

```
├── backend/
│   ├── prisma/  schema.prisma · migrations/ (hand-reviewed SQL incl. CHECKs) · seed.sql · tests/ (schema + seed verification)
│   └── src/     config/ · domain/ (rules + tests) · lib/ · middleware/ · modules/{complaints,customers,users,reports} · tests/ (API)
├── frontend/src/ components/ (shell, dialogs, charts, ui primitives) · lib/ (api, auth, types) · pages/ (12 pages)
├── docs/diagrams/  rendered state machine, process flow, ER diagram
├── docker-compose.yml · render.yaml · frontend/vercel.json
└── *.md  requirements, assumptions, process, edge cases, DB design, build prompt, API, tests, AI log, scope, interview prep
```

## Run locally

Prerequisites: Node 24+, Docker.

```bash
docker compose up -d                       # PostgreSQL 18 on 127.0.0.1:55432 (+ a test database)

cd backend
cp .env.example .env                       # set JWT_SECRET (32+ chars)
npm install
npx prisma generate                        # generate the Prisma client
npx prisma migrate deploy                  # create schema (applies every migration, incl. user_profile)
npm run db:seed                            # fictional demo data
npm run dev                                # API on http://localhost:4000

cd ../frontend
npm install
npm run dev                                # UI on http://localhost:5173 (proxies /api)
```

For an existing setup, check both database URLs in `backend/.env`. The bundled Docker database uses `127.0.0.1:55432`. A native PostgreSQL service on port 5432 can reject the Docker credentials with Prisma error P1000.

Reset the demo data with `npm run db:reset` (in `backend/`). It drops, migrates and seeds again.

## Testing

```bash
cd backend
npm run test:unit                          # domain + password tests (no DB)
PGHOST=127.0.0.1 PGPORT=55432 PGUSER=ba_app PGPASSWORD=ba_local_password npm run test:schema   # needs psql
PGHOST=127.0.0.1 PGPORT=55432 PGUSER=ba_app PGPASSWORD=ba_local_password npm run test:seed
PGHOST=127.0.0.1 PGPORT=55432 PGUSER=ba_app PGPASSWORD=ba_local_password bash prisma/tests/verify-profile-migration.sh
PGHOST=127.0.0.1 PGPORT=55432 PGUSER=ba_app PGPASSWORD=ba_local_password bash prisma/tests/verify-reset-migration.sh
# API integration tests (wipe the TEST database):
DATABASE_URL=postgresql://ba_app:ba_local_password@127.0.0.1:55432/ba_service_desk_v3_test npx prisma migrate deploy
TEST_DATABASE_URL=postgresql://ba_app:ba_local_password@127.0.0.1:55432/ba_service_desk_v3_test npm test
npm run typecheck && npm run lint
cd ../frontend && npm run build && npm run lint
```

## Demo credentials (fictional)

Every account uses the password **`Demo@12345`**.

| Role | Email |
|---|---|
| Service manager (admin) | `admin@ba-demo.test` |
| Coordinator | `coordinator@ba-demo.test`, `coordinator2@ba-demo.test` |
| Technician | `tech.vikram@ba-demo.test`, `tech.arjun@ba-demo.test`, `tech.neha@ba-demo.test`, `tech.sameer@ba-demo.test` (on leave) |

The seed holds 15 complaints covering every status: open, manual verification, paid awaiting approval, estimate rejected, urgent and escalated, rejected-then-reassigned, multiple visits, waiting for parts, awaiting confirmation, closed, reopened and cancelled.

## Password recovery (email)

Every role (service manager, coordinator, technician) can reset their own password from **Forgot password?** on the sign-in page. Administrators can still set a new password for a user from Technicians & users; nobody can ever view an existing password.

**Set up email** (in `backend/.env`):
1. **Gmail for development:**
   - Turn on 2-Step Verification on the Google account.
   - Create an App Password at https://myaccount.google.com/apppasswords.
   - Set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER=<the Gmail address>` and `SMTP_PASS=<the 16-character app password>`.
   - Set `SMTP_FROM="BA Service Desk <the Gmail address>"`.
2. **Production:** use your provider's SMTP settings (port 465 needs `SMTP_SECURE=true`). Set `FRONTEND_URL` to the https address of the frontend; links are built from it, never from the request.
3. Apply the migration: `npx prisma generate && npx prisma migrate deploy`. This adds the `password_reset_tokens` table and changes no existing data.
4. Restart the API. If only some SMTP values are set, it refuses to start and names the missing ones. If none are set, recovery is off and the page says to ask the service manager.

**How it works:**
- **Request:** `POST /api/auth/forgot-password` always answers with the same message, at the same speed. The token and email are handled after the response, so neither the reply nor its timing reveals whether an address is registered or disabled.
- **Token:** 32 random bytes from Node's crypto. Only its SHA-256 hash is stored. It expires after `PASSWORD_RESET_EXPIRY_MINUTES` (15 by default), works once, and asking again voids the previous link.
- **Reset:** the token is claimed atomically, so two simultaneous uses cannot both succeed. The password is hashed with the existing scrypt code, and `password_changed_at` is set, which signs out every existing session. Disabled accounts get the same "invalid link" answer.
- **Other password changes:** an admin reset or a self-service password change also voids outstanding reset links.
- **Rate limits:** 5 requests per 15 minutes per IP and 3 per hour per email address for reset requests; 10 per 15 minutes per IP for link checks and resets.
- **Logging:** tokens, links, email addresses and passwords are never logged. Email failures are logged as a reason only, and the user still sees the generic message.
- **Test safely:** use your own or a test inbox, never a customer's address. The demo accounts use `@ba-demo.test` addresses, which can't receive mail, so give a demo user your own address first if you want to see the email.

## Profile photos (storage)

| `AVATAR_STORAGE` | Where photos go | Use for |
|---|---|---|
| `cloudinary` | Your Cloudinary account, folder `CLOUDINARY_FOLDER`, via **signed** uploads from the API (no unsigned presets) | Production, and local development if you want photos to survive everywhere |
| `local` | `backend/UPLOAD_DIR/avatars/<random-uuid>.<ext>`, served at `/api/uploads/avatars/…` | Optional local development only. **Render's filesystem is wiped on every deploy** |

**Set up Cloudinary**
1. In the Cloudinary console, open Settings → API Keys and copy the cloud name, API key and API secret.
2. Put them in `backend/.env` (which is git-ignored, so never commit it):
   ```
   AVATAR_STORAGE=cloudinary
   CLOUDINARY_CLOUD_NAME=<cloud name>
   CLOUDINARY_API_KEY=<api key>
   CLOUDINARY_API_SECRET=<api secret>
   CLOUDINARY_FOLDER=ba-service-desk/avatars
   ```
3. Run `npm run cloudinary:check` in `backend/`. It does a real signed upload of a tiny test image, downloads it over HTTPS and deletes it, printing PASS or FAIL for each step. It never prints the key or secret.
4. Restart the API (`npm run dev`). If `AVATAR_STORAGE=cloudinary` and any credential is missing, the server refuses to start and names the missing variable.

**How an upload works:**
1. The browser crops the photo to a square, resizes it to 512 px and re-encodes it as WebP.
2. The API checks the real file content (JPEG, PNG or WebP that matches its declared type, 5 MB maximum, 32–8000 px).
3. The API uploads it to Cloudinary with a random public ID. Cloudinary crops and stores it as a 512 px WebP.
4. The API saves the HTTPS URL and the public ID on the user, and only then deletes the previous image.

If Cloudinary is down, the API returns 502 and the current photo stays. It never falls back to local disk. If the database update fails, the new image is deleted again. Old images are deleted by whichever provider holds them, so photos uploaded before a switch are cleaned up too. Photo changes are limited to 20 per 15 minutes per user.

**Moving existing local photos to Cloudinary** (only needed if photos were uploaded while `AVATAR_STORAGE=local`):
```bash
npm run avatars:migrate -- --dry-run      # list what would move; changes nothing
npm run avatars:migrate                   # upload, verify the URL, then switch each user; local files kept
npm run avatars:migrate -- --delete-local # same, and delete each local file after its switch is verified
```
The migration is safe to re-run. Users already on Cloudinary are skipped, and a failure leaves that user's photo as it was. Local photos keep displaying until they are migrated, because the local photo route stays active in both modes.

**Content Security Policy:** the frontend currently sends no CSP, so Cloudinary images load. If you add one (for example in `frontend/vercel.json`), include `img-src 'self' data: blob: https://res.cloudinary.com`.

## Deployment (prepared, not performed)

1. **Database and API on Render:** create a Blueprint from `render.yaml`. It provisions PostgreSQL 18 and the API. Builds run `prisma migrate deploy`. Seed once with `npm run db:seed` from the Render shell. Set `CORS_ORIGIN` and `FRONTEND_URL` to the Vercel URL and fill in the `SMTP_*` values (all `sync: false`, so they are never stored in git). `render.yaml` sets `AVATAR_STORAGE=cloudinary` and `CLOUDINARY_FOLDER`; enter `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` in the Render dashboard (they are marked `sync: false`, so they are never stored in git). Run `npm run cloudinary:check` from the Render shell once.
2. **Frontend on Vercel:** root directory `frontend`, framework Vite, env `VITE_API_URL=https://<render-service>.onrender.com`. `vercel.json` adds the SPA rewrite and security headers.
3. Smoke test: `GET /api/health`, then log in with each demo role.

## Known limitations

- The API, Prisma client, frontend build and integration tests have not been executed (see `TEST_REPORT.md`). Expect to fix small type or API mismatches on the first `npm install`.
- The JWT is stored in `sessionStorage`, which is cleared when the tab closes. This is simpler than cookies across the Vercel and Render domains, but more exposed to XSS. There are no refresh tokens.
- The duplicate check is a warning, not a lock. Two simultaneous registrations for the same system can both succeed (both are visible).
- SLA targets are wall-clock and do not pause while on hold (assumption).
- The dashboard trend counts complaints per day with subqueries. That is fine at this scale but would need an index or rollup at high volume.
- One complaint covers one system, and one lead technician is assigned at a time.
- Profile photos (local or Cloudinary) are public to anyone who has the exact random URL, because `<img>` tags cannot send the login token. They are not listed or guessable.
- Profile has no department, employee ID or skills fields (not in the data model). Email changes still go through the service manager (no verification flow yet).
- Password changes sign out other sessions by issue time, with 1-second precision. A token issued in the same second as the change keeps working until it expires.

## Future improvements

WhatsApp intake and notifications · customer portal with digital sign-off · attachments · SLA calendars and pause rules · skill- and area-based assignment · parts inventory · refresh tokens or SSO · audit-log viewer · PWA for technicians.

## Documents

`DESIGN_SYSTEM.md` (UI design decisions, incl. My Profile) · `REQUIREMENTS.md` · `ASSUMPTIONS.md` · `PROCESS_FLOW.md` · `EDGE_CASES.md` · `DATABASE_DESIGN.md` · `BUILD_PROMPT.md` · `API_DOCUMENTATION.md` · `TEST_REPORT.md` · `AI_REVIEW_LOG.md` · `SCOPE_AND_REFLECTION.md` · `INTERVIEW_PREPARATION.md`
