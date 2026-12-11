# Backups and recovery

Written so a stranger can rebuild the whole system on a fresh free VM, or on the Neon fallback, in under an hour. The student data is about children: treat every dump as sensitive.

## What is backed up

| What | How | Where | Kept |
|---|---|---|---|
| Database | `pg_dump -Fc`, encrypted with `age` before it leaves the VM | VM: `/var/backups/galpanawa` | 7 daily + 4 weekly |
| Same dump | `rclone` | Cloudflare R2 bucket | 14 daily + 12 monthly + one per year, forever |
| Same dump (Sundays) | `rclone` | School-owned Google Drive | all weekly copies (prune by hand yearly) |
| Uploaded files (photos, issued certificates), if kept on disk | `tar` then `age` | VM and R2 | same as the database |

`scripts/backup.sh` does all of it and records the result in the database. The System health card (Settings > System) shows the time of the last backup and goes red after 26 hours.

## One-time setup on the VM

1. Install: `postgresql-client-16`, `age`, `rclone`, `docker`.
2. Make an age key pair **on the developer's own computer**, not on the VM:
   `age-keygen -o galpanawa-backup.key` (prints the public key).
   Keep the private key offline in **two** places: the developer and the Principal (sealed paper copy or the Principal's own password manager). The VM only ever holds the public key. Put the public keys (developer's and Principal's, one per line) in `/etc/galpanawa/age-recipients.txt`.
3. `rclone config`: create remotes named `r2` (Cloudflare R2, S3 type) and `drive` (Google Drive, signed in with the **school's** account, not the developer's).
4. Create `/etc/galpanawa/backup.env` (mode 600):
   ```
   DATABASE_URL=postgresql://galpanawa:PASSWORD@localhost:5432/galpanawa_mmv
   AGE_RECIPIENTS=/etc/galpanawa/age-recipients.txt
   R2_REMOTE=r2:galpanawa-backups
   DRIVE_REMOTE=drive:galpanawa-backups
   ```
   `DATABASE_URL` for psql must be a plain URL without `?schema=public`, and the password must be URL-safe. To reach Postgres from the host, run the db container with `127.0.0.1:5432:5432` published (loopback only) or run the script through `docker compose exec`.
5. Cron (timezone Asia/Colombo): `0 1 * * *  /opt/galpanawa/scripts/backup.sh >> /var/log/galpanawa-backup.log 2>&1`
6. Monthly, on the 2nd: `0 3 2 * *  AGE_IDENTITY=/path/to/key /opt/galpanawa/scripts/restore-test.sh`. The private key is only mounted for this job: copy it to the VM for the test and delete it afterwards, or run the test from the developer's computer.
7. Uptime alert: add the site URL to UptimeRobot (free).

## Monthly restore test

`scripts/restore-test.sh` decrypts the newest dump, restores it into a throwaway `postgres:16` container, compares row counts of the main tables with the live database, then deletes the container. The result appears on the System health card (red after 35 days). A backup that has never been restored is not a backup.

## Rebuilding from nothing (target: under one hour)

You need: the code (GitHub), one backup file, and the age private key.

1. **Get the newest backup.** Cloudflare R2 (`daily/` or `monthly/`) or the school's Google Drive.
2. **Decrypt:** `age -d -i galpanawa-backup.key -o galpanawa.dump galpanawa-2026-12-11.dump.age`
3. **Option A, a new free VM.**
   - Follow `docs/deploy.md` up to `docker compose ... up -d db`.
   - Restore: `docker compose -f compose.prod.yml exec -T db pg_restore -U galpanawa -d galpanawa_mmv --clean --if-exists --no-owner < galpanawa.dump`
   - Start the rest: `docker compose -f compose.prod.yml --env-file .env.production up -d --build`
   - Point the Cloudflare Tunnel (new token) at the new VM.
4. **Option B, Neon Free fallback.** Create a Neon project, copy its connection string, then
   `pg_restore --no-owner -d "NEON_CONNECTION_STRING" galpanawa.dump`.
   Deploy the app to any free Node host (or run `npm run build && npm start`) with `DATABASE_URL` set to the Neon string. `DATABASE_URL` is the only coupling.
5. **Check:** sign in as the Principal, open Settings > System and compare the row counts with the last restore test; search for a known student.
6. Run `scripts/backup.sh` once to start the chain again.

## Rules

- Never put dumps, keys or `.env` files in GitHub.
- If the age private key is lost, every backup is unreadable. Check twice a year that both holders can find theirs.
- Free-tier limits change. Once a year check the R2 free allowance and the Drive space.
