# Database users

The running stack uses two Postgres users, so that the web app and the worker can read and write rows but can never change the schema.

| User | Used by | Can |
| --- | --- | --- |
| `POSTGRES_USER` (yours) | `migrate` and `role-password`, both one-shot | Own the tables, apply migrations, set `app_runtime`'s password |
| `app_runtime` (made by a migration) | `app`, `worker` and the account CLI (run in a `worker` container) | `SELECT`, `INSERT`, `UPDATE`, `DELETE` on the application tables. Not the migration history (`_prisma_migrations`), and no creating, altering or dropping |

Every `docker compose up` runs, in this order: `migrate`, then `role-password` (gives `app_runtime` the password in `APP_RUNTIME_PASSWORD`), then `app` and `worker`. If either one-shot step fails, `app` and `worker` don't start; see `docker compose logs migrate` and `docker compose logs role-password`.

## Variables

Set these in the server's `.env`. `docker-compose.yml` builds both connection strings from them and no longer reads `DATABASE_URL`.

| Variable | Value |
| --- | --- |
| `POSTGRES_HOST` | The Postgres container's name on `database-network` |
| `POSTGRES_PORT` | Only if it isn't 5432 |
| `POSTGRES_DB` | The database |
| `POSTGRES_USER`, `POSTGRES_PASSWORD` | The user that owns the database and applies migrations |
| `APP_RUNTIME_PASSWORD` | New, for `app_runtime`: `openssl rand -hex 32` |

- **Both passwords must be URL-safe** (`A-Z a-z 0-9 . _ ~ -`), because they are put into connection strings as they are. `openssl rand -hex 32` gives one. `role-password` refuses an `APP_RUNTIME_PASSWORD` that isn't.
- `POSTGRES_USER` must be a superuser (as the official image's own `POSTGRES_USER` is), or own the database and have `CREATEROLE`. In the second case it must also be the user that created `app_runtime`, which it is when it ran the migrations.
- `role-password` keeps the password out of the Postgres server log. Only a superuser can switch statement logging off, so with a non-superuser **and** `log_statement` set to `ddl` or `all` (the default is `none`), the server logs the statement that sets the password.

## Upgrading an install that used `DATABASE_URL`

Take the usual backup first. Then, before `docker compose up`, replace `DATABASE_URL` in the server's `.env` with the variables above, taking the first five from its parts:

```
postgresql://<POSTGRES_USER>:<POSTGRES_PASSWORD>@<POSTGRES_HOST>:<POSTGRES_PORT>/<POSTGRES_DB>?schema=public
```

The stack always uses the `public` schema. If the old password isn't URL-safe (or was percent-encoded in the URL), give the user a new one, on the database server:

```bash
docker exec -it <postgres-container> sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
# at the psql prompt, then type the new password twice:
\password <POSTGRES_USER>
```

Then:

```bash
docker compose up -d --build
docker compose logs migrate         # expect "All migrations have been successfully applied."
docker compose logs role-password   # expect "app_runtime password set."
```

## Changing the `app_runtime` password

Put a new value in `APP_RUNTIME_PASSWORD` and run `docker compose up -d`. It sets the password and recreates `app` and `worker` with it. Sessions and data are unaffected.

## One database server, several databases

Roles belong to the whole Postgres server, not to one database. Two StudyDesk databases on one server (say, production and a test copy) share `app_runtime` and its password, so whichever stack ran last decides it.

## Restoring onto a new database server

A dump doesn't contain roles, and the migration that creates `app_runtime` is already recorded as applied in it, so it won't run again. Create the same `POSTGRES_USER` and database, then the role, **before** `pg_restore`; the restore then brings its permissions with it.

```bash
docker exec -i <postgres-container> sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "CREATE ROLE app_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;"'
```

`role-password` gives it its password on the next `docker compose up`.

## Local development

Nothing changes: `npm run dev`, the tests, the Prisma CLI and `cli/account.ts` run outside compose and use `DATABASE_URL` from your `.env`.
