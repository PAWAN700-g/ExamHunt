const redisClient = require("../config/redis");
const prisma = require("../lib/prisma");

const SUBMISSION_GRACE_MS = 15000; // 15s grace window for auto-submit latency

function getSessionKeys(userId, shiftId) {
  return {
    answers: `active_test:${userId}:${shiftId}:answers`,
    timers: `active_test:${userId}:${shiftId}:timers`,
    review: `active_test:${userId}:${shiftId}:review`,
    visited: `active_test:${userId}:${shiftId}:visited`,
    meta: `active_test:${userId}:${shiftId}:meta`,
  };
}

async function syncRedisBestEffort(fn) {
  try {
    await fn();
  } catch (err) {
    console.warn("Optional Redis cache warning (continuing with PostgreSQL):", err?.message || err);
  }
}

function getDurationMinutesForExam(examName) {
  const lower = (examName || "").toLowerCase();
  return lower.includes("ssc") ? 60 : 180;
}

// 0. Initialize or resume an active authenticated exam attempt in PostgreSQL
exports.startExamAttempt = async (req, res) => {
  try {
    const { shiftId } = req.body;
    const userId = req.user.userId;

    if (!shiftId || typeof shiftId !== "string") {
      return res.status(400).json({ error: "Paper not available yet." });
    }

    const nowMs = Date.now();
    const isAdminViewer = ["ADMIN", "SUPER_ADMIN"].includes(req.user?.role);

    const txResult = await prisma.$transaction(async (tx) => {
      // Lock the Shift row so concurrent publish/unpublish/question mutations serialize cleanly
      const lockedShifts = await tx.$queryRaw`
        SELECT id, "examId", name, "durationMinutes", status
        FROM "Shift"
        WHERE id = ${shiftId}
        FOR UPDATE
      `;
      const lockedShift = lockedShifts[0];
      if (!lockedShift) {
        return { errorStatus: 404, error: "Paper not available yet." };
      }

      const [examRec, questionCount] = await Promise.all([
        tx.exam.findUnique({
          where: { id: lockedShift.examId },
          select: {
            id: true,
            name: true,
            isActive: true,
            category: { select: { isActive: true } },
          },
        }),
        tx.question.count({ where: { shiftId } }),
      ]);

      if (
        ((lockedShift.status !== "PUBLISHED" ||
          examRec?.isActive === false ||
          examRec?.category?.isActive === false) &&
          !isAdminViewer) ||
        questionCount === 0
      ) {
        return { errorStatus: 404, error: "Paper not available yet." };
      }

      const durationMinutes =
        lockedShift.durationMinutes && lockedShift.durationMinutes > 0
          ? lockedShift.durationMinutes
          : getDurationMinutesForExam(examRec?.name);

      // Lock any existing IN_PROGRESS attempts for this student & shift to prevent races
      const existingRows = await tx.$queryRaw`
        SELECT id, "startedAt", "expiresAt", "durationMinutes"
        FROM "TestAttempt"
        WHERE "userId" = ${userId} AND "shiftId" = ${shiftId} AND status = 'IN_PROGRESS'
        ORDER BY "startedAt" DESC
        FOR UPDATE
      `;

      let activeRow = null;
      for (const row of existingRows) {
        const expMs = new Date(row.expiresAt).getTime();
        if (nowMs <= expMs && !activeRow) {
          activeRow = row;
        } else {
          await tx.testAttempt.update({
            where: { id: row.id },
            data: { status: "EXPIRED" },
          });
        }
      }

      if (activeRow) {
        return {
          attempt: { ...activeRow, resumed: true },
          examName: examRec?.name || "JEE Main",
          shiftName: lockedShift.name,
          totalQuestions: questionCount,
        };
      }

      const startedAt = new Date(nowMs);
      const expiresAt = new Date(nowMs + durationMinutes * 60 * 1000);

      const created = await tx.testAttempt.create({
        data: {
          userId,
          shiftId: lockedShift.id,
          status: "IN_PROGRESS",
          durationMinutes,
          startedAt,
          expiresAt,
          score: 0,
          answersSaved: { draftAnswers: {} },
          visitedQuestions: [],
          markedForReview: {},
          questionTimers: {},
        },
      });

      return {
        attempt: { ...created, resumed: false },
        examName: examRec?.name || "JEE Main",
        shiftName: lockedShift.name,
        totalQuestions: questionCount,
      };
    });

    if (txResult.errorStatus) {
      return res.status(txResult.errorStatus).json({ error: txResult.error });
    }

    const attempt = txResult.attempt;
    const expiresAtMs = new Date(attempt.expiresAt).getTime();
    const remainingSeconds = Math.max(0, Math.floor((expiresAtMs - nowMs) / 1000));

    // Optionally mirror metadata to Redis (non-critical)
    const keys = getSessionKeys(userId, shiftId);
    await syncRedisBestEffort(async () => {
      if (!attempt.resumed) {
        await redisClient.del(keys.answers, keys.timers, keys.review, keys.visited);
      }
      await redisClient.set(
        keys.meta,
        JSON.stringify({
          attemptId: attempt.id,
          userId,
          shiftId,
          startedAt: new Date(attempt.startedAt).toISOString(),
          expiresAt: new Date(attempt.expiresAt).toISOString(),
          durationMinutes: attempt.durationMinutes,
        }),
        "EX",
        attempt.durationMinutes * 60 + 3600
      );
    });

    return res.status(200).json({
      message: attempt.resumed
        ? "Resumed active examination session."
        : "Examination session initialized.",
      attemptId: attempt.id,
      attemptSessionId: attempt.id,
      resumed: attempt.resumed,
      shiftId,
      examName: txResult.examName,
      shiftName: txResult.shiftName,
      totalQuestions: txResult.totalQuestions,
      durationMinutes: attempt.durationMinutes,
      remainingSeconds,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
    });
  } catch (error) {
    console.error("Start Exam Error:", error);
    return res
      .status(500)
      .json({ error: "Failed to initialize examination session." });
  }
};

// 1. Save mid-test question answer, review flag, visited state, and time spent to PostgreSQL
exports.saveAnswerToCache = async (req, res) => {
  try {
    const {
      shiftId,
      attemptId,
      questionId,
      selectedOption,
      timeSpent,
      markedForReview,
      visited,
    } = req.body;
    const userId = req.user.userId;

    if (!shiftId || !questionId) {
      return res
        .status(400)
        .json({ error: "shiftId and questionId are required." });
    }

    // Verify question belongs to this shift
    const validQuestion = await prisma.question.findFirst({
      where: { id: questionId, shiftId },
      select: { id: true },
    });
    if (!validQuestion) {
      return res
        .status(400)
        .json({ error: "Question does not belong to this shift." });
    }

    const txResult = await prisma.$transaction(async (tx) => {
      const rows = attemptId
        ? await tx.$queryRaw`
            SELECT id, "userId", status, "expiresAt", "answersSaved", "visitedQuestions", "markedForReview", "questionTimers"
            FROM "TestAttempt"
            WHERE id = ${attemptId} AND "shiftId" = ${shiftId}
            FOR UPDATE
          `
        : await tx.$queryRaw`
            SELECT id, "userId", status, "expiresAt", "answersSaved", "visitedQuestions", "markedForReview", "questionTimers"
            FROM "TestAttempt"
            WHERE "userId" = ${userId} AND "shiftId" = ${shiftId}
            ORDER BY "startedAt" DESC
            LIMIT 1
            FOR UPDATE
          `;

      const attempt = rows[0];
      if (!attempt) {
        return { status: 403, body: { error: "No active examination session found." } };
      }

      if (attempt.userId !== userId) {
        return {
          status: 403,
          body: { error: "Forbidden. You cannot modify another student's attempt." },
        };
      }

      if (attempt.status === "SUBMITTED") {
        return {
          status: 409,
          body: { error: "This examination has already been submitted." },
        };
      }

      const nowMs = Date.now();
      const expiresAtMs = new Date(attempt.expiresAt).getTime();
      if (attempt.status === "EXPIRED" || nowMs > expiresAtMs) {
        if (attempt.status === "IN_PROGRESS") {
          await tx.testAttempt.update({
            where: { id: attempt.id },
            data: { status: "EXPIRED" },
          });
        }
        return {
          status: 403,
          body: { error: "Examination time has expired.", expired: true },
        };
      }

      const savedObj =
        attempt.answersSaved && typeof attempt.answersSaved === "object"
          ? { ...attempt.answersSaved }
          : {};
      const draftAnswers =
        savedObj.draftAnswers && typeof savedObj.draftAnswers === "object"
          ? { ...savedObj.draftAnswers }
          : {};

      if (selectedOption !== undefined && selectedOption !== null) {
        const cleaned = String(selectedOption);
        if (cleaned.trim() === "") {
          delete draftAnswers[questionId];
        } else {
          draftAnswers[questionId] = cleaned;
        }
      }

      const timers =
        attempt.questionTimers && typeof attempt.questionTimers === "object"
          ? { ...attempt.questionTimers }
          : {};
      if (timeSpent !== undefined && timeSpent !== null) {
        timers[questionId] = Math.max(0, parseInt(timeSpent, 10) || 0);
      }

      const review =
        attempt.markedForReview && typeof attempt.markedForReview === "object"
          ? { ...attempt.markedForReview }
          : {};
      if (typeof markedForReview === "boolean") {
        if (markedForReview) review[questionId] = true;
        else delete review[questionId];
      }

      const visitedArr = Array.isArray(attempt.visitedQuestions)
        ? [...attempt.visitedQuestions]
        : [];
      if (visited === true && !visitedArr.includes(questionId)) {
        visitedArr.push(questionId);
      }

      await tx.testAttempt.update({
        where: { id: attempt.id },
        data: {
          answersSaved: { ...savedObj, draftAnswers },
          questionTimers: timers,
          markedForReview: review,
          visitedQuestions: visitedArr,
        },
      });

      return {
        status: 200,
        attemptId: attempt.id,
        body: {
          status: "Success",
          attemptId: attempt.id,
          message: "Progress saved to PostgreSQL.",
        },
      };
    });

    if (txResult.status !== 200) {
      return res.status(txResult.status).json(txResult.body);
    }

    // Optional Redis write-through
    const keys = getSessionKeys(userId, shiftId);
    await syncRedisBestEffort(async () => {
      if (selectedOption !== undefined && selectedOption !== null) {
        await redisClient.hset(keys.answers, questionId, String(selectedOption));
      }
      if (timeSpent !== undefined && timeSpent !== null) {
        await redisClient.hset(
          keys.timers,
          questionId,
          String(Math.max(0, parseInt(timeSpent, 10) || 0))
        );
      }
      if (typeof markedForReview === "boolean") {
        await redisClient.hset(keys.review, questionId, markedForReview ? "1" : "0");
      }
      if (visited === true) {
        await redisClient.hset(keys.visited, questionId, "1");
      }
    });

    return res.status(200).json(txResult.body);
  } catch (error) {
    console.error("Save Answer Error:", error);
    return res
      .status(500)
      .json({ error: "Failed to persist answer update." });
  }
};

// 2. Fetch active/latest attempt snapshot directly from PostgreSQL (survives backend & Redis restarts)
exports.getTestSnapshot = async (req, res) => {
  try {
    const { shiftId } = req.params;
    const userId = req.user.userId;

    if (!shiftId) {
      return res.status(400).json({ error: "shiftId is required." });
    }

    const attempt = await prisma.testAttempt.findFirst({
      where: { userId, shiftId },
      orderBy: { startedAt: "desc" },
    });

    if (!attempt) {
      return res.status(404).json({
        error: "No active examination session found. Please start from instructions.",
        hasActiveSession: false,
      });
    }

    const nowMs = Date.now();
    const expiresAtMs = new Date(attempt.expiresAt).getTime();
    let status = attempt.status;

    if (status === "IN_PROGRESS" && nowMs > expiresAtMs) {
      await prisma.testAttempt.update({
        where: { id: attempt.id },
        data: { status: "EXPIRED" },
      });
      status = "EXPIRED";
    }

    const remainingSeconds = Math.max(0, Math.floor((expiresAtMs - nowMs) / 1000));
    const draftAnswers = attempt.answersSaved?.draftAnswers || {};
    const markedForReview = attempt.markedForReview || {};
    const visitedQuestions = Array.isArray(attempt.visitedQuestions)
      ? attempt.visitedQuestions
      : [];
    const timers = attempt.questionTimers || {};

    return res.json({
      hasActiveSession: status === "IN_PROGRESS" || status === "EXPIRED",
      shiftId,
      attemptId: attempt.id,
      attemptSessionId: attempt.id,
      status,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      durationMinutes: attempt.durationMinutes,
      remainingSeconds,
      isExpired: status === "EXPIRED" || nowMs > expiresAtMs,
      submitted: status === "SUBMITTED",
      answers: draftAnswers,
      timers,
      markedForReview,
      visitedQuestions,
    });
  } catch (error) {
    console.error("Get Test Snapshot Error:", error);
    return res
      .status(500)
      .json({ error: "Failed to retrieve examination state." });
  }
};

// 3. Atomically evaluate & submit exam inside a PostgreSQL transaction
exports.submitTest = async (req, res) => {
  try {
    const { shiftId, attemptId, answers: bodyAnswers, timers: bodyTimers } =
      req.body;
    const userId = req.user.userId;

    if (!shiftId || typeof shiftId !== "string") {
      return res.status(400).json({ error: "Valid shiftId is required." });
    }

    const shiftExists = await prisma.shift.findUnique({
      where: { id: shiftId },
      include: { exam: { select: { name: true } } },
    });

    if (!shiftExists) {
      return res.status(404).json({ error: "Exam shift not found." });
    }

    const officialQuestions = await prisma.question.findMany({
      where: { shiftId },
    });

    if (officialQuestions.length === 0) {
      return res.status(404).json({ error: "Paper not available yet." });
    }

    const extractNumericValue = (str) => {
      if (!str) return "";
      const match = str.toString().match(/\(?[1-4]?\)?\s*(-?\d+(\.\d+)?)/);
      return match ? match[1] : str.toString().trim();
    };

    const txResult = await prisma.$transaction(async (tx) => {
      const rows = attemptId
        ? await tx.$queryRaw`
            SELECT id, "userId", status, "startedAt", "expiresAt", "durationMinutes", "submittedAt", score, "answersSaved", "questionTimers"
            FROM "TestAttempt"
            WHERE id = ${attemptId} AND "shiftId" = ${shiftId}
            FOR UPDATE
          `
        : await tx.$queryRaw`
            SELECT id, "userId", status, "startedAt", "expiresAt", "durationMinutes", "submittedAt", score, "answersSaved", "questionTimers"
            FROM "TestAttempt"
            WHERE "userId" = ${userId} AND "shiftId" = ${shiftId}
            ORDER BY "startedAt" DESC
            LIMIT 1
            FOR UPDATE
          `;

      const attempt = rows[0];
      if (!attempt) {
        return {
          status: 403,
          body: { error: "No active examination session found for your account." },
        };
      }

      if (attempt.userId !== userId) {
        return {
          status: 403,
          body: { error: "Forbidden. You cannot submit another student's attempt." },
        };
      }

      if (attempt.status === "SUBMITTED") {
        return {
          status: 409,
          body: {
            error: "Duplicate submission blocked. This attempt has already been submitted.",
            alreadySubmitted: true,
            attemptId: attempt.id,
            finalScore: attempt.score,
            submittedAt: attempt.submittedAt,
          },
        };
      }

      const submittedAtMs = Date.now();
      const expiresAtMs = new Date(attempt.expiresAt).getTime();
      if (
        attempt.status === "EXPIRED" ||
        submittedAtMs > expiresAtMs + SUBMISSION_GRACE_MS
      ) {
        if (attempt.status === "IN_PROGRESS") {
          await tx.testAttempt.update({
            where: { id: attempt.id },
            data: { status: "EXPIRED" },
          });
        }
        return {
          status: 403,
          body: {
            error: "Examination attempt has expired and can no longer be submitted.",
            expired: true,
          },
        };
      }

      const persistedDrafts = attempt.answersSaved?.draftAnswers || {};
      const persistedTimers = attempt.questionTimers || {};

      const activeAnswers = {
        ...(bodyAnswers && typeof bodyAnswers === "object" ? bodyAnswers : {}),
        ...persistedDrafts,
      };
      const activeTimers = {
        ...(bodyTimers && typeof bodyTimers === "object" ? bodyTimers : {}),
        ...persistedTimers,
      };

      let finalScore = 0;
      let maxMarks = 0;
      let correctCount = 0;
      let incorrectCount = 0;
      let unattemptedCount = 0;
      const evaluationMetrics = {};

      officialQuestions.forEach((q) => {
        const posMarks = Number(q.positiveMarks ?? 4);
        const negMarks = Number(q.negativeMarks ?? -1);
        maxMarks += posMarks;

        const selectedOption = activeAnswers[q.id];
        const timeSpentOnQuestion =
          parseInt(activeTimers[q.id] || "0", 10) || 0;

        evaluationMetrics[q.id] = {
          selected: selectedOption || null,
          timeSpentSeconds: timeSpentOnQuestion,
          isCorrect: false,
        };

        if (
          selectedOption !== undefined &&
          selectedOption !== null &&
          selectedOption.toString().trim() !== ""
        ) {
          const userAns = selectedOption.toString().trim();
          const correctOptKey = q.correctOption
            ? q.correctOption.toString().trim()
            : "A";

          const isNumerical =
            String(q.questionType || "").toUpperCase() === "NUMERICAL" ||
            !q.optionA ||
            !q.optionB ||
            !q.optionC ||
            !q.optionD ||
            extractNumericValue(q.optionA) === extractNumericValue(q.optionB);

          const targetOptionText =
            q[`option${correctOptKey}`] || q.optionA || "";
          const targetNumeric = extractNumericValue(targetOptionText);

          let isCorrect = false;
          if (isNumerical) {
            const parsedUser = Number(userAns);
            const parsedKey = Number(correctOptKey);
            const parsedTarget = Number(targetNumeric);
            isCorrect =
              userAns === correctOptKey ||
              (targetNumeric !== "" && userAns === targetNumeric) ||
              (correctOptKey !== "" &&
                Number.isFinite(parsedUser) &&
                Number.isFinite(parsedKey) &&
                Math.abs(parsedUser - parsedKey) < 1e-9) ||
              (targetNumeric !== "" &&
                Number.isFinite(parsedUser) &&
                Number.isFinite(parsedTarget) &&
                Math.abs(parsedUser - parsedTarget) < 1e-9);
          } else {
            isCorrect =
              userAns.toUpperCase() === correctOptKey.toUpperCase() ||
              (targetNumeric !== "" && userAns === targetNumeric);
          }

          if (isCorrect) {
            finalScore += posMarks;
            evaluationMetrics[q.id].isCorrect = true;
            correctCount++;
          } else {
            finalScore += negMarks;
            incorrectCount++;
          }
        } else {
          unattemptedCount++;
        }
      });

      const startedAtMs = new Date(attempt.startedAt).getTime();
      const maxAllowedSeconds = (attempt.durationMinutes || 180) * 60;
      const timeTakenSeconds = Math.min(
        maxAllowedSeconds,
        Math.max(1, Math.round((submittedAtMs - startedAtMs) / 1000))
      );

      const attemptedCount = correctCount + incorrectCount;
      const accuracyPercentage =
        attemptedCount > 0
          ? parseFloat(((correctCount / attemptedCount) * 100).toFixed(1))
          : 0;

      const updatedAttempt = await tx.testAttempt.update({
        where: { id: attempt.id },
        data: {
          status: "SUBMITTED",
          score: finalScore,
          submittedAt: new Date(submittedAtMs),
          questionTimers: activeTimers,
          answersSaved: {
            draftAnswers: activeAnswers,
            metrics: evaluationMetrics,
            summary: {
              attemptSessionId: attempt.id,
              maxMarks,
              finalScore,
              correctCount,
              incorrectCount,
              unattemptedCount,
              totalQuestions: officialQuestions.length,
              accuracyPercentage,
              timeTakenSeconds,
              startedAt: attempt.startedAt,
            },
          },
        },
      });

      // Update student's streak inside the same transaction
      const todayStr = new Date().toISOString().split("T")[0];
      const userProfile = await tx.profile.findUnique({ where: { userId } });
      if (userProfile) {
        const existingHistory = Array.isArray(userProfile.streakHistory)
          ? [...userProfile.streakHistory]
          : [];
        if (!existingHistory.includes(todayStr)) {
          existingHistory.push(todayStr);
          await tx.profile.update({
            where: { userId },
            data: {
              lastActiveDate: new Date(),
              streakHistory: existingHistory,
            },
          });
        }
      }

      return {
        status: 200,
        body: {
          message: "Exam submitted successfully! Results locked.",
          attemptId: updatedAttempt.id,
          examName: shiftExists.exam?.name || "JEE Main",
          shiftName: shiftExists.name,
          finalScore,
          maxMarks,
          correctCount,
          incorrectCount,
          unattemptedCount,
          totalQuestions: officialQuestions.length,
          accuracyPercentage,
          timeTakenSeconds,
          submittedAt: updatedAttempt.submittedAt,
        },
      };
    });

    if (txResult.status !== 200) {
      return res.status(txResult.status).json(txResult.body);
    }

    // Best-effort cache cleanup
    const keys = getSessionKeys(userId, shiftId);
    await syncRedisBestEffort(async () => {
      await redisClient.del(keys.answers, keys.timers, keys.review, keys.visited, keys.meta);
    });

    return res.status(200).json(txResult.body);
  } catch (error) {
    console.error("Exam Submission Error:", error);
    return res
      .status(500)
      .json({ error: "Failed to cleanly process exam submission." });
  }
};

// 4. Fetch a submitted attempt result (strictly owned by authenticated user)
exports.getAttemptResult = async (req, res) => {
  try {
    const { attemptId } = req.params;
    const userId = req.user.userId;

    if (!attemptId) {
      return res.status(400).json({ error: "attemptId is required." });
    }

    const attempt = await prisma.testAttempt.findUnique({
      where: { id: attemptId },
      include: {
        shift: {
          include: {
            exam: { select: { name: true } },
            questions: { select: { id: true, positiveMarks: true } },
          },
        },
      },
    });

    if (!attempt) {
      return res.status(404).json({ error: "Examination result not found." });
    }

    if (attempt.userId !== userId) {
      return res
        .status(403)
        .json({ error: "Forbidden. You cannot view another student's result." });
    }

    if (attempt.status !== "SUBMITTED") {
      return res.status(400).json({
        error: "Examination has not been submitted yet.",
        status: attempt.status,
      });
    }

    const saved = attempt.answersSaved || {};
    const summary = saved.summary || null;

    const maxMarks =
      summary?.maxMarks ??
      attempt.shift?.questions?.reduce(
        (sum, q) => sum + Number(q.positiveMarks ?? 4),
        0
      ) ??
      0;

    let correctCount = summary?.correctCount ?? 0;
    let incorrectCount = summary?.incorrectCount ?? 0;
    let unattemptedCount = summary?.unattemptedCount ?? 0;
    const totalQuestions =
      summary?.totalQuestions ?? attempt.shift?.questions?.length ?? 0;
    let timeTakenSeconds = summary?.timeTakenSeconds ?? 0;

    if (!summary && saved && typeof saved === "object") {
      const metricsSource = saved.metrics || saved;
      Object.values(metricsSource).forEach((m) => {
        if (m && m.selected) {
          if (m.isCorrect) correctCount++;
          else incorrectCount++;
        } else {
          unattemptedCount++;
        }
        timeTakenSeconds += Number(m?.timeSpentSeconds) || 0;
      });
    }

    const attemptedCount = correctCount + incorrectCount;
    const accuracyPercentage =
      summary?.accuracyPercentage ??
      (attemptedCount > 0
        ? parseFloat(((correctCount / attemptedCount) * 100).toFixed(1))
        : 0);

    return res.status(200).json({
      attemptId: attempt.id,
      shiftId: attempt.shiftId,
      examName: attempt.shift?.exam?.name || "JEE Main",
      shiftName: attempt.shift?.name || "Shift Paper",
      totalMarks: maxMarks,
      marksObtained: attempt.score,
      correctCount,
      incorrectCount,
      unattemptedCount,
      totalQuestions,
      accuracyPercentage,
      timeTakenSeconds,
      submittedAt: attempt.submittedAt,
    });
  } catch (error) {
    console.error("Get Attempt Result Error:", error);
    return res
      .status(500)
      .json({ error: "Failed to load examination result." });
  }
};
