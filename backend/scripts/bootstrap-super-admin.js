#!/usr/bin/env node
/**
 * ExamHunt — Explicit Super Admin Bootstrap Script
 *
 * Safely promotes an existing registered user account (identified via
 * SUPER_ADMIN_BOOTSTRAP_EMAIL or ADMIN_BOOTSTRAP_EMAIL) to SUPER_ADMIN.
 *
 * Security & Safety Guarantees:
 * - Local CLI script only (never mounted or exposed via Express or Next.js).
 * - Never hardcodes emails, passwords, tokens, JWT secrets, or DB credentials.
 * - Never auto-promotes accounts based solely on email address.
 * - Requires both `--confirm` CLI flag AND interactive typed confirmation ("PROMOTE SUPER_ADMIN").
 * - Atomically updates `role`, increments `tokenVersion`, and writes an `AdminAuditLog` entry.
 */

const path = require("node:path");
const { askConfirmation } = require("./bootstrap-admin");

require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
  quiet: true,
});

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REQUIRED_SUPER_CONFIRMATION_PHRASE = "PROMOTE SUPER_ADMIN";

function isValidSuperAdminConfirmationPhrase(input) {
  return String(input ?? "").trim() === REQUIRED_SUPER_CONFIRMATION_PHRASE;
}

function printUsage() {
  console.log(`
ExamHunt Local Super Admin Bootstrap
------------------------------------
Promotes an existing registered account to SUPER_ADMIN without modifying passwords
or unrelated database records.

Required environment variable:
  SUPER_ADMIN_BOOTSTRAP_EMAIL   Email address of the verified owner account
                                (falls back to ADMIN_BOOTSTRAP_EMAIL if unset)

Required confirmation:
  1. Pass the --confirm flag
  2. Type PROMOTE SUPER_ADMIN when prompted interactively

Example (PowerShell):
  cd c:\\study\\ILoveStudyAPP\\backend
  $env:SUPER_ADMIN_BOOTSTRAP_EMAIL="owner@example.com"
  node scripts/bootstrap-super-admin.js --confirm
  Remove-Item Env:SUPER_ADMIN_BOOTSTRAP_EMAIL
`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    printUsage();
    process.exit(0);
  }

  const hasConfirmFlag = args.includes("--confirm");
  const rawEmail =
    process.env.SUPER_ADMIN_BOOTSTRAP_EMAIL || process.env.ADMIN_BOOTSTRAP_EMAIL;
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";

  if (!email || !EMAIL_REGEX.test(email)) {
    console.error(
      "Error: SUPER_ADMIN_BOOTSTRAP_EMAIL must be set to a valid email address."
    );
    printUsage();
    process.exit(1);
  }

  if (!hasConfirmFlag) {
    console.error(
      `Aborted: Explicit confirmation flag "--confirm" is required before promoting ${email}.`
    );
    printUsage();
    process.exit(1);
  }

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
        `Error: No account found for "${email}". Please register the account via /login first.`
      );
      process.exitCode = 1;
      return;
    }

    if (!user.isActive) {
      console.error(
        `Error: Account "${user.email}" is deactivated (isActive=false). Refusing promotion.`
      );
      process.exitCode = 1;
      return;
    }

    if (!user.password) {
      console.error(
        `Error: Account "${user.email}" has no password credential configured. Refusing promotion.`
      );
      process.exitCode = 1;
      return;
    }

    if (user.role === "SUPER_ADMIN") {
      console.log(
        `No changes needed: Account "${user.email}" (id: ${user.id}) already has role SUPER_ADMIN.`
      );
      process.exitCode = 0;
      return;
    }

    console.log("");
    console.log("Target account verified in PostgreSQL:");
    console.log(`  Email        : ${user.email}`);
    console.log(`  User ID      : ${user.id}`);
    console.log(`  Current Role : ${user.role}`);
    console.log(`  Target Role  : SUPER_ADMIN`);
    console.log("");

    const response = await askConfirmation(
      `Type "PROMOTE SUPER_ADMIN" to confirm granting SUPER_ADMIN privileges to ${user.email}: `
    );

    if (!isValidSuperAdminConfirmationPhrase(response)) {
      console.error(
        'Aborted: Confirmation phrase did not match "PROMOTE SUPER_ADMIN". Zero database changes were made.'
      );
      process.exitCode = 1;
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextUser = await tx.user.update({
        where: { id: user.id },
        data: {
          role: "SUPER_ADMIN",
          tokenVersion: { increment: 1 },
        },
        select: {
          id: true,
          email: true,
          role: true,
          tokenVersion: true,
          updatedAt: true,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId: nextUser.id,
          adminEmail: nextUser.email || "super_admin",
          action: "BOOTSTRAP_SUPER_ADMIN",
          targetType: "User",
          targetId: nextUser.id,
          details: {
            actorId: nextUser.id,
            actorEmail: nextUser.email,
            targetId: nextUser.id,
            targetEmail: nextUser.email,
            previousRole: user.role,
            newRole: "SUPER_ADMIN",
            source: "cli-bootstrap",
            timestamp: new Date().toISOString(),
          },
        },
      });

      return nextUser;
    });

    console.log("");
    console.log("Super Admin role update complete:");
    console.log(`  Email          : ${updated.email}`);
    console.log(`  User ID        : ${updated.id}`);
    console.log(`  Resulting Role : ${updated.role}`);
    console.log(`  Token Version  : ${updated.tokenVersion}`);
    console.log(`  Updated At     : ${updated.updatedAt.toISOString()}`);
    console.log("");
    console.log(
      "Next: Sign in again via /login to obtain a fresh SUPER_ADMIN session for /admin."
    );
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
    console.error("Super Admin bootstrap failed:", err?.message || "Unexpected error");
    process.exit(1);
  });
}

module.exports = {
  REQUIRED_SUPER_CONFIRMATION_PHRASE,
  isValidSuperAdminConfirmationPhrase,
  main,
};
