-- Rename only: the data and the default of 1 are kept (docs/deployment/schema-cleanup.md).
ALTER TABLE "LoginFailure" RENAME COLUMN "ipCount" TO "runPosition";
