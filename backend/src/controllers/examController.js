const prisma = require("../lib/prisma");

// Get all active exams along with their published shifts and question counts (backward-compatible)
const getExams = async (req, res) => {
  try {
    const exams = await prisma.exam.findMany({
      where: { isActive: true },
      orderBy: [{ orderIndex: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        displayName: true,
        slug: true,
        description: true,
        defaultDurationMinutes: true,
        defaultPositiveMarks: true,
        defaultNegativeMarks: true,
        isActive: true,
        orderIndex: true,
        categoryId: true,
        category: { select: { id: true, name: true, slug: true } },
        shifts: {
          where: { status: "PUBLISHED" },
          orderBy: { date: "desc" },
          select: {
            id: true,
            name: true,
            year: true,
            session: true,
            date: true,
            status: true,
            testType: true,
            durationMinutes: true,
            maxMarks: true,
            positiveMarks: true,
            negativeMarks: true,
            source: true,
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

// Get categorized multi-exam catalogue with real PostgreSQL published test counts
const getExamCatalog = async (req, res) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const categoryFilter =
      typeof req.query.category === "string" ? req.query.category.trim().toLowerCase() : "";
    const onlyAvailable = req.query.onlyAvailable === "true";

    const categories = await prisma.examCategory.findMany({
      where: { isActive: true },
      orderBy: [{ orderIndex: "asc" }, { name: "asc" }],
      include: {
        exams: {
          where: { isActive: true },
          orderBy: [{ orderIndex: "asc" }, { name: "asc" }],
          include: {
            _count: { select: { subjects: true } },
            shifts: {
              where: { status: "PUBLISHED" },
              select: {
                id: true,
                testType: true,
                _count: { select: { questions: true } },
              },
            },
          },
        },
      },
    });

    const formattedCategories = [];
    let totalExams = 0;
    let availableExamsCount = 0;

    for (const cat of categories) {
      if (
        categoryFilter &&
        categoryFilter !== "all" &&
        cat.slug.toLowerCase() !== categoryFilter &&
        cat.name.toLowerCase() !== categoryFilter
      ) {
        continue;
      }

      const mappedExams = [];
      for (const ex of cat.exams) {
        const displayName = ex.displayName || ex.name;
        if (search) {
          const haystack = `${displayName} ${ex.name} ${cat.name} ${ex.description || ""}`.toLowerCase();
          if (!haystack.includes(search)) continue;
        }

        const liveShifts = (ex.shifts || []).filter((s) => (s._count?.questions || 0) > 0);
        const testTypeCounts = {
          FULL_LENGTH: 0,
          SECTIONAL: 0,
          SUBJECT_WISE: 0,
          CHAPTER_WISE: 0,
          PREVIOUS_YEAR: 0,
        };
        let totalPublishedQuestions = 0;
        for (const s of liveShifts) {
          totalPublishedQuestions += s._count?.questions || 0;
          if (Object.prototype.hasOwnProperty.call(testTypeCounts, s.testType)) {
            testTypeCounts[s.testType]++;
          }
        }

        const isAvailable = liveShifts.length > 0;
        if (onlyAvailable && !isAvailable) continue;

        totalExams++;
        if (isAvailable) availableExamsCount++;

        mappedExams.push({
          id: ex.id,
          name: ex.name,
          displayName,
          slug: ex.slug || ex.id,
          description: ex.description || "",
          categoryId: cat.id,
          categoryName: cat.name,
          categorySlug: cat.slug,
          defaultDurationMinutes: ex.defaultDurationMinutes,
          defaultPositiveMarks: ex.defaultPositiveMarks,
          defaultNegativeMarks: ex.defaultNegativeMarks,
          subjectCount: ex._count?.subjects || 0,
          publishedPapersCount: liveShifts.length,
          totalPublishedQuestions,
          testTypeCounts,
          isAvailable,
        });
      }

      if (mappedExams.length > 0 || !search) {
        formattedCategories.push({
          id: cat.id,
          name: cat.name,
          slug: cat.slug,
          description: cat.description || "",
          examCount: mappedExams.length,
          availableExamsCount: mappedExams.filter((e) => e.isAvailable).length,
          exams: mappedExams,
        });
      }
    }

    return res.status(200).json({
      categories: formattedCategories,
      totalCategories: formattedCategories.length,
      totalExams,
      availableExamsCount,
    });
  } catch (error) {
    console.error("Error fetching exam catalog:", error);
    return res.status(500).json({ error: "Failed to load exam catalogue." });
  }
};

// Get a single active exam dashboard payload by slug (only published papers with >= 1 question)
const getExamBySlug = async (req, res) => {
  res.setHeader(
    "Cache-Control",
    "private, no-store, no-cache, must-revalidate"
  );
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Vary", "Authorization");
  try {
    const rawSlug = typeof req.params.slug === "string" ? req.params.slug.trim().toLowerCase() : "";
    if (!rawSlug) {
      return res.status(400).json({ error: "Valid exam slug is required." });
    }

    const normalizedSlug = rawSlug === "jee-main" ? "jee-mains" : rawSlug;

    const exam = await prisma.exam.findFirst({
      where: {
        isActive: true,
        OR: [
          { slug: normalizedSlug },
          { name: { equals: rawSlug.replace(/-/g, " "), mode: "insensitive" } },
          { displayName: { equals: rawSlug.replace(/-/g, " "), mode: "insensitive" } },
        ],
      },
      include: {
        category: { select: { id: true, name: true, slug: true, isActive: true } },
        subjects: {
          where: { isActive: true },
          orderBy: [{ orderIndex: "asc" }, { name: "asc" }],
          include: {
            chapters: {
              where: { isActive: true },
              orderBy: [{ orderIndex: "asc" }, { name: "asc" }],
            },
          },
        },
        shifts: {
          where: { status: "PUBLISHED" },
          orderBy: [{ year: "desc" }, { date: "desc" }],
          include: {
            examSubject: { select: { id: true, name: true } },
            examChapter: { select: { id: true, name: true } },
            _count: { select: { questions: true } },
          },
        },
      },
    });

    if (!exam || (exam.category && exam.category.isActive === false)) {
      return res.status(404).json({ error: "Exam not found or currently inactive." });
    }

    const allPublishedPapers = (exam.shifts || [])
      .filter((s) => (s._count?.questions || 0) > 0)
      .map((s) => ({
        id: s.id,
        name: s.name,
        date: s.date,
        year: s.year,
        session: s.session,
        testType: s.testType,
        subjectId: s.subjectId,
        subjectName: s.examSubject?.name || null,
        chapterId: s.chapterId,
        chapterName: s.examChapter?.name || null,
        durationMinutes: s.durationMinutes,
        maxMarks: s.maxMarks,
        positiveMarks: s.positiveMarks,
        negativeMarks: s.negativeMarks,
        source: s.source || "",
        questionCount: s._count?.questions || 0,
        attemptStatus: req.user?.userId ? "NOT_ATTEMPTED" : null,
        activeAttemptId: null,
        remainingSeconds: null,
        latestSubmittedAttemptId: null,
        latestScore: null,
        submittedCount: 0,
      }));

    // Enrich with strictly authenticated student's own attempt state (never leaks answers)
    let completedPapersCount = 0;
    if (req.user?.userId && allPublishedPapers.length > 0) {
      const shiftIds = allPublishedPapers.map((p) => p.id);
      const userAttempts = await prisma.testAttempt.findMany({
        where: {
          userId: req.user.userId,
          shiftId: { in: shiftIds },
        },
        orderBy: { startedAt: "desc" },
        select: {
          id: true,
          shiftId: true,
          status: true,
          expiresAt: true,
          score: true,
          submittedAt: true,
        },
      });

      const nowMs = Date.now();
      const attemptByShift = new Map();
      for (const att of userAttempts) {
        if (!attemptByShift.has(att.shiftId)) {
          attemptByShift.set(att.shiftId, {
            active: null,
            latestSubmitted: null,
            submittedCount: 0,
          });
        }
        const bucket = attemptByShift.get(att.shiftId);
        if (att.status === "IN_PROGRESS" && att.expiresAt) {
          const rem = Math.floor((new Date(att.expiresAt).getTime() - nowMs) / 1000);
          if (rem > 0 && !bucket.active) {
            bucket.active = { id: att.id, remainingSeconds: rem };
          }
        } else if (att.status === "SUBMITTED") {
          bucket.submittedCount += 1;
          if (!bucket.latestSubmitted) {
            bucket.latestSubmitted = { id: att.id, score: att.score };
          }
        }
      }

      for (const paper of allPublishedPapers) {
        const info = attemptByShift.get(paper.id);
        if (!info) continue;
        paper.submittedCount = info.submittedCount;
        if (info.latestSubmitted) {
          paper.latestSubmittedAttemptId = info.latestSubmitted.id;
          paper.latestScore = info.latestSubmitted.score;
          completedPapersCount += 1;
        }
        if (info.active) {
          paper.attemptStatus = "IN_PROGRESS";
          paper.activeAttemptId = info.active.id;
          paper.remainingSeconds = info.active.remainingSeconds;
        } else if (info.latestSubmitted) {
          paper.attemptStatus = "SUBMITTED";
        }
      }
    }

    const countsByMode = {
      FULL_LENGTH: 0,
      SECTIONAL: 0,
      SUBJECT_WISE: 0,
      CHAPTER_WISE: 0,
      PREVIOUS_YEAR: 0,
    };
    const yearSet = new Set();
    const sessionSet = new Set();
    for (const p of allPublishedPapers) {
      countsByMode[p.testType] = (countsByMode[p.testType] || 0) + 1;
      if (Number.isFinite(p.year)) yearSet.add(p.year);
      if (p.session && p.session.trim()) sessionSet.add(p.session.trim());
    }

    const availableYears = Array.from(yearSet).sort((a, b) => b - a);
    const availableSessions = Array.from(sessionSet).sort((a, b) => a.localeCompare(b));

    // Optional server-side filtering & pagination
    const qSearch = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const qTestType = typeof req.query.testType === "string" ? req.query.testType.trim().toUpperCase() : "";
    const qYear = req.query.year ? parseInt(String(req.query.year), 10) : null;
    const qSession = typeof req.query.session === "string" ? req.query.session.trim() : "";
    const qSubjectId = typeof req.query.subjectId === "string" ? req.query.subjectId.trim() : "";
    const qChapterId = typeof req.query.chapterId === "string" ? req.query.chapterId.trim() : "";
    const qAttemptStatus =
      typeof req.query.attemptStatus === "string" ? req.query.attemptStatus.trim().toUpperCase() : "";

    let filtered = allPublishedPapers;
    if (qTestType && Object.prototype.hasOwnProperty.call(countsByMode, qTestType)) {
      filtered = filtered.filter((p) => p.testType === qTestType);
    }
    if (qYear && Number.isFinite(qYear)) {
      filtered = filtered.filter((p) => p.year === qYear);
    }
    if (qSession) {
      filtered = filtered.filter((p) => (p.session || "").trim() === qSession);
    }
    if (qSubjectId) {
      filtered = filtered.filter((p) => p.subjectId === qSubjectId);
    }
    if (qChapterId) {
      filtered = filtered.filter((p) => p.chapterId === qChapterId);
    }
    if (qAttemptStatus && req.user?.userId) {
      filtered = filtered.filter((p) => p.attemptStatus === qAttemptStatus);
    }
    if (qSearch) {
      filtered = filtered.filter((p) =>
        `${p.name} ${p.session} ${p.year} ${p.subjectName || ""} ${p.chapterName || ""}`
          .toLowerCase()
          .includes(qSearch)
      );
    }

    let publishedPapers = filtered;
    let pagination = null;
    if (req.query.page !== undefined || req.query.limit !== undefined) {
      const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
      const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || "12"), 10) || 12));
      const total = filtered.length;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const clampedPage = Math.min(page, totalPages);
      const start = (clampedPage - 1) * limit;
      publishedPapers = filtered.slice(start, start + limit);
      pagination = {
        page: clampedPage,
        limit,
        total,
        totalPages,
        hasNextPage: clampedPage < totalPages,
        hasPrevPage: clampedPage > 1,
      };
    }

    const totalPublishedPapers = allPublishedPapers.length;
    const completionPercentage =
      totalPublishedPapers > 0
        ? Math.round((completedPapersCount / totalPublishedPapers) * 100)
        : 0;

    return res.status(200).json({
      exam: {
        id: exam.id,
        name: exam.name,
        displayName: exam.displayName || exam.name,
        slug: exam.slug || exam.id,
        description: exam.description || "",
        category: exam.category,
        defaultDurationMinutes: exam.defaultDurationMinutes,
        defaultPositiveMarks: exam.defaultPositiveMarks,
        defaultNegativeMarks: exam.defaultNegativeMarks,
        subjects: exam.subjects,
        publishedPapers,
        totalPublishedPapers,
        countsByMode,
        availableYears,
        availableSessions,
        completionStats: {
          totalPublishedPapers,
          completedPapersCount,
          completionPercentage,
        },
        pagination,
        isAvailable: totalPublishedPapers > 0,
      },
    });
  } catch (error) {
    console.error("Error fetching exam by slug:", error);
    return res.status(500).json({ error: "Failed to load exam workspace." });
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
        questions: {
          select: {
            subject: true,
            positiveMarks: true,
            negativeMarks: true,
          },
        },
      },
    });

    if (
      !shift ||
      ((shift.status !== "PUBLISHED" || shift.exam?.isActive === false) &&
        !["ADMIN", "SUPER_ADMIN"].includes(req.user?.role))
    ) {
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
      examName: shift.exam?.displayName || shift.exam?.name || "ExamHunt Paper",
      examSlug: shift.exam?.slug || null,
      shiftName: shift.name,
      testType: shift.testType,
      subjectName: shift.examSubject?.name || null,
      chapterName: shift.examChapter?.name || null,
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
          select: { id: true, name: true, displayName: true, slug: true, isActive: true },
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

    const isAdminViewer = ["ADMIN", "SUPER_ADMIN"].includes(req.user?.role);
    const isRestricted =
      !shift || shift.status !== "PUBLISHED" || shift.exam?.isActive === false;
    if (isRestricted && !isAdminViewer) {
      let hasActiveAttempt = false;
      if (shift && req.user?.userId) {
        const activeAttempt = await prisma.testAttempt.findFirst({
          where: {
            userId: req.user.userId,
            shiftId,
            status: "IN_PROGRESS",
            expiresAt: { gt: new Date() },
          },
          select: { id: true },
        });
        hasActiveAttempt = Boolean(activeAttempt);
      }
      if (!hasActiveAttempt) {
        return res.status(404).json({ error: "Shift not found." });
      }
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
  getExamCatalog,
  getExamBySlug,
  getShiftInstructions,
  getShiftDetails,
  createExam,
};
