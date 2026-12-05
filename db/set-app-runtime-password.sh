#!/bin/sh
# Sets (and so rotates) the password of the app_runtime role. Run by the `role-password` compose
# service, after `migrate`, in the official Postgres image. It connects as the privileged user
# given by the usual PG* variables and reads the new password from APP_RUNTIME_PASSWORD. The
# password must never be a command-line argument or appear in any output or log.
set -eu

# app and worker embed the password in a connection string as it is.
case "${APP_RUNTIME_PASSWORD:-}" in
  "" | *[!A-Za-z0-9._~-]*)
    echo "APP_RUNTIME_PASSWORD must be set and URL-safe (A-Z a-z 0-9 . _ ~ -). Generate one with: openssl rand -hex 32" >&2
    exit 1
    ;;
esac

psql -X -q -v ON_ERROR_STOP=1 <<'SQL'
\set VERBOSITY terse
-- Fails here, before the password has been sent, if this user may not alter the role.
ALTER ROLE app_runtime LOGIN;
-- Keep the statement that carries the password out of the server's log, whatever the server is
-- configured to log. Only a superuser may change these.
SELECT current_setting('is_superuser') AS is_superuser \gset
\if :is_superuser
  SET log_statement = 'none';
  SET log_min_error_statement = 'panic';
  SET log_min_duration_statement = -1;
  SET log_min_duration_sample = -1;
  SET log_transaction_sample_rate = 0;
\endif
\getenv app_runtime_password APP_RUNTIME_PASSWORD
ALTER ROLE app_runtime PASSWORD :'app_runtime_password';
SQL

echo "app_runtime password set."
