#!/usr/bin/env bash
# Nightly encrypted backup (CLAUDE.md §8). Run from cron at 01:00 Asia/Colombo.
# Needs: pg_dump, age, rclone (remotes "r2" and "drive"), psql. Config comes from /etc/galpanawa/backup.env or the environment.
set -euo pipefail

[ -f /etc/galpanawa/backup.env ] && . /etc/galpanawa/backup.env
: "${DATABASE_URL:?DATABASE_URL is required}"
: "${AGE_RECIPIENTS:?AGE_RECIPIENTS is required (file with public keys: developer + Principal)}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/galpanawa}"
R2_REMOTE="${R2_REMOTE:-r2:galpanawa-backups}"
DRIVE_REMOTE="${DRIVE_REMOTE:-drive:galpanawa-backups}"
FILES_DIR="${FILES_DIR:-}"   # photos / certificate files, if kept on disk

stamp=$(TZ=Asia/Colombo date +%Y-%m-%d)
dow=$(TZ=Asia/Colombo date +%u)   # 7 = Sunday
dom=$(TZ=Asia/Colombo date +%d)
mon=$(TZ=Asia/Colombo date +%m)
mkdir -p "$BACKUP_DIR/daily" "$BACKUP_DIR/weekly"

# Keep the newest $2 files matching pattern in dir $1.
prune_keep_newest() { # dir pattern keep
  ls -1t "$1"/$2 2>/dev/null | tail -n +"$(($3 + 1))" | while read -r f; do rm -f -- "$f"; done
}

record() { # ok(true|false) note locations-json bytes
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -c "
    INSERT INTO \"AppSetting\"(key, value, \"updatedAt\")
    VALUES ('backup.last', jsonb_build_object('at', to_char(now() at time zone 'utc','YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"'), 'ok', $1, 'note', '$2', 'locations', '$3'::jsonb, 'bytes', $4), now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, \"updatedAt\" = now();" || true
}

fail() { echo "backup failed: $1" >&2; record false "$1" '[]' 0; exit 1; }

out="$BACKUP_DIR/daily/galpanawa-$stamp.dump.age"
tmp="$out.partial"
pg_dump -Fc --no-owner "$DATABASE_URL" | age -R "$AGE_RECIPIENTS" -o "$tmp" || fail "pg_dump or encryption"
mv "$tmp" "$out"
bytes=$(stat -c %s "$out")
[ "$bytes" -gt 1024 ] || fail "dump is suspiciously small"

if [ -n "$FILES_DIR" ] && [ -d "$FILES_DIR" ]; then
  tar -C "$FILES_DIR" -cf - . | age -R "$AGE_RECIPIENTS" -o "$BACKUP_DIR/daily/files-$stamp.tar.age" || fail "files archive"
fi

[ "$dow" = 7 ] && cp "$out" "$BACKUP_DIR/weekly/galpanawa-$stamp.dump.age"
prune_keep_newest "$BACKUP_DIR/daily" 'galpanawa-*.dump.age' 7
prune_keep_newest "$BACKUP_DIR/daily" 'files-*.tar.age' 7
prune_keep_newest "$BACKUP_DIR/weekly" 'galpanawa-*.dump.age' 4

locations='["vm"]'
note=""

# Cloudflare R2: daily copy; a monthly (1st) and a yearly (1 Jan) copy are never pruned.
if rclone copyto "$out" "$R2_REMOTE/daily/galpanawa-$stamp.dump.age"; then
  locations='["vm","r2"]'
  [ "$dom" = 01 ] && rclone copyto "$out" "$R2_REMOTE/monthly/galpanawa-$stamp.dump.age"
  [ "$dom" = 01 ] && [ "$mon" = 01 ] && rclone copyto "$out" "$R2_REMOTE/yearly/galpanawa-$stamp.dump.age"
  # R2 retention: 14 daily, 12 monthly. Yearly is kept forever.
  rclone lsf "$R2_REMOTE/daily" 2>/dev/null | sort | head -n -14 | while read -r f; do rclone deletefile "$R2_REMOTE/daily/$f"; done
  rclone lsf "$R2_REMOTE/monthly" 2>/dev/null | sort | head -n -12 | while read -r f; do rclone deletefile "$R2_REMOTE/monthly/$f"; done
else
  note="R2 upload failed"
fi

# School Google Drive: weekly (Sunday).
if [ "$dow" = 7 ]; then
  if rclone copyto "$out" "$DRIVE_REMOTE/galpanawa-$stamp.dump.age"; then
    locations="${locations%]},\"drive\"]"
  else
    note="${note:+$note; }Drive upload failed"
  fi
fi

record true "$note" "$locations" "$bytes"
echo "backup ok: $out ($bytes bytes) $locations ${note}"
