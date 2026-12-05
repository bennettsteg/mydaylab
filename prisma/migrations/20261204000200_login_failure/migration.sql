-- Failed-login counters for the attempt limiter (issue #24). A new table, so this is safe with
-- `migrate deploy`. app_runtime gets DML on it from the default privileges set in
-- 20261204000000_app_runtime_role.
CREATE TABLE "LoginFailure" (
    "id" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "usernameHash" TEXT NOT NULL,
    "failedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoginFailure_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LoginFailure_ip_failedAt_idx" ON "LoginFailure"("ip", "failedAt");

CREATE INDEX "LoginFailure_usernameHash_failedAt_idx" ON "LoginFailure"("usernameHash", "failedAt");

CREATE INDEX "LoginFailure_failedAt_idx" ON "LoginFailure"("failedAt");
