#!/bin/sh
# The nightly StudyDesk backup: dump the database to a staging file, send the file to the restic
# repository, delete it. Installed as /usr/local/sbin/studydesk-backup and run by
# studydesk-backup.service; see docs/deployment/backups.md.
#
# restic reads RESTIC_REPOSITORY, RESTIC_PASSWORD and the storage key from the environment. No
# database credential is read or passed here: pg_dump runs inside the database container, over
# its local socket.
set -eu

staging_dir="${STATE_DIRECTORY:-/var/lib/studydesk-backup}"
# The same path every night: restic treats snapshots of one path as one series.
dump="$staging_dir/studydesk.dump"
partial="$dump.partial"

umask 077
# Compose reads a .env in the folder it runs from, even when given a project name. Not the stack's.
cd /

# A dump that didn't finish is never left behind.
trap 'rm -f "$partial"' EXIT
# dash (/bin/sh on Debian and Ubuntu) doesn't run the EXIT trap when a signal kills it.
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

# Given the project name, `compose exec` finds the running container by its labels without
# reading docker-compose.yml, so it needs none of the stack's variables.
db() {
  docker compose --project-name "${STUDYDESK_COMPOSE_PROJECT:-studydesk}" exec -T studydesk-db "$@"
}

# -Z0: restic compresses, and finds more in common between nights if pg_dump hasn't.
db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -Z0' </dev/null >"$partial"
# Read the whole dump back, so a truncated one is never uploaded.
db pg_restore -f /dev/null <"$partial"
# Only now replace a dump that an earlier, failed upload may have left.
mv -f "$partial" "$dump"

# If restic fails, the script stops here and the dump stays for you to look at or upload.
restic backup --retry-lock 30m --host studydesk --tag studydesk-db "$dump"
rm -f "$dump"
echo "backup complete"
