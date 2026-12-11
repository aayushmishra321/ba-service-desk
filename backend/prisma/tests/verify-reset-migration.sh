#!/usr/bin/env bash
# Applies all migrations up to the profile change plus the seed, snapshots the data, applies the
# password-reset migration and checks: nothing changed, and the new table's rules hold.
# Usage: PGHOST=localhost PGUSER=ba_app PGPASSWORD=... bash prisma/tests/verify-reset-migration.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=ba_reset_migration_check
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
trap '$P -d postgres -c "DROP DATABASE IF EXISTS $DB" >/dev/null' EXIT
$P -d $DB -f migrations/20261212000000_init/migration.sql >/dev/null
$P -d $DB -f seed.sql >/dev/null
$P -d $DB -f migrations/20261212170000_user_profile/migration.sql >/dev/null
before=$($P -d $DB -At -f tests/profile-snapshot.sql)
$P -d $DB -f migrations/20261213010000_password_reset_tokens/migration.sql
after=$($P -d $DB -At -f tests/profile-snapshot.sql)
pass=0; fail=0
ok() { echo "PASS $1"; pass=$((pass+1)); }
ko() { echo "FAIL $1"; fail=$((fail+1)); }
q() { $P -d $DB -At -c "$1"; }
try() { $P -d $DB -c "$1" >/dev/null 2>&1; }
U=$(q "select id from users where email='coordinator@ba-demo.test'")
H=$(printf 'x' | sha256sum | cut -c1-64)
[ "$before" = "$after" ] && ok "existing data unchanged ($after)" || ko "data changed: $before -> $after"
try "insert into password_reset_tokens (user_id, token_hash, expires_at) values ('$U', '$H', now() + interval '15 minutes')" && ok "valid token row accepted" || ko "valid row rejected"
! try "insert into password_reset_tokens (user_id, token_hash, expires_at) values ('$U', '$H', now() + interval '15 minutes')" && ok "duplicate token hash rejected (unique)" || ko "duplicate hash accepted"
! try "insert into password_reset_tokens (user_id, token_hash, expires_at) values ('$U', 'plain-token-not-a-hash', now() + interval '15 minutes')" && ok "non-hash value rejected (only SHA-256 hex allowed)" || ko "raw token accepted"
! try "insert into password_reset_tokens (user_id, token_hash, expires_at) values ('$U', '$(printf y | sha256sum | cut -c1-64)', now() - interval '1 minute')" && ok "expiry before creation rejected" || ko "bad expiry accepted"
! try "insert into password_reset_tokens (user_id, token_hash, expires_at) values ('00000000-0000-4000-8000-00000000dead', '$(printf z | sha256sum | cut -c1-64)', now() + interval '15 minutes')" && ok "unknown user rejected (foreign key)" || ko "orphan accepted"
idx=$(q "select count(*) from pg_indexes where tablename='password_reset_tokens' and indexname in ('password_reset_tokens_token_hash_key','password_reset_tokens_user_id_created_at_idx')")
[ "$idx" = 2 ] && ok "hash and (user_id, created_at) indexes exist" || ko "indexes missing ($idx)"
echo "$pass passed, $fail failed"; [ "$fail" = 0 ]
