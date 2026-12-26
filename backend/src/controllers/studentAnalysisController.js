const prisma = require("../lib/prisma");
const { parsePaginationParams, buildPaginationMeta } = require("../lib/pagination");

const MIN_SAMPLE_FOR_CLASSIFICATION = 3;
const STRONG_ACCURACY_THRESHOLD = 75;
const WEAK_ACCURACY_THRESHOLD = 50;

const VALID_TEST_TYPES = new Set([
  "FULL_LENGTH",
  "SECTIONAL",
  "SUBJECT_WISE",
  "CHAPTER_WISE",
  "PREVIOUS_YEAR",
]);

function extractAttemptMetrics(answersSaved) {
  if (!answersSaved || typeof answersSaved !== "object") return {};
  if (answersSaved.metrics && typeof answersSaved.metrics === "object") {
    return answersSaved.metrics;
  }
  const cloned = { ...answersSaved };
  delete cloned.draftAnswers;
  delete cloned.summary;
  return cloned;
}

function parseMarksForQuestion(q, metric) {
  const pos = Number(q.positiveMarks ?? 4);
  const neg = Number(q.negativeMarks ?? -1);
  const hasSelection =
    metric &&
    metric.selected !== undefined &&
    metric.selected !== null &&
    String(metric.selected).trim() !== "";
  if (!hasSelection) return { attempted: false, isCorrect: false, marks: 0 };
  if (metric.isCorrect) return { attempted: true, isCorrect: true, marks: pos };
  return { attempted: true, isCorrect: false, marks: neg };
}

function classifyAccuracy(attemptedCount, accuracyPercentage) {
  if (attemptedCount < MIN_SAMPLE_FOR_CLASSIFICATION) {
    return "INSUFFICIENT_DATA";
  }
  if (accuracyPercentage >= STRONG_ACCURACY_THRESHOLD) {
    return "STRONG";
  }
  if (accuracyPercentage < WEAK_ACCURACY_THRESHOLD) {
    return "WEAK";
  }
  return "AVERAGE";
}

function computeImprovementTrend(buckets, totalAttemptedCount) {
  if (totalAttemptedCount < MIN_SAMPLE_FOR_CLASSIFICATION || !Array.isArray(buckets) || buckets.length < 2) {
    return {
      trendDelta: null,
      trendDirection: null,
      earlierAccuracyPercentage: null,
      recentAccuracyPercentage: null,
    };
  }
  const mid = Math.floor(buckets.length / 2);
  let earlierCorrect = 0;
  let earlierAttempted = 0;
  for (let i = 0; i < mid; i++) {
    earlierCorrect += buckets[i].correct;
    earlierAttempted += buckets[i].attempted;
  }
  let recentCorrect = 0;
  let recentAttempted = 0;
  for (let i = mid; i < buckets.length; i++) {
    recentCorrect += buckets[i].correct;
    recentAttempted += buckets[i].attempted;
  }
  if (earlierAttempted === 0 || recentAttempted === 0) {
    return {
      trendDelta: null,
      trendDirection: null,
      earlierAccuracyPercentage: null,
      recentAccuracyPercentage: null,
    };
  }
  const earlierAcc = parseFloat(((earlierCorrect / earlierAttempted) * 100).toFixed(1));
  const recentAcc = parseFloat(((recentCorrect / recentAttempted) * 100).toFixed(1));
  const delta = parseFloat((recentAcc - earlierAcc).toFixed(1));
  const trendDirection = delta >= 5 ? "IMPROVING" : delta <= -5 ? "DECLINING" : "STABLE";
  return {
    trendDelta: delta,
    trendDirection,
    earlierAccuracyPercentage: earlierAcc,
    recentAccuracyPercentage: recentAcc,
  };
}

function matchesTargetExam(exam, targetExamName, targetExamSlugs = []) {
  if (!exam) return false;
  if (Array.isArray(targetExamSlugs) && targetExamSlugs.length > 0 && exam.slug) {
    if (targetExamSlugs.includes(exam.slug)) return true;
  }
  if (!targetExamName) return false;
  const targetLower = targetExamName.trim().toLowerCase();
  const candidates = [
    exam.name?.toLowerCase(),
    exam.displayName?.toLowerCase(),
  ].filter(Boolean);
  if (candidates.includes(targetLower)) return true;
  if (
    (targetLower === "jee mains" || targetLower === "jee main") &&
    candidates.some((c) => c === "jee main" || c === "jee mains")
  ) {
    return true;
  }
  return false;
}

exports.getStudentAnalysis = async (req, res) => {
  try {
    const userId = req.user.userId;

    const pagination = parsePaginationParams(req.query);
    if (pagination.error) {
      return res.status(400).json({ error: pagination.error });
    }

    const targetOnly = req.query.targetOnly === "true";
    const examIdFilter =
      typeof req.query.examId === "string" ? req.query.examId.trim() : "";
    const examNameFilter =
      typeof req.query.examName === "string" ? req.query.examName.trim().toLowerCase() : "";
    const rawTestType =
      typeof req.query.testType === "string" ? req.query.testType.trim().toUpperCase() : "";
    const testTypeFilter = VALID_TEST_TYPES.has(rawTestType) ? rawTestType : "";
    const dateFromRaw =
      typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
    const dateToRaw =
      typeof req.query.dateTo === "string" ? req.query.dateTo.trim() : "";

    let dateFrom = null;
    let dateTo = null;
    if (dateFromRaw) {
      const parsed = new Date(`${dateFromRaw}T00:00:00.000Z`);
      if (Number.isNaN(parsed.getTime())) {
        return res.status(400).json({ error: "Invalid dateFrom format (YYYY-MM-DD)." });
      }
      dateFrom = parsed;
    }
    if (dateToRaw) {
      const parsed = new Date(`${dateToRaw}T23:59:59.999Z`);
      if (Number.isNaN(parsed.getTime())) {
        return res.status(400).json({ error: "Invalid dateTo format (YYYY-MM-DD)." });
      }
      dateTo = parsed;
    }

    const endOfToday = new Date();
    endOfToday.setUTCHours(23, 59, 59, 999);

    const attemptWhere = {
      userId,
      status: "SUBMITTED",
    };

    if (dateFrom || dateTo) {
      attemptWhere.submittedAt = {};
      if (dateFrom) attemptWhere.submittedAt.gte = dateFrom;
      if (dateTo) attemptWhere.submittedAt.lte = dateTo;
    }

    const shiftWhere = {
      status: "PUBLISHED",
      exam: { isActive: true },
    };
    if (testTypeFilter) {
      shiftWhere.testType = testTypeFilter;
    }
    if (examIdFilter) {
      shiftWhere.examId = examIdFilter;
    }
    if (examNameFilter) {
      shiftWhere.exam = {
        isActive: true,
        OR: [
          { name: { equals: examNameFilter, mode: "insensitive" } },
          { displayName: { equals: examNameFilter, mode: "insensitive" } },
        ],
      };
    }
    attemptWhere.shift = shiftWhere;

    const hasDbFilter = Boolean(
      dateFrom || dateTo || testTypeFilter || examIdFilter || examNameFilter
    );

    const isFiltered = Boolean(targetOnly || hasDbFilter);

    const [
      profile,
      matchingAttempts,
      distinctExamShifts,
      publishedShifts,
      savedCount,
      dueRevisionCount,
      lifetimeTestsCount,
    ] = await Promise.all([
      prisma.profile.findUnique({
        where: { userId },
        select: {
          targetExam: true,
          targetExamSlugs: true,
          fullName: true,
          currentStreak: true,
          longestStreak: true,
        },
      }),
      prisma.testAttempt.findMany({
        where: attemptWhere,
        orderBy: { submittedAt: "asc" },
        select: {
          id: true,
          shiftId: true,
          score: true,
          startedAt: true,
          submittedAt: true,
          questionTimers: true,
          answersSaved: true,
          shift: {
            select: {
              name: true,
              testType: true,
              durationMinutes: true,
              maxMarks: true,
              exam: {
                select: { id: true, name: true, displayName: true, slug: true },
              },
              examSubject: { select: { id: true, name: true } },
              examChapter: { select: { id: true, name: true } },
              questions: {
                select: {
                  id: true,
                  subject: true,
                  topic: true,
                  positiveMarks: true,
                  negativeMarks: true,
                },
              },
            },
          },
        },
      }),
      hasDbFilter
        ? prisma.testAttempt.findMany({
            where: {
              userId,
              status: "SUBMITTED",
              shift: { status: "PUBLISHED", exam: { isActive: true } },
            },
            distinct: ["shiftId"],
            select: {
              shift: {
                select: {
                  exam: {
                    select: { id: true, name: true, displayName: true, slug: true },
                  },
                },
              },
            },
          })
        : Promise.resolve(null),
      prisma.shift.findMany({
        where: {
          status: "PUBLISHED",
          exam: { isActive: true },
        },
        select: {
          id: true,
          name: true,
          testType: true,
          exam: { select: { id: true, name: true, displayName: true, slug: true } },
          examSubject: { select: { id: true, name: true } },
          examChapter: { select: { id: true, name: true } },
          _count: { select: { questions: true } },
        },
      }),
      prisma.savedQuestion.count({ where: { userId } }),
      prisma.revisionItem.count({
        where: { userId, nextReviewDate: { lte: endOfToday } },
      }),
      isFiltered
        ? prisma.testAttempt.count({
            where: {
              userId,
              status: "SUBMITTED",
              shift: { status: "PUBLISHED", exam: { isActive: true } },
            },
          })
        : Promise.resolve(null),
    ]);

    const targetExamName = profile?.targetExam?.trim() || "";
    const targetExamSlugs = Array.isArray(profile?.targetExamSlugs)
      ? profile.targetExamSlugs
      : [];
    const primaryTargetSlug = targetExamSlugs[0] || null;

    // Build filter dropdown options from submitted attempts owned by this student
    const availableExamsMap = new Map();
    const examSourceRows = distinctExamShifts || matchingAttempts;
    for (const att of examSourceRows) {
      const ex = att.shift?.exam;
      if (ex && !availableExamsMap.has(ex.id)) {
        availableExamsMap.set(ex.id, {
          id: ex.id,
          name: ex.displayName || ex.name,
          slug: ex.slug || null,
        });
      }
    }

    // Index available published chapter/subject practice shifts (only >= 1 question)
    // Prefer CHAPTER_WISE for chapters and SUBJECT_WISE for subjects before other test types
    const chapterPracticeMap = new Map();
    const subjectPracticeMap = new Map();
    const sortedPublishedShifts = [...publishedShifts].sort((a, b) => {
      const rank = (t) =>
        t === "CHAPTER_WISE" ? 0 : t === "SUBJECT_WISE" ? 1 : 2;
      return rank(a.testType) - rank(b.testType);
    });
    for (const s of sortedPublishedShifts) {
      if ((s._count?.questions || 0) <= 0) continue;
      if (s.examChapter?.name) {
        const key = s.examChapter.name.trim().toLowerCase();
        if (!chapterPracticeMap.has(key)) {
          chapterPracticeMap.set(key, {
            shiftId: s.id,
            shiftName: s.name,
            examSlug: s.exam?.slug || null,
            testType: s.testType,
          });
        }
      }
      if (s.examSubject?.name) {
        const sKey = s.examSubject.name.trim().toLowerCase();
        if (!subjectPracticeMap.has(sKey)) {
          subjectPracticeMap.set(sKey, {
            shiftId: s.id,
            shiftName: s.name,
            examSlug: s.exam?.slug || null,
            testType: s.testType,
          });
        }
      }
    }

    // Apply targetOnly alias/slug match cleanly when requested
    const filteredAttempts = targetOnly
      ? matchingAttempts.filter((att) =>
          matchesTargetExam(att.shift?.exam, targetExamName, targetExamSlugs)
        )
      : matchingAttempts;

    // Aggregate overview, trends, subject & chapter metrics
    let scoreSum = 0;
    let scorePctSum = 0;
    let totalCorrect = 0;
    let totalIncorrect = 0;
    let totalUnattempted = 0;
    let totalTimeSpentSeconds = 0;
    let totalTimedAttemptedQuestions = 0;
    let totalTimedAttemptedSeconds = 0;
    let weightedBenchmarkSecondsSum = 0;
    let weightedBenchmarkQuestionsCount = 0;

    let highestAttempt = null;
    let latestAttempt = null;

    const subjectStatsMap = new Map();
    const chapterStatsMap = new Map();
    const subjectChronoMap = new Map();
    const chapterChronoMap = new Map();
    const trends = [];
    const testHistory = [];

    for (const att of filteredAttempts) {
      const shift = att.shift;
      const exam = shift?.exam;
      const saved = att.answersSaved || {};
      const summary = saved.summary || null;
      const metrics = extractAttemptMetrics(saved);
      const timersMap =
        att.questionTimers && typeof att.questionTimers === "object" ? att.questionTimers : {};

      const questions = shift?.questions || [];
      const maxMarks =
        summary?.maxMarks ??
        shift?.maxMarks ??
        questions.reduce((acc, q) => acc + Number(q.positiveMarks ?? 4), 0);

      let attCorrect = 0;
      let attIncorrect = 0;
      let attUnattempted = 0;
      let attQuestionTimeSum = 0;
      const attemptSubjectBucket = new Map();
      const attemptChapterBucket = new Map();

      for (const q of questions) {
        const metric = metrics[q.id];
        const parsed = parseMarksForQuestion(q, metric);
        const qTime =
          Number(metric?.timeSpentSeconds ?? timersMap[q.id] ?? 0) || 0;

        if (parsed.attempted) {
          attQuestionTimeSum += qTime;
          if (parsed.isCorrect) attCorrect++;
          else attIncorrect++;
        } else {
          attUnattempted++;
        }

        const subjectName = q.subject || shift?.examSubject?.name || "General";
        const chapterName =
          (q.topic && q.topic !== "General" ? q.topic : null) ||
          shift?.examChapter?.name ||
          q.topic ||
          "General";

        if (!subjectStatsMap.has(subjectName)) {
          subjectStatsMap.set(subjectName, {
            subject: subjectName,
            totalQuestionsSeen: 0,
            attemptedCount: 0,
            correctCount: 0,
            incorrectCount: 0,
            unattemptedCount: 0,
            totalMarks: 0,
            totalTimeSpentSeconds: 0,
          });
        }
        const subAgg = subjectStatsMap.get(subjectName);
        subAgg.totalQuestionsSeen += 1;
        if (parsed.attempted) {
          subAgg.attemptedCount += 1;
          subAgg.totalMarks += parsed.marks;
          subAgg.totalTimeSpentSeconds += qTime;
          if (parsed.isCorrect) subAgg.correctCount += 1;
          else subAgg.incorrectCount += 1;

          if (!attemptSubjectBucket.has(subjectName)) {
            attemptSubjectBucket.set(subjectName, { correct: 0, attempted: 0 });
          }
          const subB = attemptSubjectBucket.get(subjectName);
          subB.attempted += 1;
          if (parsed.isCorrect) subB.correct += 1;
        } else {
          subAgg.unattemptedCount += 1;
        }

        const chKey = `${subjectName}::${chapterName}`;
        if (!chapterStatsMap.has(chKey)) {
          chapterStatsMap.set(chKey, {
            subject: subjectName,
            chapter: chapterName,
            attemptedCount: 0,
            correctCount: 0,
            incorrectCount: 0,
            totalTimeSpentSeconds: 0,
          });
        }
        const chAgg = chapterStatsMap.get(chKey);
        if (parsed.attempted) {
          chAgg.attemptedCount += 1;
          chAgg.totalTimeSpentSeconds += qTime;
          if (parsed.isCorrect) chAgg.correctCount += 1;
          else chAgg.incorrectCount += 1;

          if (!attemptChapterBucket.has(chKey)) {
            attemptChapterBucket.set(chKey, { correct: 0, attempted: 0 });
          }
          const chB = attemptChapterBucket.get(chKey);
          chB.attempted += 1;
          if (parsed.isCorrect) chB.correct += 1;
        }
      }

      for (const [subKey, bucket] of attemptSubjectBucket.entries()) {
        if (!subjectChronoMap.has(subKey)) subjectChronoMap.set(subKey, []);
        subjectChronoMap.get(subKey).push(bucket);
      }
      for (const [cKey, bucket] of attemptChapterBucket.entries()) {
        if (!chapterChronoMap.has(cKey)) chapterChronoMap.set(cKey, []);
        chapterChronoMap.get(cKey).push(bucket);
      }

      // Use stored summary counts when available (verified equal in submitTest)
      const finalCorrect = summary?.correctCount ?? attCorrect;
      const finalIncorrect = summary?.incorrectCount ?? attIncorrect;
      const finalUnattempted = summary?.unattemptedCount ?? attUnattempted;
      const attemptedInPaper = finalCorrect + finalIncorrect;
      const attHasMeasuredAccuracy = attemptedInPaper > 0;
      const attAccuracy =
        attHasMeasuredAccuracy
          ? summary?.accuracyPercentage ??
            parseFloat(((finalCorrect / attemptedInPaper) * 100).toFixed(1))
          : 0;

      const attTimeSeconds =
        summary?.timeTakenSeconds ??
        Math.max(
          1,
          Math.round(
            (new Date(att.submittedAt || Date.now()).getTime() -
              new Date(att.startedAt).getTime()) /
              1000
          )
        );

      const scorePct =
        maxMarks > 0 ? parseFloat(((att.score / maxMarks) * 100).toFixed(1)) : 0;

      scoreSum += att.score;
      scorePctSum += scorePct;
      totalCorrect += finalCorrect;
      totalIncorrect += finalIncorrect;
      totalUnattempted += finalUnattempted;
      totalTimeSpentSeconds += attTimeSeconds;

      if (attemptedInPaper > 0) {
        totalTimedAttemptedQuestions += attemptedInPaper;
        totalTimedAttemptedSeconds +=
          attQuestionTimeSum > 0 ? attQuestionTimeSum : attTimeSeconds;
      }

      const paperDurationMin = Number(shift?.durationMinutes ?? 0);
      const paperBenchmarkSeconds =
        questions.length > 0 && paperDurationMin > 0
          ? Math.max(1, Math.round((paperDurationMin * 60) / questions.length))
          : null;
      if (paperBenchmarkSeconds !== null && attemptedInPaper > 0) {
        weightedBenchmarkSecondsSum += paperBenchmarkSeconds * attemptedInPaper;
        weightedBenchmarkQuestionsCount += attemptedInPaper;
      }

      const examDisplayName = exam?.displayName || exam?.name || "Exam";
      const shiftName = shift?.name || "Paper";

      if (
        !highestAttempt ||
        scorePct > highestAttempt.scorePercentage ||
        (scorePct === highestAttempt.scorePercentage && att.score > highestAttempt.score)
      ) {
        highestAttempt = {
          attemptId: att.id,
          score: att.score,
          maxMarks,
          scorePercentage: scorePct,
          shiftName,
          examName: examDisplayName,
        };
      }
      latestAttempt = {
        attemptId: att.id,
        score: att.score,
        maxMarks,
        scorePercentage: scorePct,
        shiftName,
        examName: examDisplayName,
        submittedAt: att.submittedAt,
      };

      const avgQTimeInAttempt =
        attemptedInPaper > 0
          ? Math.round(
              (attQuestionTimeSum > 0 ? attQuestionTimeSum : attTimeSeconds) /
                attemptedInPaper
            )
          : 0;

      trends.push({
        attemptId: att.id,
        date: att.submittedAt,
        label: shiftName.length > 18 ? `${shiftName.slice(0, 16)}…` : shiftName,
        examName: examDisplayName,
        shiftName,
        testType: shift?.testType || "FULL_LENGTH",
        score: att.score,
        maxMarks,
        scorePercentage: scorePct,
        accuracyPercentage: attAccuracy,
        hasMeasuredAccuracy: attHasMeasuredAccuracy,
        attemptedCount: attemptedInPaper,
        timeTakenSeconds: attTimeSeconds,
        avgSecondsPerQuestion: avgQTimeInAttempt,
        benchmarkSecondsPerQuestion: paperBenchmarkSeconds,
      });

      testHistory.push({
        attemptId: att.id,
        shiftId: att.shiftId,
        examName: examDisplayName,
        examSlug: exam?.slug || null,
        shiftName,
        testType: shift?.testType || "FULL_LENGTH",
        submittedAt: att.submittedAt,
        score: att.score,
        maxMarks,
        scorePercentage: scorePct,
        accuracyPercentage: attAccuracy,
        hasMeasuredAccuracy: attHasMeasuredAccuracy,
        attemptedCount: attemptedInPaper,
        timeTakenSeconds: attTimeSeconds,
        correctCount: finalCorrect,
        incorrectCount: finalIncorrect,
        unattemptedCount: finalUnattempted,
      });
    }

    // Reverse testHistory so newest tests appear first, then apply pagination window
    testHistory.reverse();
    const totalHistoryCount = testHistory.length;
    const paginatedTestHistory = testHistory.slice(
      pagination.skip,
      pagination.skip + pagination.take
    );

    const totalTestsAttempted = filteredAttempts.length;
    const totalAttemptedAll = totalCorrect + totalIncorrect;
    const hasMeasuredAccuracy = totalAttemptedAll > 0;
    const overallAccuracy =
      hasMeasuredAccuracy
        ? parseFloat(((totalCorrect / totalAttemptedAll) * 100).toFixed(1))
        : 0;
    const averageScore =
      totalTestsAttempted > 0
        ? parseFloat((scoreSum / totalTestsAttempted).toFixed(1))
        : 0;
    const averageScorePercentage =
      totalTestsAttempted > 0
        ? parseFloat((scorePctSum / totalTestsAttempted).toFixed(1))
        : 0;

    const subjectAnalysis = Array.from(subjectStatsMap.values())
      .map((s) => {
        const subHasAccuracy = s.attemptedCount > 0;
        const accuracy = subHasAccuracy
          ? parseFloat(((s.correctCount / s.attemptedCount) * 100).toFixed(1))
          : 0;
        const avgTimePerQ =
          s.attemptedCount > 0
            ? Math.round(s.totalTimeSpentSeconds / s.attemptedCount)
            : 0;
        const avgMarks =
          totalTestsAttempted > 0
            ? parseFloat((s.totalMarks / totalTestsAttempted).toFixed(1))
            : 0;
        const classification = classifyAccuracy(s.attemptedCount, accuracy);
        const practiceMatch = subjectPracticeMap.get(s.subject.trim().toLowerCase());
        const trend = computeImprovementTrend(
          subjectChronoMap.get(s.subject),
          s.attemptedCount
        );

        return {
          subject: s.subject,
          totalQuestionsSeen: s.totalQuestionsSeen,
          attemptedCount: s.attemptedCount,
          correctCount: s.correctCount,
          incorrectCount: s.incorrectCount,
          unattemptedCount: s.unattemptedCount,
          accuracyPercentage: accuracy,
          hasMeasuredAccuracy: subHasAccuracy,
          avgTimePerQuestionSeconds: avgTimePerQ,
          averageMarks: avgMarks,
          classification,
          trendDelta: trend.trendDelta,
          trendDirection: trend.trendDirection,
          recentAccuracyPercentage: trend.recentAccuracyPercentage,
          practiceExamSlug: practiceMatch?.examSlug || primaryTargetSlug,
          practiceShiftId: practiceMatch?.shiftId || null,
          practiceShiftName: practiceMatch?.shiftName || null,
          practiceTestType: practiceMatch?.testType || null,
        };
      })
      .sort((a, b) => b.attemptedCount - a.attemptedCount);

    const chapterAnalysis = Array.from(chapterStatsMap.values())
      .filter((c) => c.attemptedCount > 0)
      .map((c) => {
        const accuracy =
          c.attemptedCount > 0
            ? parseFloat(((c.correctCount / c.attemptedCount) * 100).toFixed(1))
            : 0;
        const avgTimePerQ =
          c.attemptedCount > 0
            ? Math.round(c.totalTimeSpentSeconds / c.attemptedCount)
            : 0;
        const classification = classifyAccuracy(c.attemptedCount, accuracy);
        const practiceMatch =
          chapterPracticeMap.get(c.chapter.trim().toLowerCase()) ||
          subjectPracticeMap.get(c.subject.trim().toLowerCase());
        const chKey = `${c.subject}::${c.chapter}`;
        const trend = computeImprovementTrend(
          chapterChronoMap.get(chKey),
          c.attemptedCount
        );

        return {
          subject: c.subject,
          chapter: c.chapter,
          attemptedCount: c.attemptedCount,
          correctCount: c.correctCount,
          incorrectCount: c.incorrectCount,
          accuracyPercentage: accuracy,
          hasMeasuredAccuracy: c.attemptedCount > 0,
          avgTimePerQuestionSeconds: avgTimePerQ,
          classification,
          trendDelta: trend.trendDelta,
          trendDirection: trend.trendDirection,
          recentAccuracyPercentage: trend.recentAccuracyPercentage,
          practiceExamSlug: practiceMatch?.examSlug || primaryTargetSlug,
          practiceShiftId: practiceMatch?.shiftId || null,
          practiceShiftName: practiceMatch?.shiftName || null,
          practiceTestType: practiceMatch?.testType || null,
        };
      })
      .sort((a, b) => a.accuracyPercentage - b.accuracyPercentage);

    // Rule-based personalized recommendations with transparent documented thresholds
    const recommendations = [];

    if (totalTestsAttempted === 0) {
      const firstPublishedShift = sortedPublishedShifts.find(
        (s) =>
          (s._count?.questions || 0) > 0 &&
          (!primaryTargetSlug || s.exam?.slug === primaryTargetSlug)
      ) || sortedPublishedShifts.find((s) => (s._count?.questions || 0) > 0);

      const startHref = primaryTargetSlug
        ? `/pages/dashboard/exam?slug=${encodeURIComponent(primaryTargetSlug)}`
        : firstPublishedShift?.exam?.slug
        ? `/pages/dashboard/exam?slug=${encodeURIComponent(firstPublishedShift.exam.slug)}`
        : "/pages/dashboard#tests-section";

      recommendations.push({
        type: "START_FIRST_TEST",
        priority: "high",
        title: "Start your first available mock test",
        reason:
          "You have no submitted tests in this view yet. Complete at least one exam attempt to unlock accuracy trends, time pacing, and weak-area diagnostics.",
        actionLabel: primaryTargetSlug ? "Open Target Exam Hub" : "Browse Available Tests",
        actionHref: startHref,
      });
    }

    const weakChapters = chapterAnalysis.filter((c) => c.classification === "WEAK");
    if (weakChapters.length > 0) {
      const top = weakChapters[0];
      const chapterPracticeHref = top.practiceShiftId
        ? `/pages/dashboard/jee-mains/instructions?shiftId=${encodeURIComponent(
            top.practiceShiftId
          )}&returnTo=${encodeURIComponent("/pages/dashboard/analysis")}`
        : top.practiceExamSlug
        ? `/pages/dashboard/exam?slug=${encodeURIComponent(
            top.practiceExamSlug
          )}&testType=CHAPTER_WISE`
        : `/pages/dashboard/weak-questions?subject=${encodeURIComponent(
            top.subject
          )}&chapter=${encodeURIComponent(top.chapter)}`;

      recommendations.push({
        type: "REVISION",
        priority: "high",
        title: `Practice weak chapter: ${top.chapter} (${top.subject})`,
        reason: `Accuracy is ${top.accuracyPercentage}% across ${top.attemptedCount} attempted questions (rule: < ${WEAK_ACCURACY_THRESHOLD}% accuracy with >= ${MIN_SAMPLE_FOR_CLASSIFICATION} attempted questions).`,
        actionLabel: top.practiceShiftId
          ? "Open Chapter Practice"
          : top.practiceExamSlug
          ? "Browse Chapter Tests"
          : "Review Weak Questions",
        actionHref: chapterPracticeHref,
      });
    }

    const weakSubjects = subjectAnalysis.filter(
      (s) =>
        s.attemptedCount >= MIN_SAMPLE_FOR_CLASSIFICATION &&
        s.accuracyPercentage < 60 &&
        s.incorrectCount >= 2
    );
    if (weakSubjects.length > 0) {
      const topSub = weakSubjects[0];
      const subjectPracticeHref = topSub.practiceExamSlug
        ? `/pages/dashboard/exam?slug=${encodeURIComponent(
            topSub.practiceExamSlug
          )}&testType=SUBJECT_WISE`
        : `/pages/dashboard/weak-questions?subject=${encodeURIComponent(topSub.subject)}`;
      recommendations.push({
        type: "SUBJECT_PRACTICE",
        priority: "medium",
        title: `Practice subject tests for ${topSub.subject}`,
        reason: `${topSub.incorrectCount} incorrect out of ${topSub.attemptedCount} attempted questions (${topSub.accuracyPercentage}% accuracy; rule: < 60% with >= 2 incorrect answers).`,
        actionLabel: topSub.practiceExamSlug
          ? "Open Subject-Wise Tests"
          : "Practise Weak Questions",
        actionHref: subjectPracticeHref,
      });
    }

    const overallAvgQTime =
      totalTimedAttemptedQuestions > 0
        ? Math.round(totalTimedAttemptedSeconds / totalTimedAttemptedQuestions)
        : 0;
    const dynamicBenchmarkSeconds =
      weightedBenchmarkQuestionsCount > 0
        ? Math.round(weightedBenchmarkSecondsSum / weightedBenchmarkQuestionsCount)
        : null;
    if (
      totalTimedAttemptedQuestions >= MIN_SAMPLE_FOR_CLASSIFICATION &&
      dynamicBenchmarkSeconds !== null &&
      overallAvgQTime > dynamicBenchmarkSeconds
    ) {
      recommendations.push({
        type: "TIME_MANAGEMENT",
        priority: "medium",
        title: "Improve speed & question pacing",
        reason: `Average time per attempted question is ${overallAvgQTime}s (above paper pace benchmark of ${dynamicBenchmarkSeconds}s/Q calculated from paper duration / question count across ${totalTimedAttemptedQuestions} questions).`,
        actionLabel: primaryTargetSlug ? "Open Timed Tests" : "Explore Timed Mocks",
        actionHref: primaryTargetSlug
          ? `/pages/dashboard/exam?slug=${encodeURIComponent(primaryTargetSlug)}`
          : "/pages/dashboard",
      });
    }

    if (totalIncorrect > 0) {
      recommendations.push({
        type: "WEAK_QUESTIONS_REVIEW",
        priority: weakChapters.length === 0 && totalIncorrect >= 3 ? "high" : "medium",
        title: `Revise ${totalIncorrect} incorrect question${totalIncorrect === 1 ? "" : "s"}`,
        reason:
          "Review incorrect answers and official explanations from your submitted tests (answers remain protected for any active exam).",
        actionLabel: "Revise Incorrect Questions",
        actionHref: "/pages/dashboard/weak-questions",
      });
    }

    if (savedCount > 0 || dueRevisionCount > 0) {
      recommendations.push({
        type: "BOOKMARKS_AND_REVISION",
        priority: dueRevisionCount > 0 ? "high" : "low",
        title:
          dueRevisionCount > 0
            ? `Complete ${dueRevisionCount} scheduled revision${dueRevisionCount === 1 ? "" : "s"} due today`
            : `Revisit your ${savedCount} saved question${savedCount === 1 ? "" : "s"}`,
        reason: `Backed by your active PostgreSQL bookmarks (${savedCount}) and daily revision schedule (${dueRevisionCount} due today).`,
        actionLabel: dueRevisionCount > 0 ? "Open Daily Revision" : "Open Saved Questions",
        actionHref:
          dueRevisionCount > 0 ? "/pages/dashboard/revision" : "/pages/dashboard/saved",
      });
    }

    const totalLifetimeSubmitted =
      lifetimeTestsCount !== null ? lifetimeTestsCount : matchingAttempts.length;

    return res.json({
      isFiltered,
      thresholds: {
        minSampleForClassification: MIN_SAMPLE_FOR_CLASSIFICATION,
        strongAccuracyMin: STRONG_ACCURACY_THRESHOLD,
        weakAccuracyMaxExclusive: WEAK_ACCURACY_THRESHOLD,
        highTimePerQuestionSeconds: dynamicBenchmarkSeconds,
      },
      summary: {
        totalTestsAttempted,
        averageScore,
        averageScorePercentage,
        overallAccuracy,
        hasMeasuredAccuracy,
        totalQuestionsAttempted: totalAttemptedAll,
        highestScore: highestAttempt,
        latestScore: latestAttempt,
        totalCorrect,
        totalIncorrect,
        totalUnattempted,
        totalQuestionsSeen: totalCorrect + totalIncorrect + totalUnattempted,
        totalTimeSpentSeconds,
        averageTimePerQuestionSeconds: overallAvgQTime,
        currentStreak: profile?.currentStreak ?? null,
        longestStreak: profile?.longestStreak ?? null,
        savedQuestionsCount: savedCount,
        dueRevisionCount,
        weakSubjectsCount: weakSubjects.length,
        weakChaptersCount: weakChapters.length,
      },
      lifetimeSummary: {
        totalSubmittedTests: totalLifetimeSubmitted,
        currentStreak: profile?.currentStreak ?? null,
        longestStreak: profile?.longestStreak ?? null,
        savedQuestionsCount: savedCount,
        dueRevisionCount,
      },
      trends,
      subjectAnalysis,
      chapterAnalysis,
      testHistory: paginatedTestHistory,
      pagination: buildPaginationMeta({
        page: pagination.page,
        limit: pagination.limit,
        total: totalHistoryCount,
      }),
      recommendations,
      filterOptions: {
        targetExamName,
        targetExamSlug: primaryTargetSlug,
        availableExams: Array.from(availableExamsMap.values()),
        testTypes: Array.from(VALID_TEST_TYPES),
      },
    });
  } catch (error) {
    console.error("Student Analysis Error:", error);
    return res.status(500).json({ error: "Failed to load student performance analysis." });
  }
};
