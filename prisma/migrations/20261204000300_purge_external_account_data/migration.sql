-- IRREVERSIBLE. Take a full database dump immediately before applying this
-- (docs/deployment/external-data-purge.md).
--
-- Data only (issue #25): the Microsoft sign-in and mail features are gone, so every stored
-- token and every synced email is deleted. The tables themselves stay for now.

DELETE FROM "Account";
DELETE FROM "NotificationItem";
