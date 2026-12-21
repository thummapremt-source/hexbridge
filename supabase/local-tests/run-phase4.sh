#!/bin/bash
# LOCAL TEST ONLY: needs a local PostgreSQL 15+ superuser (runs as the
# "postgres" OS user). Builds a throwaway database "hbtest" from the repo's
# SQL files, applies phase4-repeat-bids.sql, then runs the checks.
# It never connects to Supabase.
set -euo pipefail
R="$(cd "$(dirname "$0")/.." && pwd)"
T="$R/local-tests"
run() { su postgres -c "psql -X -q -v ON_ERROR_STOP=1 -d $1 -f -" < "$2"; }
run postgres "$T/00-supabase-stub.sql" >/dev/null
for f in profiles.sql local-tests/05-base-tables.sql messages.sql project-tier.sql \
         location-filtering.sql phase2-pricing-alignment.sql phase3-designer-trust.sql \
         admin-role-protection.sql floor-plans.sql project-admin-management.sql \
         security-phase1-fixes.sql phase1-drop-legacy-bids-policies.sql \
         phase4-repeat-bids.sql; do
  if ! out=$(run hbtest "$R/$f" 2>&1); then
    echo "$out" | grep -v NOTICE; echo "FAILED applying $f"; exit 1
  fi
  echo "applied $f"
done
run hbtest "$T/20-phase4-tests.sql" 2>&1 | sed 's/^psql:<stdin>:[0-9]*: //'
