const prisma = require("../lib/prisma");
const redisClient = require("../config/redis");
const { slugify } = require("../config/examCatalogSeed");
const {
  ImportValidationError,
  validateSafeUrl,
  formatCsvRow,
  validateImportRowsPayload,
} = require("../lib/securityValidation");
const {
  parsePaginationParams,
  buildPaginationMeta,
} = require("../lib/pagination");
const {
  isEmailServiceConfigured,
  getEmailProviderName,
} = require("../lib/emailService");

const VALID_DIFFICULTIES = new Set(["Easy", "Medium", "Hard"]);
const VALID_TYPES = new Set(["MCQ", "NUMERICAL"]);
const VALID_STATUSES = new Set(["DRAFT", "PUBLISHED", "ARCHIVED"]);
const VALID_TEST_TYPES = new Set([
  "FULL_LENGTH",
  "SECTIONAL",
  "SUBJECT_WISE",
  "CHAPTER_WISE",
  "PREVIOUS_YEAR",
]);

async function logAdminAction(req, action, targetType, targetId = null, details = null) {
  try {
    await prisma.adminAuditLog.create({
      data: {
        adminId: req.user.userId,
        adminEmail: req.user.email || "admin",
        action,
        targetType,
        targetId,
        details: details || undefined,
      },
    });
  } catch (err) {
    console.warn("Audit log write warning:", err.message);
  }
}

// RFC-4180 compliant CSV parser supporting quoted commas and escaped quotes
function parseCsvText(csvText) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  const text = String(csvText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field.trim());
        field = "";
      } else if (ch === "\n") {
        row.push(field.trim());
        if (row.some((c) => c !== "")) {
          rows.push(row);
        }
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c !== "")) {
      rows.push(row);
    }
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] !== undefined ? cols[idx] : "";
    });
    return obj;
  });
}

function normalizeSubject(raw) {
  const s = String(raw || "").trim();
  if (s.toLowerCase() === "mathematics") return "Math";
  return s;
}

function validateQuestionPayload(raw, defaultMarks = { pos: 4, neg: -1 }) {
  const errors = [];
  const questionText = String(raw.questionText || "").trim();
  const subject = normalizeSubject(raw.subject);
  const topic = String(raw.topic || "General").trim() || "General";
  const difficultyRaw = String(raw.difficulty || "Medium").trim();
  const difficulty =
    VALID_DIFFICULTIES.has(difficultyRaw.charAt(0).toUpperCase() + difficultyRaw.slice(1).toLowerCase())
      ? difficultyRaw.charAt(0).toUpperCase() + difficultyRaw.slice(1).toLowerCase()
      : null;

  const typeRaw = String(raw.questionType || "MCQ").trim().toUpperCase();
  const questionType = VALID_TYPES.has(typeRaw) ? typeRaw : null;

  const optionA = String(raw.optionA || "").trim();
  const optionB = String(raw.optionB || "").trim();
  const optionC = String(raw.optionC || "").trim();
  const optionD = String(raw.optionD || "").trim();
  const correctRaw = String(raw.correctOption || "").trim();
  const explanation = raw.explanation ? String(raw.explanation).trim() : null;
  const imageCheck = validateSafeUrl(raw.imageUrl, {
    fieldName: "imageUrl",
    allowRelativePath: true,
    maxLength: 500,
  });
  if (imageCheck.error) {
    errors.push(imageCheck.error);
  }
  const imageUrl = imageCheck.value ?? null;

  const positiveMarks =
    raw.positiveMarks !== undefined && raw.positiveMarks !== ""
      ? Number(raw.positiveMarks)
      : Number(defaultMarks.pos ?? 4);
  const negativeMarks =
    raw.negativeMarks !== undefined && raw.negativeMarks !== ""
      ? Number(raw.negativeMarks)
      : Number(defaultMarks.neg ?? -1);

  if (questionText.length < 5 || questionText.length > 5000) {
    errors.push("questionText must be between 5 and 5000 characters.");
  }
  if (!subject || subject.length > 80) {
    errors.push("subject is required and must not exceed 80 characters.");
  }
  if (topic.length > 120) {
    errors.push("topic must not exceed 120 characters.");
  }
  if (optionA.length > 1000 || optionB.length > 1000 || optionC.length > 1000 || optionD.length > 1000) {
    errors.push("Each option must not exceed 1000 characters.");
  }
  if (explanation && explanation.length > 5000) {
    errors.push("explanation must not exceed 5000 characters.");
  }
  if (!difficulty) {
    errors.push("difficulty must be Easy, Medium, or Hard.");
  }
  if (!questionType) {
    errors.push("questionType must be MCQ or NUMERICAL.");
  }
  if (Number.isNaN(positiveMarks) || positiveMarks < 0) {
    errors.push("positiveMarks must be a non-negative number.");
  }
  if (Number.isNaN(negativeMarks) || negativeMarks > 0) {
    errors.push("negativeMarks must be 0 or negative.");
  }

  let correctOption = correctRaw;
  if (questionType === "MCQ") {
    if (!optionA || !optionB || !optionC || !optionD) {
      errors.push("MCQ questions require optionA, optionB, optionC, and optionD.");
    }
    const upperOpt = correctRaw.toUpperCase();
    if (!["A", "B", "C", "D"].includes(upperOpt)) {
      errors.push("MCQ correctOption must be A, B, C, or D.");
    } else {
      correctOption = upperOpt;
    }
  } else if (questionType === "NUMERICAL") {
    if (!correctRaw || Number.isNaN(Number(correctRaw))) {
      errors.push("NUMERICAL correctOption must be a valid number.");
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    data: {
      subject,
      topic,
      difficulty: difficulty || "Medium",
      questionType: questionType || "MCQ",
      questionText,
      imageUrl,
      optionA: optionA || "",
      optionB: optionB || "",
      optionC: optionC || "",
      optionD: optionD || "",
      correctOption,
      explanation,
      positiveMarks,
      negativeMarks,
    },
  };
}

// 1. Admin Dashboard Overview (real PostgreSQL aggregates)
exports.getOverview = async (req, res) => {
  try {
    const isSuperAdmin = req.user?.role === "SUPER_ADMIN";
    const [
      totalStudents,
      totalExams,
      publishedExams,
      draftExams,
      archivedExams,
      totalQuestions,
      totalAttempts,
      recentAttempts,
      recentAuditLogs,
    ] = await Promise.all([
      prisma.user.count({ where: { role: "STUDENT" } }),
      prisma.shift.count(),
      prisma.shift.count({ where: { status: "PUBLISHED" } }),
      prisma.shift.count({ where: { status: "DRAFT" } }),
      prisma.shift.count({ where: { status: "ARCHIVED" } }),
      prisma.question.count(),
      prisma.testAttempt.count({ where: { status: "SUBMITTED" } }),
      prisma.testAttempt.findMany({
        take: 10,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          status: true,
          score: true,
          startedAt: true,
          submittedAt: true,
          user: {
            select: {
              id: true,
              email: true,
              profiles: { select: { fullName: true } },
            },
          },
          shift: {
            select: {
              id: true,
              name: true,
              maxMarks: true,
              exam: { select: { name: true } },
            },
          },
        },
      }),
      isSuperAdmin
        ? prisma.adminAuditLog.findMany({
            take: 10,
            orderBy: { createdAt: "desc" },
          })
        : Promise.resolve([]),
    ]);

    return res.json({
      stats: {
        totalStudents,
        totalExams,
        publishedExams,
        draftExams,
        archivedExams,
        totalQuestions,
        totalAttempts,
      },
      recentActivity: recentAttempts.map((a) => ({
        id: a.id,
        studentName: a.user?.profiles?.fullName || "Student",
        studentEmail: a.user?.email || "",
        examName: a.shift?.exam?.name || "Exam",
        shiftName: a.shift?.name || "Shift",
        status: a.status,
        score: a.score,
        maxMarks: a.shift?.maxMarks ?? 0,
        startedAt: a.startedAt,
        submittedAt: a.submittedAt,
      })),
      recentAuditLogs,
    });
  } catch (error) {
    console.error("Admin Overview Error:", error);
    return res.status(500).json({ error: "Failed to load admin overview." });
  }
};

// 2. Examination (Shift) Management
exports.listExams = async (req, res) => {
  try {
    const paging = parsePaginationParams(req.query);
    if (paging.error) {
      return res.status(400).json({ error: paging.error });
    }

    const where = {};
    if (req.query.status && VALID_STATUSES.has(String(req.query.status).toUpperCase())) {
      where.status = String(req.query.status).toUpperCase();
    }
    if (req.query.examId && String(req.query.examId).trim()) {
      where.examId = String(req.query.examId).trim();
    }

    const [total, shifts] = await Promise.all([
      prisma.shift.count({ where }),
      prisma.shift.findMany({
        where,
        orderBy: [{ year: "desc" }, { date: "desc" }, { createdAt: "desc" }],
        skip: paging.skip,
        take: paging.take,
        select: {
          id: true,
          examId: true,
          name: true,
          date: true,
          year: true,
          session: true,
          testType: true,
          subjectId: true,
          chapterId: true,
          durationMinutes: true,
          maxMarks: true,
          positiveMarks: true,
          negativeMarks: true,
          status: true,
          source: true,
          createdAt: true,
          updatedAt: true,
          exam: {
            select: {
              id: true,
              name: true,
              displayName: true,
              slug: true,
              category: { select: { id: true, name: true, slug: true } },
            },
          },
          examSubject: { select: { id: true, name: true } },
          examChapter: { select: { id: true, name: true } },
          _count: {
            select: { questions: true, attempts: true },
          },
        },
      }),
    ]);

    return res.json({
      exams: shifts.map((s) => ({
        id: s.id,
        examId: s.examId,
        category: s.exam?.displayName || s.exam?.name || "JEE Main",
        examSlug: s.exam?.slug || null,
        categoryName: s.exam?.category?.name || null,
        name: s.name,
        date: s.date,
        year: s.year,
        session: s.session,
        testType: s.testType,
        subjectId: s.subjectId || null,
        subjectName: s.examSubject?.name || null,
        chapterId: s.chapterId || null,
        chapterName: s.examChapter?.name || null,
        durationMinutes: s.durationMinutes,
        maxMarks: s.maxMarks,
        positiveMarks: s.positiveMarks,
        negativeMarks: s.negativeMarks,
        status: s.status,
        source: s.source || "",
        questionCount: s._count?.questions || 0,
        attemptCount: s._count?.attempts || 0,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
      })),
      pagination: buildPaginationMeta({
        page: paging.page,
        limit: paging.limit,
        total,
      }),
    });
  } catch (error) {
    console.error("Admin List Exams Error:", error);
    return res.status(500).json({ error: "Failed to list examinations." });
  }
};

async function resolveSubjectAndChapter(examId, rawSubjectId, rawChapterId) {
  let subjectId = rawSubjectId ? String(rawSubjectId).trim() : null;
  let chapterId = rawChapterId ? String(rawChapterId).trim() : null;

  if (chapterId) {
    const ch = await prisma.examChapter.findUnique({ where: { id: chapterId } });
    if (!ch || ch.examId !== examId) {
      return { error: "Selected chapter does not belong to the chosen examination." };
    }
    if (!subjectId) subjectId = ch.subjectId;
    if (subjectId !== ch.subjectId) {
      return { error: "Selected chapter does not belong to the selected subject." };
    }
  }

  if (subjectId) {
    const sub = await prisma.examSubject.findUnique({ where: { id: subjectId } });
    if (!sub || sub.examId !== examId) {
      return { error: "Selected subject does not belong to the chosen examination." };
    }
  }

  return { subjectId, chapterId };
}

exports.createExam = async (req, res) => {
  try {
    const examIdInput = req.body.examId ? String(req.body.examId).trim() : "";
    const category = String(req.body.category || "").trim();
    const name = String(req.body.name || "").trim();
    const session = String(req.body.session || "January Attempt").trim();
    const year = parseInt(req.body.year, 10);
    const dateInput = req.body.date ? new Date(req.body.date) : null;
    const durationMinutes = parseInt(req.body.durationMinutes ?? 180, 10);
    const maxMarks = Number(req.body.maxMarks ?? 300);
    const positiveMarks = Number(req.body.positiveMarks ?? 4);
    const negativeMarks = Number(req.body.negativeMarks ?? -1);
    const source = req.body.source ? String(req.body.source).trim() : null;
    const requestedStatus = String(req.body.status || "DRAFT").toUpperCase();
    const rawTestType = String(req.body.testType || "FULL_LENGTH").trim().toUpperCase();

    if (!examIdInput && (!category || category.length < 2)) {
      return res.status(400).json({ error: "Target examination (examId or category) is required." });
    }
    if (!name || name.length < 2) {
      return res.status(400).json({ error: "Shift / paper name is required." });
    }
    if (Number.isNaN(year) || year < 2000 || year > 2100) {
      return res.status(400).json({ error: "Valid exam year (2000-2100) is required." });
    }
    if (!dateInput || Number.isNaN(dateInput.getTime())) {
      return res.status(400).json({ error: "Valid exam date is required." });
    }
    if (Number.isNaN(durationMinutes) || durationMinutes < 5 || durationMinutes > 360) {
      return res.status(400).json({ error: "Duration must be between 5 and 360 minutes." });
    }
    if (Number.isNaN(maxMarks) || maxMarks < 0) {
      return res.status(400).json({ error: "Maximum marks must be non-negative." });
    }
    if (Number.isNaN(positiveMarks) || positiveMarks < 0 || Number.isNaN(negativeMarks) || negativeMarks > 0) {
      return res.status(400).json({ error: "Invalid marking scheme values." });
    }
    if (!VALID_TEST_TYPES.has(rawTestType)) {
      return res.status(400).json({
        error: "testType must be FULL_LENGTH, SECTIONAL, SUBJECT_WISE, CHAPTER_WISE, or PREVIOUS_YEAR.",
      });
    }
    if (requestedStatus === "PUBLISHED") {
      return res.status(400).json({
        error: "New examinations must start as DRAFT until questions are added.",
      });
    }

    let exam = null;
    if (examIdInput) {
      exam = await prisma.exam.findUnique({ where: { id: examIdInput } });
      if (!exam) {
        return res.status(404).json({ error: "Selected target examination was not found." });
      }
    } else {
      exam = await prisma.exam.findFirst({
        where: {
          OR: [
            { name: { equals: category, mode: "insensitive" } },
            { displayName: { equals: category, mode: "insensitive" } },
          ],
        },
      });
      if (!exam) {
        exam = await prisma.exam.create({
          data: {
            name: category,
            displayName: category,
            slug: slugify(category),
          },
        });
      }
    }

    const subChap = await resolveSubjectAndChapter(exam.id, req.body.subjectId, req.body.chapterId);
    if (subChap.error) {
      return res.status(400).json({ error: subChap.error });
    }

    const duplicateShift = await prisma.shift.findFirst({
      where: { examId: exam.id, name },
    });
    if (duplicateShift) {
      return res.status(409).json({
        error: `A paper named "${name}" already exists under ${exam.displayName || exam.name}.`,
      });
    }

    const shift = await prisma.shift.create({
      data: {
        examId: exam.id,
        name,
        date: dateInput,
        year,
        session,
        testType: rawTestType,
        subjectId: subChap.subjectId,
        chapterId: subChap.chapterId,
        durationMinutes,
        maxMarks,
        positiveMarks,
        negativeMarks,
        status: "DRAFT",
        source,
      },
      include: {
        exam: { include: { category: { select: { name: true } } } },
        examSubject: { select: { id: true, name: true } },
        examChapter: { select: { id: true, name: true } },
      },
    });

    await logAdminAction(req, "CREATE_EXAM", "Shift", shift.id, {
      category: shift.exam.displayName || shift.exam.name,
      name,
      year,
      session,
      testType: rawTestType,
      status: shift.status,
    });

    return res.status(201).json({
      message: "Examination paper created as Draft.",
      exam: {
        id: shift.id,
        examId: shift.examId,
        category: shift.exam.displayName || shift.exam.name,
        examSlug: shift.exam.slug || null,
        categoryName: shift.exam.category?.name || null,
        name: shift.name,
        year: shift.year,
        session: shift.session,
        testType: shift.testType,
        subjectId: shift.subjectId || null,
        subjectName: shift.examSubject?.name || null,
        chapterId: shift.chapterId || null,
        chapterName: shift.examChapter?.name || null,
        date: shift.date,
        durationMinutes: shift.durationMinutes,
        maxMarks: shift.maxMarks,
        positiveMarks: shift.positiveMarks,
        negativeMarks: shift.negativeMarks,
        status: shift.status,
        source: shift.source || "",
        questionCount: 0,
      },
    });
  } catch (error) {
    console.error("Admin Create Exam Error:", error);
    return res.status(500).json({ error: "Failed to create examination." });
  }
};

exports.updateExam = async (req, res) => {
  try {
    const { shiftId } = req.params;
    const existing = await prisma.shift.findUnique({
      where: { id: shiftId },
      include: {
        exam: true,
        _count: { select: { questions: true } },
      },
    });

    if (!existing) {
      return res.status(404).json({ error: "Examination not found." });
    }

    const updateData = {};
    let actionName = "UPDATE_EXAM";

    let targetExamId = existing.examId;
    if (req.body.examId) {
      const targetExam = await prisma.exam.findUnique({ where: { id: String(req.body.examId).trim() } });
      if (!targetExam) {
        return res.status(404).json({ error: "Target examination not found." });
      }
      targetExamId = targetExam.id;
      updateData.examId = targetExam.id;
    } else if (req.body.category !== undefined) {
      const cat = String(req.body.category).trim();
      if (cat.length < 2) {
        return res.status(400).json({ error: "Invalid examination category." });
      }
      let exam = await prisma.exam.findFirst({
        where: {
          OR: [
            { name: { equals: cat, mode: "insensitive" } },
            { displayName: { equals: cat, mode: "insensitive" } },
          ],
        },
      });
      if (!exam) {
        exam = await prisma.exam.create({
          data: { name: cat, displayName: cat, slug: slugify(cat) },
        });
      }
      targetExamId = exam.id;
      updateData.examId = exam.id;
    }

    if (req.body.testType !== undefined) {
      const tt = String(req.body.testType).trim().toUpperCase();
      if (!VALID_TEST_TYPES.has(tt)) {
        return res.status(400).json({ error: "Invalid testType value." });
      }
      updateData.testType = tt;
    }

    if (req.body.subjectId !== undefined || req.body.chapterId !== undefined) {
      const subChap = await resolveSubjectAndChapter(
        targetExamId,
        req.body.subjectId,
        req.body.chapterId
      );
      if (subChap.error) {
        return res.status(400).json({ error: subChap.error });
      }
      updateData.subjectId = subChap.subjectId;
      updateData.chapterId = subChap.chapterId;
    }

    if (req.body.name !== undefined) {
      const nm = String(req.body.name).trim();
      if (nm.length < 2) {
        return res.status(400).json({ error: "Shift name cannot be empty." });
      }
      updateData.name = nm;
    }

    if (req.body.date !== undefined) {
      const d = new Date(req.body.date);
      if (Number.isNaN(d.getTime())) {
        return res.status(400).json({ error: "Invalid exam date." });
      }
      updateData.date = d;
    }

    if (req.body.year !== undefined) {
      const y = parseInt(req.body.year, 10);
      if (Number.isNaN(y) || y < 2000 || y > 2100) {
        return res.status(400).json({ error: "Invalid year." });
      }
      updateData.year = y;
    }

    if (req.body.session !== undefined) {
      updateData.session = String(req.body.session).trim();
    }

    if (req.body.durationMinutes !== undefined) {
      const dur = parseInt(req.body.durationMinutes, 10);
      if (Number.isNaN(dur) || dur < 5 || dur > 360) {
        return res.status(400).json({ error: "Duration must be 5 to 360 minutes." });
      }
      updateData.durationMinutes = dur;
    }

    if (req.body.maxMarks !== undefined) {
      const mm = Number(req.body.maxMarks);
      if (Number.isNaN(mm) || mm < 0) {
        return res.status(400).json({ error: "maxMarks must be non-negative." });
      }
      updateData.maxMarks = mm;
    }

    if (req.body.positiveMarks !== undefined) {
      const pm = Number(req.body.positiveMarks);
      if (Number.isNaN(pm) || pm < 0) {
        return res.status(400).json({ error: "positiveMarks must be non-negative." });
      }
      updateData.positiveMarks = pm;
    }

    if (req.body.negativeMarks !== undefined) {
      const nm = Number(req.body.negativeMarks);
      if (Number.isNaN(nm) || nm > 0) {
        return res.status(400).json({ error: "negativeMarks must be 0 or negative." });
      }
      updateData.negativeMarks = nm;
    }

    if (req.body.source !== undefined) {
      updateData.source = req.body.source ? String(req.body.source).trim() : null;
    }

    if (req.body.status !== undefined) {
      const nextStatus = String(req.body.status).toUpperCase();
      if (!VALID_STATUSES.has(nextStatus)) {
        return res.status(400).json({ error: "Status must be DRAFT, PUBLISHED, or ARCHIVED." });
      }
      if (nextStatus === "PUBLISHED" && existing._count.questions === 0) {
        return res.status(400).json({
          error: "Cannot publish an examination with 0 questions. Add questions first.",
        });
      }
      updateData.status = nextStatus;
      if (nextStatus === "PUBLISHED") actionName = "PUBLISH_EXAM";
      else if (nextStatus === "DRAFT") actionName = "UNPUBLISH_EXAM";
      else if (nextStatus === "ARCHIVED") actionName = "ARCHIVE_EXAM";
    }

    const updated = await prisma.shift.update({
      where: { id: shiftId },
      data: updateData,
      include: {
        exam: { include: { category: { select: { name: true } } } },
        examSubject: { select: { id: true, name: true } },
        examChapter: { select: { id: true, name: true } },
        _count: { select: { questions: true, attempts: true } },
      },
    });

    await logAdminAction(req, actionName, "Shift", shiftId, {
      name: updated.name,
      status: updated.status,
    });

    return res.json({
      message: "Examination updated successfully.",
      exam: {
        id: updated.id,
        examId: updated.examId,
        category: updated.exam.displayName || updated.exam.name,
        examSlug: updated.exam.slug || null,
        categoryName: updated.exam.category?.name || null,
        name: updated.name,
        date: updated.date,
        year: updated.year,
        session: updated.session,
        testType: updated.testType,
        subjectId: updated.subjectId || null,
        subjectName: updated.examSubject?.name || null,
        chapterId: updated.chapterId || null,
        chapterName: updated.examChapter?.name || null,
        durationMinutes: updated.durationMinutes,
        maxMarks: updated.maxMarks,
        positiveMarks: updated.positiveMarks,
        negativeMarks: updated.negativeMarks,
        status: updated.status,
        source: updated.source || "",
        questionCount: updated._count.questions,
        attemptCount: updated._count.attempts,
      },
    });
  } catch (error) {
    console.error("Admin Update Exam Error:", error);
    return res.status(500).json({ error: "Failed to update examination." });
  }
};

// 3. Question Bank CRUD
exports.listQuestions = async (req, res) => {
  try {
    const paging = parsePaginationParams(req.query);
    if (paging.error) {
      return res.status(400).json({ error: paging.error });
    }

    const { search, subject, topic, year, difficulty, shiftId } = req.query;

    const where = {};
    if (shiftId) where.shiftId = String(shiftId);
    if (subject) where.subject = normalizeSubject(subject);
    if (topic) where.topic = String(topic);
    if (difficulty) where.difficulty = String(difficulty);
    if (year) {
      const y = parseInt(String(year), 10);
      if (!Number.isNaN(y)) {
        where.shift = { year: y };
      }
    }
    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { questionText: { contains: q, mode: "insensitive" } },
        { topic: { contains: q, mode: "insensitive" } },
        { subject: { contains: q, mode: "insensitive" } },
      ];
    }

    const [total, questions] = await Promise.all([
      prisma.question.count({ where }),
      prisma.question.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: paging.skip,
        take: paging.take,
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
          positiveMarks: true,
          negativeMarks: true,
          createdAt: true,
          updatedAt: true,
          shift: {
            select: {
              id: true,
              name: true,
              year: true,
              status: true,
              exam: { select: { name: true } },
            },
          },
        },
      }),
    ]);

    return res.json({
      questions,
      pagination: buildPaginationMeta({
        page: paging.page,
        limit: paging.limit,
        total,
      }),
    });
  } catch (error) {
    console.error("Admin List Questions Error:", error);
    return res.status(500).json({ error: "Failed to list questions." });
  }
};

exports.createQuestion = async (req, res) => {
  try {
    const { shiftId } = req.body;
    if (!shiftId) {
      return res.status(400).json({ error: "shiftId (target examination) is required." });
    }

    const shift = await prisma.shift.findUnique({ where: { id: shiftId } });
    if (!shift) {
      return res.status(404).json({ error: "Target examination shift not found." });
    }

    const check = validateQuestionPayload(req.body, {
      pos: shift.positiveMarks,
      neg: shift.negativeMarks,
    });
    if (!check.valid) {
      return res.status(400).json({ error: check.errors.join(" ") });
    }

    const question = await prisma.question.create({
      data: {
        shiftId,
        ...check.data,
      },
      include: {
        shift: {
          select: { id: true, name: true, year: true, exam: { select: { name: true } } },
        },
      },
    });

    await logAdminAction(req, "CREATE_QUESTION", "Question", question.id, {
      shiftId,
      subject: question.subject,
      topic: question.topic,
    });

    return res.status(201).json({ message: "Question added successfully.", question });
  } catch (error) {
    console.error("Admin Create Question Error:", error);
    return res.status(500).json({ error: "Failed to create question." });
  }
};

exports.updateQuestion = async (req, res) => {
  try {
    const { questionId } = req.params;
    const existing = await prisma.question.findUnique({ where: { id: questionId } });
    if (!existing) {
      return res.status(404).json({ error: "Question not found." });
    }

    const merged = {
      questionText: req.body.questionText ?? existing.questionText,
      subject: req.body.subject ?? existing.subject,
      topic: req.body.topic ?? existing.topic,
      difficulty: req.body.difficulty ?? existing.difficulty,
      questionType: req.body.questionType ?? existing.questionType,
      optionA: req.body.optionA ?? existing.optionA,
      optionB: req.body.optionB ?? existing.optionB,
      optionC: req.body.optionC ?? existing.optionC,
      optionD: req.body.optionD ?? existing.optionD,
      correctOption: req.body.correctOption ?? existing.correctOption,
      explanation: req.body.explanation !== undefined ? req.body.explanation : existing.explanation,
      imageUrl: req.body.imageUrl !== undefined ? req.body.imageUrl : existing.imageUrl,
      positiveMarks: req.body.positiveMarks ?? existing.positiveMarks,
      negativeMarks: req.body.negativeMarks ?? existing.negativeMarks,
    };

    const check = validateQuestionPayload(merged);
    if (!check.valid) {
      return res.status(400).json({ error: check.errors.join(" ") });
    }

    const updated = await prisma.question.update({
      where: { id: questionId },
      data: check.data,
      include: {
        shift: {
          select: { id: true, name: true, year: true, exam: { select: { name: true } } },
        },
      },
    });

    await logAdminAction(req, "UPDATE_QUESTION", "Question", questionId, {
      subject: updated.subject,
      topic: updated.topic,
    });

    return res.json({ message: "Question updated.", question: updated });
  } catch (error) {
    console.error("Admin Update Question Error:", error);
    return res.status(500).json({ error: "Failed to update question." });
  }
};

exports.deleteQuestion = async (req, res) => {
  try {
    const { questionId } = req.params;
    const existing = await prisma.question.findUnique({
      where: { id: questionId },
      select: { id: true, shiftId: true, subject: true },
    });
    if (!existing) {
      return res.status(404).json({ error: "Question not found." });
    }

    await prisma.question.delete({ where: { id: questionId } });
    await logAdminAction(req, "DELETE_QUESTION", "Question", questionId, {
      shiftId: existing.shiftId,
      subject: existing.subject,
    });

    return res.json({ message: "Question deleted successfully." });
  } catch (error) {
    console.error("Admin Delete Question Error:", error);
    return res.status(500).json({ error: "Failed to delete question." });
  }
};

// 4. Bulk Question Import (CSV / Excel rows)
exports.downloadImportTemplate = (req, res) => {
  const headers = formatCsvRow([
    "questionText",
    "subject",
    "topic",
    "difficulty",
    "questionType",
    "optionA",
    "optionB",
    "optionC",
    "optionD",
    "correctOption",
    "explanation",
    "positiveMarks",
    "negativeMarks",
    "imageUrl",
  ]);

  const sampleRow = formatCsvRow([
    "Sample practice question: What is the SI unit of force?",
    "Physics",
    "Laws of Motion",
    "Easy",
    "MCQ",
    "Joule",
    "Newton",
    "Watt",
    "Pascal",
    "B",
    "Force equals mass times acceleration (kg*m/s^2), called Newton.",
    "4",
    "-1",
    "",
  ]);

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    'attachment; filename="examhunt_question_template.csv"'
  );
  return res.send(`${headers}\n${sampleRow}\n`);
};

async function evaluateImportRows(shiftId, rawRows) {
  const shift = await prisma.shift.findUnique({
    where: { id: shiftId },
    include: {
      questions: { select: { questionText: true } },
    },
  });

  if (!shift) {
    return { error: "Target examination shift not found.", status: 404 };
  }

  const existingSet = new Set(
    shift.questions.map((q) => q.questionText.trim().toLowerCase())
  );
  const batchSet = new Set();

  const previewRows = rawRows.map((raw, idx) => {
    const rowNumber = idx + 2; // 1-indexed header + row offset
    const check = validateQuestionPayload(raw, {
      pos: shift.positiveMarks,
      neg: shift.negativeMarks,
    });

    const normText = check.data.questionText.toLowerCase();
    let isDuplicate = false;
    const errors = [...check.errors];

    if (normText && (existingSet.has(normText) || batchSet.has(normText))) {
      isDuplicate = true;
      errors.push("Duplicate question already exists in this shift or upload batch.");
    } else if (normText) {
      batchSet.add(normText);
    }

    return {
      rowNumber,
      valid: errors.length === 0,
      isDuplicate,
      errors,
      data: check.data,
    };
  });

  const validCount = previewRows.filter((r) => r.valid).length;
  const duplicateCount = previewRows.filter((r) => r.isDuplicate).length;
  const invalidCount = previewRows.length - validCount;

  return {
    status: 200,
    shift,
    totalRows: previewRows.length,
    validCount,
    invalidCount,
    duplicateCount,
    previewRows,
  };
}

exports.previewQuestionImport = async (req, res) => {
  try {
    const { shiftId, csvText, rows, fileName } = req.body;
    if (!shiftId || typeof shiftId !== "string") {
      return res.status(400).json({ error: "shiftId is required." });
    }

    const parsedRows = validateImportRowsPayload({ csvText, rows, fileName });

    if (parsedRows.length === 0) {
      return res.status(400).json({
        error: "No question rows found in the uploaded CSV/Excel file.",
      });
    }

    const result = await evaluateImportRows(shiftId, parsedRows);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }

    return res.json({
      totalRows: result.totalRows,
      validCount: result.validCount,
      invalidCount: result.invalidCount,
      duplicateCount: result.duplicateCount,
      previewRows: result.previewRows,
    });
  } catch (error) {
    if (error instanceof ImportValidationError) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error("Preview Import Error:", error?.message || "Import parse failure");
    return res.status(500).json({ error: "Failed to parse and validate import file." });
  }
};

exports.confirmQuestionImport = async (req, res) => {
  try {
    const { shiftId, csvText, rows, fileName } = req.body;
    if (!shiftId || typeof shiftId !== "string") {
      return res.status(400).json({ error: "shiftId is required." });
    }

    const parsedRows = validateImportRowsPayload({ csvText, rows, fileName });

    if (parsedRows.length === 0) {
      return res.status(400).json({ error: "No question rows provided." });
    }

    const evaluation = await evaluateImportRows(shiftId, parsedRows);
    if (evaluation.error) {
      return res.status(evaluation.status).json({ error: evaluation.error });
    }

    const validRows = evaluation.previewRows.filter((r) => r.valid);
    const failedRows = evaluation.previewRows
      .filter((r) => !r.valid)
      .map((r) => ({
        rowNumber: r.rowNumber,
        isDuplicate: r.isDuplicate,
        errors: r.errors,
        questionText: r.data.questionText.slice(0, 80),
      }));

    if (validRows.length > 0) {
      await prisma.$transaction(async (tx) => {
        await tx.question.createMany({
          data: validRows.map((r) => ({
            shiftId,
            ...r.data,
          })),
        });
      });
    }

    await logAdminAction(req, "BULK_IMPORT_QUESTIONS", "Shift", shiftId, {
      importedCount: validRows.length,
      failedCount: failedRows.length,
      duplicateCount: evaluation.duplicateCount,
    });

    return res.status(validRows.length > 0 ? 201 : 400).json({
      message:
        validRows.length > 0
          ? `Imported ${validRows.length} question(s); ${failedRows.length} row(s) rejected.`
          : "No valid questions were imported.",
      importedCount: validRows.length,
      failedCount: failedRows.length,
      duplicateCount: evaluation.duplicateCount,
      errors: failedRows,
    });
  } catch (error) {
    if (error instanceof ImportValidationError) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error("Confirm Import Error:", error?.message || "Import confirm failure");
    return res.status(500).json({ error: "Failed to import questions." });
  }
};

// 5. Student & Result Management (sanitized - zero passwords or tokens)
exports.listStudents = async (req, res) => {
  try {
    const paging = parsePaginationParams(req.query);
    if (paging.error) {
      return res.status(400).json({ error: paging.error });
    }

    const search = req.query.search ? String(req.query.search).trim() : "";

    const where = { role: "STUDENT" };
    if (search) {
      where.OR = [
        { email: { contains: search, mode: "insensitive" } },
        { profiles: { fullName: { contains: search, mode: "insensitive" } } },
      ];
    }

    const [total, students] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: paging.skip,
        take: paging.take,
        select: {
          id: true,
          email: true,
          role: true,
          isActive: true,
          createdAt: true,
          profiles: {
            select: {
              fullName: true,
              targetExam: true,
              school: true,
              currentStreak: true,
              longestStreak: true,
            },
          },
          _count: {
            select: { testAttempts: { where: { status: "SUBMITTED" } } },
          },
        },
      }),
    ]);

    return res.json({
      students: students.map((u) => ({
        id: u.id,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        createdAt: u.createdAt,
        fullName: u.profiles?.fullName || "Student",
        targetExam: u.profiles?.targetExam || "JEE Mains",
        school: u.profiles?.school || "",
        currentStreak: u.profiles?.currentStreak ?? 1,
        longestStreak: u.profiles?.longestStreak ?? 1,
        submittedAttemptsCount: u._count?.testAttempts || 0,
      })),
      pagination: buildPaginationMeta({
        page: paging.page,
        limit: paging.limit,
        total,
      }),
    });
  } catch (error) {
    console.error("Admin List Students Error:", error);
    return res.status(500).json({ error: "Failed to load students." });
  }
};

exports.listResults = async (req, res) => {
  try {
    const paging = parsePaginationParams(req.query);
    if (paging.error) {
      return res.status(400).json({ error: paging.error });
    }

    const { shiftId, examName, dateFrom, dateTo, search } = req.query;

    const where = { status: "SUBMITTED" };
    if (shiftId) where.shiftId = String(shiftId);
    if (examName) {
      where.shift = { exam: { name: String(examName) } };
    }
    if (dateFrom || dateTo) {
      where.submittedAt = {};
      if (dateFrom) {
        const parsedFrom = new Date(String(dateFrom));
        if (Number.isNaN(parsedFrom.getTime())) {
          return res.status(400).json({ error: "Invalid dateFrom format." });
        }
        where.submittedAt.gte = parsedFrom;
      }
      if (dateTo) {
        const end = new Date(String(dateTo));
        if (Number.isNaN(end.getTime())) {
          return res.status(400).json({ error: "Invalid dateTo format." });
        }
        end.setHours(23, 59, 59, 999);
        where.submittedAt.lte = end;
      }
    }
    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.user = {
        OR: [
          { email: { contains: q, mode: "insensitive" } },
          { profiles: { fullName: { contains: q, mode: "insensitive" } } },
        ],
      };
    }

    const [total, attempts] = await Promise.all([
      prisma.testAttempt.count({ where }),
      prisma.testAttempt.findMany({
        where,
        orderBy: { submittedAt: "desc" },
        skip: paging.skip,
        take: paging.take,
        select: {
          id: true,
          score: true,
          submittedAt: true,
          answersSaved: true,
          user: {
            select: {
              id: true,
              email: true,
              profiles: { select: { fullName: true } },
            },
          },
          shift: {
            select: {
              id: true,
              name: true,
              year: true,
              maxMarks: true,
              exam: { select: { name: true } },
            },
          },
        },
      }),
    ]);

    return res.json({
      results: attempts.map((a) => {
        const summary = a.answersSaved?.summary || {};
        return {
          attemptId: a.id,
          studentName: a.user?.profiles?.fullName || "Student",
          studentEmail: a.user?.email || "",
          examName: a.shift?.exam?.name || "Exam",
          shiftId: a.shift?.id,
          shiftName: a.shift?.name || "",
          year: a.shift?.year,
          score: a.score,
          maxMarks: summary.maxMarks ?? a.shift?.maxMarks ?? 0,
          correctCount: summary.correctCount ?? null,
          incorrectCount: summary.incorrectCount ?? null,
          unattemptedCount: summary.unattemptedCount ?? null,
          accuracyPercentage: summary.accuracyPercentage ?? null,
          timeTakenSeconds: summary.timeTakenSeconds ?? null,
          submittedAt: a.submittedAt,
        };
      }),
      pagination: buildPaginationMeta({
        page: paging.page,
        limit: paging.limit,
        total,
      }),
    });
  } catch (error) {
    console.error("Admin List Results Error:", error);
    return res.status(500).json({ error: "Failed to load examination results." });
  }
};

// 6. Audit Logs & System Settings (SUPER_ADMIN only)
exports.getAuditLogs = async (req, res) => {
  try {
    if (req.user?.role !== "SUPER_ADMIN") {
      return res
        .status(403)
        .json({ error: "Forbidden. Super Administrator privileges are required." });
    }
    const paging = parsePaginationParams(req.query);
    if (paging.error) {
      return res.status(400).json({ error: paging.error });
    }

    const [total, logs] = await Promise.all([
      prisma.adminAuditLog.count(),
      prisma.adminAuditLog.findMany({
        orderBy: { createdAt: "desc" },
        skip: paging.skip,
        take: paging.take,
        select: {
          id: true,
          adminId: true,
          adminEmail: true,
          action: true,
          targetType: true,
          targetId: true,
          details: true,
          createdAt: true,
        },
      }),
    ]);
    return res.json({
      logs,
      pagination: buildPaginationMeta({
        page: paging.page,
        limit: paging.limit,
        total,
      }),
    });
  } catch (error) {
    console.error("Admin Audit Logs Error:", error);
    return res.status(500).json({ error: "Failed to load audit logs." });
  }
};

exports.getSettings = async (req, res) => {
  try {
    if (req.user?.role !== "SUPER_ADMIN") {
      return res
        .status(403)
        .json({ error: "Forbidden. Super Administrator privileges are required." });
    }
    const rawRedisStatus =
      typeof redisClient.getRedisStatus === "function"
        ? redisClient.getRedisStatus()
        : "in-memory-fallback";
    const redisStatus =
      rawRedisStatus === "redis-connected"
        ? "Connected (Redis)"
        : rawRedisStatus === "redis-unavailable"
        ? "Unavailable (Fail-Closed)"
        : "In-Memory Fallback (Dev Only)";

    return res.json({
      settings: {
        platformName: "ExamHunt",
        environment: process.env.NODE_ENV || "development",
        databaseProvider: "PostgreSQL (Prisma ORM)",
        cacheMode: redisStatus,
        emailServiceConfigured: isEmailServiceConfigured(),
        emailProvider: getEmailProviderName(),
        defaultDurationMinutes: 180,
        defaultPositiveMarks: 4,
        defaultNegativeMarks: -1,
      },
    });
  } catch (error) {
    console.error("Admin Settings Error:", error);
    return res.status(500).json({ error: "Failed to load settings." });
  }
};

// 7. Multi-Exam Categories, Exam Catalogue, Subjects & Chapters Management
exports.listCategories = async (req, res) => {
  try {
    const categories = await prisma.examCategory.findMany({
      orderBy: [{ orderIndex: "asc" }, { name: "asc" }],
      include: {
        _count: { select: { exams: true } },
      },
    });
    return res.json({
      categories: categories.map((c) => ({
        ...c,
        examCount: c._count?.exams || 0,
      })),
    });
  } catch (error) {
    console.error("Admin List Categories Error:", error);
    return res.status(500).json({ error: "Failed to load exam categories." });
  }
};

exports.createCategory = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const description = req.body.description ? String(req.body.description).trim() : null;
    const orderIndex = parseInt(req.body.orderIndex ?? 0, 10) || 0;
    const slug = req.body.slug ? slugify(req.body.slug) : slugify(name);

    if (name.length < 2 || !slug) {
      return res.status(400).json({ error: "Category name must be at least 2 characters." });
    }

    const existing = await prisma.examCategory.findFirst({
      where: {
        OR: [{ name: { equals: name, mode: "insensitive" } }, { slug }],
      },
    });
    if (existing) {
      return res.status(409).json({ error: `Category "${name}" already exists.` });
    }

    const category = await prisma.examCategory.create({
      data: { name, slug, description, orderIndex, isActive: true },
    });

    await logAdminAction(req, "CREATE_CATEGORY", "ExamCategory", category.id, {
      name: category.name,
      slug: category.slug,
    });

    return res.status(201).json({ message: "Exam category created.", category });
  } catch (error) {
    console.error("Admin Create Category Error:", error);
    return res.status(500).json({ error: "Failed to create category." });
  }
};

exports.updateCategory = async (req, res) => {
  try {
    const { categoryId } = req.params;
    const existing = await prisma.examCategory.findUnique({ where: { id: categoryId } });
    if (!existing) {
      return res.status(404).json({ error: "Category not found." });
    }

    const data = {};
    if (req.body.name !== undefined) {
      const name = String(req.body.name).trim();
      if (name.length < 2) {
        return res.status(400).json({ error: "Category name must be at least 2 characters." });
      }
      data.name = name;
    }
    if (req.body.description !== undefined) {
      data.description = req.body.description ? String(req.body.description).trim() : null;
    }
    if (req.body.orderIndex !== undefined) {
      data.orderIndex = parseInt(req.body.orderIndex, 10) || 0;
    }
    if (req.body.isActive !== undefined) {
      data.isActive = Boolean(req.body.isActive);
    }

    const category = await prisma.examCategory.update({
      where: { id: categoryId },
      data,
    });

    await logAdminAction(req, "UPDATE_CATEGORY", "ExamCategory", category.id, {
      name: category.name,
      isActive: category.isActive,
    });

    return res.json({ message: "Category updated.", category });
  } catch (error) {
    console.error("Admin Update Category Error:", error);
    return res.status(500).json({ error: "Failed to update category." });
  }
};

exports.listCatalogExams = async (req, res) => {
  try {
    const exams = await prisma.exam.findMany({
      orderBy: [{ category: { orderIndex: "asc" } }, { orderIndex: "asc" }, { name: "asc" }],
      include: {
        category: { select: { id: true, name: true, slug: true, isActive: true } },
        subjects: {
          orderBy: [{ orderIndex: "asc" }, { name: "asc" }],
          include: {
            chapters: {
              orderBy: [{ orderIndex: "asc" }, { name: "asc" }],
            },
          },
        },
        _count: { select: { shifts: true } },
      },
    });

    return res.json({
      catalogExams: exams.map((e) => ({
        id: e.id,
        name: e.name,
        displayName: e.displayName || e.name,
        slug: e.slug || slugify(e.name),
        categoryId: e.categoryId,
        categoryName: e.category?.name || "Uncategorized",
        description: e.description || "",
        isActive: e.isActive,
        defaultDurationMinutes: e.defaultDurationMinutes,
        defaultPositiveMarks: e.defaultPositiveMarks,
        defaultNegativeMarks: e.defaultNegativeMarks,
        orderIndex: e.orderIndex,
        paperCount: e._count?.shifts || 0,
        subjects: e.subjects,
      })),
    });
  } catch (error) {
    console.error("Admin List Catalog Exams Error:", error);
    return res.status(500).json({ error: "Failed to load exam catalogue." });
  }
};

exports.createCatalogExam = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const displayName = String(req.body.displayName || name).trim();
    const categoryId = String(req.body.categoryId || "").trim();
    const description = req.body.description ? String(req.body.description).trim() : null;
    const defaultDurationMinutes = parseInt(req.body.defaultDurationMinutes ?? 60, 10);
    const defaultPositiveMarks = Number(req.body.defaultPositiveMarks ?? 4);
    const defaultNegativeMarks = Number(req.body.defaultNegativeMarks ?? -1);
    const isActive = req.body.isActive !== undefined ? Boolean(req.body.isActive) : true;
    const slug = req.body.slug ? slugify(req.body.slug) : slugify(displayName || name);

    if (name.length < 2 || !slug) {
      return res.status(400).json({ error: "Exam name must be at least 2 characters." });
    }
    if (!categoryId) {
      return res.status(400).json({ error: "Category assignment (categoryId) is required." });
    }
    const cat = await prisma.examCategory.findUnique({ where: { id: categoryId } });
    if (!cat) {
      return res.status(404).json({ error: "Assigned category not found." });
    }
    if (Number.isNaN(defaultDurationMinutes) || defaultDurationMinutes < 5 || defaultDurationMinutes > 360) {
      return res.status(400).json({ error: "Default duration must be 5 to 360 minutes." });
    }
    if (Number.isNaN(defaultPositiveMarks) || defaultPositiveMarks < 0 || Number.isNaN(defaultNegativeMarks) || defaultNegativeMarks > 0) {
      return res.status(400).json({ error: "Invalid default marking values." });
    }

    const duplicate = await prisma.exam.findFirst({
      where: {
        OR: [{ name: { equals: name, mode: "insensitive" } }, { slug }],
      },
    });
    if (duplicate) {
      return res.status(409).json({
        error: `An exam with name "${duplicate.name}" or slug "${slug}" already exists.`,
      });
    }

    const created = await prisma.exam.create({
      data: {
        name,
        displayName,
        slug,
        categoryId,
        description,
        isActive,
        defaultDurationMinutes,
        defaultPositiveMarks,
        defaultNegativeMarks,
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        subjects: true,
      },
    });

    await logAdminAction(req, "CREATE_CATALOG_EXAM", "Exam", created.id, {
      name: created.name,
      slug: created.slug,
      category: cat.name,
    });

    return res.status(201).json({
      message: "Exam added to catalogue.",
      catalogExam: {
        ...created,
        categoryName: created.category?.name || cat.name,
        paperCount: 0,
      },
    });
  } catch (error) {
    console.error("Admin Create Catalog Exam Error:", error);
    return res.status(500).json({ error: "Failed to create exam in catalogue." });
  }
};

exports.updateCatalogExam = async (req, res) => {
  try {
    const { examId } = req.params;
    const existing = await prisma.exam.findUnique({ where: { id: examId } });
    if (!existing) {
      return res.status(404).json({ error: "Exam not found." });
    }

    const data = {};
    if (req.body.name !== undefined) {
      const name = String(req.body.name).trim();
      if (name.length < 2) {
        return res.status(400).json({ error: "Exam name must be at least 2 characters." });
      }
      const dup = await prisma.exam.findFirst({
        where: { name: { equals: name, mode: "insensitive" }, NOT: { id: examId } },
      });
      if (dup) {
        return res.status(409).json({ error: `Another exam named "${name}" already exists.` });
      }
      data.name = name;
    }
    if (req.body.displayName !== undefined) {
      data.displayName = String(req.body.displayName).trim() || existing.name;
    }
    if (req.body.categoryId !== undefined) {
      const cat = await prisma.examCategory.findUnique({ where: { id: String(req.body.categoryId) } });
      if (!cat) {
        return res.status(404).json({ error: "Category not found." });
      }
      data.categoryId = cat.id;
    }
    if (req.body.description !== undefined) {
      data.description = req.body.description ? String(req.body.description).trim() : null;
    }
    if (req.body.defaultDurationMinutes !== undefined) {
      const d = parseInt(req.body.defaultDurationMinutes, 10);
      if (Number.isNaN(d) || d < 5 || d > 360) {
        return res.status(400).json({ error: "Default duration must be 5 to 360 minutes." });
      }
      data.defaultDurationMinutes = d;
    }
    if (req.body.defaultPositiveMarks !== undefined) {
      const pm = Number(req.body.defaultPositiveMarks);
      if (Number.isNaN(pm) || pm < 0) return res.status(400).json({ error: "Invalid positive marks." });
      data.defaultPositiveMarks = pm;
    }
    if (req.body.defaultNegativeMarks !== undefined) {
      const nm = Number(req.body.defaultNegativeMarks);
      if (Number.isNaN(nm) || nm > 0) return res.status(400).json({ error: "Invalid negative marks." });
      data.defaultNegativeMarks = nm;
    }
    if (req.body.isActive !== undefined) {
      data.isActive = Boolean(req.body.isActive);
    }

    const updated = await prisma.exam.update({
      where: { id: examId },
      data,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        subjects: { include: { chapters: true } },
        _count: { select: { shifts: true } },
      },
    });

    await logAdminAction(req, "UPDATE_CATALOG_EXAM", "Exam", updated.id, {
      name: updated.name,
      isActive: updated.isActive,
      categoryId: updated.categoryId,
    });

    return res.json({
      message: "Exam updated successfully.",
      catalogExam: {
        ...updated,
        categoryName: updated.category?.name || "Uncategorized",
        paperCount: updated._count?.shifts || 0,
      },
    });
  } catch (error) {
    console.error("Admin Update Catalog Exam Error:", error);
    return res.status(500).json({ error: "Failed to update exam." });
  }
};

exports.createExamSubject = async (req, res) => {
  try {
    const { examId } = req.params;
    const name = String(req.body.name || "").trim();
    const orderIndex = parseInt(req.body.orderIndex ?? 0, 10) || 0;

    if (name.length < 2) {
      return res.status(400).json({ error: "Subject name must be at least 2 characters." });
    }
    const exam = await prisma.exam.findUnique({ where: { id: examId } });
    if (!exam) {
      return res.status(404).json({ error: "Exam not found." });
    }
    const dup = await prisma.examSubject.findFirst({
      where: { examId, name: { equals: name, mode: "insensitive" } },
    });
    if (dup) {
      return res.status(409).json({ error: `Subject "${name}" already exists for this exam.` });
    }

    const subject = await prisma.examSubject.create({
      data: { examId, name, orderIndex, isActive: true },
      include: { chapters: true },
    });

    await logAdminAction(req, "CREATE_SUBJECT", "ExamSubject", subject.id, { examId, name });
    return res.status(201).json({ message: "Subject added.", subject });
  } catch (error) {
    console.error("Create Subject Error:", error);
    return res.status(500).json({ error: "Failed to add subject." });
  }
};

exports.updateExamSubject = async (req, res) => {
  try {
    const { subjectId } = req.params;
    const existing = await prisma.examSubject.findUnique({ where: { id: subjectId } });
    if (!existing) return res.status(404).json({ error: "Subject not found." });

    const data = {};
    if (req.body.name !== undefined) {
      const name = String(req.body.name).trim();
      if (name.length < 2) return res.status(400).json({ error: "Invalid subject name." });
      data.name = name;
    }
    if (req.body.isActive !== undefined) data.isActive = Boolean(req.body.isActive);

    const subject = await prisma.examSubject.update({
      where: { id: subjectId },
      data,
      include: { chapters: true },
    });

    await logAdminAction(req, "UPDATE_SUBJECT", "ExamSubject", subject.id, data);
    return res.json({ message: "Subject updated.", subject });
  } catch (error) {
    console.error("Update Subject Error:", error);
    return res.status(500).json({ error: "Failed to update subject." });
  }
};

exports.deleteExamSubject = async (req, res) => {
  try {
    const { subjectId } = req.params;
    const existing = await prisma.examSubject.findUnique({ where: { id: subjectId } });
    if (!existing) return res.status(404).json({ error: "Subject not found." });

    await prisma.examSubject.delete({ where: { id: subjectId } });
    await logAdminAction(req, "DELETE_SUBJECT", "ExamSubject", subjectId, { name: existing.name });
    return res.json({ message: "Subject removed." });
  } catch (error) {
    console.error("Delete Subject Error:", error);
    return res.status(500).json({ error: "Failed to delete subject." });
  }
};

exports.createExamChapter = async (req, res) => {
  try {
    const { subjectId } = req.params;
    const name = String(req.body.name || "").trim();
    const orderIndex = parseInt(req.body.orderIndex ?? 0, 10) || 0;

    if (name.length < 2) {
      return res.status(400).json({ error: "Chapter name must be at least 2 characters." });
    }
    const subject = await prisma.examSubject.findUnique({ where: { id: subjectId } });
    if (!subject) return res.status(404).json({ error: "Subject not found." });

    const dup = await prisma.examChapter.findFirst({
      where: { subjectId, name: { equals: name, mode: "insensitive" } },
    });
    if (dup) {
      return res.status(409).json({ error: `Chapter "${name}" already exists in this subject.` });
    }

    const chapter = await prisma.examChapter.create({
      data: { examId: subject.examId, subjectId, name, orderIndex, isActive: true },
    });

    await logAdminAction(req, "CREATE_CHAPTER", "ExamChapter", chapter.id, { subjectId, name });
    return res.status(201).json({ message: "Chapter added.", chapter });
  } catch (error) {
    console.error("Create Chapter Error:", error);
    return res.status(500).json({ error: "Failed to add chapter." });
  }
};

exports.updateExamChapter = async (req, res) => {
  try {
    const { chapterId } = req.params;
    const existing = await prisma.examChapter.findUnique({ where: { id: chapterId } });
    if (!existing) return res.status(404).json({ error: "Chapter not found." });

    const data = {};
    if (req.body.name !== undefined) {
      const name = String(req.body.name).trim();
      if (name.length < 2) return res.status(400).json({ error: "Invalid chapter name." });
      data.name = name;
    }
    if (req.body.isActive !== undefined) data.isActive = Boolean(req.body.isActive);

    const chapter = await prisma.examChapter.update({ where: { id: chapterId }, data });
    await logAdminAction(req, "UPDATE_CHAPTER", "ExamChapter", chapter.id, data);
    return res.json({ message: "Chapter updated.", chapter });
  } catch (error) {
    console.error("Update Chapter Error:", error);
    return res.status(500).json({ error: "Failed to update chapter." });
  }
};

exports.deleteExamChapter = async (req, res) => {
  try {
    const { chapterId } = req.params;
    const existing = await prisma.examChapter.findUnique({ where: { id: chapterId } });
    if (!existing) return res.status(404).json({ error: "Chapter not found." });

    await prisma.examChapter.delete({ where: { id: chapterId } });
    await logAdminAction(req, "DELETE_CHAPTER", "ExamChapter", chapterId, { name: existing.name });
    return res.json({ message: "Chapter removed." });
  } catch (error) {
    console.error("Delete Chapter Error:", error);
    return res.status(500).json({ error: "Failed to delete chapter." });
  }
};
