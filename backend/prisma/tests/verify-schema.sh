#!/usr/bin/env bash
# Verifies the migration against a real PostgreSQL server:
# constraints, reference generation, one-active-assignment rule,
# transaction rollback and optimistic-lock behaviour under concurrency.
#
# Usage: PGHOST=localhost PGPORT=5432 PGUSER=postgres ./prisma/tests/verify-schema.sh
# Creates and drops a throwaway database named ba_schema_verify.
set -uo pipefail
cd "$(dirname "$0")/../.."
DB=ba_schema_verify
PSQL=(psql -X -q -v ON_ERROR_STOP=1)
pass=0; fail=0

"${PSQL[@]}" -d postgres -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB" >/dev/null
"${PSQL[@]}" -d $DB -f prisma/migrations/20261212000000_init/migration.sql >/dev/null 2>&1 \
  || { echo "FAIL: migration did not apply"; exit 1; }

q() { "${PSQL[@]}" -d $DB -tA -c "$1" 2>&1; }
ok()   { if out=$(q "$2"); then echo "PASS  $1"; pass=$((pass+1)); else echo "FAIL  $1 -> $out"; fail=$((fail+1)); fi; }
bad()  { if out=$(q "$2"); then echo "FAIL  $1 (expected rejection, got success)"; fail=$((fail+1));
         elif grep -q "$3" <<<"$out"; then echo "PASS  $1 (rejected: $3)"; pass=$((pass+1));
         else echo "FAIL  $1 -> unexpected error: $out"; fail=$((fail+1)); fi; }
eq()   { out=$(q "$2"); if [[ "$out" == "$3" ]]; then echo "PASS  $1"; pass=$((pass+1)); else echo "FAIL  $1 (expected '$3', got '$out')"; fail=$((fail+1)); fi; }

# ---- fixtures ----
q "INSERT INTO users(id,name,email,password_hash,role,availability,updated_at) VALUES
 ('00000000-0000-0000-0000-000000000001','Admin','admin@demo.local','x','ADMIN',NULL,now()),
 ('00000000-0000-0000-0000-000000000002','Tech A','tech.a@demo.local','x','TECHNICIAN','AVAILABLE',now()),
 ('00000000-0000-0000-0000-000000000003','Tech B','tech.b@demo.local','x','TECHNICIAN','AVAILABLE',now());
 INSERT INTO customers(id,name,phone,created_by,updated_at) VALUES ('10000000-0000-0000-0000-000000000001','Demo Customer','+919800000001','00000000-0000-0000-0000-000000000001',now());
 INSERT INTO properties(id,customer_id,label,address_line,city,updated_at) VALUES ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Home','1 Demo Road','Mumbai',now());
 INSERT INTO installed_systems(id,property_id,system_type,name,updated_at) VALUES ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','LIGHTING_AUTOMATION','Lighting',now());" >/dev/null

C="INSERT INTO complaints(id,installed_system_id,source,category,description,priority,coverage_classification,coverage_evaluated_at,coverage_evaluated_by,created_by,updated_at)"
SYS="'30000000-0000-0000-0000-000000000001'"; ADM="'00000000-0000-0000-0000-000000000001'"
ok  "valid complaint inserts with generated reference" "$C VALUES ('40000000-0000-0000-0000-000000000001',$SYS,'PHONE','NOT_WORKING','Lights off','HIGH','PAID_SERVICE',now(),$ADM,$ADM,now())"
eq  "reference format BA-YYYY-NNNNNN" "SELECT reference ~ '^BA-[0-9]{4}-[0-9]{6}\$' FROM complaints LIMIT 1" "t"
ok  "second complaint gets a distinct reference" "$C VALUES ('40000000-0000-0000-0000-000000000002',$SYS,'WHATSAPP','CONNECTIVITY','App offline','LOW','PAID_SERVICE',now(),$ADM,$ADM,now())"
eq  "references are unique" "SELECT count(DISTINCT reference) FROM complaints" "2"

# ---- CHECK constraints ----
bad "contract end before start rejected" "INSERT INTO service_contracts(installed_system_id,contract_type,start_date,end_date,created_by,updated_at) VALUES ($SYS,'AMC','2026-05-01','2026-04-01',$ADM,now())" "service_contracts_dates_chk"
bad "negative estimate rejected" "INSERT INTO service_approvals(complaint_id,estimated_amount,description,requested_by) VALUES ('40000000-0000-0000-0000-000000000001',-5,'x',$ADM)" "service_approvals_amount_chk"
bad "bad phone rejected" "INSERT INTO customers(name,phone,created_by,updated_at) VALUES ('X','abc',$ADM,now())" "customers_phone_format_chk"
bad "duplicate customer phone rejected" "INSERT INTO customers(name,phone,created_by,updated_at) VALUES ('X','+919800000001',$ADM,now())" "customers_phone_key"
bad "uppercase email rejected" "INSERT INTO users(name,email,password_hash,role,updated_at) VALUES ('X','A@B.COM','x','ADMIN',now())" "users_email_lowercase_chk"
bad "technician without availability rejected" "INSERT INTO users(name,email,password_hash,role,updated_at) VALUES ('X','t@x.local','x','TECHNICIAN',now())" "users_availability_only_technicians_chk"
bad "ON_HOLD without hold reason rejected" "UPDATE complaints SET status='ON_HOLD' WHERE id='40000000-0000-0000-0000-000000000001'" "complaints_hold_reason_chk"
bad "CLOSED without closed_at rejected" "UPDATE complaints SET status='CLOSED' WHERE id='40000000-0000-0000-0000-000000000001'" "complaints_closed_at_chk"
bad "CANCELLED without reason rejected" "UPDATE complaints SET status='CANCELLED', cancelled_at=now() WHERE id='40000000-0000-0000-0000-000000000001'" "complaints_cancelled_chk"
bad "ASSIGNED without technician rejected" "UPDATE complaints SET status='ASSIGNED' WHERE id='40000000-0000-0000-0000-000000000001'" "complaints_technician_required_chk"
bad "UNDER_WARRANTY without contract snapshot rejected" "UPDATE complaints SET coverage_classification='UNDER_WARRANTY' WHERE id='40000000-0000-0000-0000-000000000001'" "complaints_coverage_snapshot_chk"
bad "complaint cannot relate to itself" "UPDATE complaints SET related_complaint_id=id WHERE id='40000000-0000-0000-0000-000000000001'" "complaints_not_self_related_chk"
bad "non-existent system rejected (FK)" "$C VALUES (gen_random_uuid(),gen_random_uuid(),'PHONE','OTHER','x','LOW','PAID_SERVICE',now(),$ADM,$ADM,now())" "complaints_installed_system_id_fkey"
bad "deleting a customer with properties blocked" "DELETE FROM customers WHERE id='10000000-0000-0000-0000-000000000001'" "properties_customer_id_fkey"
bad "SLA resolution shorter than response rejected" "INSERT INTO sla_targets VALUES ('LOW',60,30,now())" "sla_targets_positive_chk"

# ---- one active assignment / one pending estimate ----
A="INSERT INTO complaint_assignments(complaint_id,technician_id,assigned_by) VALUES ('40000000-0000-0000-0000-000000000001'"
ok  "first active assignment allowed" "$A,'00000000-0000-0000-0000-000000000002',$ADM)"
bad "second concurrent active assignment rejected" "$A,'00000000-0000-0000-0000-000000000003',$ADM)" "complaint_assignments_complaint_id_active_flag_key"
ok  "ending assignment (flag NULL) then new one allowed" "BEGIN; UPDATE complaint_assignments SET status='REMOVED', active_flag=NULL, ended_at=now(), end_reason='Tech on leave' WHERE active_flag; $A,'00000000-0000-0000-0000-000000000003',$ADM); COMMIT;"
eq  "assignment history keeps both rows" "SELECT count(*) FROM complaint_assignments WHERE complaint_id='40000000-0000-0000-0000-000000000001'" "2"
bad "REJECTED assignment requires reason" "UPDATE complaint_assignments SET status='REJECTED', active_flag=NULL WHERE active_flag" "complaint_assignments_reject_reason_chk"
bad "active flag must match status" "UPDATE complaint_assignments SET status='COMPLETED' WHERE active_flag" "complaint_assignments_active_status_chk"
E="INSERT INTO service_approvals(complaint_id,estimated_amount,description,requested_by) VALUES ('40000000-0000-0000-0000-000000000001'"
ok  "pending estimate allowed" "$E,4500,'Replace keypad',$ADM)"
bad "second pending estimate rejected" "$E,5000,'Revised',$ADM)" "service_approvals_complaint_id_pending_flag_key"
bad "decision without method/recorder rejected" "UPDATE service_approvals SET status='APPROVED', pending_flag=NULL WHERE pending_flag" "service_approvals_decision_chk"

# ---- transaction atomicity ----
q "BEGIN; UPDATE complaints SET status='CLOSED', closed_at=now(), version=version+1 WHERE id='40000000-0000-0000-0000-000000000002';
   INSERT INTO complaint_status_history(complaint_id,from_status,to_status,changed_by) VALUES ('40000000-0000-0000-0000-000000000002','OPEN','CLOSED','99999999-9999-9999-9999-999999999999'); COMMIT;" >/dev/null 2>&1
eq  "failed history insert rolls back status change" "SELECT status||'/'||version FROM complaints WHERE id='40000000-0000-0000-0000-000000000002'" "OPEN/1"

# ---- optimistic locking under real concurrency ----
U="UPDATE complaints SET priority='URGENT', version=version+1 WHERE id='40000000-0000-0000-0000-000000000002' AND version=1"
( "${PSQL[@]}" -d $DB -tA -c "BEGIN; $U; SELECT pg_sleep(1.5); COMMIT;" >/tmp/ba_lock_a.out 2>&1 ) &
sleep 0.5
outB=$(psql -X -d $DB -c "$U" 2>&1)   # blocks on row lock, then re-checks WHERE
wait
if grep -q "UPDATE 0" <<<"$outB"; then echo "PASS  stale-version writer updates 0 rows after concurrent commit (-> API 409)"; pass=$((pass+1));
else echo "FAIL  concurrent writer output: $outB"; fail=$((fail+1)); fi
eq  "only one concurrent update applied" "SELECT version FROM complaints WHERE id='40000000-0000-0000-0000-000000000002'" "2"

"${PSQL[@]}" -d postgres -c "DROP DATABASE $DB" >/dev/null
echo "----"; echo "schema verification: $pass passed, $fail failed"
[[ $fail -eq 0 ]]
