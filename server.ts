import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { GoogleGenAI } from "@google/genai";
import type {
  BreakdownCategory,
  BreakdownPriority,
  BreakdownStatus,
  MachineStatus,
  MaintenanceFrequency,
  MaintenanceScheduleStatus,
  ProductionStatus,
  TechnicianAvailability,
  UserProfile,
  UserRole,
  WorkOrderStatus,
} from "./src/types/factory.ts";
import {
  addBreakdownRecord,
  addInventoryItemRecord,
  addMachineRecord,
  addMaintenanceScheduleRecord,
  addProductionRunRecord,
  addTechnicianRecord,
  addWorkOrderRecord,
  adminCreateUser,
  adminIssueResetCode,
  adminUpdateUser,
  authenticateUser,
  bootstrapFirstAdmin,
  changeOwnPassword,
  createDatabaseBackup,
  deleteBreakdownRecord,
  deleteInventoryItemRecord,
  deleteMachineRecord,
  deleteMaintenanceScheduleRecord,
  deleteProductionRunRecord,
  deleteTechnicianRecord,
  deleteWorkOrderRecord,
  getAuthStatus,
  getDatabaseBackupPayload,
  getFactoryState,
  issueStockRecord,
  listAllUsers,
  listAuditLogs,
  listDatabaseBackups,
  listUserSessions,
  receiveStockRecord,
  registerUser,
  resetDemoDatabase,
  resetPasswordWithVerification,
  restoreFromBackupId,
  restoreFromUploadedPayload,
  revokeOtherSessions,
  revokeSessionById,
  updateBreakdownStatusRecord,
  updateInventoryItemRecord,
  updateMachineRecord,
  updateMachineStatusRecord,
  updateMaintenanceScheduleRecord,
  updateProductionRunRecord,
  updateSettingsRecord,
  updateTechnicianAvailabilityRecord,
  updateTechnicianRecord,
  updateWorkOrderRecord,
  updateWorkOrderStatusRecord,
  verifySessionToken,
  writeAuditLog,
} from "./server/db.ts";
import {
  checkRateLimit,
  isValidEmail,
  isValidUserRole,
  normalizeEmail,
  sanitizeString,
  validatePasswordStrength,
} from "./server/security.ts";

const aiClient = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    })
  : null;

interface AuthenticatedRequest extends Request {
  authUser?: UserProfile;
  authSessionId?: string;
}

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (!header || typeof header !== "string") return "";
  if (!header.startsWith("Bearer ")) return "";
  return header.slice(7).trim();
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  const verified = verifySessionToken(token);
  if (!verified) {
    res.status(401).json({ error: "Authentication required or session expired." });
    return;
  }
  req.authUser = verified.user;
  req.authSessionId = verified.sessionId;
  next();
}

function requireRoles(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      writeAuditLog({
        userId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: "ACCESS_DENIED",
        resourceType: "API",
        resourceId: `${req.method} ${req.path}`,
        details: `Role ${user.role} blocked from ${req.method} ${req.originalUrl}.`,
        status: "DENIED",
      });
      res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(" or ")}.`,
      });
      return;
    }
    next();
  };
}

function getClientKey(req: Request, bucket: string): string {
  const forwarded = req.headers["x-forwarded-for"];
  const ip =
    (typeof forwarded === "string" ? forwarded.split(",")[0].trim() : "") ||
    req.ip ||
    "local";
  return `${bucket}:${ip}`;
}

function isMachineStatus(val: unknown): val is MachineStatus {
  return (
    val === "Running" ||
    val === "Idle" ||
    val === "Maintenance" ||
    val === "Breakdown"
  );
}

function isBreakdownCategory(val: unknown): val is BreakdownCategory {
  return (
    val === "Motor" ||
    val === "Electrical" ||
    val === "Mechanical" ||
    val === "Other"
  );
}

function isPriority(val: unknown): val is BreakdownPriority {
  return (
    val === "Critical" ||
    val === "High" ||
    val === "Medium" ||
    val === "Low"
  );
}

function isBreakdownStatus(val: unknown): val is BreakdownStatus {
  return val === "Open" || val === "In Progress" || val === "Resolved";
}

function isWorkOrderStatus(val: unknown): val is WorkOrderStatus {
  return val === "Pending" || val === "In Progress" || val === "Completed";
}

function isTechnicianAvailability(val: unknown): val is TechnicianAvailability {
  return val === "Available" || val === "Busy" || val === "Off Duty";
}

function isProductionStatus(val: unknown): val is ProductionStatus {
  return (
    val === "Scheduled" ||
    val === "In Progress" ||
    val === "Completed" ||
    val === "Halted"
  );
}

function isMaintenanceFrequency(val: unknown): val is MaintenanceFrequency {
  return (
    val === "Daily" ||
    val === "Weekly" ||
    val === "Monthly" ||
    val === "Quarterly"
  );
}

function isMaintenanceScheduleStatus(
  val: unknown
): val is MaintenanceScheduleStatus {
  return (
    val === "Scheduled" ||
    val === "Due Soon" ||
    val === "Overdue" ||
    val === "Completed"
  );
}

function handleRouteError(res: Response, err: unknown, status = 400): void {
  const msg =
    err instanceof Error && err.message
      ? err.message
      : "Unable to complete request.";
  res.status(status).json({ error: msg });
}

async function createApp() {
  const app = express();
  app.set("trust proxy", true);
  app.disable("x-powered-by");

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  app.use(express.json({ limit: "2mb" }));

  // ---------------- HEALTH & AUTH ROUTES ----------------

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, database: "sqlite", timestamp: new Date().toISOString() });
  });

  app.get("/api/auth/status", (_req, res) => {
    res.json(getAuthStatus());
  });

  app.post("/api/auth/bootstrap-admin", (req, res) => {
    if (!checkRateLimit(getClientKey(req, "bootstrap"), 15)) {
      res.status(429).json({ error: "Too many setup attempts. Please wait." });
      return;
    }
    try {
      const name = sanitizeString(req.body?.name, 100);
      const email = normalizeEmail(req.body?.email);
      const password = String(req.body?.password ?? "");
      const recoveryPhrase = sanitizeString(req.body?.recoveryPhrase, 120);
      const passcode = sanitizeString(req.body?.passcode, 256);

      if (!name) {
        res.status(400).json({ error: "Full name is required." });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: "Please enter a valid email address." });
        return;
      }
      const pwError = validatePasswordStrength(password);
      if (pwError) {
        res.status(400).json({ error: pwError });
        return;
      }
      if (recoveryPhrase.length < 4) {
        res.status(400).json({
          error: "Recovery phrase must be at least 4 characters.",
        });
        return;
      }

      const result = bootstrapFirstAdmin({
        name,
        email,
        password,
        recoveryPhrase,
        passcode: passcode || undefined,
      });
      res.status(201).json(result);
    } catch (err) {
      handleRouteError(res, err, 400);
    }
  });

  app.post("/api/auth/login", (req, res) => {
    if (!checkRateLimit(getClientKey(req, "login"), 25)) {
      res.status(429).json({
        error: "Too many sign-in attempts. Please wait a few minutes.",
      });
      return;
    }
    try {
      const email = normalizeEmail(req.body?.email);
      const password = String(req.body?.password ?? "");
      if (!isValidEmail(email) || !password) {
        res
          .status(400)
          .json({ error: "Valid email and password are required." });
        return;
      }
      const auth = authenticateUser(email, password);
      if (!auth) {
        res.status(401).json({ error: "Invalid email or password." });
        return;
      }
      res.json(auth);
    } catch (err) {
      handleRouteError(res, err, 403);
    }
  });

  app.post("/api/auth/register", (req, res) => {
    if (!checkRateLimit(getClientKey(req, "register"), 20)) {
      res.status(429).json({ error: "Too many registration attempts." });
      return;
    }
    try {
      const name = sanitizeString(req.body?.name, 100);
      const email = normalizeEmail(req.body?.email);
      const password = String(req.body?.password ?? "");
      const recoveryPhrase = sanitizeString(req.body?.recoveryPhrase, 120);
      const role = req.body?.role;
      const technicianId = sanitizeString(req.body?.technicianId, 60);

      if (!name) {
        res.status(400).json({ error: "Full name is required." });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: "Please enter a valid email address." });
        return;
      }
      const pwError = validatePasswordStrength(password);
      if (pwError) {
        res.status(400).json({ error: pwError });
        return;
      }
      if (recoveryPhrase.length < 4) {
        res.status(400).json({
          error: "Recovery phrase must be at least 4 characters.",
        });
        return;
      }
      if (
        role !== "FACTORY_MANAGER" &&
        role !== "TECHNICIAN" &&
        role !== "INVENTORY_MANAGER"
      ) {
        res.status(400).json({
          error:
            "Public registration supports Factory Manager, Technician, or Inventory Manager roles.",
        });
        return;
      }

      const result = registerUser({
        name,
        email,
        password,
        recoveryPhrase,
        role,
        technicianId: technicianId || undefined,
      });
      res.status(201).json(result);
    } catch (err) {
      handleRouteError(res, err, 400);
    }
  });

  app.post("/api/auth/reset-password", (req, res) => {
    if (!checkRateLimit(getClientKey(req, "reset"), 20)) {
      res.status(429).json({ error: "Too many reset attempts." });
      return;
    }
    try {
      const email = normalizeEmail(req.body?.email);
      const recoveryPhrase = sanitizeString(req.body?.recoveryPhrase, 120);
      const resetCode = sanitizeString(req.body?.resetCode, 60);
      const newPassword = String(req.body?.newPassword ?? "");

      if (!isValidEmail(email)) {
        res.status(400).json({ error: "Please enter a valid email address." });
        return;
      }
      if (!recoveryPhrase && !resetCode) {
        res.status(400).json({
          error: "Provide your recovery phrase or an administrator reset code.",
        });
        return;
      }
      const pwError = validatePasswordStrength(newPassword);
      if (pwError) {
        res.status(400).json({ error: pwError });
        return;
      }

      resetPasswordWithVerification({
        email,
        recoveryPhrase,
        resetCode,
        newPassword,
      });
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err, 400);
    }
  });

  app.get("/api/auth/me", requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const sessions = listUserSessions(user.id, req.authSessionId!);
    res.json({ user, sessions });
  });

  app.post(
    "/api/auth/change-password",
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      try {
        const currentPassword = String(req.body?.currentPassword ?? "");
        const newPassword = String(req.body?.newPassword ?? "");
        if (!currentPassword) {
          res.status(400).json({ error: "Current password is required." });
          return;
        }
        const pwError = validatePasswordStrength(newPassword);
        if (pwError) {
          res.status(400).json({ error: pwError });
          return;
        }
        changeOwnPassword(req.authUser!, currentPassword, newPassword);
        res.json({ ok: true });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.post(
    "/api/auth/logout",
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      revokeSessionById(req.authSessionId!, req.authUser!, "AUTH_LOGOUT");
      res.json({ ok: true });
    }
  );

  app.post(
    "/api/auth/sessions/revoke-others",
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const revokedCount = revokeOtherSessions(
        req.authSessionId!,
        req.authUser!
      );
      res.json({ ok: true, revokedCount });
    }
  );

  app.post(
    "/api/auth/sessions/:id/revoke",
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const ok = revokeSessionById(req.params.id, req.authUser!);
      if (!ok) {
        res.status(404).json({ error: "Session not found." });
        return;
      }
      res.json({ ok: true });
    }
  );

  // ---------------- FACTORY STATE ----------------

  app.get("/api/factory/state", requireAuth, (_req, res) => {
    res.json(getFactoryState());
  });

  // ---------------- MACHINES ----------------

  app.post(
    "/api/machines",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        const assetCode = sanitizeString(req.body?.assetCode, 30).toUpperCase();
        const name = sanitizeString(req.body?.name, 80);
        const category = sanitizeString(req.body?.category, 60, "Machining");
        const location = sanitizeString(req.body?.location, 80, "Bay A");
        const model = sanitizeString(req.body?.model, 80, "Industrial Unit");
        const status = isMachineStatus(req.body?.status)
          ? req.body.status
          : "Running";

        if (!assetCode || !name) {
          res
            .status(400)
            .json({ error: "Machine ID and Machine Name are required." });
          return;
        }

        const created = addMachineRecord(
          {
            assetCode,
            name,
            category,
            location,
            line: sanitizeString(req.body?.line, 80, location),
            model,
            status,
            runtimeHours: Math.max(0, Number(req.body?.runtimeHours) || 0),
            temperatureC: Number(req.body?.temperatureC) || 45,
            utilizationPct: status === "Running" ? 85 : 0,
            lastServiced:
              sanitizeString(req.body?.lastServiced, 20) ||
              new Date().toISOString().slice(0, 10),
          },
          req.authUser!
        );
        res.status(201).json({ machine: created, state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.patch(
    "/api/machines/:id/status",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        const status = req.body?.status;
        if (!isMachineStatus(status)) {
          res.status(400).json({ error: "Invalid machine status." });
          return;
        }
        updateMachineStatusRecord(req.params.id, status, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.patch(
    "/api/machines/:id",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        const updates: Record<string, unknown> = {};
        if (req.body?.assetCode !== undefined) {
          updates.assetCode = sanitizeString(req.body.assetCode, 30).toUpperCase();
        }
        if (req.body?.name !== undefined) {
          const n = sanitizeString(req.body.name, 80);
          if (!n) {
            res.status(400).json({ error: "Machine name cannot be empty." });
            return;
          }
          updates.name = n;
        }
        if (req.body?.category !== undefined) {
          updates.category = sanitizeString(req.body.category, 60);
        }
        if (req.body?.location !== undefined) {
          const loc = sanitizeString(req.body.location, 80);
          updates.location = loc;
          updates.line = loc;
        }
        if (req.body?.model !== undefined) {
          updates.model = sanitizeString(req.body.model, 80);
        }
        if (req.body?.status !== undefined) {
          if (!isMachineStatus(req.body.status)) {
            res.status(400).json({ error: "Invalid machine status." });
            return;
          }
          updates.status = req.body.status;
        }

        updateMachineRecord(req.params.id, updates, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.delete(
    "/api/machines/:id",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        deleteMachineRecord(req.params.id, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  // ---------------- BREAKDOWNS ----------------

  app.post(
    "/api/breakdowns",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER", "TECHNICIAN"),
    (req: AuthenticatedRequest, res) => {
      try {
        const machine = sanitizeString(req.body?.machine, 80);
        const issue = sanitizeString(req.body?.issue, 160);
        const category = req.body?.category;
        const priority = req.body?.priority;
        const downtimeHours = Math.max(
          0.1,
          Number(req.body?.downtimeHours) || 1
        );
        const notes = sanitizeString(req.body?.notes, 500);
        const assignee = sanitizeString(req.body?.assignee, 80);

        if (!machine || !issue) {
          res
            .status(400)
            .json({ error: "Machine and issue summary are required." });
          return;
        }
        if (!isBreakdownCategory(category) || !isPriority(priority)) {
          res
            .status(400)
            .json({ error: "Invalid breakdown category or priority." });
          return;
        }

        addBreakdownRecord(
          {
            machine,
            issue,
            category,
            priority,
            downtimeHours,
            notes: notes || undefined,
            createWorkOrder:
              req.body?.createWorkOrder === undefined
                ? undefined
                : Boolean(req.body.createWorkOrder),
            assignee: assignee || undefined,
          },
          req.authUser!
        );
        res.status(201).json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.patch(
    "/api/breakdowns/:id/status",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER", "TECHNICIAN"),
    (req: AuthenticatedRequest, res) => {
      try {
        const status = req.body?.status;
        if (!isBreakdownStatus(status)) {
          res.status(400).json({ error: "Invalid breakdown status." });
          return;
        }
        const note = sanitizeString(req.body?.note, 400);
        updateBreakdownStatusRecord(
          req.params.id,
          status,
          note || undefined,
          req.authUser!
        );
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.delete(
    "/api/breakdowns/:id",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        deleteBreakdownRecord(req.params.id, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  // ---------------- WORK ORDERS ----------------

  app.post(
    "/api/work-orders",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        const machine = sanitizeString(req.body?.machine, 80);
        const title = sanitizeString(req.body?.title, 180);
        const description = sanitizeString(req.body?.description, 500);
        const assignee = sanitizeString(req.body?.assignee, 80, "Unassigned");
        const technicianId = sanitizeString(req.body?.technicianId, 60);
        const priority = isPriority(req.body?.priority)
          ? req.body.priority
          : "Medium";
        const status = isWorkOrderStatus(req.body?.status)
          ? req.body.status
          : "Pending";
        const dueDate =
          sanitizeString(req.body?.dueDate, 20) ||
          new Date().toISOString().slice(0, 10);
        const estimatedHours = Math.max(
          0.5,
          Number(req.body?.estimatedHours) || 1
        );

        if (!machine || !title) {
          res
            .status(400)
            .json({ error: "Machine and work order title are required." });
          return;
        }

        const workOrder = addWorkOrderRecord(
          {
            machine,
            title,
            description: description || undefined,
            assignee,
            technicianId: technicianId || undefined,
            priority,
            status,
            dueDate,
            estimatedHours,
          },
          req.authUser!
        );
        res.status(201).json({ workOrder, state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.patch(
    "/api/work-orders/:id/status",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER", "TECHNICIAN"),
    (req: AuthenticatedRequest, res) => {
      try {
        const status = req.body?.status;
        if (!isWorkOrderStatus(status)) {
          res.status(400).json({ error: "Invalid work order status." });
          return;
        }
        updateWorkOrderStatusRecord(req.params.id, status, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        const isDenied =
          err instanceof Error && err.message.startsWith("Permission denied");
        handleRouteError(res, err, isDenied ? 403 : 400);
      }
    }
  );

  app.patch(
    "/api/work-orders/:id",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        const updates: Record<string, unknown> = {};
        if (req.body?.machine !== undefined) {
          updates.machine = sanitizeString(req.body.machine, 80);
        }
        if (req.body?.title !== undefined) {
          const t = sanitizeString(req.body.title, 180);
          if (!t) {
            res.status(400).json({ error: "Title cannot be empty." });
            return;
          }
          updates.title = t;
        }
        if (req.body?.description !== undefined) {
          updates.description = sanitizeString(req.body.description, 500) || undefined;
        }
        if (req.body?.assignee !== undefined) {
          updates.assignee = sanitizeString(req.body.assignee, 80, "Unassigned");
        }
        if (req.body?.technicianId !== undefined) {
          updates.technicianId = sanitizeString(req.body.technicianId, 60) || undefined;
        }
        if (req.body?.priority !== undefined) {
          if (!isPriority(req.body.priority)) {
            res.status(400).json({ error: "Invalid priority." });
            return;
          }
          updates.priority = req.body.priority;
        }
        if (req.body?.dueDate !== undefined) {
          updates.dueDate = sanitizeString(req.body.dueDate, 20);
        }
        if (req.body?.estimatedHours !== undefined) {
          updates.estimatedHours = Math.max(
            0.5,
            Number(req.body.estimatedHours) || 1
          );
        }

        updateWorkOrderRecord(req.params.id, updates, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.delete(
    "/api/work-orders/:id",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        deleteWorkOrderRecord(req.params.id, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  // ---------------- TECHNICIANS ----------------

  app.post(
    "/api/technicians",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        const name = sanitizeString(req.body?.name, 80);
        const techCode = sanitizeString(req.body?.techCode, 20).toUpperCase();
        const role = sanitizeString(
          req.body?.role,
          80,
          "Maintenance Technician"
        );
        const skills = Array.isArray(req.body?.skills)
          ? req.body.skills
              .map((s: unknown) => sanitizeString(s, 50))
              .filter(Boolean)
          : ["General Maintenance"];
        const availability = isTechnicianAvailability(req.body?.availability)
          ? req.body.availability
          : "Available";
        const shift = sanitizeString(
          req.body?.shift,
          60,
          "Shift A · 06:00–14:00"
        );
        const contact = sanitizeString(req.body?.contact, 40, "ext. 4100");

        if (!name) {
          res.status(400).json({ error: "Technician name is required." });
          return;
        }

        const technician = addTechnicianRecord(
          {
            techCode: techCode || undefined,
            name,
            role,
            skills: skills.length > 0 ? skills : ["General Maintenance"],
            availability,
            shift,
            contact,
          },
          req.authUser!
        );
        res.status(201).json({ technician, state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.patch(
    "/api/technicians/:id/availability",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER", "TECHNICIAN"),
    (req: AuthenticatedRequest, res) => {
      try {
        const availability = req.body?.availability;
        if (!isTechnicianAvailability(availability)) {
          res.status(400).json({ error: "Invalid availability status." });
          return;
        }
        updateTechnicianAvailabilityRecord(
          req.params.id,
          availability,
          req.authUser!
        );
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.patch(
    "/api/technicians/:id",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        const updates: Record<string, unknown> = {};
        if (req.body?.techCode !== undefined) {
          updates.techCode = sanitizeString(req.body.techCode, 20).toUpperCase();
        }
        if (req.body?.name !== undefined) {
          const n = sanitizeString(req.body.name, 80);
          if (!n) {
            res.status(400).json({ error: "Technician name cannot be empty." });
            return;
          }
          updates.name = n;
        }
        if (req.body?.role !== undefined) {
          updates.role = sanitizeString(req.body.role, 80);
        }
        if (Array.isArray(req.body?.skills)) {
          updates.skills = req.body.skills
            .map((s: unknown) => sanitizeString(s, 50))
            .filter(Boolean);
        }
        if (req.body?.availability !== undefined) {
          if (!isTechnicianAvailability(req.body.availability)) {
            res.status(400).json({ error: "Invalid availability status." });
            return;
          }
          updates.availability = req.body.availability;
        }
        if (req.body?.shift !== undefined) {
          updates.shift = sanitizeString(req.body.shift, 60);
        }
        if (req.body?.contact !== undefined) {
          updates.contact = sanitizeString(req.body.contact, 40);
        }

        updateTechnicianRecord(req.params.id, updates, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.delete(
    "/api/technicians/:id",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        deleteTechnicianRecord(req.params.id, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  // ---------------- INVENTORY & STOCK ----------------

  app.post(
    "/api/inventory",
    requireAuth,
    requireRoles("ADMIN", "INVENTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        const sku = sanitizeString(req.body?.sku, 30).toUpperCase();
        const name = sanitizeString(req.body?.name, 120);
        const category = sanitizeString(req.body?.category, 60, "Mechanical");
        const compatibleMachine = sanitizeString(
          req.body?.compatibleMachine,
          80,
          "Universal / Floor Fleet"
        );
        const supplier = sanitizeString(
          req.body?.supplier,
          100,
          "Grainger Industrial"
        );
        const quantity = Math.max(0, Math.floor(Number(req.body?.quantity) || 0));
        const reorderLevel = Math.max(
          1,
          Math.floor(Number(req.body?.reorderLevel) || 2)
        );
        const unitCostUsd = Math.max(1, Number(req.body?.unitCostUsd) || 50);

        if (!name) {
          res.status(400).json({ error: "Part name is required." });
          return;
        }

        const item = addInventoryItemRecord(
          {
            sku: sku || undefined,
            name,
            category,
            compatibleMachine,
            supplier,
            quantity,
            reorderLevel,
            unitCostUsd,
          },
          req.authUser!
        );
        res.status(201).json({ item, state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.patch(
    "/api/inventory/:id",
    requireAuth,
    requireRoles("ADMIN", "INVENTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        const updates: Record<string, unknown> = {};
        if (req.body?.sku !== undefined) {
          updates.sku = sanitizeString(req.body.sku, 30).toUpperCase();
        }
        if (req.body?.name !== undefined) {
          const n = sanitizeString(req.body.name, 120);
          if (!n) {
            res.status(400).json({ error: "Part name cannot be empty." });
            return;
          }
          updates.name = n;
        }
        if (req.body?.category !== undefined) {
          updates.category = sanitizeString(req.body.category, 60);
        }
        if (req.body?.compatibleMachine !== undefined) {
          updates.compatibleMachine = sanitizeString(
            req.body.compatibleMachine,
            80
          );
        }
        if (req.body?.supplier !== undefined) {
          updates.supplier = sanitizeString(req.body.supplier, 100);
        }
        if (req.body?.quantity !== undefined) {
          updates.quantity = Math.max(0, Math.floor(Number(req.body.quantity)));
        }
        if (req.body?.reorderLevel !== undefined) {
          updates.reorderLevel = Math.max(
            1,
            Math.floor(Number(req.body.reorderLevel))
          );
        }
        if (req.body?.unitCostUsd !== undefined) {
          updates.unitCostUsd = Math.max(1, Number(req.body.unitCostUsd));
        }

        updateInventoryItemRecord(req.params.id, updates, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.delete(
    "/api/inventory/:id",
    requireAuth,
    requireRoles("ADMIN", "INVENTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        deleteInventoryItemRecord(req.params.id, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.post(
    "/api/inventory/receive",
    requireAuth,
    requireRoles("ADMIN", "INVENTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        const partId = sanitizeString(req.body?.partId, 80);
        const quantity = Number(req.body?.quantity);
        const performedBy = sanitizeString(req.body?.performedBy, 80);
        const note = sanitizeString(req.body?.note, 300);
        if (!partId) {
          res.status(400).json({ error: "Part ID is required." });
          return;
        }
        receiveStockRecord(
          {
            partId,
            quantity,
            performedBy: performedBy || undefined,
            note: note || undefined,
          },
          req.authUser!
        );
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.post(
    "/api/inventory/issue",
    requireAuth,
    requireRoles("ADMIN", "INVENTORY_MANAGER", "TECHNICIAN"),
    (req: AuthenticatedRequest, res) => {
      try {
        const partId = sanitizeString(req.body?.partId, 80);
        const quantity = Number(req.body?.quantity);
        const workOrderId = sanitizeString(req.body?.workOrderId, 80);
        const performedBy = sanitizeString(req.body?.performedBy, 80);
        const note = sanitizeString(req.body?.note, 300);

        if (!partId) {
          res.status(400).json({ error: "Part ID is required." });
          return;
        }
        if (req.authUser!.role === "TECHNICIAN" && !workOrderId) {
          res.status(400).json({
            error: "Technicians must link part issuance to an assigned work order.",
          });
          return;
        }

        issueStockRecord(
          {
            partId,
            quantity,
            workOrderId: workOrderId || undefined,
            performedBy: performedBy || undefined,
            note: note || undefined,
          },
          req.authUser!
        );
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  // ---------------- SETTINGS ----------------

  app.patch(
    "/api/settings",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        // Only ADMIN can update facility configuration; FACTORY_MANAGER may dismiss demo banner
        const partial: Record<string, unknown> = {};
        if (req.body?.demoBannerDismissed !== undefined) {
          partial.demoBannerDismissed = Boolean(req.body.demoBannerDismissed);
        }
        if (req.authUser!.role === "ADMIN") {
          if (req.body?.facilityName !== undefined) {
            partial.facilityName = sanitizeString(req.body.facilityName, 120);
          }
          if (req.body?.plantManager !== undefined) {
            partial.plantManager = sanitizeString(req.body.plantManager, 80);
          }
          if (req.body?.shiftSchedule !== undefined) {
            partial.shiftSchedule = sanitizeString(req.body.shiftSchedule, 100);
          }
          if (req.body?.hourlyDowntimeCostUsd !== undefined) {
            partial.hourlyDowntimeCostUsd = Number(
              req.body.hourlyDowntimeCostUsd
            );
          }
          if (req.body?.autoCreateWorkOrder !== undefined) {
            partial.autoCreateWorkOrder = Boolean(req.body.autoCreateWorkOrder);
          }
        }
        updateSettingsRecord(partial, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.post(
    "/api/settings/reset-demo",
    requireAuth,
    requireRoles("ADMIN"),
    (req: AuthenticatedRequest, res) => {
      try {
        resetDemoDatabase(req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  // ---------------- ADMIN: USERS, AUDIT LOGS, BACKUPS ----------------

  app.get(
    "/api/admin/users",
    requireAuth,
    requireRoles("ADMIN"),
    (_req, res) => {
      res.json({ users: listAllUsers() });
    }
  );

  app.post(
    "/api/admin/users",
    requireAuth,
    requireRoles("ADMIN"),
    (req: AuthenticatedRequest, res) => {
      try {
        const name = sanitizeString(req.body?.name, 100);
        const email = normalizeEmail(req.body?.email);
        const password = String(req.body?.password ?? "");
        const recoveryPhrase = sanitizeString(req.body?.recoveryPhrase, 120);
        const role = req.body?.role;
        const technicianId = sanitizeString(req.body?.technicianId, 60);

        if (!name) {
          res.status(400).json({ error: "Full name is required." });
          return;
        }
        if (!isValidEmail(email)) {
          res.status(400).json({ error: "Please enter a valid email address." });
          return;
        }
        const pwError = validatePasswordStrength(password);
        if (pwError) {
          res.status(400).json({ error: pwError });
          return;
        }
        if (recoveryPhrase.length < 4) {
          res.status(400).json({
            error: "Recovery phrase must be at least 4 characters.",
          });
          return;
        }
        if (!isValidUserRole(role)) {
          res.status(400).json({ error: "Invalid user role." });
          return;
        }

        const user = adminCreateUser(
          {
            name,
            email,
            password,
            recoveryPhrase,
            role,
            technicianId: technicianId || undefined,
          },
          req.authUser!
        );
        res.status(201).json({ user });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.patch(
    "/api/admin/users/:id",
    requireAuth,
    requireRoles("ADMIN"),
    (req: AuthenticatedRequest, res) => {
      try {
        const updates: {
          role?: UserRole;
          isActive?: boolean;
          technicianId?: string | null;
        } = {};
        if (req.body?.role !== undefined) {
          if (!isValidUserRole(req.body.role)) {
            res.status(400).json({ error: "Invalid user role." });
            return;
          }
          updates.role = req.body.role;
        }
        if (req.body?.isActive !== undefined) {
          updates.isActive = Boolean(req.body.isActive);
        }
        if (req.body?.technicianId !== undefined) {
          updates.technicianId =
            req.body.technicianId === null
              ? null
              : sanitizeString(req.body.technicianId, 60);
        }

        const user = adminUpdateUser(req.params.id, updates, req.authUser!);
        res.json({ user });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.post(
    "/api/admin/users/:id/reset-code",
    requireAuth,
    requireRoles("ADMIN"),
    (req: AuthenticatedRequest, res) => {
      try {
        const result = adminIssueResetCode(req.params.id, req.authUser!);
        res.json(result);
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.get(
    "/api/admin/audit-logs",
    requireAuth,
    requireRoles("ADMIN"),
    (_req, res) => {
      res.json({ logs: listAuditLogs(200) });
    }
  );

  app.get(
    "/api/admin/backups",
    requireAuth,
    requireRoles("ADMIN"),
    (_req, res) => {
      res.json({ backups: listDatabaseBackups() });
    }
  );

  app.post(
    "/api/admin/backups",
    requireAuth,
    requireRoles("ADMIN"),
    (req: AuthenticatedRequest, res) => {
      try {
        const label = sanitizeString(
          req.body?.label,
          100,
          "Manual Snapshot"
        );
        const backup = createDatabaseBackup(label, req.authUser!);
        res.status(201).json({ backup, backups: listDatabaseBackups() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.get(
    "/api/admin/backups/:id/download",
    requireAuth,
    requireRoles("ADMIN"),
    (req: AuthenticatedRequest, res) => {
      const json = getDatabaseBackupPayload(req.params.id);
      if (!json) {
        res.status(404).json({ error: "Backup snapshot not found." });
        return;
      }
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="factoryflow-backup-${req.params.id}.json"`
      );
      res.send(json);
    }
  );

  app.post(
    "/api/admin/backups/:id/restore",
    requireAuth,
    requireRoles("ADMIN"),
    (req: AuthenticatedRequest, res) => {
      try {
        restoreFromBackupId(req.params.id, req.authUser!);
        res.json({
          state: getFactoryState(),
          backups: listDatabaseBackups(),
        });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.post(
    "/api/admin/backups/import",
    requireAuth,
    requireRoles("ADMIN"),
    (req: AuthenticatedRequest, res) => {
      try {
        restoreFromUploadedPayload(req.body?.snapshot, req.authUser!);
        res.json({
          state: getFactoryState(),
          backups: listDatabaseBackups(),
        });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  // ---------------- PRODUCTION RUNS ----------------

  app.post(
    "/api/production",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        const batchCode = sanitizeString(req.body?.batchCode, 30).toUpperCase();
        const productName = sanitizeString(req.body?.productName, 140);
        const machine = sanitizeString(req.body?.machine, 80);
        const line = sanitizeString(req.body?.line, 80, "Bay A · Main Line");
        const shift = sanitizeString(
          req.body?.shift,
          60,
          "Shift A · 06:00–14:00"
        );
        const targetUnits = Math.max(1, Math.floor(Number(req.body?.targetUnits) || 100));
        const actualUnits = Math.max(0, Math.floor(Number(req.body?.actualUnits) || 0));
        const defectUnits = Math.max(0, Math.floor(Number(req.body?.defectUnits) || 0));
        const status = isProductionStatus(req.body?.status)
          ? req.body.status
          : "Scheduled";
        const runDate =
          sanitizeString(req.body?.runDate, 20) ||
          new Date().toISOString().slice(0, 10);
        const operator = sanitizeString(req.body?.operator, 80, "Floor Operator");
        const notes = sanitizeString(req.body?.notes, 400);

        if (!productName || !machine) {
          res.status(400).json({
            error: "Product name and assigned machine are required.",
          });
          return;
        }

        const run = addProductionRunRecord(
          {
            batchCode: batchCode || undefined,
            productName,
            machine,
            line,
            shift,
            targetUnits,
            actualUnits,
            defectUnits,
            status,
            runDate,
            operator,
            notes: notes || undefined,
          },
          req.authUser!
        );
        res.status(201).json({ run, state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.patch(
    "/api/production/:id",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        const updates: Record<string, unknown> = {};
        if (req.body?.batchCode !== undefined) {
          updates.batchCode = sanitizeString(req.body.batchCode, 30).toUpperCase();
        }
        if (req.body?.productName !== undefined) {
          const p = sanitizeString(req.body.productName, 140);
          if (!p) {
            res.status(400).json({ error: "Product name cannot be empty." });
            return;
          }
          updates.productName = p;
        }
        if (req.body?.machine !== undefined) {
          updates.machine = sanitizeString(req.body.machine, 80);
        }
        if (req.body?.line !== undefined) {
          updates.line = sanitizeString(req.body.line, 80);
        }
        if (req.body?.shift !== undefined) {
          updates.shift = sanitizeString(req.body.shift, 60);
        }
        if (req.body?.targetUnits !== undefined) {
          updates.targetUnits = Math.max(1, Math.floor(Number(req.body.targetUnits) || 1));
        }
        if (req.body?.actualUnits !== undefined) {
          updates.actualUnits = Math.max(0, Math.floor(Number(req.body.actualUnits) || 0));
        }
        if (req.body?.defectUnits !== undefined) {
          updates.defectUnits = Math.max(0, Math.floor(Number(req.body.defectUnits) || 0));
        }
        if (req.body?.status !== undefined) {
          if (!isProductionStatus(req.body.status)) {
            res.status(400).json({ error: "Invalid production run status." });
            return;
          }
          updates.status = req.body.status;
        }
        if (req.body?.runDate !== undefined) {
          updates.runDate = sanitizeString(req.body.runDate, 20);
        }
        if (req.body?.operator !== undefined) {
          updates.operator = sanitizeString(req.body.operator, 80);
        }
        if (req.body?.notes !== undefined) {
          updates.notes = sanitizeString(req.body.notes, 400) || undefined;
        }

        updateProductionRunRecord(req.params.id, updates, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.delete(
    "/api/production/:id",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        deleteProductionRunRecord(req.params.id, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  // ---------------- MAINTENANCE SCHEDULES ----------------

  app.post(
    "/api/maintenance",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        const scheduleCode = sanitizeString(req.body?.scheduleCode, 30).toUpperCase();
        const machine = sanitizeString(req.body?.machine, 80);
        const taskTitle = sanitizeString(req.body?.taskTitle, 180);
        const frequency = isMaintenanceFrequency(req.body?.frequency)
          ? req.body.frequency
          : "Monthly";
        const assignee = sanitizeString(req.body?.assignee, 80, "Unassigned");
        const nextDueDate =
          sanitizeString(req.body?.nextDueDate, 20) ||
          new Date().toISOString().slice(0, 10);
        const estimatedHours = Math.max(
          0.5,
          Number(req.body?.estimatedHours) || 1
        );
        const status = isMaintenanceScheduleStatus(req.body?.status)
          ? req.body.status
          : "Scheduled";
        const checklist = sanitizeString(req.body?.checklist, 400);

        if (!machine || !taskTitle) {
          res.status(400).json({
            error: "Machine and maintenance task title are required.",
          });
          return;
        }

        const schedule = addMaintenanceScheduleRecord(
          {
            scheduleCode: scheduleCode || undefined,
            machine,
            taskTitle,
            frequency,
            assignee,
            nextDueDate,
            estimatedHours,
            status,
            checklist: checklist || undefined,
          },
          req.authUser!
        );
        res.status(201).json({ schedule, state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.patch(
    "/api/maintenance/:id",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER", "TECHNICIAN"),
    (req: AuthenticatedRequest, res) => {
      try {
        const updates: Record<string, unknown> = {};
        const isTech = req.authUser!.role === "TECHNICIAN";

        if (req.body?.status !== undefined) {
          if (!isMaintenanceScheduleStatus(req.body.status)) {
            res.status(400).json({ error: "Invalid maintenance status." });
            return;
          }
          updates.status = req.body.status;
        }
        if (!isTech) {
          if (req.body?.scheduleCode !== undefined) {
            updates.scheduleCode = sanitizeString(req.body.scheduleCode, 30).toUpperCase();
          }
          if (req.body?.machine !== undefined) {
            updates.machine = sanitizeString(req.body.machine, 80);
          }
          if (req.body?.taskTitle !== undefined) {
            const t = sanitizeString(req.body.taskTitle, 180);
            if (!t) {
              res.status(400).json({ error: "Task title cannot be empty." });
              return;
            }
            updates.taskTitle = t;
          }
          if (req.body?.frequency !== undefined) {
            if (!isMaintenanceFrequency(req.body.frequency)) {
              res.status(400).json({ error: "Invalid frequency." });
              return;
            }
            updates.frequency = req.body.frequency;
          }
          if (req.body?.assignee !== undefined) {
            updates.assignee = sanitizeString(req.body.assignee, 80);
          }
          if (req.body?.nextDueDate !== undefined) {
            updates.nextDueDate = sanitizeString(req.body.nextDueDate, 20);
          }
          if (req.body?.estimatedHours !== undefined) {
            updates.estimatedHours = Math.max(
              0.5,
              Number(req.body.estimatedHours) || 1
            );
          }
          if (req.body?.checklist !== undefined) {
            updates.checklist = sanitizeString(req.body.checklist, 400) || undefined;
          }
        }

        updateMaintenanceScheduleRecord(req.params.id, updates, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  app.delete(
    "/api/maintenance/:id",
    requireAuth,
    requireRoles("ADMIN", "FACTORY_MANAGER"),
    (req: AuthenticatedRequest, res) => {
      try {
        deleteMaintenanceScheduleRecord(req.params.id, req.authUser!);
        res.json({ state: getFactoryState() });
      } catch (err) {
        handleRouteError(res, err, 400);
      }
    }
  );

  // ---------------- SERVER-SIDE GEMINI AI ASSISTANT ----------------

  app.post("/api/ai/diagnose", async (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, "ai-diagnose"), 30)) {
      res.status(429).json({
        error: "Too many AI diagnostic requests. Please wait a moment.",
      });
      return;
    }

    const token = extractBearerToken(req);
    const verified = token ? verifySessionToken(token) : null;
    const isDemoRequest = Boolean(req.body?.demoMode);

    if (!verified && !isDemoRequest) {
      res.status(401).json({
        error: "Authentication required to access the FactoryFlow AI Assistant.",
      });
      return;
    }

    const prompt = sanitizeString(req.body?.prompt, 1500);
    if (!prompt) {
      res.status(400).json({ error: "Please enter a question or diagnostic prompt." });
      return;
    }

    if (!aiClient) {
      res.status(503).json({
        error:
          "Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable AI diagnostics.",
      });
      return;
    }

    try {
      // Authenticated sessions use persisted plant state; Demo Mode uses ONLY the client-supplied isolated demo snapshot
      const dbState = verified ? getFactoryState() : null;

      const summaryJson = JSON.stringify(
        dbState
          ? {
              facility: dbState.settings,
              machines: dbState.machines,
              openBreakdowns: dbState.breakdowns.filter(
                (b) => b.status !== "Resolved"
              ),
              pendingWorkOrders: dbState.workOrders.filter(
                (w) => w.status !== "Completed"
              ),
              lowStockParts: dbState.inventory.filter(
                (i) => i.quantity <= i.reorderLevel
              ),
              productionRuns: dbState.productionRuns,
              maintenanceSchedules: dbState.maintenanceSchedules,
            }
          : ((req.body?.demoContext as Record<string, unknown> | undefined) ??
            {})
      ).slice(0, 12000);

      const response = await aiClient.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Plant Operational Snapshot (JSON):\n${summaryJson}\n\nOperator Question:\n${prompt}`,
        config: {
          systemInstruction:
            "You are FactoryFlow AI, an industrial maintenance, production, and reliability advisor. Answer concisely using concrete machine names, asset codes, work order numbers, part SKUs, and actionable engineering steps grounded strictly in the provided plant snapshot. Never invent metrics not present in the snapshot.",
        },
      });

      const reply = (response.text ?? "").trim();
      if (!reply) {
        res.status(502).json({
          error: "Gemini returned an empty diagnostic response. Please retry.",
        });
        return;
      }

      res.json({ reply, model: "gemini-4-hydrogen" });
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Unable to complete Gemini diagnostic request.";
      res.status(502).json({ error: msg });
    }
  });

  // Unmatched API endpoints always return JSON 404
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });

  // API Error Handler
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith("/api")) {
      handleRouteError(res, err, 500);
      return;
    }
    next(err);
  });

  // ---------------- VITE / STATIC SPA ----------------

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`FactoryFlow AI server listening on http://0.0.0.0:${port}`);
  });
}

createApp().catch((err) => {
  console.error("Failed to start FactoryFlow AI server:", err);
  process.exit(1);
});
