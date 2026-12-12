# AI Review Log

This log records cases where AI-generated work (by Claude, the AI assistant that wrote this project) turned out wrong, incomplete or inconsistent, and was caught by a test, a tool or a review. Entries are added when the problem is found. None are reconstructed or invented afterwards.

> **Human review pending.** Every entry so far was caught by automated checks in the AI's own session. The assignment asks for a genuine instance that *you* observed. Before you submit, confirm that you agree with at least one entry below, or add your own from your review. Each entry lists the evidence so you can reproduce it.

---

## Entry 1: Index name longer than PostgreSQL's 63-character limit

- **Original suggestion.** The first migration I wrote included `CREATE INDEX "service_contracts_installed_system_id_contract_type_end_date_idx" …`, which is the name Prisma derives from `@@index([installedSystemId, contractType, endDate])`.
- **Problem.** That name is 64 characters, and PostgreSQL truncates identifiers to 63. The real index would have been named `…end_date_id`. The hand-written migration and the name Prisma expects would then differ, causing schema drift. `prisma migrate dev` could then propose a spurious migration, or fail to find the index.
- **How it was detected.** Applying the migration to a real PostgreSQL 16 server printed: `NOTICE: identifier "service_contracts_installed_system_id_contract_type_end_date_idx" will be truncated to "service_contracts_installed_system_id_contract_type_end_date_id"`.
- **Correction.** I gave the index an explicit short name in both places: `@@index([...], map: "service_contracts_system_type_end_idx")` in `schema.prisma`, and the same name in `migration.sql`.
- **Verification.** I re-applied the migration to a fresh database with no NOTICE. `prisma/tests/verify-schema.sh` passes 31/31. Still to do on a machine with network access: `npx prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --script` should print an empty migration.

---

## Entry 2: A successful technician rejection would have returned "404 Not Found"

- **Original suggestion.** In the first version of `complaints.routes.ts`, every action endpoint ran the action and then returned `svc.getComplaint(complaintId, user)`. In the first draft of `api.test.ts` I also wrote `assert.equal(r.status, 404, 'after rejecting, the technician no longer sees it')`. The test had absorbed the bug.
- **Problem.** When a technician rejects an assignment, the rejection is committed and `current_technician_id` becomes NULL. Reloading the complaint as that technician then fails the resource check (technicians see only their own complaints) and throws 404. The client receives an error for an action that succeeded, so the technician could retry or report a problem that doesn't exist.
- **How it was detected.** While writing the integration test for edge case 6, "technician rejects assignment", I asked what the technician's screen should show after a 404 and realised the response contradicted the committed state. This was a design review, not a test failure.
- **Correction.** I added `respondWithComplaint()`. It returns the refreshed complaint, or `200 { data: null, meta.message }` when the caller lost access because of their own action. All mutation routes use it. The test now expects 200 with `data: null`, then checks separately that the technician gets 404 when reading the complaint.
- **Verification.** **Not executed here.** The integration tests need `npm install` and a database, and package installs are blocked in this environment. Run `npm test` with `TEST_DATABASE_URL` set to confirm the case "technician rejecting an assignment returns the complaint to the queue". The frontend handles `data: null` by sending the technician back to "My assigned complaints".

## Entry 3: Missing profile photos would have returned "500 Internal Error"

- **Original suggestion.** For the My Profile feature I served locally stored photos with `express.static(dir, { fallthrough: false })`, intending "a missing file is a 404 and never reaches the auth middleware".
- **Problem.** With `fallthrough: false`, Express's static middleware passes a 404 (or a 403 for a path containing `..`) to the error handler as an `http-errors` object. Our `errorHandler` only recognised `AppError`, domain errors, JSON syntax errors and Prisma errors, so it would have answered a deleted or replaced photo, or a path-traversal attempt, with **500 "Something went wrong"** and an error-level log line. The result was still safe, since no file was served, but it was wrong and noisy, and the integration test I wrote (`/api/uploads/avatars/..%2F..%2Fpackage.json` expects 404) would have failed.
- **How it was detected.** While writing that test I traced what the error handler does with a non-`AppError` that has a `status`. This was a code review, not a test run.
- **Correction.** I switched the photo route to `fallthrough: true` with an explicit 404 handler directly after it. I also made `errorHandler` pass through any `http-errors` 4xx that is marked `expose`, so other client errors from Express or body-parser keep their correct status.
- **Verification.** Type-checked. **Not executed here:** the route test runs with `npm test` and `TEST_DATABASE_URL` once dependencies are installed.

## Entry 4: A copied `.env.example` would have stopped the API from starting

- **Original suggestion.** When I added Cloudinary support, I declared `CLOUDINARY_CLOUD_NAME: z.string().regex(...).optional()` (and similar for the key and secret), and put `CLOUDINARY_CLOUD_NAME=` with an empty value in `backend/.env.example`.
- **Problem.** A `KEY=` line in a `.env` file produces an empty string, not "unset". Zod's `.optional()` only skips `undefined`, so the empty string reached the regex and failed. Anyone who copied the example file, as the README says to, would have got "Invalid environment configuration" and no server, even with `AVATAR_STORAGE=local`.
- **How it was detected.** While adding the SMTP placeholders for password recovery, I asked what the validator does with `SMTP_HOST=` and traced the same path for the existing Cloudinary lines. This was a review, not a test failure.
- **Correction.** I added a `blankAsUnset()` wrapper that turns blank strings into `undefined` for every optional setting (Cloudinary and SMTP). I exported the schema and added `src/config/env.test.ts`, which parses a copied example file and checks the cross-field rules.
- **Verification.** ✅ Executed: 4 environment tests pass, and all 61 unit tests pass.
