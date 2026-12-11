#!/usr/bin/env bash
# Applies the original schema + seed, snapshots the data, applies the My Profile migration and
# checks that nothing changed and the new constraints work. Uses a throwaway database.
# Usage: PGHOST=localhost PGUSER=ba_app PGPASSWORD=... bash prisma/tests/verify-profile-migration.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=ba_profile_migration_check
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
trap '$P -d postgres -c "DROP DATABASE IF EXISTS $DB" >/dev/null' EXIT
$P -d $DB -f migrations/20261212000000_init/migration.sql >/dev/null
$P -d $DB -f seed.sql >/dev/null
before=$($P -d $DB -At -f tests/profile-snapshot.sql)
$P -d $DB -f migrations/20261212170000_user_profile/migration.sql
after=$($P -d $DB -At -f tests/profile-snapshot.sql)
pass=0; fail=0
ok() { echo "PASS $1"; pass=$((pass+1)); }
ko() { echo "FAIL $1"; fail=$((fail+1)); }
[ "$before" = "$after" ] && ok "existing users, complaints, customers and history unchanged ($after)" || ko "data changed: $before -> $after"
nulls=$($P -d $DB -At -c "select count(*) from users where phone is null and bio is null and avatar_url is null and password_changed_at is null")
total=$($P -d $DB -At -c "select count(*) from users")
[ "$nulls" = "$total" ] && ok "new columns are empty for all $total existing users" || ko "new columns not empty"
$P -d $DB -c "update users set phone='+91 98200 12345' where email='admin@ba-demo.test'" && ok "valid phone accepted" || ko "valid phone rejected"
! $P -d $DB -c "update users set phone='call me' where email='admin@ba-demo.test'" 2>/dev/null && ok "invalid phone rejected" || ko "invalid phone accepted"
! $P -d $DB -c "update users set avatar_url='/x.webp' where email='admin@ba-demo.test'" 2>/dev/null && ok "avatar URL without storage key rejected" || ko "URL without key accepted"
! $P -d $DB -c "update users set bio=repeat('a',281) where email='admin@ba-demo.test'" 2>/dev/null && ok "281-character bio rejected" || ko "long bio accepted"
echo "$pass passed, $fail failed"; [ "$fail" = 0 ]
