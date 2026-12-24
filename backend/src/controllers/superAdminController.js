const prisma = require("../lib/prisma");
const redisClient = require("../config/redis");
const {
  parsePaginationParams,
  buildPaginationMeta,
} = require("../lib/pagination");

const VALID_ROLE_FILTERS = new Set(["ALL", "SUPER_ADMIN", "ADMIN", "STUDENT"]);
const ROLE_AUDIT_ACTIONS = [
  "PROMOTE_TO_ADMIN",
  "REVOKE_ADMIN",
  "BOOTSTRAP_SUPER_ADMIN",
  "BOOTSTRAP_ADMIN",
];

class RoleTransitionError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "RoleTransitionError";
    this.status = status;
  }
}

function serializeManagedUser(user) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.profiles?.fullName || "Student",
    targetExam: user.profiles?.targetExam || null,
    role: user.role,
    isActive: Boolean(user.isActive),
    hasPassword: Boolean(user.password),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

async function getRoleCounts() {
  const [superAdmins, admins, students] = await Promise.all([
    prisma.user.count({ where: { role: "SUPER_ADMIN" } }),
    prisma.user.count({ where: { role: "ADMIN" } }),
    prisma.user.count({ where: { role: "STUDENT" } }),
  ]);
  return {
    SUPER_ADMIN: superAdmins,
    ADMIN: admins,
    STUDENT: students,
    total: superAdmins + admins + students,
  };
}

exports.listAdmins = async (req, res) => {
  try {
    const [counts, adminUsers] = await Promise.all([
      getRoleCounts(),
      prisma.user.findMany({
        where: { role: { in: ["SUPER_ADMIN", "ADMIN"] } },
        orderBy: [{ role: "desc" }, { createdAt: "asc" }],
        select: {
          id: true,
          email: true,
          role: true,
          isActive: true,
          password: true,
          createdAt: true,
          updatedAt: true,
          profiles: {
            select: {
              fullName: true,
              targetExam: true,
            },
          },
        },
      }),
    ]);

    return res.json({
      counts,
      admins: adminUsers.map(serializeManagedUser),
    });
  } catch (error) {
    console.error("SuperAdmin List Admins Error:", error?.message || "Unknown error");
    return res.status(500).json({ error: "Failed to load administrator accounts." });
  }
};

exports.listUsers = async (req, res) => {
  try {
    const paging = parsePaginationParams(req.query);
    if (paging.error) {
      return res.status(400).json({ error: paging.error });
    }

    const rawSearch =
      typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    const rawRole =
      typeof req.query.role === "string" && req.query.role.trim()
        ? req.query.role.trim().toUpperCase()
        : "ALL";

    if (!VALID_ROLE_FILTERS.has(rawRole)) {
      return res.status(400).json({ error: "Invalid role filter." });
    }

    const where = {};
    if (rawRole !== "ALL") {
      where.role = rawRole;
    }
    if (rawSearch) {
      where.OR = [
        { email: { contains: rawSearch, mode: "insensitive" } },
        { profiles: { is: { fullName: { contains: rawSearch, mode: "insensitive" } } } },
      ];
    }

    const [counts, total, users] = await Promise.all([
      getRoleCounts(),
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: [{ role: "desc" }, { createdAt: "desc" }],
        skip: paging.skip,
        take: paging.take,
        select: {
          id: true,
          email: true,
          role: true,
          isActive: true,
          password: true,
          createdAt: true,
          updatedAt: true,
          profiles: {
            select: {
              fullName: true,
              targetExam: true,
            },
          },
        },
      }),
    ]);

    return res.json({
      counts,
      users: users.map(serializeManagedUser),
      pagination: buildPaginationMeta({
        page: paging.page,
        limit: paging.limit,
        total,
      }),
    });
  } catch (error) {
    console.error("SuperAdmin List Users Error:", error?.message || "Unknown error");
    return res.status(500).json({ error: "Failed to load user directory." });
  }
};

async function executeRoleTransition({
  req,
  res,
  expectedCurrentRole,
  nextRole,
  actionName,
  successMessage,
}) {
  try {
    const targetUserId =
      typeof req.params.userId === "string" ? req.params.userId.trim() : "";
    if (!targetUserId || targetUserId.length > 64) {
      return res.status(400).json({ error: "Valid userId parameter is required." });
    }

    if (targetUserId === req.user.userId) {
      return res.status(403).json({
        error:
          expectedCurrentRole === "ADMIN"
            ? "Self-demotion is not permitted."
            : "You cannot modify your own account role through this endpoint.",
      });
    }

    const updatedUser = await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: targetUserId },
        select: {
          id: true,
          email: true,
          role: true,
          isActive: true,
          password: true,
          profiles: { select: { fullName: true } },
        },
      });

      if (!target) {
        throw new RoleTransitionError(404, "Target user account not found.");
      }

      if (target.role === "SUPER_ADMIN") {
        throw new RoleTransitionError(
          403,
          "Protected Super Admin accounts cannot be modified or demoted."
        );
      }

      if (expectedCurrentRole === "STUDENT" && !target.isActive) {
        throw new RoleTransitionError(
          400,
          "Deactivated accounts cannot be promoted to Administrator."
        );
      }

      if (expectedCurrentRole === "STUDENT" && !target.password) {
        throw new RoleTransitionError(
          400,
          "Accounts without password credentials cannot be promoted to Administrator."
        );
      }

      if (target.role === nextRole) {
        throw new RoleTransitionError(
          409,
          nextRole === "ADMIN"
            ? "This user already has Administrator access."
            : "This user already has the Student role."
        );
      }

      if (target.role !== expectedCurrentRole) {
        throw new RoleTransitionError(
          400,
          `Account role ${target.role} is not eligible for this transition.`
        );
      }

      // Defense-in-depth invariant: ensure at least one active Super Admin exists
      const activeSuperAdmins = await tx.user.count({
        where: { role: "SUPER_ADMIN", isActive: true },
      });
      if (activeSuperAdmins < 1) {
        throw new RoleTransitionError(
          409,
          "Cannot modify roles when no active Super Admin exists."
        );
      }

      const conditionalWhere = {
        id: target.id,
        role: expectedCurrentRole,
        ...(expectedCurrentRole === "STUDENT" ? { isActive: true } : {}),
      };

      const updateResult = await tx.user.updateMany({
        where: conditionalWhere,
        data: {
          role: nextRole,
          tokenVersion: { increment: 1 },
        },
      });

      if (updateResult.count !== 1) {
        throw new RoleTransitionError(
          409,
          "Account role or status changed concurrently. Please refresh and try again."
        );
      }

      const refreshed = await tx.user.findUnique({
        where: { id: target.id },
        select: {
          id: true,
          email: true,
          role: true,
          isActive: true,
          password: true,
          createdAt: true,
          updatedAt: true,
          profiles: {
            select: {
              fullName: true,
              targetExam: true,
            },
          },
        },
      });

      const changedAt = new Date().toISOString();
      await tx.adminAuditLog.create({
        data: {
          adminId: req.user.userId,
          adminEmail: req.user.email || "super_admin",
          action: actionName,
          targetType: "User",
          targetId: target.id,
          details: {
            actorId: req.user.userId,
            actorEmail: req.user.email,
            targetId: target.id,
            targetEmail: target.email,
            targetName: target.profiles?.fullName || null,
            previousRole: expectedCurrentRole,
            newRole: nextRole,
            timestamp: changedAt,
          },
        },
      });

      await redisClient.revokeAllUserTokensBefore(target.id, Date.now());
      return refreshed;
    });

    return res.json({
      message: successMessage,
      user: serializeManagedUser(updatedUser),
    });
  } catch (error) {
    if (error instanceof RoleTransitionError) {
      return res.status(error.status).json({ error: error.message });
    }
    if (error?.name === "RedisUnavailableError" || error?.status === 503) {
      return res.status(503).json({
        error: "Session revocation service unavailable. Role change was rolled back.",
      });
    }
    console.error("SuperAdmin Role Transition Error:", error?.message || "Unknown error");
    return res.status(500).json({ error: "Failed to update user role." });
  }
}

exports.promoteToAdmin = (req, res) =>
  executeRoleTransition({
    req,
    res,
    expectedCurrentRole: "STUDENT",
    nextRole: "ADMIN",
    actionName: "PROMOTE_TO_ADMIN",
    successMessage: "Student promoted to Administrator. Active sessions have been logged out.",
  });

exports.demoteToStudent = (req, res) =>
  executeRoleTransition({
    req,
    res,
    expectedCurrentRole: "ADMIN",
    nextRole: "STUDENT",
    actionName: "REVOKE_ADMIN",
    successMessage: "Administrator privileges revoked. Active sessions have been logged out.",
  });

exports.listRoleAuditLogs = async (req, res) => {
  try {
    const paging = parsePaginationParams(req.query);
    if (paging.error) {
      return res.status(400).json({ error: paging.error });
    }

    const where = { action: { in: ROLE_AUDIT_ACTIONS } };
    const [total, logs] = await Promise.all([
      prisma.adminAuditLog.count({ where }),
      prisma.adminAuditLog.findMany({
        where,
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
    console.error("SuperAdmin Audit Logs Error:", error?.message || "Unknown error");
    return res.status(500).json({ error: "Failed to load role-change audit history." });
  }
};
