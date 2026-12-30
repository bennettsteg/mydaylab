# MyDayLab

A personal app with two Sub-apps behind one login ([ADR-0005](docs/adr/0005-one-app-two-sub-apps.md)); signing in lands on the Hub, where you choose one. **Student** (under `/student`) is a dashboard for courses, assignments and grades entered by hand, with daily push Reminders for assignments due today. **Fitness** (under `/fitness`) is a strength-training log: Exercises, Workouts, logging a session with a Previous column, a month calendar of past Logs and a per-Exercise Progress chart. It is self-hosted with Docker on a VM, reached on a public HTTPS address through the host's Cloudflare tunnel, and installed as an app (PWA) on the operator's own devices. It is not a multi-tenant service: there is no sign-up, though more than one account can be created on the server. Everything requires a username and password login.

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

The server needs Docker with Compose, the shared `web` network and a separately run Cloudflare tunnel on it. It needs no copy of this repository: only `docker-compose.yml` and a `.env`. The stack includes its own Postgres, publishes no ports and builds nothing; it runs the `latest` image CI publishes from `main`, which the VM pulls on its own.

Moving an instance that already holds data onto this stack is its own procedure: [cutover.md](docs/deployment/cutover.md).

For a new install, follow [docs/deployment/production.md](docs/deployment/production.md): configure, `docker compose up -d`, point the tunnel at `http://mydaylab:3000`, create your account, and set up the nightly off-VM backup ([backups.md](docs/deployment/backups.md): a systemd timer on the host, with the files in [deploy/backup/](deploy/backup/)). Then install the app on your devices ([install-pwa.md](docs/deployment/install-pwa.md)), enable Reminders from Settings and run the [manual verification checklist](docs/deployment/manual-verification.md) once.

### Configuration

Production values live in `.env` next to `docker-compose.yml` (names in `.env.example`).

| Variable | Needed by | Purpose |
| --- | --- | --- |
| `MYDAYLAB_IMAGE_TAG` | compose | Optional. Leave empty (the image is `latest`); set a commit SHA only to pin an older image when rolling back |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | database, migrate, role-password | The database and the privileged user that owns it. Password secret and URL-safe |
| `APP_RUNTIME_PASSWORD` | role-password, app, worker | Secret. Password of the least-privilege `app_runtime` user. URL-safe: `openssl rand -hex 32` |
| `DATABASE_URL` | local development only | Connection string for running outside compose |
| `AUTH_SECRET` | app | Secret. Encrypts the session cookie (`openssl rand -base64 32`). Changing it signs every session out |
| `AUTH_URL` | app (worker: VAPID subject fallback) | The public base URL, `https://<your hostname>` when deployed |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | app, worker | Web Push key pair, generated once. Required in production; locally optional. The private key is secret |
| `VAPID_SUBJECT` | app, worker | Optional: `mailto:you@example.com` or an https URL |

The timezone, the two reminder times and the Reminders switch are Settings in the app, stored in the database, not environment variables.

### The worker: exactly one instance

The `worker` service runs two ticks: a Reminders check every 5 minutes, and an hourly clean-up of old failed-login counts. **Run exactly one instance**; never `--scale worker=2` or start a second copy against the same database. Restarting it is safe. Details and log lines: [docs/deployment/worker.md](docs/deployment/worker.md).

### Updating and migrations

Merging a pull request to `main` is the release: CI publishes `latest`, the VM pulls it and recreates the stack, and the `migrate` service applies pending migrations then. Nobody enters a tag; what is allowed onto `main` is guarded by the repository's branch protection. **Before merging a pull request with a destructive migration, dump the database**: [production.md](docs/deployment/production.md), "Releases". Three changes so far are destructive: the Assignment model ([assignment-migration.md](docs/deployment/assignment-migration.md)), the data purge, irreversible without that dump ([external-data-purge.md](docs/deployment/external-data-purge.md)), and the schema cleanup that drops unused tables, converts three columns and adds the Fitness ownership keys ([schema-cleanup.md](docs/deployment/schema-cleanup.md)). The nightly backup covers only the database: keep your own copy of `.env` (especially the VAPID keys) and of the backup's repository password off the VM.

### Deployment docs

- [production.md](docs/deployment/production.md): the stack, first deployment, releases and rollback, the trust boundary
- [backups.md](docs/deployment/backups.md): the nightly encrypted backup to Backblaze B2, removing old backups, restore test and restoring
- [accounts.md](docs/deployment/accounts.md): creating accounts, signing in, logging out everywhere, upgrading an older install
- [database-roles.md](docs/deployment/database-roles.md): the two database users, their variables, rotating the password, restoring onto a new database
- [install-pwa.md](docs/deployment/install-pwa.md): installing the PWA, the offline screen, service worker updates
- [push-notifications.md](docs/deployment/push-notifications.md): VAPID keys, enabling a device, troubleshooting
- [worker.md](docs/deployment/worker.md): the background jobs and how they stay safe across restarts
- [cutover.md](docs/deployment/cutover.md): moving an existing instance's data onto the production stack, once, with verification and rollback
- [assignment-migration.md](docs/deployment/assignment-migration.md): backup, migrate and roll back the Assignment model change
- [external-data-purge.md](docs/deployment/external-data-purge.md): the irreversible data purge, what to dump first and what to revoke externally
- [schema-cleanup.md](docs/deployment/schema-cleanup.md): the dropped tables and columns and the three converted columns, what to dump first and how to roll back
- [manual-verification.md](docs/deployment/manual-verification.md): the real-device checklist to run after deploying
