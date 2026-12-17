-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('STUDENT', 'ADMIN');

-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "age" INTEGER,
ADD COLUMN     "currentStreak" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "lastActiveDate" TIMESTAMP(3),
ADD COLUMN     "longestStreak" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "school" TEXT,
ADD COLUMN     "streakHistory" JSONB,
ALTER COLUMN "targetExam" SET DEFAULT 'JEE Mains';

-- AlterTable
ALTER TABLE "Question" ALTER COLUMN "positiveMarks" SET DEFAULT 4,
ALTER COLUMN "positiveMarks" SET DATA TYPE DOUBLE PRECISION,
ALTER COLUMN "negativeMarks" SET DEFAULT -1,
ALTER COLUMN "negativeMarks" SET DATA TYPE DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "TestAttempt" ALTER COLUMN "score" SET DATA TYPE DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "role" "UserRole" NOT NULL DEFAULT 'STUDENT';

-- CreateTable
CREATE TABLE "ContactMessage" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContactMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ContactMessage_email_idx" ON "ContactMessage"("email");

-- CreateIndex
CREATE INDEX "ContactMessage_createdAt_idx" ON "ContactMessage"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Exam_name_key" ON "Exam"("name");

-- CreateIndex
CREATE INDEX "Question_shiftId_subject_idx" ON "Question"("shiftId", "subject");

-- CreateIndex
CREATE INDEX "Shift_examId_idx" ON "Shift"("examId");

-- CreateIndex
CREATE UNIQUE INDEX "Shift_examId_name_key" ON "Shift"("examId", "name");

-- CreateIndex
CREATE INDEX "TestAttempt_userId_submittedAt_idx" ON "TestAttempt"("userId", "submittedAt");

-- CreateIndex
CREATE INDEX "TestAttempt_shiftId_idx" ON "TestAttempt"("shiftId");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");
