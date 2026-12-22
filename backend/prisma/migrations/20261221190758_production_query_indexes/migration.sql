-- DropIndex
DROP INDEX "TestAttempt_userId_submittedAt_idx";

-- DropIndex
DROP INDEX "User_role_idx";

-- AlterTable
ALTER TABLE "ExamCategory" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Question" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "RevisionItem" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Shift" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- CreateIndex
CREATE INDEX "Shift_status_year_date_idx" ON "Shift"("status", "year", "date");

-- CreateIndex
CREATE INDEX "TestAttempt_userId_status_submittedAt_idx" ON "TestAttempt"("userId", "status", "submittedAt");

-- CreateIndex
CREATE INDEX "TestAttempt_status_submittedAt_idx" ON "TestAttempt"("status", "submittedAt");

-- CreateIndex
CREATE INDEX "User_role_createdAt_idx" ON "User"("role", "createdAt");
