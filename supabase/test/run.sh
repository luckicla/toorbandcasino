#!/usr/bin/env bash
# Prueba supabase/schema.sql contra un Postgres 16 local temporal (sin tocar nada fuera de /tmp).
# Uso: bash supabase/test/run.sh        (como root o como usuario normal)
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCHEMA="${SCHEMA:-$HERE/../schema.sql}"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
PGROOT="${PGROOT:-/tmp/pg}"
PGDATA="$PGROOT/data"
PGSOCK="${PGSOCK:-/tmp/pg-sock}"
PGPORT="${PGPORT:-54329}"

if [ "$(id -u)" = 0 ]; then AS=(runuser -u postgres --); else AS=(); fi
psql_() { "$PGBIN/psql" -X -q -v ON_ERROR_STOP=1 -h "$PGSOCK" -p "$PGPORT" -U postgres "$@"; }

if [ ! -f "$PGDATA/PG_VERSION" ]; then
  mkdir -p "$PGROOT" "$PGSOCK"
  [ "$(id -u)" = 0 ] && chown postgres "$PGROOT" "$PGSOCK"
  "${AS[@]}" "$PGBIN/initdb" -D "$PGDATA" -A trust -E UTF8 --locale=C.UTF-8 -U postgres >/dev/null
fi

STARTED=0
if ! "$PGBIN/pg_isready" -q -h "$PGSOCK" -p "$PGPORT"; then
  "${AS[@]}" "$PGBIN/pg_ctl" -D "$PGDATA" -l "$PGROOT/log" -w \
    -o "-c listen_addresses='' -c unix_socket_directories=$PGSOCK -p $PGPORT -c fsync=off" start >/dev/null
  STARTED=1
fi
cleanup() { [ "$STARTED" = 1 ] && "${AS[@]}" "$PGBIN/pg_ctl" -D "$PGDATA" -m fast stop >/dev/null || true; }
trap cleanup EXIT

apply() { # $1 = bd ; aplica schema.sql, falla si hay error, muestra solo avisos interesantes
  local out; out=$(psql_ -d "$1" -f "$SCHEMA" 2>&1) || { echo "$out"; echo "FALLO al aplicar schema.sql en $1"; exit 1; }
  echo "$out" | grep -Ev 'already exists, skipping|does not exist, skipping' || true
}

newdb() { # $1 = nombre, $2 = on|off (storage)
  psql_ -d postgres -c "drop database if exists $1" -c "create database $1"
  psql_ -d "$1" -v with_storage="$2" -f "$HERE/stubs.sql"
}

echo "== 1. Esquema sin storage (debe aplicarse sin errores, dos veces) =="
newdb tbc_nostorage off
apply tbc_nostorage
apply tbc_nostorage
psql_ -d tbc_nostorage -tAc "select 'ok: sin storage, trigger=' || count(*) from pg_trigger where tgname='on_auth_user_created'"

echo "== 2. Esquema completo, aplicado dos veces (idempotencia) =="
newdb tbc_test on
apply tbc_test
apply tbc_test

echo "== 3. Tests =="
TESTLOG=$(mktemp)
if ! psql_ -d tbc_test -f "$HERE/tests.sql" >"$TESTLOG" 2>&1; then
  grep -E 'ERROR|FAIL' "$TESTLOG" | head -5
  echo "FALLO en tests.sql (log completo: $TESTLOG)"; exit 1
fi
if [ "${VERBOSE:-0}" = 1 ]; then cat "$TESTLOG"; else grep 'TESTS OK' "$TESTLOG"; fi
grep -E 'WARNING|FAIL' "$TESTLOG" || true
rm -f "$TESTLOG"

echo "== 4. Reaplicar el esquema con datos: no debe perder nada =="
BEFORE=$(psql_ -d tbc_test -tAc "select (select count(*) from profiles)||'/'||(select count(*) from user_cards)||'/'||(select sum(balance) from profiles)")
apply tbc_test
AFTER=$(psql_ -d tbc_test -tAc "select (select count(*) from profiles)||'/'||(select count(*) from user_cards)||'/'||(select sum(balance) from profiles)")
[ "$BEFORE" = "$AFTER" ] || { echo "FALLO: los datos cambiaron al reaplicar ($BEFORE -> $AFTER)"; exit 1; }
echo "ok: datos intactos ($AFTER)"
echo
echo "RUN.SH OK"
