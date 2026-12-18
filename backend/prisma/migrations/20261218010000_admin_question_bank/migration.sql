-- CreateEnum
CREATE TYPE "ExamStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- AlterTable: Extend Shift safely; existing shifts become PUBLISHED so existing portal stays intact
ALTER TABLE "Shift"
  ADD COLUMN "year" INTEGER NOT NULL DEFAULT 2026,
  ADD COLUMN "session" TEXT NOT NULL DEFAULT 'January Attempt',
  ADD COLUMN "durationMinutes" INTEGER NOT NULL DEFAULT 180,
  ADD COLUMN "maxMarks" DOUBLE PRECISION NOT NULL DEFAULT 300,
  ADD COLUMN "positiveMarks" DOUBLE PRECISION NOT NULL DEFAULT 4,
  ADD COLUMN "negativeMarks" DOUBLE PRECISION NOT NULL DEFAULT -1,
  ADD COLUMN "status" "ExamStatus" NOT NULL DEFAULT 'PUBLISHED',
  ADD COLUMN "source" TEXT,
  ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Backfill existing shifts' year/maxMarks from actual data
UPDATE "Shift" s
SET
  "year" = EXTRACT(YEAR FROM s."date")::INTEGER,
  "maxMarks" = COALESCE(
    (SELECT SUM(q."positiveMarks") FROM "Question" q WHERE q."shiftId" = s.id),
    300
  ),
  "source" = COALESCE(s."source", 'Database Practice Set');

-- New shifts default to DRAFT until published by Admin
ALTER TABLE "Shift" ALTER COLUMN "status" SET DEFAULT 'DRAFT';

-- AlterTable: Extend Question with topic, difficulty, type, explanation, timestamps
ALTER TABLE "Question"
  ADD COLUMN "topic" TEXT NOT NULL DEFAULT 'General',
  ADD COLUMN "difficulty" TEXT NOT NULL DEFAULT 'Medium',
  ADD COLUMN "questionType" TEXT NOT NULL DEFAULT 'MCQ',
  ADD COLUMN "explanation" TEXT,
  ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable: AdminAuditLog
CREATE TABLE "AdminAuditLog" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "adminEmail" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Shift_status_year_idx" ON "Shift"("status", "year");
CREATE INDEX "Question_subject_topic_difficulty_idx" ON "Question"("subject", "topic", "difficulty");
CREATE INDEX "AdminAuditLog_adminId_createdAt_idx" ON "AdminAuditLog"("adminId", "createdAt");
CREATE INDEX "AdminAuditLog_action_createdAt_idx" ON "AdminAuditLog"("action", "createdAt");

-- AddForeignKey
ALTER TABLE "AdminAuditLog" ADD CONSTRAINT "AdminAuditLog_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
