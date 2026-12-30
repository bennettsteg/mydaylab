-- DESTRUCTIVE. Take a full database dump immediately before applying this
-- (docs/deployment/schema-cleanup.md).
--
-- Drops tables and columns nothing has read or written since the Auth.js database adapter, the
-- mail sync and the Microsoft sign-in were removed.

DROP TABLE "Account";
DROP TABLE "Session";
DROP TABLE "VerificationToken";
DROP TABLE "NotificationItem";
DROP TABLE "MailSyncState";

DROP TYPE "NotificationSource";

DROP INDEX "User_email_key";
ALTER TABLE "User" DROP COLUMN "email",
DROP COLUMN "emailVerified",
DROP COLUMN "image";
