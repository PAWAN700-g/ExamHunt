const redisClient = require("../config/redis");
const prisma = require("../lib/prisma");

// 1. Save mid-test question answer and current elapsed time to Redis cache
exports.saveAnswerToCache = async (req, res) => {
  try {
    const { shiftId, questionId, selectedOption, timeSpent } = req.body;
    const userId = req.user.userId;

    if (!shiftId || !questionId) {
      return res.status(400).json({ error: "shiftId and questionId are required." });
    }

    const redisAnswersKey = `active_test:${userId}:${shiftId}:answers`;
    const redisTimersKey = `active_test:${userId}:${shiftId}:timers`;

    try {
      if (selectedOption !== undefined && selectedOption !== null) {
        await redisClient.hset(redisAnswersKey, questionId, String(selectedOption));
      }

      if (timeSpent !== undefined && timeSpent !== null) {
        const parsedTime = Math.max(0, parseInt(timeSpent, 10) || 0);
        await redisClient.hset(redisTimersKey, questionId, String(parsedTime));
      }
    } catch (redisError) {
      console.error("Redis cache warning during saveAnswerToCache:", redisError);
      return res.status(503).json({
        error: "Temporary caching unavailable. Please try again later.",
      });
    }

    return res.json({
      status: "Success",
      message: "Progress saved to memory cache.",
    });
  } catch (error) {
    console.error("Redis Cache Save Error:", error);
    return res
      .status(500)
      .json({ error: "Failed to process real-time answer update." });
  }
};

// 2. Fetch active test snapshot state
exports.getTestSnapshot = async (req, res) => {
  try {
    const { shiftId } = req.params;
    const userId = req.user.userId;

    if (!shiftId) {
      return res.status(400).json({ error: "shiftId is required." });
    }

    const redisAnswersKey = `active_test:${userId}:${shiftId}:answers`;
    const redisTimersKey = `active_test:${userId}:${shiftId}:timers`;

    let savedAnswers = {};
    let savedTimers = {};

    try {
      savedAnswers = await redisClient.hgetall(redisAnswersKey);
      savedTimers = await redisClient.hgetall(redisTimersKey);
    } catch (redisError) {
      console.error("Redis cache warning during getTestSnapshot:", redisError);
      return res.status(503).json({
        error: "Temporary caching unavailable. Please try again later.",
      });
    }

    return res.json({
      shiftId,
      answers: savedAnswers || {},
      timers: savedTimers || {},
    });
  } catch (error) {
    console.error("Redis Cache Fetch Error:", error);
    return res
      .status(500)
      .json({ error: "Failed to retrieve active session state." });
  }
};

// 3. Submit entire exam, evaluate marks against master key, and save to PostgreSQL
exports.submitTest = async (req, res) => {
  try {
    const { shiftId, answers: bodyAnswers, timers: bodyTimers } = req.body;
    const userId = req.user.userId;

    if (!shiftId || typeof shiftId !== "string") {
      return res.status(400).json({ error: "Valid shiftId is required." });
    }

    const shiftExists = await prisma.shift.findUnique({
      where: { id: shiftId },
      select: { id: true },
    });

    if (!shiftExists) {
      return res.status(404).json({ error: "Exam shift not found." });
    }

    const redisAnswersKey = `active_test:${userId}:${shiftId}:answers`;
    const redisTimersKey = `active_test:${userId}:${shiftId}:timers`;

    let cachedAnswers = {};
    let cachedTimers = {};
    try {
      cachedAnswers = await redisClient.hgetall(redisAnswersKey);
      cachedTimers = await redisClient.hgetall(redisTimersKey);
    } catch (redisError) {
      console.warn("Redis cache fallback warning during submitTest:", redisError);
    }

    // Merge cached answers with optional request payload fallback
    const activeAnswers = {
      ...(bodyAnswers && typeof bodyAnswers === "object" ? bodyAnswers : {}),
      ...(cachedAnswers || {}),
    };
    const activeTimers = {
      ...(bodyTimers && typeof bodyTimers === "object" ? bodyTimers : {}),
      ...(cachedTimers || {}),
    };

    const officialQuestions = await prisma.question.findMany({
      where: { shiftId },
    });

    let finalScore = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let unattemptedCount = 0;
    const evaluationMetrics = {};

    const extractNumericValue = (str) => {
      if (!str) return "";
      const match = str.toString().match(/\(?[1-4]?\)?\s*(-?\d+(\.\d+)?)/);
      return match ? match[1] : str.toString().trim();
    };

    officialQuestions.forEach((q) => {
      const selectedOption = activeAnswers[q.id];
      const timeSpentOnQuestion = parseInt(activeTimers[q.id] || "0", 10) || 0;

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
          !q.optionA ||
          !q.optionB ||
          !q.optionC ||
          !q.optionD ||
          extractNumericValue(q.optionA) === extractNumericValue(q.optionB);

        const targetOptionText = q[`option${correctOptKey}`] || q.optionA || "";
        const targetNumeric = extractNumericValue(targetOptionText);

        let isCorrect = false;
        if (isNumerical) {
          isCorrect =
            userAns === targetNumeric ||
            parseFloat(userAns) === parseFloat(targetNumeric) ||
            userAns === correctOptKey;
        } else {
          isCorrect =
            userAns.toUpperCase() === correctOptKey.toUpperCase() ||
            userAns === targetNumeric;
        }

        if (isCorrect) {
          finalScore += q.positiveMarks;
          evaluationMetrics[q.id].isCorrect = true;
          correctCount++;
        } else {
          finalScore += q.negativeMarks;
          incorrectCount++;
        }
      } else {
        unattemptedCount++;
      }
    });

    const cleanAttempt = await prisma.testAttempt.create({
      data: {
        userId,
        shiftId,
        score: finalScore,
        answersSaved: evaluationMetrics,
      },
    });

    try {
      await redisClient.del(redisAnswersKey, redisTimersKey);
    } catch (cleanupErr) {
      console.warn("Redis cleanup warning:", cleanupErr.message);
    }

    try {
      const todayStr = new Date().toISOString().split("T")[0];
      const userProfile = await prisma.profile.findUnique({ where: { userId } });
      if (userProfile) {
        const existingHistory = Array.isArray(userProfile.streakHistory)
          ? userProfile.streakHistory
          : [];
        if (!existingHistory.includes(todayStr)) {
          existingHistory.push(todayStr);
          await prisma.profile.update({
            where: { userId },
            data: {
              lastActiveDate: new Date(),
              streakHistory: existingHistory,
            },
          });
        }
      }
    } catch (e) {
      console.warn("Streak update on test submission warning:", e);
    }

    return res.status(200).json({
      message: "Exam submitted successfully! Results locked.",
      attemptId: cleanAttempt.id,
      finalScore,
      correctCount,
      incorrectCount,
      unattemptedCount,
      totalQuestions: officialQuestions.length,
    });
  } catch (error) {
    console.error("Exam Submission Error:", error);
    return res
      .status(500)
      .json({ error: "Failed to cleanly process exam submission." });
  }
};
