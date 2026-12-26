const prisma = require("../lib/prisma");
const { validateSafeUrl } = require("../lib/securityValidation");
const { parsePaginationParams, buildPaginationMeta } = require("../lib/pagination");
const {
  MAX_TARGET_EXAMS,
  loadActiveCatalogIndex,
  findCatalogExam,
  resolveTargetExamSelections,
  validatePreparationLevel,
  validateDailyStudyMinutes,
  validatePreferredLanguage,
  validateOnboardingStep,
  hydrateProfileTargets,
  isAdminRole,
} = require("../lib/examPreferences");

const PROFILE_LIMITS = {
  fullNameMin: 2,
  fullNameMax: 80,
  schoolMax: 120,
  targetExamMax: 60,
  avatarUrlMax: 500,
};

function validateProfileStringField(
  raw,
  { fieldName, minLength = 0, maxLength, allowEmpty = false, allowNull = false }
) {
  if (raw === undefined) {
    return { omitted: true };
  }
  if (raw === null) {
    if (allowNull) return { omitted: false, value: null };
    return { error: `${fieldName} must be a valid string.` };
  }
  if (typeof raw !== "string") {
    return { error: `${fieldName} must be a string.` };
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    if (!allowEmpty) {
      return { error: `${fieldName} cannot be empty.` };
    }
    return { omitted: false, value: allowNull ? null : "" };
  }
  if (minLength > 0 && trimmed.length < minLength) {
    return { error: `${fieldName} must be at least ${minLength} characters.` };
  }
  if (trimmed.length > maxLength) {
    return { error: `${fieldName} must not exceed ${maxLength} characters.` };
  }
  return { omitted: false, value: trimmed };
}

function computeDaysRemaining(targetExamDate) {
  if (!targetExamDate) return null;
  const target = new Date(targetExamDate);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const targetUtc = Date.UTC(
    target.getUTCFullYear(),
    target.getUTCMonth(),
    target.getUTCDate()
  );
  return Math.round((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

function formatProfile(user, streakData = null, catalogIndex = null) {
  const profile = user.profiles;
  const admin = isAdminRole(user.role);
  const targets = catalogIndex
    ? hydrateProfileTargets(profile, catalogIndex)
    : {
        targetExam: profile?.targetExam ?? "",
        targetExamSlug: Array.isArray(profile?.targetExamSlugs)
          ? profile.targetExamSlugs[0] || null
          : null,
        targetExamSlugs: Array.isArray(profile?.targetExamSlugs)
          ? profile.targetExamSlugs
          : [],
        targetExams: [],
      };
  const targetExamDateIso = profile?.targetExamDate
    ? new Date(profile.targetExamDate).toISOString().split("T")[0]
    : null;
  const onboardingCompletedAtIso = profile?.onboardingCompletedAt
    ? new Date(profile.onboardingCompletedAt).toISOString()
    : null;

  return {
    id: user.id,
    email: user.email,
    role: user.role,
    fullName: profile?.fullName ?? "",
    targetExam: targets.targetExam,
    targetExamSlug: targets.targetExamSlug,
    targetExamSlugs: targets.targetExamSlugs,
    targetExams: targets.targetExams,
    targetExamDate: targetExamDateIso,
    daysRemaining: computeDaysRemaining(profile?.targetExamDate),
    preparationLevel: profile?.preparationLevel ?? null,
    dailyStudyMinutes: profile?.dailyStudyMinutes ?? null,
    preferredLanguage: profile?.preferredLanguage ?? "English",
    onboardingCompleted: admin ? true : Boolean(profile?.onboardingCompleted),
    onboardingStep: admin ? 5 : (profile?.onboardingStep ?? 1),
    onboardingCompletedAt: onboardingCompletedAtIso,
    age: profile?.age ?? null,
    school: profile?.school ?? "",
    avatarUrl: profile?.avatarUrl ?? null,
    currentStreak: streakData?.currentStreak ?? profile?.currentStreak ?? 1,
    longestStreak: streakData?.longestStreak ?? profile?.longestStreak ?? 1,
    lastActiveDate:
      streakData?.lastActiveDate ??
      (profile?.lastActiveDate ? new Date(profile.lastActiveDate).toISOString() : null),
    streakHistory:
      streakData?.streakHistory ??
      (Array.isArray(profile?.streakHistory) ? profile.streakHistory : []),
  };
}

async function updateAndGetStreak(userId, forceCheckInToday = false) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { profiles: true },
  });

  if (!user || !user.profiles) {
    const todayStr = new Date().toISOString().split("T")[0];
    return {
      currentStreak: 1,
      longestStreak: 1,
      lastActiveDate: new Date().toISOString(),
      isActiveToday: true,
      streakHistory: [todayStr],
    };
  }

  const profile = user.profiles;

  const attempts = await prisma.testAttempt.findMany({
    where: { userId },
    select: { submittedAt: true },
  });

  const activeDatesSet = new Set();

  attempts.forEach((a) => {
    if (a.submittedAt) {
      const dStr = new Date(a.submittedAt).toISOString().split("T")[0];
      activeDatesSet.add(dStr);
    }
  });

  if (Array.isArray(profile.streakHistory)) {
    profile.streakHistory.forEach((dStr) => {
      if (dStr) activeDatesSet.add(dStr);
    });
  }

  const todayStr = new Date().toISOString().split("T")[0];

  if (forceCheckInToday) {
    activeDatesSet.add(todayStr);
  }

  const isActiveToday = activeDatesSet.has(todayStr);

  let count = 0;
  let checkDate = new Date();
  let dateStr = checkDate.toISOString().split("T")[0];

  if (activeDatesSet.has(dateStr)) {
    while (activeDatesSet.has(dateStr)) {
      count++;
      checkDate.setDate(checkDate.getDate() - 1);
      dateStr = checkDate.toISOString().split("T")[0];
    }
  } else {
    const yesterday = new Date(checkDate);
    yesterday.setDate(yesterday.getDate() - 1);
    let yDateStr = yesterday.toISOString().split("T")[0];

    if (activeDatesSet.has(yDateStr)) {
      checkDate = yesterday;
      while (activeDatesSet.has(yDateStr)) {
        count++;
        checkDate.setDate(checkDate.getDate() - 1);
        yDateStr = checkDate.toISOString().split("T")[0];
      }
    } else {
      count = 0;
    }
  }

  const sortedDates = Array.from(activeDatesSet).sort();
  let maxStreak = 0;
  let tempStreak = 0;
  let prevDate = null;

  for (const dStr of sortedDates) {
    const d = new Date(dStr);
    if (!prevDate) {
      tempStreak = 1;
    } else {
      const diffMs = d.getTime() - prevDate.getTime();
      const diffDays = Math.round(diffMs / (1000 * 3600 * 24));
      if (diffDays === 1) {
        tempStreak++;
      } else if (diffDays > 1) {
        tempStreak = 1;
      }
    }
    prevDate = d;
    if (tempStreak > maxStreak) {
      maxStreak = tempStreak;
    }
  }

  const finalCurrentStreak = Math.max(count, 0);
  const finalLongestStreak = Math.max(maxStreak, finalCurrentStreak, 1);
  const streakHistory = Array.from(activeDatesSet).sort();

  await prisma.profile.update({
    where: { userId },
    data: {
      currentStreak: finalCurrentStreak,
      longestStreak: finalLongestStreak,
      lastActiveDate: isActiveToday ? new Date() : profile.lastActiveDate,
      streakHistory,
    },
  });

  return {
    currentStreak: finalCurrentStreak,
    longestStreak: finalLongestStreak,
    lastActiveDate: profile.lastActiveDate ? new Date(profile.lastActiveDate).toISOString() : null,
    isActiveToday,
    streakHistory,
  };
}

exports.syncProfile = async (req, res) => {
  try {
    const userId = req.user.userId;

    const fullNameCheck = validateProfileStringField(req.body.fullName, {
      fieldName: "fullName",
      minLength: PROFILE_LIMITS.fullNameMin,
      maxLength: PROFILE_LIMITS.fullNameMax,
      allowEmpty: true,
    });
    if (fullNameCheck.error) {
      return res.status(400).json({ error: fullNameCheck.error });
    }

    const schoolCheck = validateProfileStringField(req.body.school, {
      fieldName: "school",
      maxLength: PROFILE_LIMITS.schoolMax,
      allowEmpty: true,
      allowNull: true,
    });
    if (schoolCheck.error) {
      return res.status(400).json({ error: schoolCheck.error });
    }

    const targetExamCheck = validateProfileStringField(req.body.targetExam, {
      fieldName: "targetExam",
      minLength: 1,
      maxLength: PROFILE_LIMITS.targetExamMax,
      allowEmpty: false,
    });
    if (targetExamCheck.error) {
      return res.status(400).json({ error: targetExamCheck.error });
    }

    const avatarCheck = validateSafeUrl(req.body.avatarUrl, {
      fieldName: "avatarUrl",
      allowRelativePath: false,
      maxLength: PROFILE_LIMITS.avatarUrlMax,
    });
    if (avatarCheck.error) {
      return res.status(400).json({ error: avatarCheck.error });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { profiles: true },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    const rawFallbackName = user.profiles?.fullName || user.email?.split("@")[0] || "Student";
    const fullName =
      !fullNameCheck.omitted && fullNameCheck.value
        ? fullNameCheck.value
        : rawFallbackName.slice(0, PROFILE_LIMITS.fullNameMax);

    const catalogIndex = await loadActiveCatalogIndex();
    let validatedTargetExam = undefined;
    let validatedTargetSlugs = undefined;
    if (!targetExamCheck.omitted) {
      const matchedExam = findCatalogExam(catalogIndex, targetExamCheck.value);
      if (!matchedExam || !matchedExam.slug) {
        return res
          .status(400)
          .json({ error: `Invalid or inactive target examination: ${targetExamCheck.value}` });
      }
      validatedTargetExam = matchedExam.displayName;
      const existingSlugs = Array.isArray(user.profiles?.targetExamSlugs)
        ? user.profiles.targetExamSlugs
        : [];
      validatedTargetSlugs = [
        matchedExam.slug,
        ...existingSlugs.filter((s) => s !== matchedExam.slug),
      ].slice(0, MAX_TARGET_EXAMS);
    }

    if (user.profiles) {
      await prisma.profile.update({
        where: { userId: user.id },
        data: {
          fullName,
          ...(!schoolCheck.omitted ? { school: schoolCheck.value } : {}),
          ...(validatedTargetExam !== undefined
            ? { targetExam: validatedTargetExam, targetExamSlugs: validatedTargetSlugs }
            : {}),
          ...(!avatarCheck.omitted && avatarCheck.value ? { avatarUrl: avatarCheck.value } : {}),
        },
      });
    } else {
      await prisma.profile.create({
        data: {
          userId: user.id,
          fullName,
          school: !schoolCheck.omitted ? schoolCheck.value : null,
          targetExam: validatedTargetExam ?? "",
          targetExamSlugs: validatedTargetSlugs ?? [],
          preferredLanguage: "English",
          onboardingCompleted: isAdminRole(user.role),
          onboardingStep: isAdminRole(user.role) ? 5 : 1,
          avatarUrl: !avatarCheck.omitted ? avatarCheck.value : null,
          currentStreak: 1,
          longestStreak: 1,
          lastActiveDate: new Date(),
          streakHistory: [new Date().toISOString().split("T")[0]],
        },
      });
    }

    const updatedUser = await prisma.user.findUnique({
      where: { id: user.id },
      include: { profiles: true },
    });

    const streakData = await updateAndGetStreak(user.id);

    return res.json({
      message: "Profile synced successfully.",
      profile: formatProfile(updatedUser, streakData, catalogIndex),
    });
  } catch (error) {
    console.error("Sync Error:", error);
    return res.status(500).json({ error: "Failed to sync user profile." });
  }
};

exports.getProfile = async (req, res) => {
  try {
    const [user, catalogIndex] = await Promise.all([
      prisma.user.findUnique({
        where: { id: req.user.userId },
        include: { profiles: true },
      }),
      loadActiveCatalogIndex(),
    ]);

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    const streakData = await updateAndGetStreak(req.user.userId);

    return res.json({ profile: formatProfile(user, streakData, catalogIndex) });
  } catch (error) {
    console.error("Get Profile Error:", error);
    return res.status(500).json({ error: "Failed to fetch profile." });
  }
};

exports.getStreak = async (req, res) => {
  try {
    const streakData = await updateAndGetStreak(req.user.userId);
    return res.json({ streak: streakData });
  } catch (error) {
    console.error("Get Streak Error:", error);
    return res.status(500).json({ error: "Failed to fetch streak." });
  }
};

exports.checkInStreak = async (req, res) => {
  try {
    const streakData = await updateAndGetStreak(req.user.userId, true);
    return res.json({ message: "Check-in recorded successfully!", streak: streakData });
  } catch (error) {
    console.error("Check In Error:", error);
    return res.status(500).json({ error: "Failed to record check-in." });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    const {
      fullName,
      targetExam,
      targetExamSlugs,
      targetExamDate,
      preparationLevel,
      dailyStudyMinutes,
      preferredLanguage,
      onboardingStep,
      onboardingCompleted,
      skipOnboarding,
      age,
      school,
      avatarUrl,
    } = req.body;

    const fullNameCheck = validateProfileStringField(fullName, {
      fieldName: "fullName",
      minLength: PROFILE_LIMITS.fullNameMin,
      maxLength: PROFILE_LIMITS.fullNameMax,
      allowEmpty: false,
    });
    if (fullNameCheck.error) {
      return res.status(400).json({ error: fullNameCheck.error });
    }

    const targetExamCheck = validateProfileStringField(targetExam, {
      fieldName: "targetExam",
      minLength: 1,
      maxLength: PROFILE_LIMITS.targetExamMax,
      allowEmpty: false,
    });
    if (targetExamCheck.error) {
      return res.status(400).json({ error: targetExamCheck.error });
    }

    const prepLevelCheck = validatePreparationLevel(preparationLevel);
    if (prepLevelCheck.error) {
      return res.status(400).json({ error: prepLevelCheck.error });
    }

    const studyMinutesCheck = validateDailyStudyMinutes(dailyStudyMinutes);
    if (studyMinutesCheck.error) {
      return res.status(400).json({ error: studyMinutesCheck.error });
    }

    const languageCheck = validatePreferredLanguage(preferredLanguage);
    if (languageCheck.error) {
      return res.status(400).json({ error: languageCheck.error });
    }

    const stepCheck = validateOnboardingStep(onboardingStep);
    if (stepCheck.error) {
      return res.status(400).json({ error: stepCheck.error });
    }

    if (onboardingCompleted !== undefined && typeof onboardingCompleted !== "boolean") {
      return res.status(400).json({ error: "onboardingCompleted must be a boolean." });
    }
    if (skipOnboarding !== undefined && typeof skipOnboarding !== "boolean") {
      return res.status(400).json({ error: "skipOnboarding must be a boolean." });
    }

    const schoolCheck = validateProfileStringField(school, {
      fieldName: "school",
      maxLength: PROFILE_LIMITS.schoolMax,
      allowEmpty: true,
      allowNull: true,
    });
    if (schoolCheck.error) {
      return res.status(400).json({ error: schoolCheck.error });
    }

    const avatarCheck = validateSafeUrl(avatarUrl, {
      fieldName: "avatarUrl",
      allowRelativePath: false,
      maxLength: PROFILE_LIMITS.avatarUrlMax,
    });
    if (avatarCheck.error) {
      return res.status(400).json({ error: avatarCheck.error });
    }

    const [user, catalogIndex] = await Promise.all([
      prisma.user.findUnique({
        where: { id: req.user.userId },
        include: { profiles: true },
      }),
      loadActiveCatalogIndex(),
    ]);

    if (!user || !user.profiles) {
      return res.status(404).json({ error: "Profile not found." });
    }

    const updateData = {};
    if (!fullNameCheck.omitted) updateData.fullName = fullNameCheck.value;
    if (!schoolCheck.omitted) updateData.school = schoolCheck.value ?? "";
    if (!avatarCheck.omitted) updateData.avatarUrl = avatarCheck.value;
    if (!prepLevelCheck.omitted) updateData.preparationLevel = prepLevelCheck.value;
    if (!studyMinutesCheck.omitted) updateData.dailyStudyMinutes = studyMinutesCheck.value;
    if (!languageCheck.omitted) updateData.preferredLanguage = languageCheck.value;

    // Validate and synchronize multi-exam slugs and primary targetExam
    let nextSlugs = null;
    if (targetExamSlugs !== undefined) {
      const resolvedList = resolveTargetExamSelections(catalogIndex, targetExamSlugs);
      if (resolvedList.error) {
        return res.status(400).json({ error: resolvedList.error });
      }
      nextSlugs = [...resolvedList.slugs];
    }

    if (!targetExamCheck.omitted) {
      const matchedPrimary = findCatalogExam(catalogIndex, targetExamCheck.value);
      if (!matchedPrimary || !matchedPrimary.slug) {
        return res.status(400).json({
          error: `Invalid or inactive target examination: ${targetExamCheck.value}`,
        });
      }
      const baseSlugs =
        nextSlugs !== null
          ? nextSlugs
          : Array.isArray(user.profiles.targetExamSlugs)
          ? user.profiles.targetExamSlugs
          : [];
      const reordered = [
        matchedPrimary.slug,
        ...baseSlugs.filter((s) => s !== matchedPrimary.slug),
      ].slice(0, MAX_TARGET_EXAMS);
      updateData.targetExamSlugs = reordered;
      updateData.targetExam = matchedPrimary.displayName;
    } else if (nextSlugs !== null) {
      updateData.targetExamSlugs = nextSlugs;
      if (nextSlugs.length > 0) {
        const primary = findCatalogExam(catalogIndex, nextSlugs[0]);
        updateData.targetExam = primary?.displayName || "";
      } else {
        updateData.targetExam = "";
      }
    }

    if (targetExamDate !== undefined) {
      if (targetExamDate === "" || targetExamDate === null) {
        updateData.targetExamDate = null;
      } else if (typeof targetExamDate !== "string") {
        return res.status(400).json({ error: "targetExamDate must be a string." });
      } else {
        const raw = targetExamDate.trim();
        const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw)
          ? new Date(`${raw}T00:00:00.000Z`)
          : new Date(raw);
        if (Number.isNaN(parsed.getTime())) {
          return res.status(400).json({ error: "Invalid targetExamDate format. Use YYYY-MM-DD." });
        }
        updateData.targetExamDate = parsed;
      }
    }

    if (age !== undefined) {
      if (age === "" || age === null) {
        updateData.age = null;
      } else {
        if (typeof age !== "number" && typeof age !== "string") {
          return res.status(400).json({ error: "Age must be a valid integer between 5 and 100." });
        }
        const rawAge = typeof age === "string" ? age.trim() : age;
        const parsedAge = Number(rawAge);
        if (!Number.isInteger(parsedAge) || parsedAge < 5 || parsedAge > 100) {
          return res.status(400).json({ error: "Age must be between 5 and 100." });
        }
        updateData.age = parsedAge;
      }
    }

    const markComplete = onboardingCompleted === true || skipOnboarding === true;
    if (markComplete) {
      updateData.onboardingCompleted = true;
      updateData.onboardingStep = 5;
      // Always generate onboardingCompletedAt on the server
      updateData.onboardingCompletedAt = user.profiles.onboardingCompletedAt || new Date();
    } else if (!stepCheck.omitted) {
      // Preserve existing onboardingCompleted=true when editing preferences after completion
      updateData.onboardingStep = user.profiles.onboardingCompleted ? 5 : stepCheck.value;
    }

    await prisma.profile.update({
      where: { userId: user.id },
      data: updateData,
    });

    const updatedUser = await prisma.user.findUnique({
      where: { id: user.id },
      include: { profiles: true },
    });

    return res.json({
      message: "Profile updated successfully.",
      profile: formatProfile(updatedUser, null, catalogIndex),
    });
  } catch (error) {
    console.error("Update Profile Error:", error);
    return res.status(500).json({ error: "Failed to update profile." });
  }
};

exports.getTestAttempts = async (req, res) => {
  try {
    const userId = req.user.userId;
    const pagination = parsePaginationParams(req.query);
    if (pagination.error) {
      return res.status(400).json({ error: pagination.error });
    }

    const rawExamFilter =
      typeof req.query.exam === "string" ? req.query.exam.trim() : "";
    if (rawExamFilter.length > 100) {
      return res.status(400).json({ error: "Exam filter is too long." });
    }
    const hasExamFilter =
      rawExamFilter.length > 0 && rawExamFilter.toLowerCase() !== "all";

    const where = { userId, status: "SUBMITTED" };
    if (hasExamFilter) {
      const lowerExam = rawExamFilter.toLowerCase();
      if (lowerExam === "jee main" || lowerExam === "jee mains") {
        where.shift = {
          exam: {
            OR: [
              { name: { equals: "JEE Main", mode: "insensitive" } },
              { name: { equals: "JEE Mains", mode: "insensitive" } },
              { displayName: { equals: "JEE Mains", mode: "insensitive" } },
              { slug: { equals: "jee-mains", mode: "insensitive" } },
            ],
          },
        };
      } else {
        where.shift = {
          exam: {
            OR: [
              { name: { equals: rawExamFilter, mode: "insensitive" } },
              { displayName: { equals: rawExamFilter, mode: "insensitive" } },
              { slug: { equals: rawExamFilter, mode: "insensitive" } },
            ],
          },
        };
      }
    }
    const sortOrder = String(req.query.sort || "").toLowerCase() === "desc" ? "desc" : "asc";

    const [totalTestsTaken, attempts, distinctExamRows] = await Promise.all([
      prisma.testAttempt.count({ where }),
      prisma.testAttempt.findMany({
        where,
        select: {
          id: true,
          score: true,
          submittedAt: true,
          answersSaved: true,
          shift: {
            select: {
              name: true,
              maxMarks: true,
              exam: {
                select: { name: true },
              },
            },
          },
        },
        orderBy: { submittedAt: sortOrder },
        skip: pagination.skip,
        take: pagination.take,
      }),
      hasExamFilter
        ? prisma.testAttempt.findMany({
            where: { userId, status: "SUBMITTED" },
            distinct: ["shiftId"],
            select: {
              shift: {
                select: {
                  exam: { select: { name: true, displayName: true } },
                },
              },
            },
          })
        : Promise.resolve(null),
    ]);

    const formatAttemptRow = (attempt) => {
      const examName = attempt.shift?.exam?.name || "JEE Main";
      const shiftName = attempt.shift?.name || "Shift Paper";
      const savedSummary =
        attempt.answersSaved && typeof attempt.answersSaved === "object"
          ? attempt.answersSaved.summary
          : null;
      const maxMarksRaw = Number(savedSummary?.maxMarks ?? attempt.shift?.maxMarks ?? 300);
      const maxMarks = Number.isFinite(maxMarksRaw) && maxMarksRaw > 0 ? maxMarksRaw : 300;
      const score = Number(attempt.score ?? 0);
      const percentage = Math.max(0, parseFloat(((score / maxMarks) * 100).toFixed(1)));

      let correctCount = 0;
      let incorrectCount = 0;
      let unattemptedCount = 0;

      if (attempt.answersSaved && typeof attempt.answersSaved === "object") {
        if (savedSummary) {
          correctCount = savedSummary.correctCount || 0;
          incorrectCount = savedSummary.incorrectCount || 0;
          unattemptedCount = savedSummary.unattemptedCount || 0;
        } else {
          const metricsSource = attempt.answersSaved.metrics || attempt.answersSaved;
          const metrics = Object.values(metricsSource);
          metrics.forEach((m) => {
            if (m && m.selected) {
              if (m.isCorrect) correctCount++;
              else incorrectCount++;
            } else {
              unattemptedCount++;
            }
          });
        }
      }

      return {
        id: attempt.id,
        examName,
        shiftName,
        score,
        maxMarks,
        percentage,
        submittedAt: attempt.submittedAt,
        correctCount,
        incorrectCount,
        unattemptedCount,
      };
    };

    const formattedAttempts = attempts.map(formatAttemptRow);

    let summaryRows = formattedAttempts;
    if (totalTestsTaken > attempts.length || pagination.skip > 0) {
      const allLightRows = await prisma.testAttempt.findMany({
        where,
        select: {
          id: true,
          score: true,
          submittedAt: true,
          answersSaved: true,
          shift: {
            select: {
              name: true,
              maxMarks: true,
              exam: { select: { name: true } },
            },
          },
        },
        orderBy: { submittedAt: "asc" },
        take: 500,
      });
      summaryRows = allLightRows.map(formatAttemptRow);
    }

    const highestScoresByExam = {};
    let overallMaxScore = 0;
    let totalPctSum = 0;

    summaryRows.forEach((row) => {
      totalPctSum += row.percentage;
      if (!highestScoresByExam[row.examName] || row.score > highestScoresByExam[row.examName].score) {
        highestScoresByExam[row.examName] = {
          score: row.score,
          maxMarks: row.maxMarks,
          percentage: row.percentage,
          shiftName: row.shiftName,
          date: row.submittedAt,
        };
      }

      const altExamName =
        row.examName.toLowerCase().replace(/s$/, "") === "jee main"
          ? row.examName.toLowerCase().endsWith("s")
            ? "JEE Main"
            : "JEE Mains"
          : null;
      if (
        altExamName &&
        (!highestScoresByExam[altExamName] || row.score > highestScoresByExam[altExamName].score)
      ) {
        highestScoresByExam[altExamName] = {
          score: row.score,
          maxMarks: row.maxMarks,
          percentage: row.percentage,
          shiftName: row.shiftName,
          date: row.submittedAt,
        };
      }

      if (row.score > overallMaxScore) {
        overallMaxScore = row.score;
      }
    });

    const averagePercentage =
      summaryRows.length > 0 ? parseFloat((totalPctSum / summaryRows.length).toFixed(1)) : 0;

    const availableExams = hasExamFilter && distinctExamRows
      ? Array.from(
          new Set(
            distinctExamRows
              .map((row) => row.shift?.exam?.name)
              .filter(Boolean)
          )
        )
      : Array.from(new Set(summaryRows.map((row) => row.examName).filter(Boolean)));

    return res.json({
      performance: {
        highestScoresByExam,
        overallMaxScore,
        totalTestsTaken,
        averagePercentage,
        availableExams,
        attempts: formattedAttempts,
        pagination: buildPaginationMeta({
          page: pagination.page,
          limit: pagination.limit,
          total: totalTestsTaken,
        }),
      },
    });
  } catch (error) {
    console.error("Get Test Attempts Error:", error);
    return res.status(500).json({ error: "Failed to fetch test attempt history." });
  }
};

