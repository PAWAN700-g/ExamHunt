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
  if (!Number.isFinite(positiveMarks) || positiveMarks < 0) {
    errors.push("positiveMarks must be a non-negative finite number.");
  }
  if (!Number.isFinite(negativeMarks) || negativeMarks > 0) {
    errors.push("negativeMarks must be 0 or a negative finite number.");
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
    if (optionA || optionB || optionC || optionD) {
      errors.push("NUMERICAL questions must not contain MCQ options (leave options A-D empty).");
    }
    if (!correctRaw || !Number.isFinite(Number(correctRaw))) {
      errors.push("NUMERICAL correctOption must be a valid finite number.");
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
      optionA: questionType === "NUMERICAL" ? "" : optionA || "",
      optionB: questionType === "NUMERICAL" ? "" : optionB || "",
      optionC: questionType === "NUMERICAL" ? "" : optionC || "",
      optionD: questionType === "NUMERICAL" ? "" : optionD || "",
      correctOption,
      explanation,
      positiveMarks,
      negativeMarks,
    },
  };
}

async function lockShiftForMutation(tx, shiftId) {
  const lockedRows = await tx.$queryRaw`
    SELECT id, status, "examId", "positiveMarks", "negativeMarks"
    FROM "Shift"
    WHERE id = ${shiftId}
    FOR UPDATE
  `;
  const shift = lockedRows[0];
  if (!shift) {
    return { errorStatus: 404, error: "Target examination shift not found." };
  }
  const [attemptCount, activeAttemptCount] = await Promise.all([
    tx.testAttempt.count({ where: { shiftId } }),
    tx.testAttempt.count({
      where: {
        shiftId,
        status: "IN_PROGRESS",
        expiresAt: { gt: new Date() },
      },
    }),
  ]);
  return { shift, attemptCount, activeAttemptCount };
}

function getMutationLockViolation(shift, attemptCount) {
  if (attemptCount > 0) {
    return {
      status: 409,
      error: `This examination already has ${attemptCount} student attempt(s), so questions and grading configuration are locked to protect historical results and active attempts. Use "Duplicate as Draft" to prepare an updated version.`,
    };
  }
  if (shift.status === "PUBLISHED") {
    return {
      status: 409,
      error:
        'Published papers cannot be modified directly. Unpublish to DRAFT first (if 0 attempts exist) or use "Duplicate as Draft" to prepare edits safely.',
    };
  }
  return null;
}

function evaluatePublishReadiness(shift) {
  const questions = Array.isArray(shift.questions) ? shift.questions : [];
  const errors = [];
  const warnings = [];
  const checks = [];

  const hasQuestions = questions.length > 0;
  checks.push({
    key: "questions_present",
    label: "At least one question exists",
    passed: hasQuestions,
    detail: hasQuestions
      ? `${questions.length} question(s) attached`
      : "No questions added yet",
  });
  if (!hasQuestions) {
    errors.push("Cannot publish an examination with 0 questions. Add questions first.");
  }

  let mcqCount = 0;
  let numericalCount = 0;
  let invalidQuestionCount = 0;
  let calculatedMaxMarks = 0;

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const type = String(q.questionType || "MCQ").toUpperCase();
    if (type === "NUMERICAL") numericalCount++;
    else mcqCount++;

    const check = validateQuestionPayload(q, {
      pos: shift.positiveMarks,
      neg: shift.negativeMarks,
    });
    if (!check.valid) {
      invalidQuestionCount++;
      if (errors.length < 5) {
        errors.push(`Question #${i + 1}: ${check.errors.join(" ")}`);
      }
    }
    const qPos = Number(q.positiveMarks ?? 0);
    if (Number.isFinite(qPos) && qPos >= 0) {
      calculatedMaxMarks += qPos;
    }
  }
  calculatedMaxMarks = Math.round(calculatedMaxMarks * 1000) / 1000;

  const allQuestionsValid = hasQuestions && invalidQuestionCount === 0;
  checks.push({
    key: "questions_valid",
    label: "All MCQ & numerical questions are valid and complete",
    passed: allQuestionsValid,
    detail: hasQuestions
      ? invalidQuestionCount === 0
        ? `${mcqCount} MCQ, ${numericalCount} Numerical verified`
        : `${invalidQuestionCount} invalid or incomplete question(s)`
      : "Requires at least 1 question",
  });

  const validPaperMarks =
    Number.isFinite(Number(shift.positiveMarks)) &&
    Number(shift.positiveMarks) >= 0 &&
    Number.isFinite(Number(shift.negativeMarks)) &&
    Number(shift.negativeMarks) <= 0;
  checks.push({
    key: "marking_rules",
    label: "Paper positive and negative marking rules are valid",
    passed: validPaperMarks,
    detail: `+${shift.positiveMarks} / ${shift.negativeMarks}`,
  });
  if (!validPaperMarks) {
    errors.push("Paper positiveMarks (>= 0) and negativeMarks (<= 0) must be valid.");
  }

  const configuredMaxMarks = Math.round(Number(shift.maxMarks ?? 0) * 1000) / 1000;
  const marksMatch =
    hasQuestions && Math.abs(calculatedMaxMarks - configuredMaxMarks) < 0.001;
  checks.push({
    key: "max_marks_match",
    label: "Configured Max Marks matches question total marks",
    passed: marksMatch,
    detail: hasQuestions
      ? `Configured ${configuredMaxMarks} vs Calculated ${calculatedMaxMarks}`
      : `Configured ${configuredMaxMarks}`,
  });
  if (hasQuestions && !marksMatch) {
    errors.push(
      `Configured Max Marks (${configuredMaxMarks}) does not match the sum of question positive marks (${calculatedMaxMarks}). Update Max Marks or add remaining questions before publishing.`
    );
  }

  const duration = Number(shift.durationMinutes);
  const validDuration = Number.isInteger(duration) && duration >= 5 && duration <= 360;
  checks.push({
    key: "duration_valid",
    label: "Examination duration is valid (5-360 minutes)",
    passed: validDuration,
    detail: `${duration} minute(s)`,
  });
  if (!validDuration) {
    errors.push("Duration must be between 5 and 360 minutes.");
  }

  const testType = String(shift.testType || "FULL_LENGTH").toUpperCase();
  let assignmentValid = true;
  let assignmentDetail = testType;
  if (testType === "SUBJECT_WISE") {
    if (!shift.subjectId || !shift.examSubject || shift.examSubject.examId !== shift.examId) {
      assignmentValid = false;
      errors.push("SUBJECT_WISE papers must be assigned to a valid subject of this exam.");
      assignmentDetail = "Missing subject assignment";
    } else if (shift.chapterId) {
      assignmentValid = false;
      errors.push("SUBJECT_WISE papers should not be restricted to a single chapter.");
      assignmentDetail = "Unexpected chapter restriction";
    } else {
      assignmentDetail = shift.examSubject.name;
    }
  } else if (testType === "CHAPTER_WISE") {
    if (
      !shift.subjectId ||
      !shift.chapterId ||
      !shift.examSubject ||
      !shift.examChapter ||
      shift.examSubject.examId !== shift.examId ||
      shift.examChapter.subjectId !== shift.subjectId
    ) {
      assignmentValid = false;
      errors.push(
        "CHAPTER_WISE papers must have consistent subject and chapter assignments."
      );
      assignmentDetail = "Missing or inconsistent subject/chapter assignment";
    } else {
      assignmentDetail = `${shift.examSubject.name} -> ${shift.examChapter.name}`;
    }
  }
  checks.push({
    key: "test_type_assignment",
    label: "Subject & chapter assignment matches test mode",
    passed: assignmentValid,
    detail: assignmentDetail,
  });

  const examActive = shift.exam?.isActive !== false && shift.exam?.category?.isActive !== false;
  checks.push({
    key: "exam_active",
    label: "Parent examination & category are active",
    passed: examActive,
    detail: examActive
      ? shift.exam?.displayName || shift.exam?.name || "Active"
      : "Parent exam or category is inactive",
  });
  if (!examActive) {
    errors.push(
      "Cannot publish because the parent examination or category is deactivated."
    );
  }

  return {
    ready: errors.length === 0,
    questionCount: questions.length,
    mcqCount,
    numericalCount,
    invalidQuestionCount,
    calculatedMaxMarks,
    configuredMaxMarks,
    durationMinutes: duration,
    checks,
    errors,
    warnings,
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
          questions: { select: { positiveMarks: true } },
          _count: {
            select: { questions: true, attempts: true },
          },
        },
      }),
    ]);

    return res.json({
      exams: shifts.map((s) => {
        const questionCount = s._count?.questions || 0;
        const attemptCount = s._count?.attempts || 0;
        const calculatedMaxMarks =
          Math.round(
            (s.questions || []).reduce(
              (sum, q) => sum + Number(q.positiveMarks ?? s.positiveMarks ?? 0),
              0
            ) * 1000
          ) / 1000;
        return {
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
          calculatedMaxMarks,
          positiveMarks: s.positiveMarks,
          negativeMarks: s.negativeMarks,
          status: s.status,
          source: s.source || "",
          questionCount,
          attemptCount,
          isLocked: s.status === "PUBLISHED" || attemptCount > 0,
          hasAttempts: attemptCount > 0,
          createdAt: s.createdAt,
          updatedAt: s.updatedAt,
        };
      }),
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

exports.getPublishReadiness = async (req, res) => {
  try {
    const { shiftId } = req.params;
    const shift = await prisma.shift.findUnique({
      where: { id: shiftId },
      include: {
        exam: {
          include: {
            category: { select: { id: true, name: true, isActive: true } },
          },
        },
        examSubject: { select: { id: true, examId: true, name: true } },
        examChapter: { select: { id: true, examId: true, subjectId: true, name: true } },
        questions: {
          orderBy: { createdAt: "asc" },
        },
        _count: { select: { attempts: true } },
      },
    });
    if (!shift) {
      return res.status(404).json({ error: "Examination not found." });
    }
    const readiness = evaluatePublishReadiness(shift);
    return res.json({
      shiftId: shift.id,
      name: shift.name,
      status: shift.status,
      attemptCount: shift._count?.attempts || 0,
      readiness,
    });
  } catch (error) {
    console.error("Publish Readiness Error:", error);
    return res.status(500).json({ error: "Failed to evaluate publishing readiness." });
  }
};

exports.duplicateExam = async (req, res) => {
  try {
    const { shiftId } = req.params;
    const customName =
      typeof req.body?.name === "string" ? req.body.name.trim() : "";

    if (customName && (customName.length < 2 || customName.length > 160)) {
      return res
        .status(400)
        .json({ error: "Duplicate paper title must be between 2 and 160 characters." });
    }

    const txResult = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw`
        SELECT id FROM "Shift" WHERE id = ${shiftId} FOR UPDATE
      `;
      if (!locked[0]) {
        return { errorStatus: 404, error: "Source examination paper not found." };
      }

      const source = await tx.shift.findUnique({
        where: { id: shiftId },
        include: {
          exam: { include: { category: { select: { name: true } } } },
          examSubject: { select: { id: true, name: true } },
          examChapter: { select: { id: true, name: true } },
          questions: {
            orderBy: { createdAt: "asc" },
          },
        },
      });
      if (!source) {
        return { errorStatus: 404, error: "Source examination paper not found." };
      }

      let targetName = customName;
      if (targetName) {
        const dup = await tx.shift.findFirst({
          where: {
            examId: source.examId,
            name: { equals: targetName, mode: "insensitive" },
          },
        });
        if (dup) {
          return {
            errorStatus: 409,
            error: `A paper named "${targetName}" already exists under ${source.exam.displayName || source.exam.name}. Choose a unique title.`,
          };
        }
      } else {
        const existingShifts = await tx.shift.findMany({
          where: { examId: source.examId },
          select: { name: true },
        });
        const usedNames = new Set(existingShifts.map((s) => s.name.toLowerCase()));
        let candidate = `${source.name} (Draft Copy)`;
        let counter = 2;
        while (usedNames.has(candidate.toLowerCase())) {
          candidate = `${source.name} (Draft Copy #${counter})`;
          counter++;
        }
        targetName = candidate;
      }

      const duplicatedShift = await tx.shift.create({
        data: {
          examId: source.examId,
          name: targetName,
          date: source.date,
          year: source.year,
          session: source.session,
          testType: source.testType,
          subjectId: source.subjectId,
          chapterId: source.chapterId,
          durationMinutes: source.durationMinutes,
          maxMarks: source.maxMarks,
          positiveMarks: source.positiveMarks,
          negativeMarks: source.negativeMarks,
          status: "DRAFT",
          source: source.source,
        },
      });

      if (source.questions.length > 0) {
        await tx.question.createMany({
          data: source.questions.map((q) => ({
            shiftId: duplicatedShift.id,
            subject: q.subject,
            topic: q.topic,
            difficulty: q.difficulty,
            questionType: q.questionType,
            questionText: q.questionText,
            imageUrl: q.imageUrl,
            optionA: q.optionA,
            optionB: q.optionB,
            optionC: q.optionC,
            optionD: q.optionD,
            correctOption: q.correctOption,
            explanation: q.explanation,
            positiveMarks: q.positiveMarks,
            negativeMarks: q.negativeMarks,
          })),
        });
      }

      return {
        shift: duplicatedShift,
        exam: source.exam,
        examSubject: source.examSubject,
        examChapter: source.examChapter,
        questionCount: source.questions.length,
      };
    });

    if (txResult.errorStatus) {
      return res.status(txResult.errorStatus).json({ error: txResult.error });
    }

    await logAdminAction(req, "DUPLICATE_EXAM", "Shift", txResult.shift.id, {
      sourceShiftId: shiftId,
      name: txResult.shift.name,
      copiedQuestions: txResult.questionCount,
    });

    const calculatedMaxMarks = Number(txResult.shift.maxMarks ?? 0);
    return res.status(201).json({
      message: `Duplicated as Draft "${txResult.shift.name}" with ${txResult.questionCount} copied question(s).`,
      exam: {
        id: txResult.shift.id,
        examId: txResult.shift.examId,
        category: txResult.exam.displayName || txResult.exam.name,
        examSlug: txResult.exam.slug || null,
        categoryName: txResult.exam.category?.name || null,
        name: txResult.shift.name,
        date: txResult.shift.date,
        year: txResult.shift.year,
        session: txResult.shift.session,
        testType: txResult.shift.testType,
        subjectId: txResult.shift.subjectId || null,
        subjectName: txResult.examSubject?.name || null,
        chapterId: txResult.shift.chapterId || null,
        chapterName: txResult.examChapter?.name || null,
        durationMinutes: txResult.shift.durationMinutes,
        maxMarks: txResult.shift.maxMarks,
        calculatedMaxMarks,
        positiveMarks: txResult.shift.positiveMarks,
        negativeMarks: txResult.shift.negativeMarks,
        status: txResult.shift.status,
        source: txResult.shift.source || "",
        questionCount: txResult.questionCount,
        attemptCount: 0,
        isLocked: false,
        hasAttempts: false,
        createdAt: txResult.shift.createdAt,
        updatedAt: txResult.shift.updatedAt,
      },
    });
  } catch (error) {
    if (error?.code === "P2002") {
      return res
        .status(409)
        .json({ error: "A paper with that title already exists under this examination." });
    }
    console.error("Duplicate Exam Error:", error);
    return res.status(500).json({ error: "Failed to duplicate examination." });
  }
};

exports.updateExam = async (req, res) => {
  try {
    const { shiftId } = req.params;

    const txResult = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw`
        SELECT id FROM "Shift" WHERE id = ${shiftId} FOR UPDATE
      `;
      if (!locked[0]) {
        return { errorStatus: 404, error: "Examination not found." };
      }

      const existing = await tx.shift.findUnique({
        where: { id: shiftId },
        include: {
          exam: { include: { category: { select: { id: true, name: true, isActive: true } } } },
          examSubject: { select: { id: true, examId: true, name: true } },
          examChapter: { select: { id: true, examId: true, subjectId: true, name: true } },
          questions: true,
          _count: { select: { questions: true, attempts: true } },
        },
      });

      if (!existing) {
        return { errorStatus: 404, error: "Examination not found." };
      }

      const attemptCount = existing._count?.attempts || 0;
      const updateData = {};
      let actionName = "UPDATE_EXAM";

      let targetExamId = existing.examId;
      if (req.body.examId) {
        const requestedExamId = String(req.body.examId).trim();
        if (requestedExamId !== existing.examId) {
          const targetExam = await tx.exam.findUnique({ where: { id: requestedExamId } });
          if (!targetExam) {
            return { errorStatus: 404, error: "Target examination not found." };
          }
          targetExamId = targetExam.id;
          updateData.examId = targetExam.id;
        }
      } else if (req.body.category !== undefined) {
        const cat = String(req.body.category).trim();
        if (cat.length < 2) {
          return { errorStatus: 400, error: "Invalid examination category." };
        }
        let exam = await tx.exam.findFirst({
          where: {
            OR: [
              { name: { equals: cat, mode: "insensitive" } },
              { displayName: { equals: cat, mode: "insensitive" } },
            ],
          },
        });
        if (!exam) {
          exam = await tx.exam.create({
            data: { name: cat, displayName: cat, slug: slugify(cat) },
          });
        }
        if (exam.id !== existing.examId) {
          targetExamId = exam.id;
          updateData.examId = exam.id;
        }
      }

      if (req.body.testType !== undefined) {
        const tt = String(req.body.testType).trim().toUpperCase();
        if (!VALID_TEST_TYPES.has(tt)) {
          return { errorStatus: 400, error: "Invalid testType value." };
        }
        if (tt !== existing.testType) updateData.testType = tt;
      }

      if (req.body.subjectId !== undefined || req.body.chapterId !== undefined) {
        const subChap = await resolveSubjectAndChapter(
          targetExamId,
          req.body.subjectId,
          req.body.chapterId
        );
        if (subChap.error) {
          return { errorStatus: 400, error: subChap.error };
        }
        if ((subChap.subjectId || null) !== (existing.subjectId || null)) {
          updateData.subjectId = subChap.subjectId;
        }
        if ((subChap.chapterId || null) !== (existing.chapterId || null)) {
          updateData.chapterId = subChap.chapterId;
        }
      }

      if (req.body.name !== undefined) {
        const nm = String(req.body.name).trim();
        if (nm.length < 2) {
          return { errorStatus: 400, error: "Shift name cannot be empty." };
        }
        if (nm !== existing.name) {
          const dup = await tx.shift.findFirst({
            where: {
              examId: targetExamId,
              name: { equals: nm, mode: "insensitive" },
              NOT: { id: shiftId },
            },
          });
          if (dup) {
            return {
              errorStatus: 409,
              error: `A paper named "${nm}" already exists under this examination.`,
            };
          }
          updateData.name = nm;
        }
      } else if (updateData.examId && updateData.examId !== existing.examId) {
        const dup = await tx.shift.findFirst({
          where: {
            examId: updateData.examId,
            name: { equals: existing.name, mode: "insensitive" },
            NOT: { id: shiftId },
          },
        });
        if (dup) {
          return {
            errorStatus: 409,
            error: `A paper named "${existing.name}" already exists under the selected target examination.`,
          };
        }
      }

      if (req.body.date !== undefined) {
        const d = new Date(req.body.date);
        if (Number.isNaN(d.getTime())) {
          return { errorStatus: 400, error: "Invalid exam date." };
        }
        updateData.date = d;
      }

      if (req.body.year !== undefined) {
        const y = parseInt(req.body.year, 10);
        if (Number.isNaN(y) || y < 2000 || y > 2100) {
          return { errorStatus: 400, error: "Invalid year." };
        }
        updateData.year = y;
      }

      if (req.body.session !== undefined) {
        updateData.session = String(req.body.session).trim();
      }

      if (req.body.durationMinutes !== undefined) {
        const dur = parseInt(req.body.durationMinutes, 10);
        if (Number.isNaN(dur) || dur < 5 || dur > 360) {
          return { errorStatus: 400, error: "Duration must be 5 to 360 minutes." };
        }
        if (dur !== existing.durationMinutes) updateData.durationMinutes = dur;
      }

      if (req.body.maxMarks !== undefined) {
        const mm = Number(req.body.maxMarks);
        if (!Number.isFinite(mm) || mm < 0) {
          return { errorStatus: 400, error: "maxMarks must be a non-negative number." };
        }
        if (Math.abs(mm - Number(existing.maxMarks)) >= 0.001) updateData.maxMarks = mm;
      }

      if (req.body.positiveMarks !== undefined) {
        const pm = Number(req.body.positiveMarks);
        if (!Number.isFinite(pm) || pm < 0) {
          return { errorStatus: 400, error: "positiveMarks must be a non-negative number." };
        }
        if (Math.abs(pm - Number(existing.positiveMarks)) >= 0.001) {
          updateData.positiveMarks = pm;
        }
      }

      if (req.body.negativeMarks !== undefined) {
        const nm = Number(req.body.negativeMarks);
        if (!Number.isFinite(nm) || nm > 0) {
          return { errorStatus: 400, error: "negativeMarks must be 0 or negative." };
        }
        if (Math.abs(nm - Number(existing.negativeMarks)) >= 0.001) {
          updateData.negativeMarks = nm;
        }
      }

      if (req.body.source !== undefined) {
        updateData.source = req.body.source ? String(req.body.source).trim() : null;
      }

      // Enforce attempt-critical immutability whenever student attempts exist or paper stays published
      const criticalFields = [
        "examId",
        "testType",
        "subjectId",
        "chapterId",
        "durationMinutes",
        "maxMarks",
        "positiveMarks",
        "negativeMarks",
      ];
      const changedCritical = criticalFields.some((f) =>
        Object.prototype.hasOwnProperty.call(updateData, f)
      );

      if (changedCritical && attemptCount > 0) {
        return {
          errorStatus: 409,
          error: `Cannot modify examination assignment, test type, syllabus tags, duration, or marking rules because ${attemptCount} student attempt(s) already exist. Use "Duplicate as Draft" to create a new editable version.`,
        };
      }

      const nextStatus =
        req.body.status !== undefined
          ? String(req.body.status).toUpperCase()
          : existing.status;

      if (req.body.status !== undefined) {
        if (!VALID_STATUSES.has(nextStatus)) {
          return {
            errorStatus: 400,
            error: "Status must be DRAFT, PUBLISHED, or ARCHIVED.",
          };
        }
        updateData.status = nextStatus;
        if (nextStatus === "PUBLISHED") actionName = "PUBLISH_EXAM";
        else if (nextStatus === "DRAFT") actionName = "UNPUBLISH_EXAM";
        else if (nextStatus === "ARCHIVED") actionName = "ARCHIVE_EXAM";
      }

      if (changedCritical && existing.status === "PUBLISHED" && nextStatus !== "DRAFT") {
        return {
          errorStatus: 409,
          error:
            "Published papers cannot have duration, marking rules, or test type changed directly. Unpublish to DRAFT first (when 0 attempts exist) or use Duplicate as Draft.",
        };
      }

      if (nextStatus === "PUBLISHED") {
        const candidateExamId = updateData.examId ?? existing.examId;
        const candidateSubjectId =
          updateData.subjectId !== undefined ? updateData.subjectId : existing.subjectId;
        const candidateChapterId =
          updateData.chapterId !== undefined ? updateData.chapterId : existing.chapterId;

        const [candExam, candSubject, candChapter] = await Promise.all([
          candidateExamId === existing.examId
            ? existing.exam
            : tx.exam.findUnique({
                where: { id: candidateExamId },
                include: { category: { select: { id: true, name: true, isActive: true } } },
              }),
          candidateSubjectId
            ? tx.examSubject.findUnique({
                where: { id: candidateSubjectId },
                select: { id: true, examId: true, name: true },
              })
            : null,
          candidateChapterId
            ? tx.examChapter.findUnique({
                where: { id: candidateChapterId },
                select: { id: true, examId: true, subjectId: true, name: true },
              })
            : null,
        ]);

        const readiness = evaluatePublishReadiness({
          ...existing,
          ...updateData,
          exam: candExam,
          examSubject: candSubject,
          examChapter: candChapter,
        });
        if (!readiness.ready) {
          return {
            errorStatus: 400,
            error: readiness.errors.join(" "),
            readiness,
          };
        }
      }

      const updated = await tx.shift.update({
        where: { id: shiftId },
        data: updateData,
        include: {
          exam: { include: { category: { select: { name: true } } } },
          examSubject: { select: { id: true, name: true } },
          examChapter: { select: { id: true, name: true } },
          questions: { select: { positiveMarks: true } },
          _count: { select: { questions: true, attempts: true } },
        },
      });

      return { updated, actionName };
    });

    if (txResult.errorStatus) {
      return res.status(txResult.errorStatus).json({
        error: txResult.error,
        ...(txResult.readiness ? { readiness: txResult.readiness } : {}),
      });
    }

    const { updated, actionName } = txResult;

    await logAdminAction(req, actionName, "Shift", shiftId, {
      name: updated.name,
      status: updated.status,
    });

    const calculatedMaxMarks =
      Math.round(
        (updated.questions || []).reduce(
          (sum, q) => sum + Number(q.positiveMarks ?? updated.positiveMarks ?? 0),
          0
        ) * 1000
      ) / 1000;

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
        calculatedMaxMarks,
        positiveMarks: updated.positiveMarks,
        negativeMarks: updated.negativeMarks,
        status: updated.status,
        source: updated.source || "",
        questionCount: updated._count.questions,
        attemptCount: updated._count.attempts,
        isLocked: updated.status === "PUBLISHED" || updated._count.attempts > 0,
        hasAttempts: updated._count.attempts > 0,
      },
    });
  } catch (error) {
    if (error?.code === "P2002") {
      return res
        .status(409)
        .json({ error: "A paper with that title already exists under this examination." });
    }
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
              examId: true,
              exam: { select: { name: true, displayName: true } },
              _count: { select: { attempts: true } },
            },
          },
        },
      }),
    ]);

    return res.json({
      questions: questions.map((q) => {
        const attemptCount = q.shift?._count?.attempts || 0;
        const shiftStatus = q.shift?.status || "DRAFT";
        const isLocked = shiftStatus === "PUBLISHED" || attemptCount > 0;
        const lockReason =
          attemptCount > 0
            ? `Locked: paper has ${attemptCount} student attempt(s).`
            : shiftStatus === "PUBLISHED"
            ? "Locked: paper is currently PUBLISHED."
            : null;
        return {
          ...q,
          isLocked,
          lockReason,
          shift: q.shift
            ? {
                id: q.shift.id,
                name: q.shift.name,
                year: q.shift.year,
                status: q.shift.status,
                examId: q.shift.examId,
                attemptCount,
                exam: q.shift.exam,
              }
            : undefined,
        };
      }),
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

    const txResult = await prisma.$transaction(async (tx) => {
      const lockState = await lockShiftForMutation(tx, shiftId);
      if (lockState.errorStatus) {
        return lockState;
      }

      const violation = getMutationLockViolation(lockState.shift, lockState.attemptCount);
      if (violation) {
        return { errorStatus: violation.status, error: violation.error };
      }

      const check = validateQuestionPayload(req.body, {
        pos: lockState.shift.positiveMarks,
        neg: lockState.shift.negativeMarks,
      });
      if (!check.valid) {
        return { errorStatus: 400, error: check.errors.join(" ") };
      }

      const question = await tx.question.create({
        data: {
          shiftId,
          ...check.data,
        },
        include: {
          shift: {
            select: {
              id: true,
              name: true,
              year: true,
              status: true,
              examId: true,
              exam: { select: { name: true, displayName: true } },
            },
          },
        },
      });
      return { question };
    });

    if (txResult.errorStatus) {
      return res.status(txResult.errorStatus).json({ error: txResult.error });
    }

    await logAdminAction(req, "CREATE_QUESTION", "Question", txResult.question.id, {
      shiftId,
      subject: txResult.question.subject,
      topic: txResult.question.topic,
    });

    return res
      .status(201)
      .json({ message: "Question added successfully.", question: txResult.question });
  } catch (error) {
    console.error("Admin Create Question Error:", error);
    return res.status(500).json({ error: "Failed to create question." });
  }
};

exports.updateQuestion = async (req, res) => {
  try {
    const { questionId } = req.params;

    const txResult = await prisma.$transaction(async (tx) => {
      const existing = await tx.question.findUnique({ where: { id: questionId } });
      if (!existing) {
        return { errorStatus: 404, error: "Question not found." };
      }

      const lockState = await lockShiftForMutation(tx, existing.shiftId);
      if (lockState.errorStatus) {
        return lockState;
      }

      const violation = getMutationLockViolation(lockState.shift, lockState.attemptCount);
      if (violation) {
        return { errorStatus: violation.status, error: violation.error };
      }

      const nextType = String(req.body.questionType ?? existing.questionType ?? "MCQ")
        .trim()
        .toUpperCase();
      const merged = {
        questionText: req.body.questionText ?? existing.questionText,
        subject: req.body.subject ?? existing.subject,
        topic: req.body.topic ?? existing.topic,
        difficulty: req.body.difficulty ?? existing.difficulty,
        questionType: nextType,
        optionA:
          req.body.optionA !== undefined
            ? req.body.optionA
            : nextType === "NUMERICAL"
            ? ""
            : existing.optionA,
        optionB:
          req.body.optionB !== undefined
            ? req.body.optionB
            : nextType === "NUMERICAL"
            ? ""
            : existing.optionB,
        optionC:
          req.body.optionC !== undefined
            ? req.body.optionC
            : nextType === "NUMERICAL"
            ? ""
            : existing.optionC,
        optionD:
          req.body.optionD !== undefined
            ? req.body.optionD
            : nextType === "NUMERICAL"
            ? ""
            : existing.optionD,
        correctOption: req.body.correctOption ?? existing.correctOption,
        explanation:
          req.body.explanation !== undefined ? req.body.explanation : existing.explanation,
        imageUrl: req.body.imageUrl !== undefined ? req.body.imageUrl : existing.imageUrl,
        positiveMarks: req.body.positiveMarks ?? existing.positiveMarks,
        negativeMarks: req.body.negativeMarks ?? existing.negativeMarks,
      };

      const check = validateQuestionPayload(merged);
      if (!check.valid) {
        return { errorStatus: 400, error: check.errors.join(" ") };
      }

      const updated = await tx.question.update({
        where: { id: questionId },
        data: check.data,
        include: {
          shift: {
            select: {
              id: true,
              name: true,
              year: true,
              status: true,
              examId: true,
              exam: { select: { name: true, displayName: true } },
            },
          },
        },
      });
      return { updated };
    });

    if (txResult.errorStatus) {
      return res.status(txResult.errorStatus).json({ error: txResult.error });
    }

    await logAdminAction(req, "UPDATE_QUESTION", "Question", questionId, {
      subject: txResult.updated.subject,
      topic: txResult.updated.topic,
    });

    return res.json({ message: "Question updated.", question: txResult.updated });
  } catch (error) {
    console.error("Admin Update Question Error:", error);
    return res.status(500).json({ error: "Failed to update question." });
  }
};

exports.deleteQuestion = async (req, res) => {
  try {
    const { questionId } = req.params;

    const txResult = await prisma.$transaction(async (tx) => {
      const existing = await tx.question.findUnique({
        where: { id: questionId },
        select: { id: true, shiftId: true, subject: true },
      });
      if (!existing) {
        return { errorStatus: 404, error: "Question not found." };
      }

      const lockState = await lockShiftForMutation(tx, existing.shiftId);
      if (lockState.errorStatus) {
        return lockState;
      }

      const violation = getMutationLockViolation(lockState.shift, lockState.attemptCount);
      if (violation) {
        return { errorStatus: violation.status, error: violation.error };
      }

      await tx.question.delete({ where: { id: questionId } });
      return { deleted: existing };
    });

    if (txResult.errorStatus) {
      return res.status(txResult.errorStatus).json({ error: txResult.error });
    }

    await logAdminAction(req, "DELETE_QUESTION", "Question", questionId, {
      shiftId: txResult.deleted.shiftId,
      subject: txResult.deleted.subject,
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

async function evaluateImportRowsWithDb(db, shiftId, rawRows) {
  const shift = await db.shift.findUnique({
    where: { id: shiftId },
    include: {
      questions: { select: { questionText: true } },
      _count: { select: { attempts: true } },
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
  const attemptCount = shift._count?.attempts || 0;
  const lockViolation = getMutationLockViolation(shift, attemptCount);

  return {
    status: 200,
    shift,
    attemptCount,
    isLocked: Boolean(lockViolation),
    lockError: lockViolation?.error || null,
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

    const result = await evaluateImportRowsWithDb(prisma, shiftId, parsedRows);
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }

    return res.json({
      totalRows: result.totalRows,
      validCount: result.validCount,
      invalidCount: result.invalidCount,
      duplicateCount: result.duplicateCount,
      isLocked: result.isLocked,
      lockError: result.lockError,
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
    const { shiftId, csvText, rows, fileName, allowPartial } = req.body;
    if (!shiftId || typeof shiftId !== "string") {
      return res.status(400).json({ error: "shiftId is required." });
    }

    const parsedRows = validateImportRowsPayload({ csvText, rows, fileName });

    if (parsedRows.length === 0) {
      return res.status(400).json({ error: "No question rows provided." });
    }

    const txResult = await prisma.$transaction(async (tx) => {
      const lockState = await lockShiftForMutation(tx, shiftId);
      if (lockState.errorStatus) {
        return { errorStatus: lockState.errorStatus, error: lockState.error };
      }

      const violation = getMutationLockViolation(lockState.shift, lockState.attemptCount);
      if (violation) {
        return { errorStatus: violation.status, error: violation.error };
      }

      const evaluation = await evaluateImportRowsWithDb(tx, shiftId, parsedRows);
      if (evaluation.error) {
        return { errorStatus: evaluation.status, error: evaluation.error };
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

      if (failedRows.length > 0 && allowPartial !== true) {
        return {
          errorStatus: 400,
          error: `Import rejected: ${failedRows.length} invalid or duplicate row(s) detected. Fix the spreadsheet or explicitly confirm partial import to skip invalid rows.`,
          failedCount: failedRows.length,
          duplicateCount: evaluation.duplicateCount,
          errors: failedRows,
        };
      }

      if (validRows.length === 0) {
        return {
          errorStatus: 400,
          error: "No valid questions were imported.",
          failedCount: failedRows.length,
          duplicateCount: evaluation.duplicateCount,
          errors: failedRows,
        };
      }

      await tx.question.createMany({
        data: validRows.map((r) => ({
          shiftId,
          ...r.data,
        })),
      });

      return {
        importedCount: validRows.length,
        failedCount: failedRows.length,
        duplicateCount: evaluation.duplicateCount,
        failedRows,
      };
    });

    if (txResult.errorStatus) {
      return res.status(txResult.errorStatus).json({
        error: txResult.error,
        importedCount: 0,
        failedCount: txResult.failedCount || 0,
        duplicateCount: txResult.duplicateCount || 0,
        errors: txResult.errors || [],
      });
    }

    await logAdminAction(req, "BULK_IMPORT_QUESTIONS", "Shift", shiftId, {
      importedCount: txResult.importedCount,
      failedCount: txResult.failedCount,
      duplicateCount: txResult.duplicateCount,
      allowPartial: allowPartial === true,
    });

    return res.status(201).json({
      message:
        txResult.failedCount > 0
          ? `Imported ${txResult.importedCount} question(s); ${txResult.failedCount} row(s) skipped.`
          : `Successfully imported all ${txResult.importedCount} validated question(s).`,
      importedCount: txResult.importedCount,
      failedCount: txResult.failedCount,
      duplicateCount: txResult.duplicateCount,
      errors: txResult.failedRows,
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
      const dup = await prisma.examCategory.findFirst({
        where: { name: { equals: name, mode: "insensitive" }, NOT: { id: categoryId } },
      });
      if (dup) {
        return res.status(409).json({ error: `Category "${name}" already exists.` });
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
      const dup = await prisma.examSubject.findFirst({
        where: {
          examId: existing.examId,
          name: { equals: name, mode: "insensitive" },
          NOT: { id: subjectId },
        },
      });
      if (dup) {
        return res.status(409).json({ error: `Subject "${name}" already exists for this exam.` });
      }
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
    const existing = await prisma.examSubject.findUnique({
      where: { id: subjectId },
      include: { chapters: { select: { id: true } } },
    });
    if (!existing) return res.status(404).json({ error: "Subject not found." });

    const chapterIds = existing.chapters.map((c) => c.id);
    const [referencedShifts, referencedQuestions] = await Promise.all([
      prisma.shift.count({
        where: {
          OR: [
            { subjectId },
            ...(chapterIds.length > 0 ? [{ chapterId: { in: chapterIds } }] : []),
          ],
        },
      }),
      prisma.question.count({
        where: {
          shift: { examId: existing.examId },
          subject: { equals: existing.name, mode: "insensitive" },
        },
      }),
    ]);

    if (referencedShifts > 0 || referencedQuestions > 0) {
      return res.status(409).json({
        error: `Cannot delete "${existing.name}" because it is referenced by ${referencedShifts} paper(s) and ${referencedQuestions} question(s). Deactivate it instead to preserve historical data.`,
      });
    }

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
      const dup = await prisma.examChapter.findFirst({
        where: {
          subjectId: existing.subjectId,
          name: { equals: name, mode: "insensitive" },
          NOT: { id: chapterId },
        },
      });
      if (dup) {
        return res.status(409).json({ error: `Chapter "${name}" already exists in this subject.` });
      }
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

    const [referencedShifts, referencedQuestions] = await Promise.all([
      prisma.shift.count({ where: { chapterId } }),
      prisma.question.count({
        where: {
          shift: { examId: existing.examId },
          topic: { equals: existing.name, mode: "insensitive" },
        },
      }),
    ]);

    if (referencedShifts > 0 || referencedQuestions > 0) {
      return res.status(409).json({
        error: `Cannot delete chapter "${existing.name}" because it is referenced by ${referencedShifts} paper(s) and ${referencedQuestions} question(s). Deactivate it instead.`,
      });
    }

    await prisma.examChapter.delete({ where: { id: chapterId } });
    await logAdminAction(req, "DELETE_CHAPTER", "ExamChapter", chapterId, { name: existing.name });
    return res.json({ message: "Chapter removed." });
  } catch (error) {
    console.error("Delete Chapter Error:", error);
    return res.status(500).json({ error: "Failed to delete chapter." });
  }
};
