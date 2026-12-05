-- Close two ways app_runtime (20261204000000_app_runtime_role) could do more than ordinary data
-- operations. Revokes only: no data is touched.

-- That migration's "ON ALL TABLES" grant included Prisma's own migration history, which already
-- existed. Rewriting it would make the privileged migrate step re-run or skip migrations.
-- Guarded because the table is absent when the SQL is applied to a shadow database.
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    REVOKE ALL ON TABLE public."_prisma_migrations" FROM app_runtime;
  END IF;
END
$$;

-- Postgres 14 and older let every role create objects in `public`, and a database upgraded from
-- one keeps that. A no-op on a database first created by Postgres 15 or later.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
