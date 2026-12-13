# 6. Scope and reflection

## What I put in version 1

I started with the coordinator's job. They need one place to record the complaint, see who owns it, find out whether the visit is chargeable and follow up with the customer. The prototype covers customer and system records, warranty and AMC checks, estimates, assignments, visits, customer confirmation, and a dashboard for overdue and repeat work. Staff accounts also have profile and password recovery features.

I left WhatsApp integration, a customer portal, automatic dispatch, inventory and billing for later. The coordinator can already capture the information from a call or chat, so version 1 can be tried without changing how customers get in touch. I'd revisit dispatch after learning how the team balances availability, skill and travel.

## What I learned

I originally thought of this as a ticket tracker. The two places where the workflow needed more care were deciding who pays and deciding when the work is really finished. Keeping Resolved and Closed separate gives the coordinator a follow-up list. Keeping the coverage decision on the complaint gives them something to refer back to when a customer asks about an old charge.

## Reviewing an AI-generated migration

The initial AI-generated migration used a 64-character index name. The project review log records a PostgreSQL notice that the name had been cut to 63 characters. That could leave Prisma expecting a different name from the one PostgreSQL created. The fix was to use `service_contracts_system_type_end_idx` in both the schema and migration. A repeat check on a temporary table reproduced the warning, and a query against the migrated database confirmed that the shorter name was present.
