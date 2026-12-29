-- Fitness Exercises (issue #47). Additive only: a new enum and a new table; no existing table is
-- changed. The app_runtime role gets its privileges on the new table from the default privileges
-- set by 20261204000000_app_runtime_role.

-- CreateEnum
CREATE TYPE "ExerciseUnit" AS ENUM ('KG', 'LB');

-- CreateTable
CREATE TABLE "FitnessExercise" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "note" TEXT,
    "unit" "ExerciseUnit" NOT NULL DEFAULT 'KG',
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FitnessExercise_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FitnessExercise_userId_idx" ON "FitnessExercise"("userId");

-- AddForeignKey
ALTER TABLE "FitnessExercise" ADD CONSTRAINT "FitnessExercise_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
