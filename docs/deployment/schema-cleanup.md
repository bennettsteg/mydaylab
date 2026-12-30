# Schema cleanup: dropped tables and converted columns

Six migrations, applied one after the other by `prisma migrate deploy`, remove what nothing uses any more and make the database enforce rules the code only followed. They are destructive: take a dump first, even when the instance holds no data yet.

| Migration | What it does | Data |
| --- | --- | --- |
| `20261210000000_drop_unused_leftovers` | Drops the tables `Account`, `Session`, `VerificationToken`, `NotificationItem` and `MailSyncState`, the enum `NotificationSource`, and the columns `User.email`, `User.emailVerified` and `User.image` (with the unique index on `email`) | **Lost.** Nothing read or wrote them. The earlier purge ([external-data-purge.md](external-data-purge.md)) had already emptied `Account` and `NotificationItem` |
| `20261210000100_course_weekday_enum` | `Course.daysOfWeek` changes from numbers (1 Monday to 5 Friday) to the enum `Weekday` (`MONDAY` to `FRIDAY`) | Converted, in the stored order. A number outside 1 to 5 could never be saved by the app and is dropped |
| `20261210000200_grade_entry_plain_date` | `GradeEntry.date` changes from a timestamp at UTC midnight to a `DATE` | Converted to the UTC day of the stored timestamp, which is the day that was entered |
| `20261210000300_grade_entry_category_course_fk` | A Grade Entry's Course must be its Category's Course, enforced by the database (a unique index on `GradeCategory(id, courseId)` and a composite foreign key from `GradeEntry(categoryId, courseId)`, replacing the foreign key on `categoryId` alone; deleting a Category or a Course still deletes its Entries) | An Entry whose Course differed from its Category's is moved to its Category's Course, so the constraint can be added. The app never created one |
| `20261210000400_login_failure_run_position` | Renames `LoginFailure.ipCount` to `runPosition` | Kept, with its default |
| `20261211000000_fitness_composite_ownership_keys` | A Fitness Workout entry, Log entry or Set must belong to the same account as the Workout or Log and the Exercise it names, enforced by the database (a `userId` column on each, filled from its Workout or Log, and composite foreign keys; deleting a Workout, Log or Exercise still deletes its entries) | **Rows are deleted** if they name another account's Exercise, since they cannot satisfy the new keys. The app never wrote one, so on a database the app has filled this removes nothing |

## 1. Dump the database first

The `migrate` service applies pending migrations on every `docker compose up`, so a merge to `main` applies these within the updater's next run. Before merging the pull request, dump the database as in "Releases" in [production.md](production.md):

```bash
cd /opt/apps/mydaylab
docker compose exec -T mydaylab-db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > before-schema-cleanup.dump
ls -lh before-schema-cleanup.dump   # must not be empty
```

Do it even when the instance is empty: the dump is the only way back, and it takes seconds. Delete it once you are sure you won't roll back.

## 2. Deploy and check

```bash
docker compose pull
docker compose up -d
docker compose logs migrate   # expect "All migrations have been successfully applied."
```

Then sign in and check, against what you had:

- **Schedule and Courses:** every Course still meets on the same days, at the same times.
- **Grades:** each Course's entries show the dates they had.

## Rolling back

There is no down migration. Stop the stack, restore the dump into a freshly created database and run the previous release, as in "Rolling back" in [production.md](production.md) and "Restoring onto a new database" in [database-roles.md](database-roles.md). The previous release does not run on the new schema: it reads `daysOfWeek` as numbers, `ipCount` and `User.email`.

Anything entered after the dump is lost with the restore.
