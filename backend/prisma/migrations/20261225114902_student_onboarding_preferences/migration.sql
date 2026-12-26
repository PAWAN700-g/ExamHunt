-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "dailyStudyMinutes" INTEGER,
ADD COLUMN     "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "onboardingCompletedAt" TIMESTAMP(3),
ADD COLUMN     "onboardingStep" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "preferredLanguage" TEXT NOT NULL DEFAULT 'English',
ADD COLUMN     "preparationLevel" TEXT,
ADD COLUMN     "targetExamSlugs" TEXT[] DEFAULT ARRAY[]::TEXT[],
ALTER COLUMN "targetExam" SET DEFAULT '';

-- Backfill existing profiles so pre-existing accounts keep their targetExam/date and skip first-time onboarding
UPDATE "Profile" AS p
SET
  "targetExamSlugs" = CASE
    WHEN NULLIF(BTRIM(p."targetExam"), '') IS NOT NULL THEN
      COALESCE(
        (
          SELECT ARRAY[e."slug"]
          FROM "Exam" AS e
          WHERE e."slug" IS NOT NULL
            AND (
              LOWER(e."slug") = LOWER(BTRIM(p."targetExam"))
              OR LOWER(COALESCE(e."displayName", '')) = LOWER(BTRIM(p."targetExam"))
              OR LOWER(e."name") = LOWER(BTRIM(p."targetExam"))
              OR (LOWER(BTRIM(p."targetExam")) IN ('jee main', 'jee mains') AND e."slug" = 'jee-mains')
            )
          ORDER BY e."orderIndex" ASC
          LIMIT 1
        ),
        ARRAY[]::TEXT[]
      )
    ELSE ARRAY[]::TEXT[]
  END,
  "onboardingCompleted" = true,
  "onboardingStep" = 5,
  "onboardingCompletedAt" = COALESCE(p."onboardingCompletedAt", NOW());
