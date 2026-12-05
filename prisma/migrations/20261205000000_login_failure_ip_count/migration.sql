-- Each failed login records where it falls in its address's run of failures (issue #24), so the
-- backoff holds at its cap however long the guessing goes on. Defaulted, so this is safe with
-- `migrate deploy`.
ALTER TABLE "LoginFailure" ADD COLUMN "ipCount" INTEGER NOT NULL DEFAULT 1;
