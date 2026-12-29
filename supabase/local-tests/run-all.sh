#!/bin/bash
# LOCAL TEST ONLY: needs a local PostgreSQL 15+ superuser (runs as the
# "postgres" OS user). Builds a throwaway database "hbtest" from every repo
# SQL file in order, runs each phase's checks, and checks that Node and
# Postgres sign payment grants identically. It never connects to Supabase.
set -euo pipefail
R="$(cd "$(dirname "$0")/.." && pwd)"
T="$R/local-tests"
run() { su postgres -c "psql -X -q -v ON_ERROR_STOP=1 -d $1 -f -" < "$2"; }
check() {
  if ! out=$(run hbtest "$1" 2>&1); then
    echo "$out" | sed 's/^psql:<stdin>:[0-9]*: //'; echo "FAILED: $(basename "$1")"; exit 1
  fi
  echo "$out" | sed 's/^psql:<stdin>:[0-9]*: //' | grep -c 'NOTICE:  ok - ' | sed "s/^/$(basename "$1"): ok count /"
}
FILES="profiles.sql local-tests/05-base-tables.sql messages.sql project-tier.sql
  location-filtering.sql phase2-pricing-alignment.sql phase3-designer-trust.sql
  admin-role-protection.sql floor-plans.sql project-admin-management.sql
  security-phase1-fixes.sql phase1-drop-legacy-bids-policies.sql
  phase4-repeat-bids.sql phase5-homeowner-names-designers-only.sql
  phase6-messages-rls.sql local-tests/45-vault-pgcrypto-stub.sql
  phase7-payment-grant-signed.sql sarvam-phase0-usage.sql"
build() {
  run postgres "$T/00-supabase-stub.sql" >/dev/null 2>&1
  for f in $FILES; do
    if ! out=$(run hbtest "$R/$f" 2>&1); then
      echo "$out" | grep -v NOTICE; echo "FAILED applying $f"; exit 1
    fi
    [ "${1:-}" = verbose ] && echo "applied $f"
  done
  return 0
}
build verbose
# Phase 7 must be safe to apply twice.
run hbtest "$R/phase7-payment-grant-signed.sql" >/dev/null 2>&1 && echo "re-applied phase7-payment-grant-signed.sql"
run hbtest "$R/sarvam-phase0-usage.sql" >/dev/null 2>&1 && echo "re-applied sarvam-phase0-usage.sql"
# Each test file starts from a fresh database (they share test IDs).
for t in 20-phase4-tests.sql 30-phase5-tests.sql 40-phase6-tests.sql 50-phase7-tests.sql 60-sarvam-tests.sql; do build; check "$T/$t"; done
# Node and Postgres must produce the same voucher signature.
node_sig=$(cd "$R/.." && node --input-type=module -e "
  import { signGrant } from './lib/server/razorpayCredits.js'
  console.log(signGrant({ designerId: 'd7000000-0000-4000-8000-00000000000a', paymentId: 'pay_X1234567890', orderId: 'order_X1234567890',
    packageId: 'pro', credits: 25, amountPaise: 99900 }, 1766300000, 'local-test-secret-0123456789abcdef0123456789abcdef'))" 2>/dev/null)
pg_sig=$(su postgres -c "psql -X -At -d hbtest -c \"select encode(extensions.hmac(convert_to('hexbridge-grant-v1|d7000000-0000-4000-8000-00000000000a|pay_X1234567890|order_X1234567890|pro|25|99900|INR|1766300000','UTF8'), convert_to('local-test-secret-0123456789abcdef0123456789abcdef','UTF8'),'sha256'),'hex')\"")
if [ -n "$node_sig" ] && [ "$node_sig" = "$pg_sig" ]; then echo "node/postgres voucher signature: match"; else echo "node/postgres voucher signature: MISMATCH"; exit 1; fi
