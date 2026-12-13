# BA Service Desk

I built this prototype for the Beyond Alliance problem-solving assignment. It gives a service coordinator one place to log phone and WhatsApp complaints, check warranty or AMC coverage, assign a technician, and follow up with the customer after a visit.

The main workflow is simple. The technician records the visit and marks the complaint Resolved. The coordinator follows up with the customer and normally closes it after acceptance. Complaints awaiting a reply stay visible. The app also tracks quotes, reassignments, overdue work and recurring issues.

A few rules are enforced by the API, not just the screens. A complaint closes only on a customer confirmation recorded after the latest fix, so an earlier acceptance never closes a reopened complaint. A technician can put work on hold only after accepting it. Paid work cannot start without an approved estimate, even if the coverage was changed after assignment.

## Run it locally

Use Node.js 24+ and Docker. Make sure Docker Desktop is running. From the project root, start PostgreSQL.

```powershell
docker compose up -d
cd backend
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Set a random `JWT_SECRET` of at least 32 characters in `backend/.env`. Then run:

```powershell
npm ci
npm run prisma:generate
npm run db:migrate
npm run db:seed
npm run dev
```

The Docker database listens on `127.0.0.1:55432`. If Prisma reports P1000 and the URL points to port 5432, check whether it is connecting to your system PostgreSQL service. Use the URL from `backend/.env.example` for the Docker setup.

In a second terminal, from the project root:

```powershell
cd frontend
npm ci
npm run dev
```

Open [the local app](http://localhost:5173). The API runs on [port 4000](http://localhost:4000/api/health). After seeding, use `coordinator@ba-demo.test`, `tech.arjun@ba-demo.test` or `admin@ba-demo.test`. The demo password is `Demo@12345`.

## What is in the project

- `frontend/` contains the React pages for complaints, customers, installed systems, contracts, reports and staff profiles.
- `backend/` contains the Express API, complaint rules and Prisma migrations for PostgreSQL.
- `docs/diagrams/` contains the process, status and database diagrams.

Profile photos can use local storage or Cloudinary. Password reset emails require SMTP and a frontend URL that points to the running UI. The environment example lists the settings for both features.

## Checks

The backend and frontend type checks, both lint runs, the frontend production build and all 105 backend tests passed against the Docker PostgreSQL database on 13 December 2026. To rerun the API tests, set `TEST_DATABASE_URL` to a disposable database, run `npx prisma migrate deploy` against it, then run `npm test` in `backend/`. The tests clear tables there.

To check the database connection, run `docker compose ps` and look for `healthy`, then `npx prisma migrate status` in `backend/`. It should say the schema is up to date.

## Assignment notes

[Questions and assumptions](ASSUMPTIONS.md) · [Process flow](PROCESS_FLOW.md) · [Edge cases](EDGE_CASES.md) · [Database design](DATABASE_DESIGN.md) · [Build prompt](BUILD_PROMPT.md) · [Scope and reflection](SCOPE_AND_REFLECTION.md)
