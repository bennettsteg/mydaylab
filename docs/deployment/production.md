# The production stack

`docker-compose.yml` runs MyDayLab and its database on the VM. Nothing publishes a port: the app is reached only through the host's separately run Cloudflare tunnel, on a public HTTPS address, behind the login ([ADR-0004](../adr/0004-public-https-through-the-hosts-tunnel.md)).

```
browser ──https──▶ Cloudflare ──tunnel──▶ cloudflared (run separately on the host)
                                              │ `web` network
                                              ▼
                                   mydaylab:3000 ──▶ mydaylab-db   `internal` network
                                           worker ──▶ mydaylab-db   `internal`, and out through `egress`
```

| Service | What it is | Networks | Limits (memory, CPU, processes) |
| --- | --- | --- | --- |
| `mydaylab` | The web app | `web`, `internal` | 512 MB, 1.0, 200 |
| `worker` | Reminders and clean-up ([worker.md](worker.md)); also where the account tool runs | `internal`, `egress` | 256 MB, 0.5, 100 |
| `migrate` | One-shot: applies database migrations | `internal` | 512 MB, 1.0, 100 |
| `role-password` | One-shot: sets the app's database password ([database-roles.md](database-roles.md)) | `internal` | 512 MB, 1.0, 100 |
| `mydaylab-db` | Postgres 17, data in the `mydaylab-db-data` volume, `max_connections=20`, `shared_buffers=128MB` | `internal` | 512 MB, 1.0, 200 |

`mydaylab`, `worker` and `migrate` are one image, `ghcr.io/bennettsteg/mydaylab`, at `latest`, which CI publishes from `main` and the VM pulls on its own (see "Releases"). The other two are a pinned `postgres:17.x-alpine`. The server needs no copy of the repository and builds nothing.

Backups are not part of the stack: a systemd timer on the VM sends an encrypted dump off it every night. Set that up once the stack is running ([backups.md](backups.md)).

On every `docker compose up`: the database becomes healthy, `migrate` runs, then `role-password`, and only then do `mydaylab` and `worker` start. If a one-shot step fails they don't start; see `docker compose logs migrate role-password`.

## Before the first deployment

1. **CI must be able to publish the image.** The shared pipeline (`bennettsteg/ci-templates`) pushes `ghcr.io/<owner>/<repository>:<commit SHA>` on every push to `main`, after the tests and a Trivy scan pass. Image names must be lowercase, so keep the repository's name (`mydaylab`) that way.
2. After the first successful run on `main`, set the package to **Public** (package settings, Change visibility), or log the VM in to `ghcr.io`.
3. On the VM, the shared network must exist (once per host): `docker network create web`.

## Deploy

1. Create `/opt/apps/mydaylab/` and put `docker-compose.yml` from the commit you are deploying in it.
2. Next to it, create `.env` (`chmod 600`) with the names from [.env.example](../../.env.example), except `DATABASE_URL`:

   | Variable | Value |
   | --- | --- |
   | `POSTGRES_DB`, `POSTGRES_USER` | For example `mydaylab` and `mydaylab_owner` |
   | `POSTGRES_PASSWORD` | Secret. `openssl rand -hex 32` |
   | `APP_RUNTIME_PASSWORD` | Secret. `openssl rand -hex 32` |
   | `AUTH_SECRET` | Secret. `openssl rand -base64 32` |
   | `AUTH_URL` | `https://<your hostname>`, no trailing slash |
   | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | One key pair, kept forever (below). The private key is secret |
   | `VAPID_SUBJECT` | Optional: `mailto:you@example.com` |

   The values may instead come from the environment `docker compose` runs in (a secrets manager, say). Either way it refuses to run any command while a required one is missing, and names it. The VAPID pair:

   ```bash
   docker run --rm --network none ghcr.io/bennettsteg/mydaylab:<sha> node_modules/.bin/web-push generate-vapid-keys
   ```

   **Moving the instance you run today onto this stack?** Follow [cutover.md](cutover.md) instead of the rest of this section: its data has to be imported before the first `up -d`, which creates an empty database.

3. Start it:

   ```bash
   cd /opt/apps/mydaylab
   docker compose up -d
   docker compose ps -a                # mydaylab and mydaylab-db healthy; the two one-shot steps Exited (0)
   docker compose logs migrate         # expect "All migrations have been successfully applied."
   docker compose logs role-password   # expect "app_runtime password set."
   ```

4. In the Cloudflare tunnel, add a public hostname pointing to `http://mydaylab:3000`. It must be the hostname in `AUTH_URL`.
5. Create your account ([accounts.md](accounts.md)) and sign in at `https://<your hostname>/login`.
6. Set up the nightly backup and run a restore test ([backups.md](backups.md)).

## Releases

There is no tag to enter. The stack runs `ghcr.io/bennettsteg/mydaylab:latest`, and what reaches it is decided in GitHub: CI publishes `latest` only from `main`, and the repository's branch protection (a reviewed pull request and passing CI) controls what can be merged there. The VM pulls the new image on its own and recreates what changed, which is the same as running this in `/opt/apps/mydaylab`:

```bash
docker compose pull
docker compose up -d
```

Setting up that timer or updater is part of the VM, not of this repository. It must run those two commands in the folder that holds `docker-compose.yml` and `.env`, and nothing else: it doesn't touch `.env`, the database volume or the compose file.

Things that do not update themselves:

- **`docker-compose.yml`:** pulling an image doesn't change it. When a pull request changes the file, copy the new one onto the VM (from the commit you merged), then run `docker compose up -d`.
- **`.env`:** if a pull request adds a variable, add it on the VM first, or `up` stops with "`NAME missing`" and the old containers keep running.
- **Postgres:** pinned in the compose file; see "Changing things".

**Migrations run on their own.** `migrate` applies every pending migration on the next `up`, so a merge to `main` changes the production schema within the updater's next run. A destructive migration can't be undone without a dump, and the nightly backup is up to a day old. So **before merging a pull request that removes data or columns**, dump the database. This is what that applies to:

- any pull request whose migration or description says data or columns are removed;
- the schema cleanup, which drops the leftover tables and columns and converts three columns and adds the Fitness ownership keys ([schema-cleanup.md](schema-cleanup.md)).

If in doubt, dump: it takes seconds.

```bash
cd /opt/apps/mydaylab
docker compose exec -T mydaylab-db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > before-release.dump
ls -lh before-release.dump   # must not be empty
```

The dump holds all your data. Keep it private, and note the time it was taken. Anything written between the dump and the update is lost if you restore it, so merge soon after. Pause the VM's updater first if you want to merge later or check the migration on a copy.

After a release, check it:

```bash
docker compose logs migrate
docker compose ps -a
```

### Rolling back

Every commit on `main` is also published as `ghcr.io/bennettsteg/mydaylab:<commit SHA>`. To go back, pin the old one in `.env` and run `docker compose up -d`:

```
MYDAYLAB_IMAGE_TAG=<the full 40-character SHA of the last good commit>
```

**While it is set the updater can't move the stack on, so empty it again (and run `docker compose pull && docker compose up -d`) once a fixed `latest` is published.** Revert or fix the pull request on `main` in the meantime, or the next merge will not reach the VM.

If the release included a migration, an older image runs against the newer schema. That is fine for an additive migration. For a destructive or incompatible one, also restore the dump into a freshly created database. Restoring over the new schema would leave the new release's tables behind. Everything written since the dump is lost.

```bash
docker compose stop mydaylab worker
# put the old SHA in MYDAYLAB_IMAGE_TAG (and the old docker-compose.yml, if it changed) first, then:
docker compose exec -T mydaylab-db sh -c 'dropdb --force -U "$POSTGRES_USER" "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
docker compose exec -T mydaylab-db sh -c 'pg_restore --exit-on-error -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < before-release.dump
docker compose up -d
```

## What is locked down

- Every service: read-only filesystem, all Linux capabilities dropped, `no-new-privileges`, memory, CPU and process limits, no published port.
- The app, the worker and the one-shot steps run as unprivileged users.
- The database gets three capabilities back (`SETUID`, `SETGID`, `DAC_READ_SEARCH`): the official image starts as root to switch to the `postgres` user, and needs them to do it. At startup it logs two `chmod: ... Operation not permitted` lines; they are harmless.
- Writable: the database volume, and small in-memory mounts for the app's `.next/cache` (64 MB, counted in its memory limit) and the database's socket and temporary files.
- `mydaylab` and `worker` connect as `app_runtime`, which can't change the schema.
- `mydaylab` and `worker` restart by themselves. The one-shot steps have `restart: "no"`: with a restart policy they would run again and again and `up` would never finish.
- After the VM reboots, Docker restarts the three long-running containers without re-running the one-shot steps.

## The trust boundary

The app is on the internet. What protects it is the login and its limits ([accounts.md](accounts.md)).

**`CF-Connecting-IP` is only trustworthy if the tunnel is the sole way in.** Publishing no port keeps the outside world to the tunnel, but `web` is shared: **any other container on it can call `http://mydaylab:3000` directly and send whatever header it likes.** It can then dodge the per-address limit, or make another address wait. The per-username limit still holds. So put only the tunnel and applications you trust on `web`, don't publish a port, and don't add another proxy in front.

## Changing things

- **A secret or setting in `.env`:** `docker compose up -d`. `APP_RUNTIME_PASSWORD` is rotated this way. `AUTH_SECRET` signs everyone out. `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB` only apply when the volume is first created; to change the password later, `docker compose exec mydaylab-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'`, type `\password`, then put the same value in `.env` and run `docker compose up -d`.
- **Postgres updates:** the version is pinned. Change the `17.x` tag in `docker-compose.yml` (it appears once) and run `docker compose up -d`. A new major version needs a dump and restore instead.
- **Never `docker compose down -v`:** it deletes the database volume.
