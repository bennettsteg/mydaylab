# Backups

Every night the VM dumps the database, encrypts it with [restic](https://restic.net/) and stores it in a Backblaze B2 bucket. The VM's Backblaze key can add files but not delete them, so earlier backups survive whatever happens to the VM, **as long as the bucket is set up as below**. Removing old backups is done by hand, from another machine.

| What | Where |
| --- | --- |
| `/usr/local/sbin/studydesk-backup` | [studydesk-backup.sh](../../deploy/backup/studydesk-backup.sh) |
| `studydesk-backup.service`, `.timer` in `/etc/systemd/system/` | Runs it nightly at about 03:15 (VM time), outside the compose stack and its networks |
| `/etc/studydesk-backup.env` (root, `chmod 600`) | The restic password and the VM's B2 key. **Nowhere else**: not the stack's `.env`, not a secrets manager that feeds the stack |
| `/var/lib/studydesk-backup/studydesk.dump` | The dump, only while it waits to be uploaded |

The script runs `pg_dump` with `docker compose --project-name studydesk exec`, over the database container's local socket. Given the project name and run from `/`, compose reads neither `docker-compose.yml` nor the stack's `.env`, so the backup needs none of the stack's variables (wherever you keep them) and is never given a database password. (It runs as root with the Docker socket, though, so it *could* read one: see [A compromised VM](#a-compromised-vm).)

**Only the database is backed up.** Keep your own copy of the stack's `.env` (the VAPID keys above all), the restic password and the Backblaze account's recovery details somewhere off the VM.

## Set up Backblaze

Do this on a **trusted machine**: your own computer, not the VM. It needs the [B2 command-line tool](https://github.com/Backblaze/B2_Command_Line_Tool), authorized once with your master key (`b2 account authorize`). The master key never goes on the VM.

### The bucket

Private, used for nothing else, with the lifecycle setting **Keep all versions** (the default for a new bucket) and **no lifecycle rules**.

```bash
b2 bucket create <bucket> allPrivate
b2 bucket get <bucket>          # "lifecycleRules": []
```

This setting is what protects old backups. A key that can't delete can still *hide* a file or upload a new version over it; the original stays as an older version only while nothing expires old versions.

**Never choose "Keep only the last version"**, or any rule that deletes hidden files. restic's own documentation recommends it for B2, to save space; with it, whoever holds the VM's key could hide every backup and Backblaze would delete them a day later.

### Two keys

```bash
# For the VM. No deleteFiles, and nothing that can change the bucket or make keys.
b2 key create --bucket <bucket> studydesk-vm listBuckets,listFiles,readFiles,writeFiles

# For you, on the trusted machine only: removing old backups, and recovery.
b2 key create --bucket <bucket> studydesk-admin listBuckets,listFiles,readFiles,writeFiles,deleteFiles

b2 key list --long              # check what each key can do
```

Each `create` prints a keyID and an applicationKey, once. Create the VM's key this way, not with the web console's access types, so that you know exactly what it holds.

The VM's key is not literally write-only: restic has to list and read the repository to make a backup.

## Set up the VM

1. Install restic **0.16 or newer** (`restic version`). Some distributions package an older one (Debian 12 has 0.14); then use the [official release](https://github.com/restic/restic/releases). Docker and its compose plugin must be installed system-wide, as Docker's own packages do.
2. Copy the four files in [`deploy/backup/`](../../deploy/backup/), from the commit you are deploying, to a folder on the VM. In that folder, as root:

   ```bash
   install -m 755 studydesk-backup.sh /usr/local/sbin/studydesk-backup
   install -m 644 studydesk-backup.service studydesk-backup.timer /etc/systemd/system/
   install -m 600 studydesk-backup.env.example /etc/studydesk-backup.env
   systemctl daemon-reload
   ```

3. Fill in `/etc/studydesk-backup.env`:

   | Variable | Value |
   | --- | --- |
   | `RESTIC_REPOSITORY` | `s3:<endpoint>/<bucket>/studydesk`, with the endpoint Backblaze shows for the bucket, such as `s3.us-west-004.backblazeb2.com`. This is B2's S3-compatible API, which restic recommends over its own B2 support |
   | `RESTIC_PASSWORD` | Secret. `openssl rand -hex 32`. **Store a copy off the VM now**: if the VM is lost and this was the only copy, the backups are unreadable |
   | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | The keyID and applicationKey of `studydesk-vm` |
   | `AWS_DEFAULT_REGION` | The region in the endpoint, such as `us-west-004` |

4. Create the repository. **Once only**, as root:

   ```bash
   sh -c 'set -a; . /etc/studydesk-backup.env; set +a; restic init'
   ```

5. With the stack running, make the first backup, check it, and start the timer:

   ```bash
   systemctl start studydesk-backup.service          # returns when it has finished; an error means it failed
   journalctl -u studydesk-backup.service -n 30      # ends with "backup complete"
   sh -c 'set -a; . /etc/studydesk-backup.env; set +a; restic snapshots; restic list locks'
   ls -A /var/lib/studydesk-backup                   # empty
   systemctl enable --now studydesk-backup.timer
   systemctl list-timers studydesk-backup.timer
   ```

   `restic list locks` must list **nothing**. Then do a [restore test](#restore-test).

If Backblaze refuses something here, **don't add `deleteFiles`**:

- A lock left behind, or errors about removing one in the journal: the key can't remove (hide) a file through the S3 API. Backblaze's documentation is not consistent about whether `writeFiles` alone is enough there. Use restic's own B2 support instead, which hides a file when it isn't allowed to delete it: `RESTIC_REPOSITORY=b2:<bucket>:studydesk`, and `B2_ACCOUNT_ID` and `B2_ACCOUNT_KEY` in place of the three `AWS_` lines. Same repository, no new `init`.
- "Access denied" from `restic init` with the right keys and endpoint: Backblaze says a key limited to one bucket may also need `listAllBucketNames` over the S3 API (it shows the key your buckets' names, nothing in them). Make a new key with it.

## What the timer runs

[The script](../../deploy/backup/studydesk-backup.sh), from `/` and in this order:

```bash
docker compose --project-name studydesk exec -T studydesk-db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -Z0' > studydesk.dump.partial
docker compose --project-name studydesk exec -T studydesk-db pg_restore -f /dev/null < studydesk.dump.partial   # reads it all back
mv studydesk.dump.partial studydesk.dump
restic backup --retry-lock 30m --host studydesk --tag studydesk-db /var/lib/studydesk-backup/studydesk.dump
rm studydesk.dump     # only if restic exited 0
```

To run it by hand, use `systemctl start studydesk-backup.service`, not the script: the service supplies the environment and never runs twice at once.

If the VM is off at 03:15, the backup runs when it next starts.

## When a backup fails

**Nothing tells you.** Check now and then, and certainly before relying on a backup: `systemctl --failed`, `journalctl -u studydesk-backup.service`, or `restic snapshots` from the trusted machine (is the newest one from last night?).

| What failed | What is left |
| --- | --- |
| The dump, or reading it back | Nothing new: no snapshot, no partial file. A dump left by an earlier failed upload is kept |
| The upload (network, B2, password, key) | The complete dump, in `/var/lib/studydesk-backup/`, readable by root only |

A left-over dump is replaced by the next night's dump and deleted once an upload succeeds, so there is never more than one. If you want that particular one, copy it away. restic keeps retrying a failing connection for a while (about 15 minutes), and the service gives up after 2 hours.

## Removing old backups: trusted machine only

> **Run `forget` and `prune` only on a separate, trusted machine, with the `studydesk-admin` key. Never put that key on the VM, and never run these there.**

Nothing requires this often: the database is small. Once or twice a year is enough, or not at all.

Use restic's **`b2:`** backend here, on the same repository. Its deletions really remove files; through the `s3:` address they would only be hidden, and keep taking up space.

```bash
export B2_ACCOUNT_ID=<studydesk-admin keyID>
export B2_ACCOUNT_KEY=<studydesk-admin applicationKey>
export RESTIC_REPOSITORY=b2:<bucket>:studydesk
export RESTIC_PASSWORD=<the repository password>

restic snapshots                              # one a night, host studydesk, nothing odd
restic check --read-data                      # must report no errors
restic forget --keep-within 1y --dry-run      # read what would go
restic forget --keep-within 1y --prune
```

- **If anything looks wrong, stop**: snapshots you can't account for (extra ones, other hosts, sudden size changes), gaps, or a `check` error. What `prune` removes here is gone for good, older versions included. See [Recovering after tampering](#recovering-after-tampering).
- **Keep `--keep-within`.** Policies such as `--keep-daily` or `--keep-last` keep a limited number of snapshots, so someone who can add snapshots can push the real ones out. restic's documentation gives the same advice for repositories the client can't delete from.
- If a backup was interrupted, `restic unlock` removes the lock it left.

## Restore test

Do this after setting up, then every few months. Run it away from the VM, on the trusted machine with Docker and restic: it then also proves that you can get the data back without the VM.

```bash
export B2_ACCOUNT_ID=<studydesk-admin keyID> B2_ACCOUNT_KEY=<studydesk-admin applicationKey>
export RESTIC_REPOSITORY=b2:<bucket>:studydesk RESTIC_PASSWORD=<the repository password>

restic snapshots                              # pick the newest; note its ID and date
restic dump <ID> /var/lib/studydesk-backup/studydesk.dump > studydesk.dump
ls -lh studydesk.dump                         # must not be empty

# A throwaway database with no network. Set owner to the production POSTGRES_USER: the dump names it.
owner=studydesk_owner
docker run -d --name studydesk-restore-test --network none \
  -e POSTGRES_USER="$owner" -e POSTGRES_PASSWORD=restore-test -e POSTGRES_DB=restore postgres:17.12-alpine
until docker exec studydesk-restore-test pg_isready -q -h 127.0.0.1; do sleep 1; done

# The dump holds no roles, so create the app's one before restoring.
docker exec studydesk-restore-test psql -U "$owner" -d restore -c 'CREATE ROLE app_runtime NOLOGIN'
docker exec -i studydesk-restore-test pg_restore --exit-on-error -U "$owner" -d restore < studydesk.dump

docker exec studydesk-restore-test psql -U "$owner" -d restore -c \
  'SELECT (SELECT count(*) FROM "User") AS users, (SELECT count(*) FROM "Course") AS courses, (SELECT count(*) FROM "Assignment") AS assignments, (SELECT count(*) FROM "GradeEntry") AS grade_entries, (SELECT count(*) FROM "Link") AS links'
```

The test passes if `pg_restore` reports no error and the counts match what the dashboard showed on the snapshot's date. Then clean up; the dump holds all your data:

```bash
docker rm -f -v studydesk-restore-test
rm studydesk.dump
```

## Restoring for real

Get `studydesk.dump` with `restic dump`, as in the restore test, copy it to the VM, then:

- **A new VM, or an empty database:** "Restoring onto a new database" in [database-roles.md](database-roles.md).
- **Going back to an earlier state of a running stack:** the commands under "Rolling back" in [production.md](production.md), with this file in place of `before-release.dump`.

A new or rebuilt VM gets a new `studydesk-vm` key. Reuse the repository (no `init`) unless the old VM may have been compromised.

## A compromised VM

Assume whoever controls it has root. They can:

- **Read everything**: the live database, the stack's secrets, and, with the restic password and key in `/etc/studydesk-backup.env`, **every backup**, including data you have since deleted from the app.
- **Disrupt the repository**: stop backups, hide files (the repository can then look damaged or empty), upload new versions over existing files, replace the repository's key files so your password stops working, add false snapshots with any date, or fill the bucket and run up the bill (set caps and alerts in Backblaze).
- **Poison later backups**: nothing backed up after the break-in can be trusted. Restoring a dump runs what is in it as the database's superuser.

With the keys and bucket set up as above, they **can't** permanently delete or alter any version already stored, change the bucket's settings or lifecycle, delete the bucket, or create keys. This rests entirely on the VM key lacking `deleteFiles` (and every bucket and key capability) and on the bucket keeping all versions. It does not protect against someone who gets into your Backblaze account or the trusted machine.

### Recovering after tampering

Don't `prune`. On the trusted machine:

1. Delete the `studydesk-vm` key (`b2 key delete <keyID>`).
2. Copy the repository **as it was before the break-in** to local disk with [rclone](https://rclone.org/b2/), which can show a bucket as of a past time:

   ```bash
   export RCLONE_B2_ACCOUNT=<studydesk-admin keyID> RCLONE_B2_KEY=<studydesk-admin applicationKey>
   rclone copy --b2-version-at "2026-01-31T00:00:00Z" :b2:<bucket>/studydesk ./recovered
   restic -r ./recovered check --read-data --no-lock
   restic -r ./recovered snapshots --no-lock
   ```

3. Restore from `./recovered` (`restic -r ./recovered dump ...`).
4. Rebuild the VM, and start a **new repository with a new password** (a new path or bucket): whoever read the old password and files can decrypt the old repository whatever you change later. Change the other secrets too.

## Checked and not checked

The script and units were run under systemd in a Linux container against a throwaway database, with a local restic repository in place of B2. **Nothing has been run against Backblaze**: the capabilities, the lifecycle behaviour, hiding by the VM's key, `prune` through `b2:` and the rclone recovery come from the restic 0.20.0 and Backblaze documentation and restic's source. Step 5 of the VM setup, the first restore test and [manual-verification.md](manual-verification.md) are where they get checked.
