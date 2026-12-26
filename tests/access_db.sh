#!/usr/bin/env bash
# Усі міграції на тимчасовій базі локального Postgres, потім: ізоляція двох користувачів у кожній таблиці,
# права на запрошення і повне видалення акаунта. Адреса бази — у PGHOST/PGPORT/PGUSER.
set -euo pipefail
cd "$(dirname "$0")/.."
DB="access_test_$$"
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
export PGOPTIONS="-c client_min_messages=warning"
run() { psql -q -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
run -f tests/supabase_stub.sql
run -c "alter table auth.users add column created_at timestamptz not null default now()" \
    -c "do \$\$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if; end \$\$" \
    -c "insert into auth.users values ('00000000-0000-0000-0000-00000000000a', '2026-01-01'), ('00000000-0000-0000-0000-00000000000b', '2026-02-01')"
for f in supabase/migrations/*.sql; do run -f "$f"; done
run -f supabase/migrations/20261225000000_access.sql
run -f supabase/migrations/20261227000000_supplies.sql
PGOPTIONS="-c client_min_messages=notice" run -o /dev/null -f tests/access_db.sql 2>&1 | sed -E 's/^psql:[^ ]+ NOTICE:  //'
