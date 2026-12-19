#!/usr/bin/env bash
# Перевіряє міграцію вішліста на тимчасовій базі: двічі (міграцію можна запускати повторно), потім тести доступу.
# Потрібен локальний Postgres; адреса — у PGHOST/PGPORT/PGUSER (за замовчуванням локальний сервер).
set -euo pipefail
cd "$(dirname "$0")/.."
DB="wishlist_test_$$"
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
export PGOPTIONS="-c client_min_messages=warning"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/supabase_stub.sql
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/20261223000000_wishlist.sql
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/20261223000000_wishlist.sql
PGOPTIONS="-c client_min_messages=notice" psql -q -o /dev/null -v ON_ERROR_STOP=1 -d "$DB" -f tests/wishlist_db.sql 2>&1 | sed -E 's/^psql:[^ ]+ NOTICE:  //'
