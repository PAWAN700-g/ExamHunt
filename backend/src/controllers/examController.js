const prisma = require("../lib/prisma");

// Get all exams along with their corresponding shifts and question counts
const getExams = async (req, res) => {
  try {
    const exams = await prisma.exam.findMany({
      orderBy: { name: "asc" },
      include: {
        shifts: {
          where: { status: "PUBLISHED" },
          orderBy: { date: "desc" },
          include: {
            _count: {
              select: { questions: true },
            },
          },
        },
      },
    });
    return res.status(200).json(exams);
  } catch (error) {
    console.error("Error fetching exams:", error);
    return res.status(500).json({ error: "Failed to retrieve exams." });
  }
};

// Get paper instructions & marking metadata for a specific shift (no questions/answers leaked)
const getShiftInstructions = async (req, res) => {
  const { shiftId } = req.params;

  if (!shiftId || typeof shiftId !== "string") {
    return res.status(400).json({ error: "Valid shiftId is required." });
  }

  try {
    const shift = await prisma.shift.findUnique({
      where: { id: shiftId },
      include: {
        exam: {
          select: { id: true, name: true },
        },
        questions: {
          select: {
            subject: true,
            positiveMarks: true,
            negativeMarks: true,
          },
        },
      },
    });

    if (!shift || (shift.status !== "PUBLISHED" && req.user?.role !== "ADMIN")) {
      return res.status(404).json({
        error: "Paper not available yet.",
        isAvailable: false,
      });
    }

    const totalQuestions = shift.questions.length;
    const questionMaxMarks = shift.questions.reduce(
      (sum, q) => sum + Number(q.positiveMarks ?? shift.positiveMarks ?? 4),
      0
    );
    const maxMarks = totalQuestions > 0 ? questionMaxMarks : Number(shift.maxMarks ?? 0);
    const positiveMarks =
      totalQuestions > 0
        ? Number(shift.questions[0].positiveMarks ?? shift.positiveMarks ?? 4)
        : Number(shift.positiveMarks ?? 4);
    const negativeMarks =
      totalQuestions > 0
        ? Number(shift.questions[0].negativeMarks ?? shift.negativeMarks ?? -1)
        : Number(shift.negativeMarks ?? -1);
    const subjects = Array.from(new Set(shift.questions.map((q) => q.subject)));

    const examNameLower = (shift.exam?.name || "").toLowerCase();
    const durationMinutes =
      shift.durationMinutes && shift.durationMinutes > 0
        ? shift.durationMinutes
        : examNameLower.includes("ssc")
        ? 60
        : 180;

    // Check if the authenticated student has an active IN_PROGRESS non-expired attempt
    let hasActiveAttempt = false;
    let remainingSeconds = durationMinutes * 60;
    if (req.user?.userId && totalQuestions > 0) {
      const activeAttempt = await prisma.testAttempt.findFirst({
        where: {
          userId: req.user.userId,
          shiftId: shift.id,
          status: "IN_PROGRESS",
        },
        orderBy: { startedAt: "desc" },
        select: { expiresAt: true },
      });
      if (activeAttempt) {
        const diff = Math.floor(
          (new Date(activeAttempt.expiresAt).getTime() - Date.now()) / 1000
        );
        if (diff > 0) {
          hasActiveAttempt = true;
          remainingSeconds = diff;
        }
      }
    }

    return res.status(200).json({
      shiftId: shift.id,
      examName: shift.exam?.name || "JEE Main",
      shiftName: shift.name,
      examDate: shift.date,
      durationMinutes,
      totalQuestions,
      maxMarks,
      positiveMarks,
      negativeMarks,
      subjects,
      isAvailable: totalQuestions > 0,
      hasActiveAttempt,
      remainingSeconds,
    });
  } catch (error) {
    console.error("Error fetching shift instructions:", error);
    return res.status(500).json({ error: "Failed to load paper instructions." });
  }
};

// Get a specific shift and its questions (Protected, omits correctOption to prevent cheating)
const getShiftDetails = async (req, res) => {
  const { shiftId } = req.params;

  if (!shiftId || typeof shiftId !== "string") {
    return res.status(400).json({ error: "Valid shiftId is required." });
  }

  try {
    const shift = await prisma.shift.findUnique({
      where: { id: shiftId },
      include: {
        exam: {
          select: { id: true, name: true },
        },
        questions: {
          select: {
            id: true,
            shiftId: true,
            subject: true,
            questionText: true,
            imageUrl: true,
            optionA: true,
            optionB: true,
            optionC: true,
            optionD: true,
            positiveMarks: true,
            negativeMarks: true,
          },
        },
      },
    });

    if (!shift || (shift.status !== "PUBLISHED" && req.user?.role !== "ADMIN")) {
      return res.status(404).json({ error: "Shift not found." });
    }

    return res.status(200).json(shift);
  } catch (error) {
    console.error("Error fetching shift details:", error);
    return res.status(500).json({ error: "Failed to retrieve shift details." });
  }
};

// Admin: Create an exam
const createExam = async (req, res) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    if (!name || name.length < 2 || name.length > 80) {
      return res.status(400).json({ error: "Exam name must be between 2 and 80 characters." });
    }

    const existing = await prisma.exam.findUnique({ where: { name } });
    if (existing) {
      return res.status(409).json({ error: "Exam with this name already exists." });
    }

    const exam = await prisma.exam.create({ data: { name } });
    return res.status(201).json({ message: "Exam created.", exam });
  } catch (error) {
    console.error("Create Exam Error:", error);
    return res.status(500).json({ error: "Failed to create exam." });
  }
};

module.exports = {
  getExams,
  getShiftInstructions,
  getShiftDetails,
  createExam,
};
