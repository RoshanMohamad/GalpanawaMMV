# Deploying on a free VM (Cloudflare Tunnel, no open ports)

This is the plan in CLAUDE.md §2a. Nothing here has been run on a real VM yet: do a rehearsal with fake data first.

## What runs

`docker compose -f compose.prod.yml` starts: `db` (Postgres 16, named volume, no published port), `migrate` (one-shot `prisma migrate deploy`), `app` (Next.js standalone), `caddy` (headers, compression) and `cloudflared` (the only link to the internet).

## Steps

1. **VM.** Oracle Cloud Always Free Ampere (arm64) with Ubuntu, or any other free VM. Install Docker. Close all inbound ports except SSH from your own IP.
2. **Domain.** Add the school's domain to Cloudflare (free). If the school has none, ask (CLAUDE.md §10 question 10).
3. **Tunnel.** Cloudflare Zero Trust > Networks > Tunnels > create a tunnel, copy its token. Add a public hostname (e.g. `school.example.lk`) with service `http://caddy:80`.
4. **Code.** `git clone` the private repo to `/opt/galpanawa`.
5. **Secrets.** `cp .env.production.example .env.production`, set a long random `POSTGRES_PASSWORD` (letters and digits only) and the tunnel token. Never commit this file.
6. **Start.** `docker compose -f compose.prod.yml --env-file .env.production up -d --build`. The first build on a small VM takes several minutes.
7. **First users.** Run the seed once for the reference data and the starter accounts (`npm run db:seed` needs Node; on the VM use a throwaway container: `docker compose -f compose.prod.yml run --rm --entrypoint sh migrate -c "npx prisma db seed"`). It prints temporary passwords once; every account must change its password at first sign-in. **Never run `db:seed-demo` in production.**
8. **Backups.** Set up `docs/backup.md` straight away and run `scripts/backup.sh` and `scripts/restore-test.sh` by hand once.
9. **Updates.** `git pull && docker compose -f compose.prod.yml --env-file .env.production up -d --build` (the `migrate` step runs automatically before the app starts).

## Notes

- The images are built on the VM, so they match its CPU (arm64 or amd64).
- Vercel Hobby is for non-commercial use only and cannot host the Postgres database, so it is not used here (see CLAUDE.md §2a).
- Timezone is Asia/Colombo for the app and the database containers; set the host timezone too so cron runs at 01:00 local time.
