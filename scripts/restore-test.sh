#!/usr/bin/env bash
# Monthly restore test (CLAUDE.md §8): restore the newest backup into a throwaway Postgres container,
# compare row counts with the live database, record the result for the System health card.
# Needs: docker, age, psql, and the private age key in $AGE_IDENTITY (keep it off the server otherwise).
set -euo pipefail

[ -f /etc/galpanawa/backup.env ] && . /etc/galpanawa/backup.env
: "${DATABASE_URL:?DATABASE_URL is required}"
: "${AGE_IDENTITY:?AGE_IDENTITY is required (path to the private age key)}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/galpanawa}"
name="galpanawa-restore-test-$$"
work=$(mktemp -d)
trap 'docker rm -f "$name" >/dev/null 2>&1 || true; rm -rf "$work"' EXIT

record() { # ok note
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -c "
    INSERT INTO \"AppSetting\"(key, value, \"updatedAt\")
    VALUES ('restore.lastTest', jsonb_build_object('at', to_char(now() at time zone 'utc','YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"'), 'ok', $1, 'note', '$2'), now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, \"updatedAt\" = now();" || true
}
fail() { echo "restore test failed: $1" >&2; record false "$1"; exit 1; }

latest=$(ls -1t "$BACKUP_DIR"/daily/galpanawa-*.dump.age 2>/dev/null | head -n 1 || true)
[ -n "$latest" ] || fail "no backup found"
age -d -i "$AGE_IDENTITY" -o "$work/db.dump" "$latest" || fail "could not decrypt"

docker run -d --name "$name" -e POSTGRES_PASSWORD=restore -e POSTGRES_DB=restore postgres:16 >/dev/null
for _ in $(seq 1 30); do docker exec "$name" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 2; done
docker exec -i "$name" pg_restore -U postgres -d restore --no-owner < "$work/db.dump" || fail "pg_restore reported errors"

tables='"Student" "Enrolment" "ExamMark" "StudentAttendance" "AuditLog"'
mismatch=""
for t in $tables; do
  live=$(psql "$DATABASE_URL" -tAc "SELECT count(*) FROM $t")
  rest=$(docker exec "$name" psql -U postgres -d restore -tAc "SELECT count(*) FROM $t")
  # The live database may have grown since last night's dump, so only a restored count ABOVE live is wrong.
  [ "$rest" -le "$live" ] && [ "$rest" -gt 0 -o "$live" -eq 0 ] || mismatch="$mismatch $t(live=$live,restored=$rest)"
done
[ -z "$mismatch" ] || fail "row counts differ:$mismatch"
record true "restored $(basename "$latest"), row counts match"
echo "restore test passed"
