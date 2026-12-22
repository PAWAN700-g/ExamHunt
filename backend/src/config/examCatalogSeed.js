function slugify(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const CATALOG_CATEGORIES = [
  {
    name: "Engineering",
    slug: "engineering",
    description: "National-level engineering entrance examinations.",
    orderIndex: 1,
    exams: [
      {
        name: "JEE Main",
        aliases: ["JEE Mains"],
        displayName: "JEE Mains",
        slug: "jee-mains",
        description: "NTA Joint Entrance Examination (Main) for B.E./B.Tech admissions.",
        defaultDurationMinutes: 180,
        defaultPositiveMarks: 4,
        defaultNegativeMarks: -1,
        subjects: ["Physics", "Chemistry", "Mathematics"],
      },
      {
        name: "JEE Advanced",
        displayName: "JEE Advanced",
        slug: "jee-advanced",
        description: "IIT Joint Entrance Examination (Advanced) Paper 1 & Paper 2.",
        defaultDurationMinutes: 180,
        defaultPositiveMarks: 4,
        defaultNegativeMarks: -1,
        subjects: ["Physics", "Chemistry", "Mathematics"],
      },
    ],
  },
  {
    name: "SSC",
    slug: "ssc",
    description: "Staff Selection Commission central government recruitment exams.",
    orderIndex: 2,
    exams: [
      {
        name: "SSC CGL",
        slug: "ssc-cgl",
        description: "Combined Graduate Level Tier-I & Tier-II examinations.",
        defaultDurationMinutes: 60,
        defaultPositiveMarks: 2,
        defaultNegativeMarks: -0.5,
        subjects: ["Quantitative Aptitude", "General Intelligence & Reasoning", "English Comprehension", "General Awareness"],
      },
      {
        name: "SSC GD Constable",
        slug: "ssc-gd-constable",
        description: "General Duty Constable in CAPFs, SSF, and Rifleman (GD).",
        defaultDurationMinutes: 60,
        defaultPositiveMarks: 2,
        defaultNegativeMarks: -0.25,
        subjects: ["General Intelligence & Reasoning", "General Knowledge & Awareness", "Elementary Mathematics", "English / Hindi"],
      },
      {
        name: "SSC MTS",
        slug: "ssc-mts",
        description: "Multi Tasking (Non-Technical) Staff & Havaldar examination.",
        defaultDurationMinutes: 90,
        defaultPositiveMarks: 3,
        defaultNegativeMarks: -1,
        subjects: ["Numerical & Mathematical Ability", "Reasoning Ability & Problem Solving", "General Awareness", "English Language & Comprehension"],
      },
      {
        name: "SSC CPO",
        slug: "ssc-cpo",
        description: "Sub-Inspector in Delhi Police and Central Armed Police Forces.",
        defaultDurationMinutes: 120,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: -0.25,
        subjects: ["General Intelligence & Reasoning", "General Knowledge & Awareness", "Quantitative Aptitude", "English Comprehension"],
      },
    ],
  },
  {
    name: "Railway",
    slug: "railway",
    description: "Railway Recruitment Board technical & non-technical examinations.",
    orderIndex: 3,
    exams: [
      {
        name: "RRB NTPC",
        slug: "rrb-ntpc",
        description: "Non-Technical Popular Categories CBT-1 & CBT-2 recruitment.",
        defaultDurationMinutes: 90,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: -0.33,
        subjects: ["Mathematics", "General Intelligence & Reasoning", "General Awareness"],
      },
      {
        name: "RRB Group D",
        slug: "rrb-group-d",
        description: "Railway Level-1 Track Maintainer, Helper & Assistant posts.",
        defaultDurationMinutes: 90,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: -0.33,
        subjects: ["General Science", "Mathematics", "General Intelligence & Reasoning", "General Awareness & Current Affairs"],
      },
      {
        name: "RRB ALP",
        slug: "rrb-alp",
        description: "Assistant Loco Pilot & Technician multi-stage CBT.",
        defaultDurationMinutes: 60,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: -0.33,
        subjects: ["Mathematics", "Mental Ability", "General Science", "General Awareness"],
      },
    ],
  },
  {
    name: "Banking",
    slug: "banking",
    description: "Public sector & nationalized bank Probationary Officer and Clerical exams.",
    orderIndex: 4,
    exams: [
      {
        name: "IBPS PO",
        slug: "ibps-po",
        description: "Institute of Banking Personnel Selection Probationary Officer.",
        defaultDurationMinutes: 60,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: -0.25,
        subjects: ["English Language", "Quantitative Aptitude", "Reasoning Ability", "General / Banking Awareness"],
      },
      {
        name: "IBPS Clerk",
        slug: "ibps-clerk",
        description: "IBPS Clerical Cadre Prelims & Mains CBT examinations.",
        defaultDurationMinutes: 60,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: -0.25,
        subjects: ["English Language", "Numerical Ability", "Reasoning Ability", "General & Financial Awareness"],
      },
      {
        name: "SBI PO",
        slug: "sbi-po",
        description: "State Bank of India Probationary Officer selection test.",
        defaultDurationMinutes: 60,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: -0.25,
        subjects: ["English Language", "Quantitative Aptitude", "Reasoning Ability", "Data Analysis & Interpretation", "General Economy & Banking Awareness"],
      },
      {
        name: "SBI Clerk",
        slug: "sbi-clerk",
        description: "State Bank of India Junior Associate (Customer Support & Sales).",
        defaultDurationMinutes: 60,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: -0.25,
        subjects: ["English Language", "Numerical Ability", "Reasoning Ability", "General / Financial Awareness"],
      },
    ],
  },
  {
    name: "Defence",
    slug: "defence",
    description: "Armed forces officer & Agniveer entry examinations.",
    orderIndex: 5,
    exams: [
      {
        name: "Agniveer Army",
        slug: "agniveer-army",
        description: "Indian Army Agnipath General Duty & Technical CEE.",
        defaultDurationMinutes: 60,
        defaultPositiveMarks: 2,
        defaultNegativeMarks: -0.5,
        subjects: ["General Knowledge", "General Science", "Mathematics", "Logical Reasoning"],
      },
      {
        name: "Agniveer Navy",
        slug: "agniveer-navy",
        description: "Indian Navy Agniveer SSR & MR recruitment examination.",
        defaultDurationMinutes: 60,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: -0.25,
        subjects: ["English", "Science", "Mathematics", "General Awareness"],
      },
      {
        name: "Agniveer Air Force",
        slug: "agniveer-air-force",
        description: "Indian Air Force Agniveer Vayu Science & Non-Science groups.",
        defaultDurationMinutes: 60,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: -0.25,
        subjects: ["English", "Physics", "Mathematics", "Reasoning & General Awareness"],
      },
      {
        name: "NDA",
        slug: "nda",
        description: "UPSC National Defence Academy & Naval Academy entrance.",
        defaultDurationMinutes: 150,
        defaultPositiveMarks: 2.5,
        defaultNegativeMarks: -0.83,
        subjects: ["Mathematics", "English", "General Knowledge & Science"],
      },
      {
        name: "CDS",
        slug: "cds",
        description: "UPSC Combined Defence Services examination for IMA/INA/AFA/OTA.",
        defaultDurationMinutes: 120,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: -0.33,
        subjects: ["English", "General Knowledge", "Elementary Mathematics"],
      },
      {
        name: "AFCAT",
        slug: "afcat",
        description: "Air Force Common Admission Test for Flying & Ground Duty.",
        defaultDurationMinutes: 120,
        defaultPositiveMarks: 3,
        defaultNegativeMarks: -1,
        subjects: ["General Awareness", "Verbal Ability in English", "Numerical Ability", "Reasoning & Military Aptitude"],
      },
      {
        name: "CAPF Assistant Commandant",
        slug: "capf-assistant-commandant",
        description: "UPSC Central Armed Police Forces (AC) Paper I & II.",
        defaultDurationMinutes: 120,
        defaultPositiveMarks: 2,
        defaultNegativeMarks: -0.66,
        subjects: ["General Ability & Intelligence", "General Studies", "Essay & Comprehension"],
      },
    ],
  },
  {
    name: "Police",
    slug: "police",
    description: "Central & state police Constable and Sub-Inspector recruitment exams.",
    orderIndex: 6,
    exams: [
      {
        name: "UP Police Constable and SI",
        slug: "up-police-constable-and-si",
        description: "UPPRPB Uttar Pradesh Police Constable & Sub-Inspector.",
        defaultDurationMinutes: 120,
        defaultPositiveMarks: 2,
        defaultNegativeMarks: -0.5,
        subjects: ["General Hindi", "General Knowledge & Law/Constitution", "Numerical & Mental Ability", "Mental Aptitude & Reasoning"],
      },
      {
        name: "Bihar Police Constable and SI",
        slug: "bihar-police-constable-and-si",
        description: "CSBC & BPSSC Bihar Police Constable & Daroga recruitment.",
        defaultDurationMinutes: 120,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: 0,
        subjects: ["General Knowledge & Current Affairs", "General Science", "Hindi & English", "Mathematics"],
      },
      {
        name: "Rajasthan Police Constable and SI",
        slug: "rajasthan-police-constable-and-si",
        description: "Rajasthan Police Constable & RPSC Sub-Inspector.",
        defaultDurationMinutes: 120,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: -0.25,
        subjects: ["Reasoning & Computer Knowledge", "General Knowledge & Science", "Rajasthan GK & Culture", "General Hindi"],
      },
      {
        name: "Delhi Police",
        slug: "delhi-police",
        description: "Delhi Police Constable (Executive) & Head Constable CBT.",
        defaultDurationMinutes: 90,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: -0.25,
        subjects: ["General Knowledge & Current Affairs", "Reasoning", "Numerical Ability", "Computer Fundamentals"],
      },
      {
        name: "MP Police Constable and SI",
        slug: "mp-police-constable-and-si",
        description: "MPESB Madhya Pradesh Police Constable & Sub-Inspector.",
        defaultDurationMinutes: 120,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: 0,
        subjects: ["General Knowledge & Logical Knowledge", "Intellectual Ability & Mental Aptitude", "Science & Simple Arithmetic"],
      },
      {
        name: "Haryana Police Constable and SI",
        slug: "haryana-police-constable-and-si",
        description: "HSSC Haryana Police Constable & Sub-Inspector recruitment.",
        defaultDurationMinutes: 90,
        defaultPositiveMarks: 0.95,
        defaultNegativeMarks: 0,
        subjects: ["General Studies & Haryana GK", "General Science", "Reasoning & Numerical Ability", "Computer Knowledge & Agriculture"],
      },
    ],
  },
  {
    name: "Teaching",
    slug: "teaching",
    description: "Central and state Teacher Eligibility Tests (Paper I & II).",
    orderIndex: 7,
    exams: [
      {
        name: "CTET",
        slug: "ctet",
        description: "CBSE Central Teacher Eligibility Test (Primary & Elementary).",
        defaultDurationMinutes: 150,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: 0,
        subjects: ["Child Development & Pedagogy", "Language I", "Language II", "Mathematics", "Environmental Studies / Science & Social Studies"],
      },
      {
        name: "State TETs",
        slug: "state-tets",
        description: "State-level Teacher Eligibility Tests (UPTET, REET, BTET, HTET, MPTET).",
        defaultDurationMinutes: 150,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: 0,
        subjects: ["Child Development & Pedagogy", "Language I", "Language II", "Mathematics & Science / Social Studies"],
      },
    ],
  },
  {
    name: "Entrance",
    slug: "entrance",
    description: "Central university & national undergraduate entrance examinations.",
    orderIndex: 8,
    exams: [
      {
        name: "CUET",
        slug: "cuet",
        description: "NTA Common University Entrance Test (Languages, Domain & General Test).",
        defaultDurationMinutes: 60,
        defaultPositiveMarks: 5,
        defaultNegativeMarks: -1,
        subjects: ["General Test", "English Language", "Physics", "Chemistry", "Mathematics", "Economics & Political Science"],
      },
    ],
  },
  {
    name: "State Government",
    slug: "state-government",
    description: "State revenue, administrative & Public Service Commission prelims.",
    orderIndex: 9,
    exams: [
      {
        name: "UP Lekhpal",
        slug: "up-lekhpal",
        description: "UPSSSC Rajasva Lekhpal Mains examination.",
        defaultDurationMinutes: 120,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: -0.25,
        subjects: ["General Hindi", "Mathematics", "General Knowledge", "Rural Development & Society"],
      },
      {
        name: "Patwari",
        slug: "patwari",
        description: "State Patwari & Revenue Officer recruitment examinations.",
        defaultDurationMinutes: 120,
        defaultPositiveMarks: 1,
        defaultNegativeMarks: -0.25,
        subjects: ["General Knowledge & State GK", "General Hindi", "Quantitative Aptitude & Reasoning", "Computer Knowledge & Management"],
      },
      {
        name: "State PSC Prelims",
        slug: "state-psc-prelims",
        description: "State PCS Preliminary General Studies & CSAT (UPPSC, BPSC, RAS, MPPSC).",
        defaultDurationMinutes: 120,
        defaultPositiveMarks: 2,
        defaultNegativeMarks: -0.66,
        subjects: ["General Studies (GS-I)", "CSAT (GS-II)", "History & Culture", "Polity, Economy & Geography", "General Science & Current Affairs"],
      },
    ],
  },
];

async function ensureExamCatalog(prisma) {
  // Batch-load existing categories and exams in 2 queries instead of ~75 sequential queries on startup
  const [existingCategories, existingExams] = await Promise.all([
    prisma.examCategory.findMany({
      select: { id: true, name: true, slug: true },
    }),
    prisma.exam.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        displayName: true,
        categoryId: true,
        description: true,
        defaultDurationMinutes: true,
        _count: { select: { subjects: true } },
      },
    }),
  ]);

  const categoryBySlug = new Map(
    existingCategories.filter((c) => c.slug).map((c) => [c.slug, c])
  );
  const categoryByName = new Map(existingCategories.map((c) => [c.name, c]));

  const examBySlug = new Map(
    existingExams.filter((e) => e.slug).map((e) => [e.slug, e])
  );
  const examByName = new Map(existingExams.map((e) => [e.name, e]));

  for (const catDef of CATALOG_CATEGORIES) {
    let category =
      categoryBySlug.get(catDef.slug) || categoryByName.get(catDef.name) || null;

    if (!category) {
      try {
        category = await prisma.examCategory.create({
          data: {
            name: catDef.name,
            slug: catDef.slug,
            description: catDef.description,
            orderIndex: catDef.orderIndex,
            isActive: true,
          },
          select: { id: true, name: true, slug: true },
        });
      } catch (err) {
        // Concurrent cold-start workers may race on unique slug/name; re-read idempotently
        if (err?.code !== "P2002") throw err;
        category = await prisma.examCategory.findFirst({
          where: { OR: [{ slug: catDef.slug }, { name: catDef.name }] },
          select: { id: true, name: true, slug: true },
        });
        if (!category) throw err;
      }
    } else if (category.slug !== catDef.slug) {
      category = await prisma.examCategory.update({
        where: { id: category.id },
        data: { slug: catDef.slug },
        select: { id: true, name: true, slug: true },
      });
    }

    for (let i = 0; i < catDef.exams.length; i++) {
      const exDef = catDef.exams[i];
      const namesToCheck = [exDef.name, ...(exDef.aliases || [])];

      let exam = examBySlug.get(exDef.slug) || null;
      if (!exam) {
        for (const n of namesToCheck) {
          if (examByName.has(n)) {
            exam = examByName.get(n);
            break;
          }
        }
      }

      if (!exam) {
        try {
          exam = await prisma.exam.create({
            data: {
              name: exDef.name,
              slug: exDef.slug,
              displayName: exDef.displayName || exDef.name,
              categoryId: category.id,
              description: exDef.description,
              isActive: true,
              defaultDurationMinutes: exDef.defaultDurationMinutes,
              defaultPositiveMarks: exDef.defaultPositiveMarks,
              defaultNegativeMarks: exDef.defaultNegativeMarks,
              orderIndex: i + 1,
            },
            select: {
              id: true,
              _count: { select: { subjects: true } },
            },
          });
        } catch (err) {
          // Concurrent cold-start workers may race on unique slug/name; re-read idempotently
          if (err?.code !== "P2002") throw err;
          exam = await prisma.exam.findFirst({
            where: { OR: [{ slug: exDef.slug }, { name: { in: namesToCheck } }] },
            select: {
              id: true,
              _count: { select: { subjects: true } },
            },
          });
          if (!exam) throw err;
        }
      } else {
        // Non-destructively backfill missing catalog links on legacy exams (e.g. existing "JEE Main")
        const patch = {};
        if (!exam.slug) patch.slug = exDef.slug;
        if (!exam.displayName) patch.displayName = exDef.displayName || exam.name;
        if (!exam.categoryId) patch.categoryId = category.id;
        if (!exam.description && exDef.description) patch.description = exDef.description;
        if (exam.name === "JEE Main" && exam.defaultDurationMinutes === 60) {
          patch.defaultDurationMinutes = 180;
        }
        if (Object.keys(patch).length > 0) {
          exam = await prisma.exam.update({
            where: { id: exam.id },
            data: patch,
            select: {
              id: true,
              _count: { select: { subjects: true } },
            },
          });
        }
      }

      // Only seed default subjects if this exam currently has zero subjects
      if ((exam._count?.subjects || 0) === 0 && Array.isArray(exDef.subjects)) {
        await prisma.examSubject.createMany({
          data: exDef.subjects.map((subName, idx) => ({
            examId: exam.id,
            name: subName,
            orderIndex: idx + 1,
            isActive: true,
          })),
          skipDuplicates: true,
        });
      }
    }
  }
}

module.exports = {
  CATALOG_CATEGORIES,
  ensureExamCatalog,
  slugify,
};
