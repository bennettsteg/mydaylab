-- The database enforces that a Workout entry, Log entry or Set belongs to the same account as the
-- Workout or Log and the Exercise it names. Each of the three tables gains "userId", filled from
-- its Workout or Log, and its foreign keys become composite on (id, "userId"). Every key keeps
-- ON DELETE CASCADE. "FitnessWorkoutLog"."workoutId" keeps its single-column key with
-- ON DELETE SET NULL: nulling a composite key would also null "userId".

-- AlterTable
ALTER TABLE "FitnessWorkoutExercise" ADD COLUMN "userId" TEXT;
ALTER TABLE "FitnessLogExercise" ADD COLUMN "userId" TEXT;
ALTER TABLE "FitnessSet" ADD COLUMN "userId" TEXT;

-- Backfill from the parent.
UPDATE "FitnessWorkoutExercise" SET "userId" = "FitnessWorkout"."userId"
FROM "FitnessWorkout"
WHERE "FitnessWorkout"."id" = "FitnessWorkoutExercise"."workoutId";

UPDATE "FitnessLogExercise" SET "userId" = "FitnessWorkoutLog"."userId"
FROM "FitnessWorkoutLog"
WHERE "FitnessWorkoutLog"."id" = "FitnessLogExercise"."logId";

UPDATE "FitnessSet" SET "userId" = "FitnessWorkoutLog"."userId"
FROM "FitnessWorkoutLog"
WHERE "FitnessWorkoutLog"."id" = "FitnessSet"."logId";

-- A row naming another account's Exercise cannot satisfy the new keys. The app never wrote one.
DELETE FROM "FitnessWorkoutExercise" USING "FitnessExercise"
WHERE "FitnessExercise"."id" = "FitnessWorkoutExercise"."exerciseId"
  AND "FitnessExercise"."userId" <> "FitnessWorkoutExercise"."userId";

DELETE FROM "FitnessLogExercise" USING "FitnessExercise"
WHERE "FitnessExercise"."id" = "FitnessLogExercise"."exerciseId"
  AND "FitnessExercise"."userId" <> "FitnessLogExercise"."userId";

DELETE FROM "FitnessSet" USING "FitnessExercise"
WHERE "FitnessExercise"."id" = "FitnessSet"."exerciseId"
  AND "FitnessExercise"."userId" <> "FitnessSet"."userId";

-- AlterTable
ALTER TABLE "FitnessWorkoutExercise" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "FitnessLogExercise" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "FitnessSet" ALTER COLUMN "userId" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "FitnessExercise_id_userId_key" ON "FitnessExercise"("id", "userId");
CREATE UNIQUE INDEX "FitnessWorkoutLog_id_userId_key" ON "FitnessWorkoutLog"("id", "userId");
CREATE UNIQUE INDEX "FitnessWorkout_id_userId_key" ON "FitnessWorkout"("id", "userId");

-- DropForeignKey
ALTER TABLE "FitnessWorkoutExercise" DROP CONSTRAINT "FitnessWorkoutExercise_workoutId_fkey";
ALTER TABLE "FitnessWorkoutExercise" DROP CONSTRAINT "FitnessWorkoutExercise_exerciseId_fkey";
ALTER TABLE "FitnessLogExercise" DROP CONSTRAINT "FitnessLogExercise_logId_fkey";
ALTER TABLE "FitnessLogExercise" DROP CONSTRAINT "FitnessLogExercise_exerciseId_fkey";
ALTER TABLE "FitnessSet" DROP CONSTRAINT "FitnessSet_logId_fkey";
ALTER TABLE "FitnessSet" DROP CONSTRAINT "FitnessSet_exerciseId_fkey";

-- AddForeignKey
ALTER TABLE "FitnessWorkoutExercise" ADD CONSTRAINT "FitnessWorkoutExercise_workoutId_userId_fkey" FOREIGN KEY ("workoutId", "userId") REFERENCES "FitnessWorkout"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FitnessWorkoutExercise" ADD CONSTRAINT "FitnessWorkoutExercise_exerciseId_userId_fkey" FOREIGN KEY ("exerciseId", "userId") REFERENCES "FitnessExercise"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FitnessLogExercise" ADD CONSTRAINT "FitnessLogExercise_logId_userId_fkey" FOREIGN KEY ("logId", "userId") REFERENCES "FitnessWorkoutLog"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FitnessLogExercise" ADD CONSTRAINT "FitnessLogExercise_exerciseId_userId_fkey" FOREIGN KEY ("exerciseId", "userId") REFERENCES "FitnessExercise"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FitnessSet" ADD CONSTRAINT "FitnessSet_logId_userId_fkey" FOREIGN KEY ("logId", "userId") REFERENCES "FitnessWorkoutLog"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FitnessSet" ADD CONSTRAINT "FitnessSet_exerciseId_userId_fkey" FOREIGN KEY ("exerciseId", "userId") REFERENCES "FitnessExercise"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;
