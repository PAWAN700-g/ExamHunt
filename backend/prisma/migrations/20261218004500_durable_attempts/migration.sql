-- CreateEnum
CREATE TYPE "AttemptStatus" AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'EXPIRED');

-- AlterTable: Add durable attempt tracking columns safely while preserving existing rows
ALTER TABLE "TestAttempt"
  ADD COLUMN "status" "AttemptStatus" NOT NULL DEFAULT 'SUBMITTED',
  ADD COLUMN "durationMinutes" INTEGER NOT NULL DEFAULT 180,
  ADD COLUMN "startedAt" TIMESTAMP(3),
  ADD COLUMN "expiresAt" TIMESTAMP(3),
  ADD COLUMN "visitedQuestions" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "markedForReview" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "questionTimers" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "updatedAt" TIMESTAMP(3);

-- Backfill existing submitted rows
UPDATE "TestAttempt"
SET
  "startedAt" = COALESCE("submittedAt", CURRENT_TIMESTAMP),
  "expiresAt" = COALESCE("submittedAt", CURRENT_TIMESTAMP) + INTERVAL '180 minutes',
  "updatedAt" = COALESCE("submittedAt", CURRENT_TIMESTAMP);

-- Enforce NOT NULL & defaults for new active attempts
ALTER TABLE "TestAttempt"
  ALTER COLUMN "status" SET DEFAULT 'IN_PROGRESS',
  ALTER COLUMN "startedAt" SET NOT NULL,
  ALTER COLUMN "startedAt" SET DEFAULT CURRENT_TIMESTAMP,
  ALTER COLUMN "expiresAt" SET NOT NULL,
  ALTER COLUMN "submittedAt" DROP NOT NULL,
  ALTER COLUMN "submittedAt" DROP DEFAULT,
  ALTER COLUMN "score" SET DEFAULT 0,
  ALTER COLUMN "answersSaved" SET DEFAULT '{}',
  ALTER COLUMN "updatedAt" SET NOT NULL;

-- CreateIndex
CREATE INDEX "TestAttempt_userId_shiftId_status_idx" ON "TestAttempt"("userId", "shiftId", "status");
