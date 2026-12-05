# StudyDesk

A personal, single-user dashboard for one student: courses, assignments and grades entered by hand, and daily push Reminders for assignments due today. It is self-hosted with Docker on a home server, reached only over a private Tailscale network, and installed as an app (PWA) on the student's own devices. It is not multi-tenant. Everything requires a username and password login, on top of the private network.

Built with Next.js, Prisma 7 + Postgres, NextAuth (username and password) and Web Push. Domain terms are defined in [CONTEXT.md](CONTEXT.md), decisions in [docs/adr/](docs/adr/), and code conventions in [CLAUDE.md](CLAUDE.md).

## Local development

```bash
npm ci
cp .env.example .env              # then fill in what you need (see Configuration)
npx prisma generate               # generates src/generated/prisma
npx prisma dev -d                 # local Postgres (no Docker needed); see CLAUDE.md
npx prisma migrate deploy         # or `npx prisma db push` while iterating on the schema
npx tsx --env-file=.env cli/account.ts user:create <username>   # required: the app needs a login (and AUTH_SECRET)
npm run dev
```

Checks: `npx tsc --noEmit`, `npm run lint`, `npm run test`, `npm run build`. Some tests use a live database (all migrations applied); run them against a scratch database, not your real data. See CLAUDE.md.

## Install and operate (Docker)

Prerequisites on the home server: Docker with Compose, a Postgres database that runs as its own container, and Tailscale installed on the host (not in a container).

1. **Network and database.** `docker-compose.yml` does not define Postgres. Its services join the external Docker network `database-network` (`docker network create database-network` if it doesn't exist) and reach your separate Postgres container over it. Create an empty database there first, owned by a user that is a superuser or has `CREATEROLE` ([docs/deployment/database-roles.md](docs/deployment/database-roles.md)).
2. **Configure.** Copy `.env.example` to `.env` next to `docker-compose.yml` and fill it in (table below). Never commit `.env`.
3. **Build and run.**

   ```bash
   docker compose up -d --build
   docker compose logs migrate     # expect "All migrations have been successfully applied."
   docker compose logs role-password   # expect "app_runtime password set."
   curl -sI http://127.0.0.1:3000/api/health   # 200
   ```

   This starts three services from one image build: `migrate` (one-shot `prisma migrate deploy`), `app` (the web app, published on `127.0.0.1:3000` only) and `worker` (background jobs), plus the one-shot `role-password` (official Postgres image). They run in order: `migrate`, `role-password`, then `app` and `worker`, which connect as a user that can't change the schema.
4. **Serve it over HTTPS on the tailnet** with `tailscale serve`, set `AUTH_URL` to match, and confirm Funnel is off. Follow [docs/deployment/tailnet-https.md](docs/deployment/tailnet-https.md). Do not open port 3000 to the LAN or the internet and never use Tailscale Funnel.
5. **Create your account** (the app can't be used without one) and sign in at `/login`: `docker compose run --rm worker npx tsx cli/account.ts user:create <username>`. See [docs/deployment/accounts.md](docs/deployment/accounts.md).
6. **Generate the VAPID keys once** for push Reminders and put them in `.env`. Keep them stable: changing them silently breaks every enabled device. See [docs/deployment/push-notifications.md](docs/deployment/push-notifications.md).
7. **Install the app on your devices** (iPhone Safari Home Screen, Brave or Edge on desktop) and enable Reminders from Settings: [docs/deployment/install-pwa.md](docs/deployment/install-pwa.md).
8. **Run the manual verification checklist** once on real devices: [docs/deployment/manual-verification.md](docs/deployment/manual-verification.md).

### Configuration

All variables live in `.env`; `docker-compose.yml` passes them to the services that need them.

| Variable | Needed by | Purpose |
| --- | --- | --- |
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB` | migrate, role-password, app, worker | Where the database is (host is your Postgres container's name on `database-network`; port defaults to 5432) |
| `POSTGRES_USER`, `POSTGRES_PASSWORD` | migrate, role-password | The privileged user that owns the database. Password URL-safe |
| `APP_RUNTIME_PASSWORD` | role-password, app, worker | Password of the least-privilege `app_runtime` user. URL-safe: `openssl rand -hex 32` |
| `DATABASE_URL` | local development only | Connection string for running outside compose |
| `AUTH_SECRET` | app | Encrypts the session cookie (`npx auth secret` or `openssl rand -base64 32`). Changing it signs every session out |
| `AUTH_URL` | app (worker: VAPID subject fallback) | The public base URL, `https://<host>.<tailnet>.ts.net` when deployed |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | app, worker | Web Push. Optional: without them the app works and Settings says push isn't set up. Subject is `mailto:you@example.com` or an https URL |

The timezone, the two reminder times and the Reminders switch are Settings in the app, stored in the database, not environment variables.

### The worker: exactly one instance

The `worker` service runs two ticks: a Reminders check every 5 minutes, and an hourly clean-up of old failed-login counts. **Run exactly one instance**; never `--scale worker=2` or start a second copy against the same database. Restarting it is safe. Details and log lines: [docs/deployment/worker.md](docs/deployment/worker.md).

### Updating and migrations

Database migrations are applied automatically by the `migrate` service on every `docker compose up`, so **take a backup before pulling and rebuilding**:

```bash
docker exec -i <postgres-container> sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > studydesk-backup.dump
git pull
docker compose up -d --build
docker compose logs migrate
```

An install whose `.env` still has `DATABASE_URL` for compose needs new variables before upgrading: [docs/deployment/database-roles.md](docs/deployment/database-roles.md).

Two migrations are destructive. Before upgrading past either, read its page: the Assignment model ([docs/deployment/assignment-migration.md](docs/deployment/assignment-migration.md), which also covers restoring from a dump) and the data purge, which is irreversible without a dump taken immediately before it ([docs/deployment/external-data-purge.md](docs/deployment/external-data-purge.md)). Back up `.env` (especially the VAPID keys) too.

### Deployment docs

- [tailnet-https.md](docs/deployment/tailnet-https.md): HTTPS on the tailnet, `AUTH_URL`
- [accounts.md](docs/deployment/accounts.md): creating accounts, signing in, logging out everywhere, upgrading an older install
- [database-roles.md](docs/deployment/database-roles.md): the two database users, their variables, rotating the password, restoring onto a new server
- [install-pwa.md](docs/deployment/install-pwa.md): installing the PWA, the offline screen, service worker updates
- [push-notifications.md](docs/deployment/push-notifications.md): VAPID keys, enabling a device, troubleshooting
- [worker.md](docs/deployment/worker.md): the background jobs and how they stay safe across restarts
- [assignment-migration.md](docs/deployment/assignment-migration.md): backup, migrate and roll back the Assignment model change
- [external-data-purge.md](docs/deployment/external-data-purge.md): the irreversible data purge, what to dump first and what to revoke externally
- [manual-verification.md](docs/deployment/manual-verification.md): the real-device checklist to run after deploying
