-- A Grade Entry's "courseId" must be its Category's Course, enforced by the database rather than
-- only by the server actions (docs/deployment/schema-cleanup.md). The composite foreign key
-- replaces the one on "categoryId" alone and keeps its cascade: deleting a Category deletes its
-- Entries.

-- Bring any Entry that disagrees with its Category back in step, so the constraint can be added.
UPDATE "GradeEntry" SET "courseId" = "GradeCategory"."courseId"
FROM "GradeCategory"
WHERE "GradeCategory"."id" = "GradeEntry"."categoryId"
  AND "GradeCategory"."courseId" <> "GradeEntry"."courseId";

-- CreateIndex
CREATE UNIQUE INDEX "GradeCategory_id_courseId_key" ON "GradeCategory"("id", "courseId");

-- DropForeignKey
ALTER TABLE "GradeEntry" DROP CONSTRAINT "GradeEntry_categoryId_fkey";

-- AddForeignKey
ALTER TABLE "GradeEntry" ADD CONSTRAINT "GradeEntry_categoryId_courseId_fkey" FOREIGN KEY ("categoryId", "courseId") REFERENCES "GradeCategory"("id", "courseId") ON DELETE CASCADE ON UPDATE CASCADE;
