const prisma = require("../lib/prisma");
const { parsePaginationParams, buildPaginationMeta } = require("../lib/pagination");

const REVISION_INTERVAL_STEPS = [1, 3, 7, 14, 30];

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

function getEndOfTodayUtc() {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
  );
}

function getStartOfTodayUtc() {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
  );
}

/**
 * Extracts per-question evaluation entries from TestAttempt.answersSaved.
 * Never counts unattempted/empty selections as incorrect.
 */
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

function computeAttemptSummaryCounts(attempt) {
  const saved = attempt.answersSaved || {};
  const summary = saved.summary || null;
  const shiftQuestions = attempt.shift?.questions || [];
  const rawMaxMarks =
    summary?.maxMarks ??
    attempt.shift?.maxMarks ??
    (shiftQuestions.length > 0
      ? shiftQuestions.reduce((sum, q) => sum + Number(q.positiveMarks ?? 4), 0)
      : 0);
  const maxMarks = Number(rawMaxMarks) || 0;

  let correctCount = summary?.correctCount ?? 0;
  let incorrectCount = summary?.incorrectCount ?? 0;
  let unattemptedCount = summary?.unattemptedCount ?? 0;

  if (!summary) {
    const metrics = extractAttemptMetrics(saved);
    Object.values(metrics).forEach((m) => {
      const hasSelection =
        m && m.selected !== undefined && m.selected !== null && String(m.selected).trim() !== "";
      if (hasSelection) {
        if (m.isCorrect) correctCount++;
        else incorrectCount++;
      } else {
        unattemptedCount++;
      }
    });
  }

  const attempted = correctCount + incorrectCount;
  const accuracyPercentage =
    summary?.accuracyPercentage ??
    (attempted > 0 ? parseFloat(((correctCount / attempted) * 100).toFixed(1)) : 0);

  return {
    maxMarks,
    correctCount,
    incorrectCount,
    unattemptedCount,
    accuracyPercentage,
  };
}

function getNextInterval(currentInterval, outcome) {
  if (outcome === "needs_work") return 1;
  const idx = REVISION_INTERVAL_STEPS.findIndex((step) => step > Number(currentInterval || 0));
  if (idx === -1) return REVISION_INTERVAL_STEPS[REVISION_INTERVAL_STEPS.length - 1];
  return REVISION_INTERVAL_STEPS[idx];
}

async function getShiftDisclosureState(userId) {
  const attempts = await prisma.testAttempt.findMany({
    where: {
      userId,
      status: { in: ["IN_PROGRESS", "SUBMITTED"] },
    },
    select: { shiftId: true, status: true },
  });

  const inProgressShiftIds = new Set();
  const submittedShiftIds = new Set();

  for (const row of attempts) {
    if (row.status === "IN_PROGRESS") {
      inProgressShiftIds.add(row.shiftId);
    } else if (row.status === "SUBMITTED") {
      submittedShiftIds.add(row.shiftId);
    }
  }

  return { inProgressShiftIds, submittedShiftIds };
}

function isShiftDisclosureAllowed(shift, disclosureState) {
  if (!shift || shift.status !== "PUBLISHED" || shift.exam?.isActive === false) {
    return false;
  }
  if (disclosureState.inProgressShiftIds.has(shift.id)) {
    return false;
  }
  return disclosureState.submittedShiftIds.has(shift.id);
}

function sanitizeQuestionDisclosure(q, disclosureAllowed) {
  if (!disclosureAllowed) {
    return {
      correctOption: null,
      explanation: null,
      answerLockedDuringActiveAttempt: true,
    };
  }

  const rawOpt = typeof q.correctOption === "string" ? q.correctOption.trim() : "";
  const qType = String(q.questionType || "MCQ").trim().toUpperCase();
  let safeCorrectOption = null;

  if (rawOpt !== "") {
    if (qType === "NUMERICAL") {
      safeCorrectOption = !Number.isNaN(Number(rawOpt)) ? rawOpt : null;
    } else {
      const upper = rawOpt.toUpperCase();
      safeCorrectOption = ["A", "B", "C", "D"].includes(upper) ? upper : null;
    }
  }

  const safeExplanation =
    typeof q.explanation === "string" && q.explanation.trim() !== ""
      ? q.explanation
      : null;

  return {
    correctOption: safeCorrectOption,
    explanation: safeExplanation,
    answerLockedDuringActiveAttempt: false,
  };
}

// 1. Personalized Student Home Dashboard Overview
exports.getDashboardOverview = async (req, res) => {
  try {
    const userId = req.user.userId;

    const [
      user,
      activeAttemptRow,
      submittedAttempts,
      savedQuestionsCount,
      revisionItems,
    ] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          profiles: {
            select: {
              fullName: true,
              school: true,
              targetExam: true,
              targetExamDate: true,
              currentStreak: true,
              longestStreak: true,
              avatarUrl: true,
            },
          },
        },
      }),
      prisma.testAttempt.findFirst({
        where: {
          userId,
          status: "IN_PROGRESS",
          expiresAt: { gt: new Date() },
          shift: { status: "PUBLISHED", exam: { isActive: true } },
        },
        orderBy: { startedAt: "desc" },
        select: {
          id: true,
          shiftId: true,
          startedAt: true,
          expiresAt: true,
          shift: {
            select: {
              id: true,
              name: true,
              year: true,
              exam: { select: { id: true, name: true, displayName: true, slug: true } },
            },
          },
        },
      }),
      prisma.testAttempt.findMany({
        where: { userId, status: "SUBMITTED" },
        orderBy: { submittedAt: "desc" },
        select: {
          id: true,
          shiftId: true,
          score: true,
          submittedAt: true,
          answersSaved: true,
          shift: {
            select: {
              name: true,
              maxMarks: true,
              exam: { select: { id: true, name: true, displayName: true, slug: true } },
            },
          },
        },
      }),
      prisma.savedQuestion.count({ where: { userId } }),
      prisma.revisionItem.findMany({
        where: { userId },
        select: { nextReviewDate: true, lastReviewedAt: true },
      }),
    ]);

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    const profile = user.profiles;
    const targetExamName = profile?.targetExam || "JEE Mains";
    const targetExamDateIso = profile?.targetExamDate
      ? new Date(profile.targetExamDate).toISOString().split("T")[0]
      : null;

    // Resolve target exam in catalog cleanly (handling JEE Main <-> JEE Mains alias)
    const targetAliases = [targetExamName];
    if (targetExamName.toLowerCase() === "jee mains") targetAliases.push("JEE Main");
    if (targetExamName.toLowerCase() === "jee main") targetAliases.push("JEE Mains");

    const targetExamRecord = await prisma.exam.findFirst({
      where: {
        isActive: true,
        OR: [
          { displayName: { in: targetAliases, mode: "insensitive" } },
          { name: { in: targetAliases, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        name: true,
        displayName: true,
        slug: true,
        shifts: {
          where: { status: "PUBLISHED" },
          select: {
            id: true,
            _count: { select: { questions: true } },
          },
        },
      },
    });

    const publishedTargetShiftIds = (targetExamRecord?.shifts || [])
      .filter((s) => (s._count?.questions || 0) > 0)
      .map((s) => s.id);
    const submittedShiftIdSet = new Set(submittedAttempts.map((a) => a.shiftId));
    const attemptedTargetPapersCount = publishedTargetShiftIds.filter((id) =>
      submittedShiftIdSet.has(id)
    ).length;

    const targetExamProgress = {
      targetExamName: targetExamRecord?.displayName || targetExamName,
      targetExamSlug: targetExamRecord?.slug || null,
      totalPublishedPapers: publishedTargetShiftIds.length,
      attemptedPapersCount: attemptedTargetPapersCount,
      completionPercentage:
        publishedTargetShiftIds.length > 0
          ? Math.round((attemptedTargetPapersCount / publishedTargetShiftIds.length) * 100)
          : 0,
    };

    // Real metrics across submitted attempts (never fabricate stats)
    let totalCorrect = 0;
    let totalIncorrect = 0;
    const weakQuestionIdSet = new Set();

    let recentAttempt = null;
    submittedAttempts.forEach((attempt, idx) => {
      const counts = computeAttemptSummaryCounts(attempt);
      totalCorrect += counts.correctCount;
      totalIncorrect += counts.incorrectCount;

      const metrics = extractAttemptMetrics(attempt.answersSaved);
      for (const [qId, m] of Object.entries(metrics)) {
        const hasSelection =
          m && m.selected !== undefined && m.selected !== null && String(m.selected).trim() !== "";
        if (hasSelection && m.isCorrect === false) {
          weakQuestionIdSet.add(qId);
        }
      }

      if (idx === 0) {
        recentAttempt = {
          attemptId: attempt.id,
          shiftId: attempt.shiftId,
          examName:
            attempt.shift?.exam?.displayName || attempt.shift?.exam?.name || "Exam",
          shiftName: attempt.shift?.name || "Test Paper",
          score: attempt.score,
          maxMarks: counts.maxMarks,
          accuracyPercentage: counts.accuracyPercentage,
          submittedAt: attempt.submittedAt,
        };
      }
    });

    const totalAttemptedQuestions = totalCorrect + totalIncorrect;
    const overallAccuracy =
      totalAttemptedQuestions > 0
        ? parseFloat(((totalCorrect / totalAttemptedQuestions) * 100).toFixed(1))
        : 0;

    const endOfToday = getEndOfTodayUtc();
    const startOfToday = getStartOfTodayUtc();
    const dueRevisionCount = revisionItems.filter(
      (r) => new Date(r.nextReviewDate) <= endOfToday
    ).length;
    const reviewedTodayCount = revisionItems.filter(
      (r) => r.lastReviewedAt && new Date(r.lastReviewedAt) >= startOfToday
    ).length;

    const activeAttempt = activeAttemptRow
      ? {
          attemptId: activeAttemptRow.id,
          shiftId: activeAttemptRow.shiftId,
          shiftName: activeAttemptRow.shift?.name || "Active Test",
          examName:
            activeAttemptRow.shift?.exam?.displayName ||
            activeAttemptRow.shift?.exam?.name ||
            "Exam",
          examSlug: activeAttemptRow.shift?.exam?.slug || null,
          year: activeAttemptRow.shift?.year || 2026,
          remainingSeconds: Math.max(
            0,
            Math.floor((new Date(activeAttemptRow.expiresAt).getTime() - Date.now()) / 1000)
          ),
        }
      : null;

    return res.json({
      welcome: {
        fullName: profile?.fullName || "Student",
        targetExam: targetExamName,
        targetExamDate: targetExamDateIso,
        daysRemaining: computeDaysRemaining(profile?.targetExamDate),
        activeAttempt,
        targetExamSlug: targetExamProgress.targetExamSlug,
      },
      overview: {
        totalTestsAttempted: submittedAttempts.length,
        recentAttempt,
        overallAccuracy,
        currentStreak: profile?.currentStreak ?? 1,
        longestStreak: profile?.longestStreak ?? 1,
        targetExamProgress,
      },
      counts: {
        savedQuestionsCount,
        weakQuestionsCount: weakQuestionIdSet.size,
        dueRevisionCount,
        totalRevisionCount: revisionItems.length,
        reviewedTodayCount,
      },
    });
  } catch (error) {
    console.error("Student Dashboard Error:", error);
    return res.status(500).json({ error: "Failed to load personalized dashboard." });
  }
};

// 2. Saved Questions (Bookmarks) CRUD + Filtering
exports.getSavedQuestions = async (req, res) => {
  try {
    const userId = req.user.userId;
    const pagination = parsePaginationParams(req.query);
    if (pagination.error) {
      return res.status(400).json({ error: pagination.error });
    }

    const examFilter = typeof req.query.exam === "string" ? req.query.exam.trim() : "";
    const subjectFilter =
      typeof req.query.subject === "string" ? req.query.subject.trim() : "";
    const chapterFilter =
      typeof req.query.chapter === "string" ? req.query.chapter.trim() : "";
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";

    const questionWhereAnd = [];
    if (examFilter) {
      questionWhereAnd.push({
        shift: {
          exam: {
            OR: [
              { displayName: { equals: examFilter, mode: "insensitive" } },
              { name: { equals: examFilter, mode: "insensitive" } },
            ],
          },
        },
      });
    }
    if (subjectFilter) {
      questionWhereAnd.push({
        OR: [
          { subject: { equals: subjectFilter, mode: "insensitive" } },
          { shift: { examSubject: { name: { equals: subjectFilter, mode: "insensitive" } } } },
        ],
      });
    }
    if (chapterFilter) {
      questionWhereAnd.push({
        OR: [
          { shift: { examChapter: { name: { equals: chapterFilter, mode: "insensitive" } } } },
          { topic: { equals: chapterFilter, mode: "insensitive" } },
        ],
      });
    }
    if (search) {
      questionWhereAnd.push({
        OR: [
          { questionText: { contains: search, mode: "insensitive" } },
          { subject: { contains: search, mode: "insensitive" } },
          { topic: { contains: search, mode: "insensitive" } },
          { shift: { examChapter: { name: { contains: search, mode: "insensitive" } } } },
          { shift: { exam: { displayName: { contains: search, mode: "insensitive" } } } },
          { shift: { exam: { name: { contains: search, mode: "insensitive" } } } },
        ],
      });
    }

    const filteredWhere =
      questionWhereAnd.length > 0
        ? { userId, question: { AND: questionWhereAnd } }
        : { userId };

    const [totalSavedFiltered, savedRows, facetAndIdRows, disclosureState, revisionRows] =
      await Promise.all([
        prisma.savedQuestion.count({ where: filteredWhere }),
        prisma.savedQuestion.findMany({
          where: filteredWhere,
          orderBy: { createdAt: "desc" },
          skip: pagination.skip,
          take: pagination.take,
          select: {
            id: true,
            createdAt: true,
            question: {
              select: {
                id: true,
                shiftId: true,
                subject: true,
                topic: true,
                difficulty: true,
                questionType: true,
                questionText: true,
                imageUrl: true,
                optionA: true,
                optionB: true,
                optionC: true,
                optionD: true,
                correctOption: true,
                explanation: true,
                shift: {
                  select: {
                    id: true,
                    name: true,
                    status: true,
                    exam: {
                      select: {
                        id: true,
                        name: true,
                        displayName: true,
                        slug: true,
                        isActive: true,
                      },
                    },
                    examSubject: { select: { id: true, name: true } },
                    examChapter: { select: { id: true, name: true } },
                  },
                },
              },
            },
          },
        }),
        prisma.savedQuestion.findMany({
          where: { userId },
          orderBy: { createdAt: "desc" },
          select: {
            questionId: true,
            question: {
              select: {
                subject: true,
                topic: true,
                shift: {
                  select: {
                    exam: { select: { name: true, displayName: true } },
                    examSubject: { select: { name: true } },
                    examChapter: { select: { name: true } },
                  },
                },
              },
            },
          },
        }),
        getShiftDisclosureState(userId),
        prisma.revisionItem.findMany({
          where: { userId },
          select: { questionId: true, nextReviewDate: true },
        }),
      ]);

    const revisionMap = new Map(revisionRows.map((r) => [r.questionId, r]));
    const examSet = new Set();
    const subjectSet = new Set();
    const chapterSet = new Set();

    const savedQuestionIds = [];
    for (const row of facetAndIdRows) {
      savedQuestionIds.push(row.questionId);
      const q = row.question;
      const shift = q?.shift;
      examSet.add(shift?.exam?.displayName || shift?.exam?.name || "ExamHunt");
      subjectSet.add(q?.subject || shift?.examSubject?.name || "General");
      chapterSet.add(shift?.examChapter?.name || q?.topic || "General");
    }

    const savedQuestions = savedRows.map((row) => {
      const q = row.question;
      const shift = q.shift;
      const examName = shift?.exam?.displayName || shift?.exam?.name || "ExamHunt";
      const subjectName = q.subject || shift?.examSubject?.name || "General";
      const chapterName = shift?.examChapter?.name || q.topic || "General";
      const disclosureAllowed = isShiftDisclosureAllowed(shift, disclosureState);
      const disclosed = sanitizeQuestionDisclosure(q, disclosureAllowed);
      const rev = revisionMap.get(q.id);

      return {
        bookmarkId: row.id,
        questionId: q.id,
        shiftId: q.shiftId,
        shiftName: shift?.name || "",
        examName,
        examSlug: shift?.exam?.slug || null,
        subject: subjectName,
        chapter: chapterName,
        difficulty: q.difficulty,
        questionType: q.questionType,
        questionText: q.questionText,
        imageUrl: q.imageUrl,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctOption: disclosed.correctOption,
        explanation: disclosed.explanation,
        answerLockedDuringActiveAttempt: disclosed.answerLockedDuringActiveAttempt,
        inRevision: Boolean(rev),
        nextReviewDate: rev ? rev.nextReviewDate : null,
        savedAt: row.createdAt,
      };
    });

    return res.json({
      savedQuestions,
      savedQuestionIds,
      filters: {
        exams: Array.from(examSet).sort(),
        subjects: Array.from(subjectSet).sort(),
        chapters: Array.from(chapterSet).sort(),
      },
      pagination: buildPaginationMeta({
        page: pagination.page,
        limit: pagination.limit,
        total: totalSavedFiltered,
      }),
    });
  } catch (error) {
    console.error("Get Saved Questions Error:", error);
    return res.status(500).json({ error: "Failed to load saved questions." });
  }
};

exports.bookmarkQuestion = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { questionId } = req.params;
    const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 500) : null;

    if (!questionId) {
      return res.status(400).json({ error: "questionId is required." });
    }

    const question = await prisma.question.findUnique({
      where: { id: questionId },
      include: { shift: { select: { status: true } } },
    });

    if (!question || question.shift?.status !== "PUBLISHED") {
      return res.status(404).json({ error: "Question not found or unavailable." });
    }

    const saved = await prisma.savedQuestion.upsert({
      where: { userId_questionId: { userId, questionId } },
      update: { ...(note !== null ? { note } : {}) },
      create: { userId, questionId, note },
    });

    return res.status(201).json({
      message: "Question bookmarked.",
      savedQuestion: saved,
    });
  } catch (error) {
    console.error("Bookmark Question Error:", error);
    return res.status(500).json({ error: "Failed to bookmark question." });
  }
};

exports.unbookmarkQuestion = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { questionId } = req.params;

    await prisma.savedQuestion.deleteMany({
      where: { userId, questionId },
    });

    return res.json({ message: "Bookmark removed." });
  } catch (error) {
    console.error("Unbookmark Question Error:", error);
    return res.status(500).json({ error: "Failed to remove bookmark." });
  }
};

// 3. Weak Questions (Computed strictly from SUBMITTED attempts; never marks unattempted as wrong)
exports.getWeakQuestions = async (req, res) => {
  try {
    const userId = req.user.userId;
    const pagination = parsePaginationParams(req.query);
    if (pagination.error) {
      return res.status(400).json({ error: pagination.error });
    }
    const subjectFilter =
      typeof req.query.subject === "string" ? req.query.subject.trim().toLowerCase() : "";

    const [submittedAttempts, savedRows, revisionRows, disclosureState] = await Promise.all([
      prisma.testAttempt.findMany({
        where: { userId, status: "SUBMITTED" },
        orderBy: { submittedAt: "desc" },
        select: {
          id: true,
          submittedAt: true,
          answersSaved: true,
        },
      }),
      prisma.savedQuestion.findMany({ where: { userId }, select: { questionId: true } }),
      prisma.revisionItem.findMany({ where: { userId }, select: { questionId: true } }),
      getShiftDisclosureState(userId),
    ]);

    const savedSet = new Set(savedRows.map((r) => r.questionId));
    const revisionSet = new Set(revisionRows.map((r) => r.questionId));

    // Aggregate incorrect answered questions ONLY (selected present AND isCorrect === false)
    const weakMap = new Map();
    for (const attempt of submittedAttempts) {
      const metrics = extractAttemptMetrics(attempt.answersSaved);
      for (const [questionId, m] of Object.entries(metrics)) {
        const hasSelection =
          m && m.selected !== undefined && m.selected !== null && String(m.selected).trim() !== "";
        if (!hasSelection || m.isCorrect !== false) {
          continue;
        }
        const existing = weakMap.get(questionId);
        if (!existing) {
          weakMap.set(questionId, {
            questionId,
            incorrectCount: 1,
            lastSelectedOption: String(m.selected),
            lastAttemptedAt: attempt.submittedAt,
          });
        } else {
          existing.incorrectCount += 1;
        }
      }
    }

    const questionIds = Array.from(weakMap.keys());
    if (questionIds.length === 0) {
      return res.json({
        weakQuestions: [],
        totalWeakQuestions: 0,
        groupedBySubject: [],
        pagination: buildPaginationMeta({
          page: pagination.page,
          limit: pagination.limit,
          total: 0,
        }),
      });
    }

    // Fetch lightweight taxonomy first for grouping/filtering/sorting before fetching full bodies for current page
    const metaRows = await prisma.question.findMany({
      where: { id: { in: questionIds } },
      select: {
        id: true,
        subject: true,
        topic: true,
        shift: {
          select: {
            examSubject: { select: { name: true } },
            examChapter: { select: { name: true } },
          },
        },
      },
    });

    const filteredRanked = metaRows
      .map((q) => {
        const agg = weakMap.get(q.id);
        return {
          id: q.id,
          subject: q.subject || q.shift?.examSubject?.name || "General",
          chapter: q.shift?.examChapter?.name || q.topic || "General",
          incorrectCount: agg.incorrectCount,
          lastAttemptedAt: agg.lastAttemptedAt,
        };
      })
      .filter((item) => !subjectFilter || item.subject.toLowerCase() === subjectFilter)
      .sort((a, b) => b.incorrectCount - a.incorrectCount);

    // Group cleanly by Subject -> Chapter across all matching weak questions
    const groupMap = new Map();
    for (const item of filteredRanked) {
      if (!groupMap.has(item.subject)) {
        groupMap.set(item.subject, {
          subject: item.subject,
          totalCount: 0,
          chapters: new Map(),
        });
      }
      const subGroup = groupMap.get(item.subject);
      subGroup.totalCount += 1;
      if (!subGroup.chapters.has(item.chapter)) {
        subGroup.chapters.set(item.chapter, {
          chapter: item.chapter,
          count: 0,
          questionIds: [],
        });
      }
      const chGroup = subGroup.chapters.get(item.chapter);
      chGroup.count += 1;
      chGroup.questionIds.push(item.id);
    }

    const groupedBySubject = Array.from(groupMap.values()).map((sg) => ({
      subject: sg.subject,
      totalCount: sg.totalCount,
      chapters: Array.from(sg.chapters.values()),
    }));

    const pageSliceIds = filteredRanked
      .slice(pagination.skip, pagination.skip + pagination.take)
      .map((item) => item.id);

    const pageQuestions =
      pageSliceIds.length > 0
        ? await prisma.question.findMany({
            where: { id: { in: pageSliceIds } },
            select: {
              id: true,
              shiftId: true,
              subject: true,
              topic: true,
              difficulty: true,
              questionType: true,
              questionText: true,
              imageUrl: true,
              optionA: true,
              optionB: true,
              optionC: true,
              optionD: true,
              correctOption: true,
              explanation: true,
              shift: {
                select: {
                  id: true,
                  name: true,
                  status: true,
                  exam: {
                    select: { id: true, name: true, displayName: true, slug: true, isActive: true },
                  },
                  examSubject: { select: { name: true } },
                  examChapter: { select: { name: true } },
                },
              },
            },
          })
        : [];

    const pageQuestionMap = new Map(pageQuestions.map((q) => [q.id, q]));
    const enriched = pageSliceIds
      .map((qId) => pageQuestionMap.get(qId))
      .filter(Boolean)
      .map((q) => {
        const agg = weakMap.get(q.id);
        const subject = q.subject || q.shift?.examSubject?.name || "General";
        const chapter = q.shift?.examChapter?.name || q.topic || "General";
        const disclosureAllowed = isShiftDisclosureAllowed(q.shift, disclosureState);
        const disclosed = sanitizeQuestionDisclosure(q, disclosureAllowed);
        return {
          questionId: q.id,
          shiftId: q.shiftId,
          shiftName: q.shift?.name || "",
          examName: q.shift?.exam?.displayName || q.shift?.exam?.name || "Exam",
          subject,
          chapter,
          difficulty: q.difficulty,
          questionType: q.questionType,
          questionText: q.questionText,
          imageUrl: q.imageUrl,
          optionA: q.optionA,
          optionB: q.optionB,
          optionC: q.optionC,
          optionD: q.optionD,
          correctOption: disclosed.correctOption,
          explanation: disclosed.explanation,
          answerLockedDuringActiveAttempt: disclosed.answerLockedDuringActiveAttempt,
          lastSelectedOption: agg.lastSelectedOption,
          incorrectCount: agg.incorrectCount,
          lastAttemptedAt: agg.lastAttemptedAt,
          isBookmarked: savedSet.has(q.id),
          inRevision: revisionSet.has(q.id),
        };
      });

    return res.json({
      weakQuestions: enriched,
      totalWeakQuestions: filteredRanked.length,
      groupedBySubject,
      pagination: buildPaginationMeta({
        page: pagination.page,
        limit: pagination.limit,
        total: filteredRanked.length,
      }),
    });
  } catch (error) {
    console.error("Get Weak Questions Error:", error);
    return res.status(500).json({ error: "Failed to load weak questions." });
  }
};

// 4. Daily Revision System & Due Today
exports.getRevisionItems = async (req, res) => {
  try {
    const userId = req.user.userId;
    const endOfToday = getEndOfTodayUtc();
    const startOfToday = getStartOfTodayUtc();

    const [items, disclosureState] = await Promise.all([
      prisma.revisionItem.findMany({
        where: { userId },
        orderBy: { nextReviewDate: "asc" },
        select: {
          id: true,
          source: true,
          intervalDays: true,
          reviewCount: true,
          lastReviewedAt: true,
          nextReviewDate: true,
          question: {
            select: {
              id: true,
              subject: true,
              topic: true,
              difficulty: true,
              questionType: true,
              questionText: true,
              imageUrl: true,
              optionA: true,
              optionB: true,
              optionC: true,
              optionD: true,
              correctOption: true,
              explanation: true,
              shift: {
                select: {
                  id: true,
                  name: true,
                  status: true,
                  exam: { select: { id: true, name: true, displayName: true, slug: true, isActive: true } },
                  examChapter: { select: { name: true } },
                },
              },
            },
          },
        },
      }),
      getShiftDisclosureState(userId),
    ]);

    const mapped = items.map((item) => {
      const q = item.question;
      const disclosureAllowed = isShiftDisclosureAllowed(q.shift, disclosureState);
      const disclosed = sanitizeQuestionDisclosure(q, disclosureAllowed);
      const dueDate = new Date(item.nextReviewDate);
      return {
        revisionId: item.id,
        questionId: q.id,
        source: item.source,
        intervalDays: item.intervalDays,
        reviewCount: item.reviewCount,
        lastReviewedAt: item.lastReviewedAt,
        nextReviewDate: item.nextReviewDate,
        isDueToday: dueDate <= endOfToday,
        examName: q.shift?.exam?.displayName || q.shift?.exam?.name || "Exam",
        shiftName: q.shift?.name || "",
        subject: q.subject,
        chapter: q.shift?.examChapter?.name || q.topic || "General",
        difficulty: q.difficulty,
        questionType: q.questionType,
        questionText: q.questionText,
        imageUrl: q.imageUrl,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctOption: disclosed.correctOption,
        explanation: disclosed.explanation,
        answerLockedDuringActiveAttempt: disclosed.answerLockedDuringActiveAttempt,
      };
    });

    const dueToday = mapped.filter((i) => i.isDueToday);
    const upcoming = mapped.filter((i) => !i.isDueToday);
    const reviewedTodayCount = mapped.filter(
      (i) => i.lastReviewedAt && new Date(i.lastReviewedAt) >= startOfToday
    ).length;

    return res.json({
      dueToday,
      upcoming,
      dueTodayCount: dueToday.length,
      upcomingCount: upcoming.length,
      reviewedTodayCount,
      totalCount: mapped.length,
    });
  } catch (error) {
    console.error("Get Revision Items Error:", error);
    return res.status(500).json({ error: "Failed to load revision queue." });
  }
};

exports.scheduleRevisionItem = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { questionId } = req.params;
    const source =
      typeof req.body?.source === "string" && req.body.source.trim()
        ? req.body.source.trim().toUpperCase().slice(0, 30)
        : "MANUAL";
    const delayDays =
      req.body?.delayDays !== undefined ? Math.max(0, parseInt(req.body.delayDays, 10) || 0) : 0;

    if (!questionId) {
      return res.status(400).json({ error: "questionId is required." });
    }

    const question = await prisma.question.findUnique({
      where: { id: questionId },
      include: { shift: { select: { status: true } } },
    });

    if (!question || question.shift?.status !== "PUBLISHED") {
      return res.status(404).json({ error: "Question not found or unavailable." });
    }

    const nextReviewDate = new Date(Date.now() + delayDays * 86400000);

    const item = await prisma.revisionItem.upsert({
      where: { userId_questionId: { userId, questionId } },
      update: { nextReviewDate, source },
      create: {
        userId,
        questionId,
        source,
        intervalDays: Math.max(1, delayDays || 1),
        reviewCount: 0,
        nextReviewDate,
      },
    });

    return res.status(201).json({
      message: "Question scheduled for daily revision.",
      revisionItem: item,
    });
  } catch (error) {
    console.error("Schedule Revision Error:", error);
    return res.status(500).json({ error: "Failed to schedule revision." });
  }
};

exports.completeRevisionItem = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { questionId } = req.params;
    const outcome = req.body?.outcome === "needs_work" ? "needs_work" : "mastered";

    const existing = await prisma.revisionItem.findUnique({
      where: { userId_questionId: { userId, questionId } },
    });

    if (!existing) {
      return res.status(404).json({ error: "Revision item not found for this student." });
    }

    const nextIntervalDays = getNextInterval(existing.intervalDays, outcome);
    const now = new Date();
    const nextReviewDate = new Date(now.getTime() + nextIntervalDays * 86400000);

    const updated = await prisma.revisionItem.update({
      where: { id: existing.id },
      data: {
        lastReviewedAt: now,
        reviewCount: { increment: 1 },
        intervalDays: nextIntervalDays,
        nextReviewDate,
      },
    });

    return res.json({
      message: `Revision recorded. Next review in ${nextIntervalDays} day(s).`,
      revisionItem: updated,
    });
  } catch (error) {
    console.error("Complete Revision Error:", error);
    return res.status(500).json({ error: "Failed to update revision progress." });
  }
};

exports.removeRevisionItem = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { questionId } = req.params;

    await prisma.revisionItem.deleteMany({
      where: { userId, questionId },
    });

    return res.json({ message: "Removed from revision schedule." });
  } catch (error) {
    console.error("Remove Revision Error:", error);
    return res.status(500).json({ error: "Failed to remove revision item." });
  }
};
