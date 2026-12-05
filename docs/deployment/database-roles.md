# Database users

The running stack uses two Postgres users, so that the web app and the worker can read and write rows but can never change the schema.

| User | Used by | Can |
| --- | --- | --- |
| `POSTGRES_USER` (yours) | `studydesk-db` itself, and `migrate` and `role-password`, both one-shot | Everything: it owns the tables, applies migrations and sets `app_runtime`'s password |
| `app_runtime` (made by a migration) | `studydesk`, `worker` and the account CLI (run in a `worker` container) | `SELECT`, `INSERT`, `UPDATE`, `DELETE` on the application tables. Not the migration history (`_prisma_migrations`), and no creating, altering or dropping |

Every `docker compose up` runs, in this order: `migrate`, then `role-password` (gives `app_runtime` the password in `APP_RUNTIME_PASSWORD`), then `studydesk` and `worker`. If either one-shot step fails, those two don't start; see `docker compose logs migrate` and `docker compose logs role-password`.

## Variables

Set these in the server's `.env` ([production.md](production.md)). `docker-compose.yml` runs the database as the `studydesk-db` service and builds both connection strings from them; it doesn't read `DATABASE_URL`.

| Variable | Value |
| --- | --- |
| `POSTGRES_DB` | The database |
| `POSTGRES_USER`, `POSTGRES_PASSWORD` | The superuser that owns the database. Applied only when the data volume is first created |
| `APP_RUNTIME_PASSWORD` | For `app_runtime`: `openssl rand -hex 32` |

- **Both passwords must be URL-safe** (`A-Z a-z 0-9 . _ ~ -`), because they are put into connection strings as they are. `openssl rand -hex 32` gives one. `role-password` refuses an `APP_RUNTIME_PASSWORD` that isn't.
- `role-password` keeps the password out of the Postgres server log, even with statement logging switched on.
- The `role-password` script is written out in `docker-compose.yml`, so the server needs no other file.

## Changing the `app_runtime` password

Put a new value in `APP_RUNTIME_PASSWORD` and run `docker compose up -d`. It sets the password and recreates `studydesk` and `worker` with it. Sessions and data are unaffected.

## Restoring onto a new database

This is for a dump taken elsewhere: from this stack on another machine, or a backup. To move an older install over, follow [cutover.md](cutover.md), which includes these steps. A dump doesn't contain roles, and the migration that creates `app_runtime` is already recorded as applied in a dump taken after it, so it won't run again. So create the role **before** `pg_restore`; the restore then brings its permissions with it. (For a dump older than that migration this does no harm: the migration finds the role and grants it what it needs.)

The database must still be empty, so don't run a plain `docker compose up` first. Set `POSTGRES_USER` to the user that owned the database where the dump was taken (the dump refers to it by name). With `.env` filled in:

```bash
cd /opt/apps/studydesk
docker compose up -d --wait studydesk-db
docker compose exec -T studydesk-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "CREATE ROLE app_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;"'
docker compose exec -T studydesk-db sh -c 'pg_restore --exit-on-error -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < studydesk.dump
docker compose up -d
```

`role-password` gives `app_runtime` its password during the last command. The stack runs Postgres 17, which can't restore a dump from a newer major version.

To go back to an earlier dump on a database that already has data, see "Rolling back" in [production.md](production.md).

## Local development

`npm run dev`, the tests, the Prisma CLI and `cli/account.ts` run outside compose and use `DATABASE_URL` from your `.env`.
