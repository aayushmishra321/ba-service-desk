#!/usr/bin/env bash
# Loads migration + seed into a throwaway database, then checks the seed against
# the domain rules and runs the dashboard's raw SQL. Needs psql and Node 22.18+.
# Usage: PGHOST=localhost PGPORT=5432 PGUSER=postgres ./prisma/tests/verify-seed.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=ba_seed_verify
PSQL=(psql -X -q -v ON_ERROR_STOP=1)
"${PSQL[@]}" -d postgres -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB" >/dev/null
"${PSQL[@]}" -d $DB -f prisma/migrations/20261212000000_init/migration.sql >/dev/null
"${PSQL[@]}" -d $DB -f prisma/seed.sql >/dev/null
echo "PASS  migration + seed applied without constraint violations"

NOW=$("${PSQL[@]}" -d $DB -tA -c "SELECT to_json(now())#>>'{}'")
OUT=$(mktemp)
# Overdue flag computed with the same predicate the API builds in sla.service.ts overdueWhere().
"${PSQL[@]}" -d $DB -tA -c "
SELECT json_agg(x ORDER BY x.created_at) FROM (
  SELECT c.id, c.reference, c.status, c.priority, c.created_at, c.first_responded_at, c.resolved_at,
    ( (c.first_responded_at IS NULL AND c.status NOT IN ('CLOSED','CANCELLED')
        AND c.created_at < now() - make_interval(mins => t.response_minutes))
      OR (c.status NOT IN ('RESOLVED','CLOSED','CANCELLED')
        AND c.created_at < now() - make_interval(mins => t.resolution_minutes)) ) AS sql_overdue,
    (SELECT json_agg(json_build_object('from', h.from_status, 'to', h.to_status, 'role', u.role, 'reason', h.reason) ORDER BY h.created_at, h.id)
       FROM complaint_status_history h JOIN users u ON u.id = h.changed_by WHERE h.complaint_id = c.id) AS history
  FROM complaints c JOIN sla_targets t ON t.priority = c.priority) x" > "$OUT"
node prisma/tests/verify-seed.ts "$OUT" "$NOW"

# Dashboard raw SQL (same text as reports.routes.ts, parameters inlined).
"${PSQL[@]}" -d $DB -tA -c "
SELECT 'avg_resolution_hours=' || round(AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600)::numeric, 1)
FROM complaints WHERE closed_at BETWEEN now() - interval '30 days' AND now() AND resolved_at IS NOT NULL"
"${PSQL[@]}" -d $DB -tA -c "
WITH days AS (
  SELECT generate_series((now() - interval '6 days') AT TIME ZONE 'Asia/Kolkata', now() AT TIME ZONE 'Asia/Kolkata', interval '1 day')::date AS day)
SELECT string_agg(to_char(d.day,'MM-DD') || ' c=' ||
  (SELECT COUNT(*) FROM complaints c WHERE (c.created_at AT TIME ZONE 'Asia/Kolkata')::date = d.day) || ' x=' ||
  (SELECT COUNT(*) FROM complaints c WHERE (c.closed_at AT TIME ZONE 'Asia/Kolkata')::date = d.day), ' | ' ORDER BY d.day)
FROM days d"
"${PSQL[@]}" -d postgres -c "DROP DATABASE $DB" >/dev/null
rm -f "$OUT"
