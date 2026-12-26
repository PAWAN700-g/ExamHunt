const prisma = require("./prisma");

const MAX_TARGET_EXAMS = 10;
const PREPARATION_LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED", "REVISION"];
const DAILY_STUDY_MINUTES_OPTIONS = [30, 60, 120, 180, 240];
const PREFERRED_LANGUAGES = ["English", "Hindi", "Bilingual"];

const PREPARATION_LEVEL_SET = new Set(PREPARATION_LEVELS);
const DAILY_STUDY_MINUTES_SET = new Set(DAILY_STUDY_MINUTES_OPTIONS);
const PREFERRED_LANGUAGE_MAP = new Map(
  PREFERRED_LANGUAGES.map((lang) => [lang.toLowerCase(), lang])
);

function isAdminRole(role) {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}

async function loadActiveCatalogIndex(client = prisma) {
  const exams = await client.exam.findMany({
    where: { isActive: true },
    orderBy: [{ orderIndex: "asc" }, { name: "asc" }],
    select: {
      id: true,
      slug: true,
      name: true,
      displayName: true,
      category: {
        select: {
          slug: true,
          name: true,
        },
      },
    },
  });

  const byKey = new Map();
  for (const exam of exams) {
    const entry = {
      id: exam.id,
      slug: exam.slug || "",
      name: exam.name,
      displayName: exam.displayName || exam.name,
      categorySlug: exam.category?.slug || null,
      categoryName: exam.category?.name || null,
    };

    if (entry.slug) byKey.set(entry.slug.toLowerCase(), entry);
    byKey.set(entry.id.toLowerCase(), entry);
    byKey.set(entry.name.toLowerCase(), entry);
    byKey.set(entry.displayName.toLowerCase(), entry);

    if (
      entry.slug.toLowerCase() === "jee-mains" ||
      entry.name.toLowerCase() === "jee main"
    ) {
      byKey.set("jee main", entry);
      byKey.set("jee mains", entry);
    }
  }

  return { exams, byKey };
}

function findCatalogExam(catalogIndex, identifier) {
  if (typeof identifier !== "string") return null;
  const trimmed = identifier.trim();
  if (!trimmed) return null;
  return catalogIndex.byKey.get(trimmed.toLowerCase()) || null;
}

function resolveTargetExamSelections(catalogIndex, rawSelections) {
  if (!Array.isArray(rawSelections)) {
    return { error: "targetExamSlugs must be an array of exam identifiers." };
  }
  if (rawSelections.length > MAX_TARGET_EXAMS) {
    return { error: `You can select up to ${MAX_TARGET_EXAMS} target examinations.` };
  }

  const seenSlugs = new Set();
  const resolvedExams = [];

  for (const rawItem of rawSelections) {
    if (typeof rawItem !== "string" || !rawItem.trim()) {
      return { error: "Each selected examination must be a valid non-empty string." };
    }
    const matched = findCatalogExam(catalogIndex, rawItem);
    if (!matched || !matched.slug) {
      return { error: `Invalid or inactive examination selected: ${rawItem.trim()}` };
    }
    if (seenSlugs.has(matched.slug)) {
      return { error: `Duplicate examination selection is not allowed: ${matched.displayName}` };
    }
    seenSlugs.add(matched.slug);
    resolvedExams.push(matched);
  }

  return {
    exams: resolvedExams,
    slugs: resolvedExams.map((e) => e.slug),
    primaryExamName: resolvedExams[0]?.displayName || "",
  };
}

function validatePreparationLevel(raw) {
  if (raw === undefined) return { omitted: true };
  if (raw === null || raw === "") return { omitted: false, value: null };
  if (typeof raw !== "string") {
    return { error: "preparationLevel must be a valid string." };
  }
  const normalized = raw.trim().toUpperCase();
  if (!PREPARATION_LEVEL_SET.has(normalized)) {
    return {
      error: `preparationLevel must be one of: ${PREPARATION_LEVELS.join(", ")}.`,
    };
  }
  return { omitted: false, value: normalized };
}

function validateDailyStudyMinutes(raw) {
  if (raw === undefined) return { omitted: true };
  if (raw === null || raw === "") return { omitted: false, value: null };
  if (typeof raw !== "number" && typeof raw !== "string") {
    return { error: "dailyStudyMinutes must be a valid numeric study goal." };
  }
  const numeric = typeof raw === "string" ? Number(raw.trim()) : raw;
  if (!Number.isInteger(numeric) || !DAILY_STUDY_MINUTES_SET.has(numeric)) {
    return {
      error: `dailyStudyMinutes must be one of: ${DAILY_STUDY_MINUTES_OPTIONS.join(", ")}.`,
    };
  }
  return { omitted: false, value: numeric };
}

function validatePreferredLanguage(raw) {
  if (raw === undefined) return { omitted: true };
  if (raw === null || typeof raw !== "string") {
    return { error: "preferredLanguage must be a valid language string." };
  }
  const trimmed = raw.trim();
  const canonical = PREFERRED_LANGUAGE_MAP.get(trimmed.toLowerCase());
  if (!canonical) {
    return {
      error: `preferredLanguage must be one of: ${PREFERRED_LANGUAGES.join(", ")}.`,
    };
  }
  return { omitted: false, value: canonical };
}

function validateOnboardingStep(raw) {
  if (raw === undefined) return { omitted: true };
  if (typeof raw !== "number" && typeof raw !== "string") {
    return { error: "onboardingStep must be an integer between 1 and 5." };
  }
  const step = typeof raw === "string" ? Number(raw.trim()) : raw;
  if (!Number.isInteger(step) || step < 1 || step > 5) {
    return { error: "onboardingStep must be an integer between 1 and 5." };
  }
  return { omitted: false, value: step };
}

function hydrateProfileTargets(profile, catalogIndex) {
  const rawSlugs = Array.isArray(profile?.targetExamSlugs)
    ? profile.targetExamSlugs
    : [];
  const hydratedExams = [];
  const seen = new Set();

  for (const slug of rawSlugs) {
    const matched = findCatalogExam(catalogIndex, slug);
    if (matched && matched.slug && !seen.has(matched.slug)) {
      seen.add(matched.slug);
      hydratedExams.push(matched);
    }
  }

  // Fallback for legacy rows that only have targetExam string
  const rawTargetExam = typeof profile?.targetExam === "string" ? profile.targetExam.trim() : "";
  if (rawTargetExam) {
    const primaryMatch = findCatalogExam(catalogIndex, rawTargetExam);
    if (primaryMatch && primaryMatch.slug) {
      const idx = hydratedExams.findIndex((e) => e.slug === primaryMatch.slug);
      if (idx > 0) {
        hydratedExams.splice(idx, 1);
        hydratedExams.unshift(primaryMatch);
      } else if (idx === -1) {
        hydratedExams.unshift(primaryMatch);
      }
    }
  }

  const targetExamSlugs = hydratedExams.map((e) => e.slug);
  const primaryExam = hydratedExams[0] || null;
  const targetExam = primaryExam ? primaryExam.displayName : rawTargetExam;

  return {
    targetExam,
    targetExamSlug: primaryExam?.slug || null,
    targetExamSlugs,
    targetExams: hydratedExams,
  };
}

module.exports = {
  MAX_TARGET_EXAMS,
  PREPARATION_LEVELS,
  DAILY_STUDY_MINUTES_OPTIONS,
  PREFERRED_LANGUAGES,
  isAdminRole,
  loadActiveCatalogIndex,
  findCatalogExam,
  resolveTargetExamSelections,
  validatePreparationLevel,
  validateDailyStudyMinutes,
  validatePreferredLanguage,
  validateOnboardingStep,
  hydrateProfileTargets,
};
