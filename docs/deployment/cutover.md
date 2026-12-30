# Cutover: moving an existing install onto the hardened stack

This takes the database of the instance running today and gets it into the [production stack](production.md), ending with you signed in and your data checked. It is done once.

**The old database is only ever read.** The new stack has its own Postgres and gets a copy, so the migrations, including the irreversible [mail data purge](external-data-purge.md), run on the copy. Rolling back is starting the old app again.

The old instance is assumed to be the earlier `docker-compose.yml` (services `migrate`, `app`, `worker`) with a Postgres 17 or older container on `database-network`, and `DATABASE_URL` in its `.env`. It may be at any schema version.

Run everything on the VM, in one shell session (later steps use variables set earlier). The order matters: **dump (step 4) before anything is migrated (step 7).**

## Before you start

- The new image is published and the shared network exists: "Before the first deployment" in [production.md](production.md).
- The new stack goes in **a new folder** (here `/opt/apps/mydaylab`). Leave the old folder, its compose file and its `.env` exactly as they are: no `git pull` there. If the old install is already in `/opt/apps/mydaylab`, pick another folder for the new one and read `/opt/apps/mydaylab` below as that.
- If anything on the VM redeploys the old folder by itself (a timer, a cron job), switch it off.
- The app moves to a public address behind a login, and the Microsoft and mail features are gone.

## 1. Find the old database

In the old folder:

```bash
sed -n 's#^\(DATABASE_URL=.*://[^:]*\):[^@]*@#\1:***@#p' .env    # DATABASE_URL, password hidden
docker network inspect database-network --format '{{range .Containers}}{{.Name}} {{end}}'
```

The URL reads `postgresql://USER:***@HOST:PORT/DATABASE?schema=SCHEMA`. `SCHEMA` must be `public` (or absent); if it is anything else, stop, this runbook doesn't cover it. `HOST` is the Postgres container's name or its alias on that network. Set:

```bash
SRC=<postgres container>
SRC_USER=<USER>
SRC_DB=<DATABASE>
src_psql() { docker exec -i -e PGPASSWORD "$SRC" psql -X -v ON_ERROR_STOP=1 -U "$SRC_USER" -d "$SRC_DB" "$@"; }
src_psql -c 'SELECT current_user, current_database()'
```

If that fails for want of a password, run `read -rs PGPASSWORD; export PGPASSWORD`, type the one from `DATABASE_URL`, and try again.

## 2. Stop the old app and worker

So that nothing is written after the dump. In the old folder:

```bash
docker compose ls                      # the old project's name
docker compose stop app worker
```

**If the old project is called `mydaylab`**, which is also the new stack's name, run `docker compose down` instead (never with `-v`), so the new stack doesn't take over its containers. The database is not part of that project and is not affected.

## 3. See what you have

```bash
src_psql -c 'SHOW server_version'
src_psql -c "SELECT tableowner, count(*) FROM pg_tables WHERE schemaname = 'public' GROUP BY 1"
src_psql -c 'SELECT migration_name, finished_at IS NOT NULL AS applied, rolled_back_at IS NOT NULL AS rolled_back FROM _prisma_migrations ORDER BY migration_name, started_at'
```

- **Version:** 17.x or lower. The new stack runs Postgres 17, which can't restore from a newer one.
- **Owner:** note the `tableowner`; it is the new stack's `POSTGRES_USER` in step 5. There should be only one. If it isn't `SRC_USER`, set `SRC_USER` to it before going on.
- **Migrations:** every row must be `applied` or `rolled_back`. A row that is neither is a failed migration: stop and resolve it first. If there is no `_prisma_migrations` table, stop: this isn't a database this runbook covers.

The newest applied migration says how far the upgrade has to go. The steps are the same in every case:

| Newest applied migration | The old instance is | Upgrading also |
| --- | --- | --- |
| Older than `20261026000000_assignment_model` | From before the overhaul | Converts calendar events to Assignments and **drops the rest** ([assignment-migration.md](assignment-migration.md)), then everything below |
| `20261026000000…` to `20261123000000…` | `main`, or an earlier point of the overhaul | Adds logins and the `app_runtime` database user, and **purges mail data** |
| `20261204000000…` to `20261204000200…` | `mydaylab-overhaul`, or an earlier point of the hardening | **Purges mail data**; may already have a username (step 8) |
| `20261204000300…` to `20261209000000…` | Already hardened | **Drops the unused tables and columns, converts three columns and deletes any Fitness row naming another account's Exercise** ([schema-cleanup.md](schema-cleanup.md)) |
| `20261210000000…` to `20261210000400…` | Partly cleaned up | **Deletes any Fitness row naming another account's Exercise** ([schema-cleanup.md](schema-cleanup.md)) |
| `20261211000000…` or newer | Already cleaned up | Nothing destructive |

## 4. Dump the database

Make a private working folder and keep the dump and the inventory in it:

```bash
mkdir -p ~/mydaylab-cutover && chmod 700 ~/mydaylab-cutover
cd ~/mydaylab-cutover
docker exec -e PGPASSWORD "$SRC" pg_dump -U "$SRC_USER" -d "$SRC_DB" -Fc > mydaylab.dump
ls -lh mydaylab.dump                                        # must not be empty
docker exec -i "$SRC" pg_restore -f /dev/null < mydaylab.dump && echo "dump reads back"
```

**Don't go on without "dump reads back".** Copy the dump off the VM too. It holds everything, including the Microsoft tokens and emails that are about to be purged, so keep it private.

Then list what has to survive, to compare against in step 10. The same query works on old and new schemas:

```bash
cat > inventory.sql <<'SQL'
SELECT 'SELECT ''course'', c."name", c."code", (SELECT coalesce(string_agg(CASE "day" WHEN ''1'' THEN ''MONDAY'' WHEN ''2'' THEN ''TUESDAY'' WHEN ''3'' THEN ''WEDNESDAY'' WHEN ''4'' THEN ''THURSDAY'' WHEN ''5'' THEN ''FRIDAY'' ELSE "day" END, '','' ORDER BY "position"), '''') FROM jsonb_array_elements_text(coalesce(to_jsonb(c)->''daysOfWeek'', ''[]'')) WITH ORDINALITY AS "meeting"("day", "position")), coalesce(to_jsonb(c)->>''startTime'', ''''), coalesce(to_jsonb(c)->>''endTime'', ''''), to_jsonb(c)->>''location'' FROM "Course" c'
\gexec
SELECT 'SELECT ''assignment'', c."name", a."title", a."dueAt", md5(coalesce(a."notes", '''')) FROM "Assignment" a JOIN "Course" c ON c."id" = a."courseId"'
WHERE to_regclass('public."Assignment"') IS NOT NULL
\gexec
SELECT 'SELECT ''assignment'', coalesce(c."name", ''Unassigned (migrated)''), e."title", coalesce(e."dueAt", e."startAt"), md5(coalesce(e."description", '''')) FROM "CalendarEvent" e LEFT JOIN "Course" c ON c."id" = e."courseId" WHERE e."isAssignment" AND e."status" = ''ACTIVE'' AND e."source" = ''MANUAL'''
WHERE to_regclass('public."CalendarEvent"') IS NOT NULL
\gexec
SELECT 'SELECT ''link'', "name", "url" FROM "Link"'
WHERE to_regclass('public."Link"') IS NOT NULL
\gexec
SELECT 'SELECT ''grade'', c."name", g."name", g."weight", e."name", e."pointsEarned", e."pointsPossible" FROM "GradeCategory" g JOIN "Course" c ON c."id" = g."courseId" LEFT JOIN "GradeEntry" e ON e."categoryId" = g."id"'
WHERE to_regclass('public."GradeCategory"') IS NOT NULL
\gexec
SQL
src_psql -At < inventory.sql | LC_ALL=C sort > inventory-before.txt
cut -d'|' -f1 inventory-before.txt | uniq -c                 # how many of each
```

## 5. Set up the new stack, without starting it

Create `/opt/apps/mydaylab/` with `docker-compose.yml` and `.env` as in "Deploy", steps 1 and 2, of [production.md](production.md), with these differences:

| Variable | For a cutover |
| --- | --- |
| `POSTGRES_USER` | **The `tableowner` from step 3.** The dump refers to it by name |
| `POSTGRES_PASSWORD`, `APP_RUNTIME_PASSWORD` | New ones. Don't copy `DATABASE_URL` or its password |
| `POSTGRES_DB` | Any name; `mydaylab` is fine |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | The old `.env`'s pair if it has one; otherwise generate one |
| `AUTH_SECRET` | A new one |
| `AUTH_URL` | The new public `https://` address |

Nothing from `AUTH_MICROSOFT_ENTRA_ID_*` is copied.

**Don't run `docker compose up -d` yet:** it would create an empty schema, and the restore needs an empty database.

## 6. Import the dump

Start only the database, create the app's user, restore:

```bash
cd /opt/apps/mydaylab
docker compose up -d --wait mydaylab-db
docker compose exec -T mydaylab-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "CREATE ROLE app_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;"'
docker compose exec -T mydaylab-db sh -c 'pg_restore --exit-on-error -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < ~/mydaylab-cutover/mydaylab.dump && echo restored
```

The `CREATE ROLE` is right for every version in step 3's table. A dump doesn't contain roles: a newer one grants to `app_runtime` and would fail without it, and for an older one the migration that normally creates it finds it there and only adds the permissions.

**Don't go on until it says `restored`.** If it fails with `role "<name>" does not exist`, the old database refers to another user. This is expected from Postgres 14 or older when the table owner isn't `postgres` (the dump then mentions `postgres`). Start the new database again from nothing, create that user with no login, and restore again (`app_runtime` is still there):

```bash
docker compose exec -T mydaylab-db sh -c 'dropdb --force -U "$POSTGRES_USER" "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
docker compose exec -T mydaylab-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "CREATE ROLE \"<name>\" NOLOGIN;"'
docker compose exec -T mydaylab-db sh -c 'pg_restore --exit-on-error -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < ~/mydaylab-cutover/mydaylab.dump && echo restored
```

If the missing name is the **table owner**, `POSTGRES_USER` is wrong instead. It only applies to a new volume, so `docker compose down`, `docker volume rm mydaylab_mydaylab-db-data` (the **new** stack's volume, holding only this attempt), fix `.env` and redo this step.

## 7. Migrate and start

```bash
docker compose up -d
docker compose logs migrate            # ends with "All migrations have been successfully applied." (or "No pending migrations to apply.")
docker compose logs role-password      # "app_runtime password set."
docker compose ps -a                   # mydaylab and mydaylab-db healthy, worker up, the two one-shot steps Exited (0)
```

Check that the purge left nothing: the mail tables are emptied by one migration and dropped by a later one in the same `up`, so the count must be 0:

```bash
docker compose exec -T mydaylab-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
SELECT count(*) AS leftover_mail_tables FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('Account', 'NotificationItem', 'MailSyncState');
SQL
```

If the app's address changed (it did, if you reached the old one over Tailscale), forget the devices registered for the old one, so they stop receiving Reminders that link nowhere. You enable them again afterwards:

```bash
docker compose exec -T mydaylab-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "DELETE FROM \"PushSubscription\";"'
```

## 8. Set your username and password

First see what the imported data holds:

```bash
docker compose exec -T mydaylab-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT u.id, u.username, u.disabled, (SELECT count(*) FROM \"Course\" c WHERE c.\"userId\" = u.id) AS courses FROM \"User\" u;"'
```

- **No row has a username** (the usual case): create the owner account. It takes over the existing user, the one with the most Courses, with everything in it:

  ```bash
  docker compose run --rm worker node --import tsx cli/account.ts user:create <username>
  ```

- **A row already has a username:** don't use `user:create`, which would make a second, empty account. Set that account's password (and `user:enable` it if `disabled` is `t`):

  ```bash
  docker compose run --rm worker node --import tsx cli/account.ts user:set-password <username>
  ```

A login sees only the data of the user it is set on. If more than one row has Courses, `user:create` takes the one with the most; the others stay in the database, out of its reach. Check that is the one you want before going on. More about accounts: [accounts.md](accounts.md).

## 9. Point the tunnel at it

In the Cloudflare tunnel, add a public hostname (the one in `AUTH_URL`) pointing to `http://mydaylab:3000`.

## 10. Verify

Compare the data:

```bash
cd /opt/apps/mydaylab
docker compose exec -T mydaylab-db sh -c 'psql -X -v ON_ERROR_STOP=1 -At -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < ~/mydaylab-cutover/inventory.sql | LC_ALL=C sort > ~/mydaylab-cutover/inventory-after.txt
diff ~/mydaylab-cutover/inventory-before.txt ~/mydaylab-cutover/inventory-after.txt && echo identical
```

Expect `identical`. The one expected difference: coming from before the Assignment migration with assignments that had no Course, there is one added `course|Unassigned (migrated)|…` line per user who had any.

Then **sign in at `https://<your hostname>/login`** and check, against what you know you had:

- [ ] **Assignments:** all there, under the right Courses, with the right due dates and times. Due times are shown in the timezone in Settings: check that first, as an older install may show `UTC`.
- [ ] **Courses:** all there, with codes and meeting times (also on Schedule).
- [ ] **Links:** all there and opening the right address.
- [ ] **Grades:** on each Course's page, the categories, weights, entries and Current Grade.

The cutover is done when the sign-in works and all four are right. Record it in [manual-verification.md](manual-verification.md).

## Rolling back

At any point, because the old database hasn't been changed:

```bash
cd /opt/apps/mydaylab && docker compose stop
cd <old folder> && docker compose start app worker      # if you ran `down` in step 2: docker compose up -d
```

Remove the tunnel's public hostname if you added it. Anything entered in the new stack is not carried back.

To retry the cutover later, throw away the new database (`docker compose down`, then `docker volume rm mydaylab_mydaylab-db-data`: only ever do this while the old instance still holds your real data) and start again from step 2 with a fresh dump.

## What to keep until you're sure

Until you have verified the new stack, used it for a while and passed a backup [restore test](backups.md#restore-test), keep:

- the old folder, with its compose file and `.env`;
- the old images (no `docker image prune -a` or `docker system prune`);
- the old database, untouched;
- `~/mydaylab-cutover/`, with the dump.

## Afterwards

1. Set up the nightly backup ([backups.md](backups.md)). Do this straight away, not after the waiting period.
2. Install the app from the new address on each device and enable Reminders ([install-pwa.md](install-pwa.md)); remove the old installed app.
3. Once you no longer need to roll back: drop the old database, delete `~/mydaylab-cutover/` and other copies of the dump, remove the old folder and images, and turn off the old address (`sudo tailscale serve reset`).
4. Revoke the app's access at Microsoft and check older backups: steps 3 and 4 of [external-data-purge.md](external-data-purge.md). Deleting the rows did not do that.
