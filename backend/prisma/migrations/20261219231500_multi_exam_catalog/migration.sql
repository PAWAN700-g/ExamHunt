-- CreateEnum
CREATE TYPE "PaperTestType" AS ENUM ('FULL_LENGTH', 'SECTIONAL', 'SUBJECT_WISE', 'CHAPTER_WISE', 'PREVIOUS_YEAR');

-- CreateTable
CREATE TABLE "ExamCategory" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamCategory_pkey" PRIMARY KEY ("id")
);

-- AlterTable Exam (non-destructive additions preserving existing Exam rows)
ALTER TABLE "Exam"
ADD COLUMN "slug" TEXT,
ADD COLUMN "displayName" TEXT,
ADD COLUMN "categoryId" TEXT,
ADD COLUMN "description" TEXT,
ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "defaultDurationMinutes" INTEGER NOT NULL DEFAULT 60,
ADD COLUMN "defaultPositiveMarks" DOUBLE PRECISION NOT NULL DEFAULT 4,
ADD COLUMN "defaultNegativeMarks" DOUBLE PRECISION NOT NULL DEFAULT -1,
ADD COLUMN "orderIndex" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable ExamSubject
CREATE TABLE "ExamSubject" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamSubject_pkey" PRIMARY KEY ("id")
);

-- CreateTable ExamChapter
CREATE TABLE "ExamChapter" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamChapter_pkey" PRIMARY KEY ("id")
);

-- AlterTable Shift
ALTER TABLE "Shift"
ADD COLUMN "testType" "PaperTestType" NOT NULL DEFAULT 'FULL_LENGTH',
ADD COLUMN "subjectId" TEXT,
ADD COLUMN "chapterId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "ExamCategory_name_key" ON "ExamCategory"("name");
CREATE UNIQUE INDEX "ExamCategory_slug_key" ON "ExamCategory"("slug");
CREATE INDEX "ExamCategory_isActive_orderIndex_idx" ON "ExamCategory"("isActive", "orderIndex");

CREATE UNIQUE INDEX "Exam_slug_key" ON "Exam"("slug");
CREATE INDEX "Exam_categoryId_isActive_idx" ON "Exam"("categoryId", "isActive");

CREATE UNIQUE INDEX "ExamSubject_examId_name_key" ON "ExamSubject"("examId", "name");
CREATE INDEX "ExamSubject_examId_isActive_idx" ON "ExamSubject"("examId", "isActive");

CREATE UNIQUE INDEX "ExamChapter_subjectId_name_key" ON "ExamChapter"("subjectId", "name");
CREATE INDEX "ExamChapter_examId_subjectId_isActive_idx" ON "ExamChapter"("examId", "subjectId", "isActive");

CREATE INDEX "Shift_examId_status_testType_idx" ON "Shift"("examId", "status", "testType");

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ExamCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ExamSubject" ADD CONSTRAINT "ExamSubject_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ExamChapter" ADD CONSTRAINT "ExamChapter_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExamChapter" ADD CONSTRAINT "ExamChapter_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "ExamSubject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Shift" ADD CONSTRAINT "Shift_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "ExamSubject"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "ExamChapter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
