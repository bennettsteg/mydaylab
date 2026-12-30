# Removing Microsoft and mail: the data purge

MyDayLab no longer has any Microsoft or Outlook mail feature. Migration `prisma/migrations/20261204000300_purge_external_account_data` deletes what that feature stored:

- every `Account` row (the Microsoft access, refresh and ID tokens)
- every `NotificationItem` row (the synced emails)

**It is irreversible.** The only way back is a database dump taken beforehand. This migration deletes rows only. The tables themselves and the sync bookkeeping in `MailSyncState` are dropped by a later migration, `20261210000000_drop_unused_leftovers` ([schema-cleanup.md](schema-cleanup.md)), which runs right after it on a database that has neither yet. Nothing else is touched.

This page is only needed when upgrading an install that had the feature. On a new database the migration deletes nothing. Moving an old install onto the production stack is [cutover.md](cutover.md), which covers steps 1 and 2 here; steps 3 and 4 still apply.

## 1. Take a full database dump, immediately before applying

The `migrate` service applies pending migrations on every `docker compose up`, so do this **before** the new release first touches the data. Stop the old app and worker, so nothing is written between the dump and the migration. In the old install's folder:

```bash
docker compose stop app worker
docker exec -i <postgres-container> sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > mydaylab-before-data-purge.dump
ls -lh mydaylab-before-data-purge.dump   # must not be empty
```

`<postgres-container>` is the old install's Postgres container (`docker ps`). If the data is already in the production stack, dump it as in "Releases" in [production.md](production.md) instead.

**The dump contains the tokens and emails the migration is about to delete.** Keep it somewhere private, and delete it once you are sure you won't need to roll back.

## 2. Deploy

Deploy the production stack on that data ([production.md](production.md); to import the dump into its new database, "Restoring onto a new database" in [database-roles.md](database-roles.md)). The migration runs as part of `docker compose up -d`:

```bash
docker compose logs migrate   # expect "All migrations have been successfully applied."
```

Check that the tables are gone, so nothing of the mail data is left in them (the count must be 0):

```bash
docker compose exec -T mydaylab-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
SELECT count(*) AS leftover_mail_tables FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('Account', 'NotificationItem', 'MailSyncState');
SQL
```

Then:

- Remove `AUTH_MICROSOFT_ENTRA_ID_ID` and `AUTH_MICROSOFT_ENTRA_ID_SECRET` from any `.env` that still has them. Nothing reads them.
- If you have no username and password yet, create them ([accounts.md](accounts.md)). On a database with several users, the first `user:create` goes to the one with the most Courses.
- A browser that was signed in with Microsoft is not signed in any more. Until you sign in again or clear its cookies, the app log shows `JWTSessionError` for its old cookie.

## 3. Revoke access at Microsoft

**Deleting the database rows does not revoke tokens that were already issued.** A copy of one (in a dump, a backup or a disk image) can still be used until Microsoft stops accepting it. Do both of these:

1. **Delete the Entra app registration** (Microsoft Entra admin center, **App registrations**, your MyDayLab app, **Delete**). If you want to keep the registration, delete its client secret under **Certificates & secrets** instead, and remove the redirect URI `<AUTH_URL>/api/auth/callback/microsoft-entra-id`.
2. **Remove the app's access to your Microsoft account**: for a personal account, <https://account.live.com/consent/Manage>. This withdraws the consent the tokens were issued under.

An access token that was already issued can keep working until it expires on its own.

If you set up an Outlook rule that forwards school mail only for this dashboard, you can turn it off too.

## 4. Check older backups

Any backup taken while the account was connected holds the same tokens and emails: earlier `pg_dump` files (such as `mydaylab-backup.dump` or `mydaylab-before-assignment-migration.dump`), volume or host snapshots, and copies on other machines. Delete the ones you no longer need. Keep any you retain as private as the tokens themselves, and finish step 3 so the tokens in them stop working.

If you ever restore a backup from before the purge on the current code, the rows come back only until the `migrate` service runs, which purges them again.

## Rolling back

The new stack has its own database, so the old install's data is untouched: to go back to it, stop the new stack (`docker compose stop`) and start the old one again. If you purged a database in place, restore the dump into a fresh database and run the previous release ([production.md](production.md), "Rolling back").

Restoring does not undo step 3: after deleting the app registration or its secret, the restored tokens no longer work.
