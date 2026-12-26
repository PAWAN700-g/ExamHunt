#!/usr/bin/env node
/**
 * ExamHunt — One-Time Local Admin Bootstrap Script
 *
 * Safely promotes an existing registered user account (identified via
 * ADMIN_BOOTSTRAP_EMAIL environment variable) to the ADMIN role using the
 * configured Prisma/PostgreSQL connection.
 *
 * Security & Safety Guarantees:
 * - Local CLI script only (never mounted or exposed via Express or Next.js).
 * - Never hardcodes emails, passwords, tokens, JWT secrets, or DB credentials.
 * - Requires both `--confirm` CLI flag AND interactive typed confirmation ("PROMOTE").
 * - Verifies account existence and active status before modifying `role`.
 * - Idempotent / safe to rerun (exits cleanly if user is already ADMIN).
 * - Never logs passwords, password hashes, tokens, or secrets.
 *
 * Usage:
 *   PowerShell (Windows):
 *     $env:ADMIN_BOOTSTRAP_EMAIL="admin@example.com"
 *     npm --prefix backend run admin:bootstrap -- --confirm
 *     Remove-Item Env:ADMIN_BOOTSTRAP_EMAIL
 *
 *   Bash / macOS / Linux:
 *     ADMIN_BOOTSTRAP_EMAIL="admin@example.com" npm --prefix backend run admin:bootstrap -- --confirm
 */

const path = require("node:path");
const readline = require("node:readline");

require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
  quiet: true,
});

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function printUsage() {
  console.log(`
ExamHunt Local Admin Bootstrap
------------------------------
Promotes an existing registered account to ADMIN without modifying passwords,
existing students, exams, questions, attempts, or results.

Required environment variable:
  ADMIN_BOOTSTRAP_EMAIL   Email address of an already-registered ExamHunt user

Required confirmation:
  1. Pass the --confirm flag
  2. Type PROMOTE when prompted interactively

Examples:
  PowerShell:
    cd c:\\study\\ILoveStudyAPP\\backend
    $env:ADMIN_BOOTSTRAP_EMAIL="you@example.com"
    node scripts/bootstrap-admin.js --confirm
    Remove-Item Env:ADMIN_BOOTSTRAP_EMAIL

  Bash:
    ADMIN_BOOTSTRAP_EMAIL="you@example.com" node backend/scripts/bootstrap-admin.js --confirm
`);
}

const REQUIRED_CONFIRMATION_PHRASE = "PROMOTE";

function isValidConfirmationPhrase(input) {
  return String(input ?? "").trim() === REQUIRED_CONFIRMATION_PHRASE;
}

function askConfirmation(
  promptText,
  { input = process.stdin, output = process.stdout } = {}
) {
  const rl = readline.createInterface({
    input,
    output,
  });

  return new Promise((resolve) => {
    let settled = false;

    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    rl.on("close", () => finish(""));

    rl.question(promptText, (answer) => {
      const normalized = String(answer ?? "").trim();
      finish(normalized);
      rl.close();
    });
  });
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    printUsage();
    process.exit(0);
  }

  const hasConfirmFlag = args.includes("--confirm");
  const rawEmail = process.env.ADMIN_BOOTSTRAP_EMAIL;
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";

  if (!email || !EMAIL_REGEX.test(email)) {
    console.error(
      "Error: ADMIN_BOOTSTRAP_EMAIL environment variable must be set to a valid email address."
    );
    printUsage();
    process.exit(1);
  }

  if (!hasConfirmFlag) {
    console.error(
      `Aborted: Explicit confirmation flag "--confirm" is required before modifying role for ${email}.`
    );
    printUsage();
    process.exit(1);
  }

  // Load existing Prisma singleton using backend/.env DATABASE_URL
  const prisma = require("../src/lib/prisma");

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        password: true,
      },
    });

    if (!user) {
      console.error(
        `Error: No account found for "${email}". Please register the account normally via /login first.`
      );
      process.exitCode = 1;
      return;
    }

    if (!user.isActive) {
      console.error(
        `Error: Account "${user.email}" is currently deactivated (isActive=false). Refusing promotion.`
      );
      process.exitCode = 1;
      return;
    }

    const hasPassword = Boolean(user.password);
    if (!hasPassword) {
      console.error(
        `Error: Account "${user.email}" has no password credential configured for standard login. Refusing promotion.`
      );
      process.exitCode = 1;
      return;
    }

    if (user.role === "ADMIN" || user.role === "SUPER_ADMIN") {
      console.log(
        `No changes needed: Account "${user.email}" (id: ${user.id}) already has role ${user.role}.`
      );
      process.exitCode = 0;
      return;
    }

    console.log("");
    console.log("Target account verified in PostgreSQL:");
    console.log(`  Email        : ${user.email}`);
    console.log(`  User ID      : ${user.id}`);
    console.log(`  Current Role : ${user.role}`);
    console.log(`  Target Role  : ADMIN`);
    console.log("");

    const response = await askConfirmation(
      `Type "PROMOTE" to confirm granting ADMIN privileges to ${user.email}: `
    );

    if (!isValidConfirmationPhrase(response)) {
      console.error("Aborted: Confirmation phrase did not match \"PROMOTE\". Zero database changes were made.");
      process.exitCode = 1;
      return;
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { role: "ADMIN" },
      select: {
        id: true,
        email: true,
        role: true,
        updatedAt: true,
      },
    });

    console.log("");
    console.log("Admin role update complete:");
    console.log(`  Email          : ${updated.email}`);
    console.log(`  User ID        : ${updated.id}`);
    console.log(`  Resulting Role : ${updated.role}`);
    console.log(`  Updated At     : ${updated.updatedAt.toISOString()}`);
    console.log("");
    console.log("Next: Log out (if currently signed in) and sign in via /login to access /admin.");
  } finally {
    await (
      typeof prisma.closeDatabaseConnections === "function"
        ? prisma.closeDatabaseConnections()
        : prisma.$disconnect()
    ).catch(() => {});
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("Admin bootstrap failed:", err?.message || "Unexpected error");
    process.exit(1);
  });
}

module.exports = {
  REQUIRED_CONFIRMATION_PHRASE,
  isValidConfirmationPhrase,
  askConfirmation,
  main,
};
