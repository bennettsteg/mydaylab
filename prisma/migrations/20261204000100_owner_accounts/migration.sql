-- Owner accounts (issue #20): credentials are set only by the `cli/account.ts` tool, never
-- over HTTP. All columns are additive/defaulted, so existing rows need no backfill and this
-- is safe with `migrate deploy`. The single existing User row starts with no username/
-- passwordHash until the operator runs the CLI's bootstrap case.
ALTER TABLE "User"
  ADD COLUMN "username" TEXT,
  ADD COLUMN "passwordHash" TEXT,
  ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "disabled" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "User_username_key" ON "User"("username");
