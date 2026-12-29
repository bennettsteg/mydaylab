-- Workout Logs started from a Workout (issue #50). Additive: one index and one foreign key on a
-- column that has existed since 20261208000000_fitness_workout_log. Deleting a Workout sets the
-- Log's "workoutId" to null and leaves its "workoutName" snapshot, so a Log is never altered or
-- broken by it.

-- Nothing wrote "workoutId" before this (Logs were freehand only), but make sure no value could
-- fail the constraint.
UPDATE "FitnessWorkoutLog" SET "workoutId" = NULL
WHERE "workoutId" IS NOT NULL
  AND "workoutId" NOT IN (SELECT "id" FROM "FitnessWorkout");

-- CreateIndex
CREATE INDEX "FitnessWorkoutLog_workoutId_idx" ON "FitnessWorkoutLog"("workoutId");

-- AddForeignKey
ALTER TABLE "FitnessWorkoutLog" ADD CONSTRAINT "FitnessWorkoutLog_workoutId_fkey" FOREIGN KEY ("workoutId") REFERENCES "FitnessWorkout"("id") ON DELETE SET NULL ON UPDATE CASCADE;
