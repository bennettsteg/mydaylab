-- Course.daysOfWeek changes from INTEGER[] (1 Monday to 5 Friday) to a Weekday[] enum array,
-- converting every existing value and keeping the order it was stored in
-- (docs/deployment/schema-cleanup.md). A value outside 1 to 5 never passed validation; it is
-- dropped rather than failing the migration.

CREATE TYPE "Weekday" AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY');

ALTER TABLE "Course" ADD COLUMN "daysOfWeekConverted" "Weekday"[] NOT NULL DEFAULT '{}';

UPDATE "Course" SET "daysOfWeekConverted" = ARRAY(
  SELECT (CASE "day"
    WHEN 1 THEN 'MONDAY'
    WHEN 2 THEN 'TUESDAY'
    WHEN 3 THEN 'WEDNESDAY'
    WHEN 4 THEN 'THURSDAY'
    WHEN 5 THEN 'FRIDAY'
  END)::"Weekday"
  FROM unnest("daysOfWeek") WITH ORDINALITY AS "meeting"("day", "position")
  WHERE "day" BETWEEN 1 AND 5
  ORDER BY "position"
);

ALTER TABLE "Course" DROP COLUMN "daysOfWeek";
ALTER TABLE "Course" RENAME COLUMN "daysOfWeekConverted" TO "daysOfWeek";
ALTER TABLE "Course" ALTER COLUMN "daysOfWeek" DROP DEFAULT;
