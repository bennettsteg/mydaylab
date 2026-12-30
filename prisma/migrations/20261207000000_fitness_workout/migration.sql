-- Fitness Workouts (issue #48). Additive only: two new tables; no existing table is changed. The
-- app_runtime role gets its privileges on them from the default privileges set by
-- 20261204000000_app_runtime_role.

-- CreateTable
CREATE TABLE "FitnessWorkout" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FitnessWorkout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FitnessWorkoutExercise" (
    "id" TEXT NOT NULL,
    "workoutId" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "FitnessWorkoutExercise_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FitnessWorkout_userId_idx" ON "FitnessWorkout"("userId");

-- CreateIndex
CREATE INDEX "FitnessWorkoutExercise_exerciseId_idx" ON "FitnessWorkoutExercise"("exerciseId");

-- CreateIndex
CREATE UNIQUE INDEX "FitnessWorkoutExercise_workoutId_exerciseId_key" ON "FitnessWorkoutExercise"("workoutId", "exerciseId");

-- AddForeignKey
ALTER TABLE "FitnessWorkout" ADD CONSTRAINT "FitnessWorkout_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FitnessWorkoutExercise" ADD CONSTRAINT "FitnessWorkoutExercise_workoutId_fkey" FOREIGN KEY ("workoutId") REFERENCES "FitnessWorkout"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FitnessWorkoutExercise" ADD CONSTRAINT "FitnessWorkoutExercise_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "FitnessExercise"("id") ON DELETE CASCADE ON UPDATE CASCADE;
