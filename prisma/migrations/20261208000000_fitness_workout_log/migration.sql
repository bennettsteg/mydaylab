-- Fitness Workout Logs, their Exercise lists and Sets (issue #49). Additive only: three new
-- tables; no existing table is changed. The app_runtime role gets its privileges on them from
-- the default privileges set by 20261204000000_app_runtime_role.
--
-- "FitnessWorkoutLog"."workoutId" is a plain column with no foreign key: the Workout table
-- ships separately (20261207000000_fitness_workout), and the Workout-start ticket (#50) adds the
-- constraint (ON DELETE SET NULL) and the relation.

-- CreateTable
CREATE TABLE "FitnessWorkoutLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "localDate" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "workoutId" TEXT,
    "workoutName" TEXT,

    CONSTRAINT "FitnessWorkoutLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FitnessLogExercise" (
    "id" TEXT NOT NULL,
    "logId" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FitnessLogExercise_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FitnessSet" (
    "id" TEXT NOT NULL,
    "logId" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "weight" DECIMAL(7,2) NOT NULL,
    "reps" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FitnessSet_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FitnessWorkoutLog_userId_localDate_idx" ON "FitnessWorkoutLog"("userId", "localDate");

-- CreateIndex
CREATE INDEX "FitnessLogExercise_exerciseId_idx" ON "FitnessLogExercise"("exerciseId");

-- CreateIndex
CREATE UNIQUE INDEX "FitnessLogExercise_logId_exerciseId_key" ON "FitnessLogExercise"("logId", "exerciseId");

-- CreateIndex
CREATE INDEX "FitnessSet_logId_idx" ON "FitnessSet"("logId");

-- CreateIndex
CREATE INDEX "FitnessSet_exerciseId_idx" ON "FitnessSet"("exerciseId");

-- AddForeignKey
ALTER TABLE "FitnessWorkoutLog" ADD CONSTRAINT "FitnessWorkoutLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FitnessLogExercise" ADD CONSTRAINT "FitnessLogExercise_logId_fkey" FOREIGN KEY ("logId") REFERENCES "FitnessWorkoutLog"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FitnessLogExercise" ADD CONSTRAINT "FitnessLogExercise_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "FitnessExercise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FitnessSet" ADD CONSTRAINT "FitnessSet_logId_fkey" FOREIGN KEY ("logId") REFERENCES "FitnessWorkoutLog"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FitnessSet" ADD CONSTRAINT "FitnessSet_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "FitnessExercise"("id") ON DELETE CASCADE ON UPDATE CASCADE;
