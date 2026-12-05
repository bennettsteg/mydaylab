-- Least-privilege role for the app/worker connection (wired in by a later ticket; this
-- migration only creates and grants it). It can read and write existing application tables
-- but cannot alter schema, create roles, or escalate privileges. Roles are cluster-wide (not
-- per-database), so the existence check guards against a role of this name already being
-- present on the Postgres cluster; it is otherwise created once, same as any other migration.
-- No password is set here (so this file holds no secret) - set one out of band, e.g.
-- `ALTER ROLE app_runtime WITH PASSWORD '...'`, before pointing a connection string at it.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_runtime') THEN
    CREATE ROLE app_runtime WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_runtime;

-- CURRENT_USER is whichever role this migration runs as (i.e. DATABASE_URL's role while
-- `prisma migrate deploy` runs), which owns every table/sequence a future migration creates,
-- so this reaches new tables automatically without a manual re-grant. app_runtime itself never
-- owns anything - ownership stays with that migration role.
ALTER DEFAULT PRIVILEGES FOR ROLE CURRENT_USER IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE CURRENT_USER IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO app_runtime;
