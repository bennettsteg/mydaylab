-- GradeEntry.date held a plain day as an instant at UTC midnight; it becomes a DATE column
-- (docs/deployment/schema-cleanup.md). The day is the UTC day of the stored instant, which is
-- the day every entry was saved as.
ALTER TABLE "GradeEntry" ALTER COLUMN "date" SET DATA TYPE DATE USING ("date"::date);
