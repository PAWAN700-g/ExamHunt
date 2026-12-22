const prisma = require("../lib/prisma");
const { parsePaginationParams, buildPaginationMeta } = require("../lib/pagination");

const MIN_SAMPLE_FOR_CLASSIFICATION = 3;
const STRONG_ACCURACY_THRESHOLD = 75;
const WEAK_ACCURACY_THRESHOLD = 50;
const HIGH_AVG_QUESTION_TIME_SECONDS = 120;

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

function matchesTargetExam(exam, targetExamName) {
  if (!exam || !targetExamName) return false;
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

    const shiftWhere = {};
    if (testTypeFilter) {
      shiftWhere.testType = testTypeFilter;
    }
    if (examIdFilter) {
      shiftWhere.examId = examIdFilter;
    }
    if (examNameFilter) {
      shiftWhere.exam = {
        OR: [
          { name: { equals: examNameFilter, mode: "insensitive" } },
          { displayName: { equals: examNameFilter, mode: "insensitive" } },
        ],
      };
    }
    if (Object.keys(shiftWhere).length > 0) {
      attemptWhere.shift = shiftWhere;
    }

    const hasDbFilter = Boolean(dateFrom || dateTo || Object.keys(shiftWhere).length > 0);

    const [
      profile,
      matchingAttempts,
      distinctExamShifts,
      publishedShifts,
      savedCount,
      dueRevisionCount,
    ] = await Promise.all([
      prisma.profile.findUnique({
        where: { userId },
        select: { targetExam: true, fullName: true },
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
            where: { userId, status: "SUBMITTED" },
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
    ]);

    const targetExamName = profile?.targetExam || "JEE Mains";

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
    const chapterPracticeMap = new Map();
    const subjectPracticeMap = new Map();
    for (const s of publishedShifts) {
      if ((s._count?.questions || 0) <= 0) continue;
      if (s.examChapter?.name) {
        const key = s.examChapter.name.trim().toLowerCase();
        if (!chapterPracticeMap.has(key)) {
          chapterPracticeMap.set(key, {
            shiftId: s.id,
            shiftName: s.name,
            examSlug: s.exam?.slug || null,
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
          });
        }
      }
    }

    // Apply targetOnly alias match cleanly when requested
    const filteredAttempts = targetOnly
      ? matchingAttempts.filter((att) => matchesTargetExam(att.shift?.exam, targetExamName))
      : matchingAttempts;

    // Aggregate overview, trends, subject & chapter metrics
    let scoreSum = 0;
    let totalCorrect = 0;
    let totalIncorrect = 0;
    let totalUnattempted = 0;
    let totalTimeSpentSeconds = 0;
    let totalTimedAttemptedQuestions = 0;
    let totalTimedAttemptedSeconds = 0;

    let highestAttempt = null;
    let latestAttempt = null;

    const subjectStatsMap = new Map();
    const chapterStatsMap = new Map();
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
        questions.reduce((acc, q) => acc + Number(q.positiveMarks ?? 4), 0);

      let attCorrect = 0;
      let attIncorrect = 0;
      let attUnattempted = 0;
      let attQuestionTimeSum = 0;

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
        }
      }

      // Use stored summary counts when available (verified equal in submitTest)
      const finalCorrect = summary?.correctCount ?? attCorrect;
      const finalIncorrect = summary?.incorrectCount ?? attIncorrect;
      const finalUnattempted = summary?.unattemptedCount ?? attUnattempted;
      const attemptedInPaper = finalCorrect + finalIncorrect;
      const attAccuracy =
        summary?.accuracyPercentage ??
        (attemptedInPaper > 0
          ? parseFloat(((finalCorrect / attemptedInPaper) * 100).toFixed(1))
          : 0);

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

      scoreSum += att.score;
      totalCorrect += finalCorrect;
      totalIncorrect += finalIncorrect;
      totalUnattempted += finalUnattempted;
      totalTimeSpentSeconds += attTimeSeconds;

      if (attemptedInPaper > 0) {
        totalTimedAttemptedQuestions += attemptedInPaper;
        totalTimedAttemptedSeconds +=
          attQuestionTimeSum > 0 ? attQuestionTimeSum : attTimeSeconds;
      }

      const examDisplayName = exam?.displayName || exam?.name || "Exam";
      const shiftName = shift?.name || "Paper";

      if (!highestAttempt || att.score > highestAttempt.score) {
        highestAttempt = {
          attemptId: att.id,
          score: att.score,
          maxMarks,
          shiftName,
          examName: examDisplayName,
        };
      }
      latestAttempt = {
        attemptId: att.id,
        score: att.score,
        maxMarks,
        shiftName,
        examName: examDisplayName,
        submittedAt: att.submittedAt,
      };

      const scorePct =
        maxMarks > 0 ? parseFloat(((att.score / maxMarks) * 100).toFixed(1)) : 0;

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
        timeTakenSeconds: attTimeSeconds,
        avgSecondsPerQuestion: avgQTimeInAttempt,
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
        accuracyPercentage: attAccuracy,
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
    const overallAccuracy =
      totalAttemptedAll > 0
        ? parseFloat(((totalCorrect / totalAttemptedAll) * 100).toFixed(1))
        : 0;
    const averageScore =
      totalTestsAttempted > 0
        ? parseFloat((scoreSum / totalTestsAttempted).toFixed(1))
        : 0;

    const subjectAnalysis = Array.from(subjectStatsMap.values())
      .map((s) => {
        const accuracy =
          s.attemptedCount > 0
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

        return {
          subject: s.subject,
          totalQuestionsSeen: s.totalQuestionsSeen,
          attemptedCount: s.attemptedCount,
          correctCount: s.correctCount,
          incorrectCount: s.incorrectCount,
          unattemptedCount: s.unattemptedCount,
          accuracyPercentage: accuracy,
          avgTimePerQuestionSeconds: avgTimePerQ,
          averageMarks: avgMarks,
          classification,
          practiceExamSlug: practiceMatch?.examSlug || null,
          practiceShiftId: practiceMatch?.shiftId || null,
          practiceShiftName: practiceMatch?.shiftName || null,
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

        return {
          subject: c.subject,
          chapter: c.chapter,
          attemptedCount: c.attemptedCount,
          correctCount: c.correctCount,
          incorrectCount: c.incorrectCount,
          accuracyPercentage: accuracy,
          avgTimePerQuestionSeconds: avgTimePerQ,
          classification,
          practiceExamSlug: practiceMatch?.examSlug || null,
          practiceShiftId: practiceMatch?.shiftId || null,
          practiceShiftName: practiceMatch?.shiftName || null,
        };
      })
      .sort((a, b) => a.accuracyPercentage - b.accuracyPercentage);

    // Rule-based personalized recommendations with transparent documented thresholds
    const recommendations = [];

    const weakChapters = chapterAnalysis.filter((c) => c.classification === "WEAK");
    if (weakChapters.length > 0) {
      const top = weakChapters[0];
      recommendations.push({
        type: "REVISION",
        priority: "high",
        title: `Revise weak chapter: ${top.chapter} (${top.subject})`,
        reason: `Accuracy is ${top.accuracyPercentage}% across ${top.attemptedCount} attempted questions (threshold: < ${WEAK_ACCURACY_THRESHOLD}% with >= ${MIN_SAMPLE_FOR_CLASSIFICATION} attempts).`,
        actionLabel: top.practiceShiftId ? "Open Practice Test" : "Review Weak Questions",
        actionHref: top.practiceShiftId
          ? `/pages/dashboard/jee-mains/instructions?shiftId=${encodeURIComponent(
              top.practiceShiftId
            )}&returnTo=${encodeURIComponent("/pages/dashboard/analysis")}`
          : "/pages/dashboard/weak-questions",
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
      recommendations.push({
        type: "SUBJECT_PRACTICE",
        priority: "medium",
        title: `Focus practice on ${topSub.subject}`,
        reason: `${topSub.incorrectCount} incorrect out of ${topSub.attemptedCount} attempted questions (${topSub.accuracyPercentage}% accuracy).`,
        actionLabel: "Practise Weak Questions",
        actionHref: "/pages/dashboard/weak-questions",
      });
    }

    const overallAvgQTime =
      totalTimedAttemptedQuestions > 0
        ? Math.round(totalTimedAttemptedSeconds / totalTimedAttemptedQuestions)
        : 0;
    if (
      totalTimedAttemptedQuestions >= MIN_SAMPLE_FOR_CLASSIFICATION &&
      overallAvgQTime > HIGH_AVG_QUESTION_TIME_SECONDS
    ) {
      recommendations.push({
        type: "TIME_MANAGEMENT",
        priority: "medium",
        title: "Improve speed & question pacing",
        reason: `Average time per attempted question is ${overallAvgQTime}s (above ${HIGH_AVG_QUESTION_TIME_SECONDS}s pacing benchmark across ${totalTimedAttemptedQuestions} questions).`,
        actionLabel: "Explore Timed Mocks",
        actionHref: "/pages/dashboard",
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

    return res.json({
      thresholds: {
        minSampleForClassification: MIN_SAMPLE_FOR_CLASSIFICATION,
        strongAccuracyMin: STRONG_ACCURACY_THRESHOLD,
        weakAccuracyMaxExclusive: WEAK_ACCURACY_THRESHOLD,
        highTimePerQuestionSeconds: HIGH_AVG_QUESTION_TIME_SECONDS,
      },
      summary: {
        totalTestsAttempted,
        averageScore,
        overallAccuracy,
        highestScore: highestAttempt,
        latestScore: latestAttempt,
        totalCorrect,
        totalIncorrect,
        totalUnattempted,
        totalQuestionsSeen: totalCorrect + totalIncorrect + totalUnattempted,
        totalTimeSpentSeconds,
        averageTimePerQuestionSeconds: overallAvgQTime,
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
        availableExams: Array.from(availableExamsMap.values()),
        testTypes: Array.from(VALID_TEST_TYPES),
      },
    });
  } catch (error) {
    console.error("Student Analysis Error:", error);
    return res.status(500).json({ error: "Failed to load student performance analysis." });
  }
};
