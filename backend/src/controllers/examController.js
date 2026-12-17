const prisma = require("../lib/prisma");

// Get all exams along with their corresponding shifts
const getExams = async (req, res) => {
  try {
    const exams = await prisma.exam.findMany({
      orderBy: { name: "asc" },
      include: {
        shifts: {
          orderBy: { date: "desc" },
        },
      },
    });
    return res.status(200).json(exams);
  } catch (error) {
    console.error("Error fetching exams:", error);
    return res.status(500).json({ error: "Failed to retrieve exams." });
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

    if (!shift) {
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
  getShiftDetails,
  createExam,
};
