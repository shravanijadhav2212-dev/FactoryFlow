import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type {
  ActivityEntry,
  AuditLogEntry,
  BreakdownCategory,
  BreakdownHistoryEntry,
  BreakdownPriority,
  BreakdownReport,
  BreakdownStatus,
  DatabaseBackupSummary,
  FactoryState,
  InventoryItem,
  Machine,
  MachineStatus,
  MaintenanceFrequency,
  MaintenanceSchedule,
  MaintenanceScheduleStatus,
  PlantSettings,
  ProductionRun,
  ProductionStatus,
  SessionInfo,
  StockTransaction,
  Technician,
  TechnicianAvailability,
  UserProfile,
  UserRole,
  WorkOrder,
  WorkOrderPartUsage,
  WorkOrderStatus,
} from "../src/types/factory.ts";
import { SEED_FACTORY_STATE } from "./seedData.ts";
import {
  generateResetCode,
  generateSessionToken,
  hashSecret,
  hashToken,
  verifySecret,
} from "./security.ts";

const DB_PATH = path.resolve(
  process.cwd(),
  process.env.FACTORYFLOW_DB_PATH || "data/factoryflow.db"
);

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

db.exec(`
  CREATE TABLE IF NOT EXISTS technicians (
    id TEXT PRIMARY KEY,
    tech_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    skills_json TEXT NOT NULL,
    availability TEXT NOT NULL CHECK (availability IN ('Available', 'Busy', 'Off Duty')),
    shift TEXT NOT NULL,
    contact TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL CHECK (role IN ('ADMIN', 'FACTORY_MANAGER', 'TECHNICIAN', 'INVENTORY_MANAGER')),
    password_hash TEXT NOT NULL,
    recovery_hash TEXT NOT NULL,
    technician_id TEXT REFERENCES technicians(id) ON DELETE SET NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    last_login_at TEXT
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    last_active_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    revoked INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS password_resets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS machines (
    id TEXT PRIMARY KEY,
    asset_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    location TEXT NOT NULL,
    line TEXT NOT NULL,
    model TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Running', 'Idle', 'Maintenance', 'Breakdown')),
    runtime_hours REAL NOT NULL DEFAULT 0,
    temperature_c REAL NOT NULL DEFAULT 25,
    utilization_pct REAL NOT NULL DEFAULT 0,
    last_serviced TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS breakdowns (
    id TEXT PRIMARY KEY,
    machine_id TEXT REFERENCES machines(id) ON DELETE CASCADE,
    machine_name TEXT NOT NULL,
    issue TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('Motor', 'Electrical', 'Mechanical', 'Other')),
    priority TEXT NOT NULL CHECK (priority IN ('Critical', 'High', 'Medium', 'Low')),
    status TEXT NOT NULL CHECK (status IN ('Open', 'In Progress', 'Resolved')),
    reported_at TEXT NOT NULL,
    resolved_at TEXT,
    downtime_hours REAL NOT NULL DEFAULT 0,
    notes TEXT
  );

  CREATE TABLE IF NOT EXISTS breakdown_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    breakdown_id TEXT NOT NULL REFERENCES breakdowns(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('Open', 'In Progress', 'Resolved')),
    timestamp TEXT NOT NULL,
    note TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS work_orders (
    id TEXT PRIMARY KEY,
    order_number TEXT NOT NULL UNIQUE,
    machine_id TEXT REFERENCES machines(id) ON DELETE CASCADE,
    machine_name TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    technician_id TEXT REFERENCES technicians(id) ON DELETE SET NULL,
    assignee TEXT NOT NULL,
    priority TEXT NOT NULL CHECK (priority IN ('Critical', 'High', 'Medium', 'Low')),
    status TEXT NOT NULL CHECK (status IN ('Pending', 'In Progress', 'Completed')),
    due_date TEXT NOT NULL,
    completed_at TEXT,
    estimated_hours REAL NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS inventory (
    id TEXT PRIMARY KEY,
    sku TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    compatible_machine TEXT NOT NULL,
    supplier TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity >= 0),
    reorder_level INTEGER NOT NULL CHECK (reorder_level >= 1),
    unit_cost_usd REAL NOT NULL CHECK (unit_cost_usd >= 0)
  );

  CREATE TABLE IF NOT EXISTS work_order_parts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    work_order_id TEXT NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
    part_id TEXT NOT NULL REFERENCES inventory(id) ON DELETE CASCADE,
    part_sku TEXT NOT NULL,
    part_name TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_cost_usd REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS stock_transactions (
    id TEXT PRIMARY KEY,
    part_id TEXT NOT NULL REFERENCES inventory(id) ON DELETE CASCADE,
    part_sku TEXT NOT NULL,
    part_name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('Incoming', 'Issued')),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    balance_after INTEGER NOT NULL,
    work_order_id TEXT REFERENCES work_orders(id) ON DELETE SET NULL,
    work_order_number TEXT,
    machine TEXT,
    performed_by TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    note TEXT
  );

  CREATE TABLE IF NOT EXISTS production_runs (
    id TEXT PRIMARY KEY,
    batch_code TEXT NOT NULL UNIQUE,
    product_name TEXT NOT NULL,
    machine_name TEXT NOT NULL,
    line TEXT NOT NULL,
    shift TEXT NOT NULL,
    target_units INTEGER NOT NULL CHECK (target_units >= 1),
    actual_units INTEGER NOT NULL CHECK (actual_units >= 0),
    defect_units INTEGER NOT NULL CHECK (defect_units >= 0),
    status TEXT NOT NULL CHECK (status IN ('Scheduled', 'In Progress', 'Completed', 'Halted')),
    run_date TEXT NOT NULL,
    operator TEXT NOT NULL,
    notes TEXT
  );

  CREATE TABLE IF NOT EXISTS maintenance_schedules (
    id TEXT PRIMARY KEY,
    schedule_code TEXT NOT NULL UNIQUE,
    machine_name TEXT NOT NULL,
    task_title TEXT NOT NULL,
    frequency TEXT NOT NULL CHECK (frequency IN ('Daily', 'Weekly', 'Monthly', 'Quarterly')),
    assignee TEXT NOT NULL,
    next_due_date TEXT NOT NULL,
    last_completed_date TEXT,
    estimated_hours REAL NOT NULL DEFAULT 1,
    status TEXT NOT NULL CHECK (status IN ('Scheduled', 'Due Soon', 'Overdue', 'Completed')),
    checklist TEXT
  );

  CREATE TABLE IF NOT EXISTS monthly_downtime (
    month TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL,
    hours REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS category_counts (
    category TEXT PRIMARY KEY,
    count INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS activities (
    id TEXT PRIMARY KEY,
    sort_ts INTEGER NOT NULL,
    message TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    tone TEXT NOT NULL CHECK (tone IN ('running', 'breakdown', 'maintenance', 'resolved'))
  );

  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    facility_name TEXT NOT NULL,
    plant_manager TEXT NOT NULL,
    shift_schedule TEXT NOT NULL,
    hourly_downtime_cost_usd REAL NOT NULL,
    auto_create_work_order INTEGER NOT NULL,
    low_stock_alert_threshold_pct REAL NOT NULL,
    demo_banner_dismissed INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    actor_name TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    details TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('SUCCESS', 'DENIED', 'FAILED')),
    timestamp TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS backups (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    snapshot_json TEXT NOT NULL
  );
`);

function nowIso(): string {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

function nowActivityTimestamp(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `Today · ${hh}:${mm}`;
}

function fullTimestamp(): string {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${dateStr} ${hh}:${mm}`;
}

function computeElapsedHours(
  startStamp: string,
  endStamp: string
): number | null {
  const parse = (s: string) => {
    const normalized = s.includes("T") ? s : s.replace(" ", "T");
    const ms = Date.parse(normalized);
    return Number.isNaN(ms) ? null : ms;
  };
  const startMs = parse(startStamp);
  const endMs = parse(endStamp);
  if (startMs === null || endMs === null || endMs <= startMs) return null;
  const hours = (endMs - startMs) / (1000 * 60 * 60);
  return Math.max(0.1, Number(hours.toFixed(1)));
}

function runInTransaction<T>(fn: () => T): T {
  db.exec("BEGIN IMMEDIATE;");
  try {
    const result = fn();
    db.exec("COMMIT;");
    return result;
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
}

function insertFactoryData(factoryData: FactoryState): void {
  const insertTech = db.prepare(
    `INSERT INTO technicians (id, tech_code, name, role, skills_json, availability, shift, contact)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const t of factoryData.technicians) {
    insertTech.run(
      t.id,
      t.techCode,
      t.name,
      t.role,
      JSON.stringify(t.skills),
      t.availability,
      t.shift,
      t.contact
    );
  }

  const insertMachine = db.prepare(
    `INSERT INTO machines (id, asset_code, name, category, location, line, model, status, runtime_hours, temperature_c, utilization_pct, last_serviced)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const machineIdByName = new Map<string, string>();
  for (const m of factoryData.machines) {
    machineIdByName.set(m.name, m.id);
    insertMachine.run(
      m.id,
      m.assetCode,
      m.name,
      m.category,
      m.location,
      m.line,
      m.model,
      m.status,
      m.runtimeHours,
      m.temperatureC,
      m.utilizationPct,
      m.lastServiced
    );
  }

  const insertBreakdown = db.prepare(
    `INSERT INTO breakdowns (id, machine_id, machine_name, issue, category, priority, status, reported_at, resolved_at, downtime_hours, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertBdHistory = db.prepare(
    `INSERT INTO breakdown_history (breakdown_id, status, timestamp, note) VALUES (?, ?, ?, ?)`
  );
  for (const b of factoryData.breakdowns) {
    const mId = machineIdByName.get(b.machine) ?? null;
    insertBreakdown.run(
      b.id,
      mId,
      b.machine,
      b.issue,
      b.category,
      b.priority,
      b.status,
      b.reportedAt,
      b.resolvedAt ?? null,
      b.downtimeHours,
      b.notes ?? null
    );
    const historyList =
      b.history && b.history.length > 0
        ? b.history
        : [{ status: b.status, timestamp: b.reportedAt, note: b.notes || b.issue }];
    for (const h of historyList) {
      insertBdHistory.run(b.id, h.status, h.timestamp, h.note);
    }
  }

  const insertInv = db.prepare(
    `INSERT INTO inventory (id, sku, name, category, compatible_machine, supplier, quantity, reorder_level, unit_cost_usd)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const item of factoryData.inventory) {
    insertInv.run(
      item.id,
      item.sku,
      item.name,
      item.category,
      item.compatibleMachine,
      item.supplier,
      item.quantity,
      item.reorderLevel,
      item.unitCostUsd
    );
  }

  const techIdByName = new Map<string, string>();
  for (const t of factoryData.technicians) {
    techIdByName.set(t.name, t.id);
  }
  const invIds = new Set(factoryData.inventory.map((i) => i.id));
  const woIds = new Set(factoryData.workOrders.map((w) => w.id));

  const insertWo = db.prepare(
    `INSERT INTO work_orders (id, order_number, machine_id, machine_name, title, description, technician_id, assignee, priority, status, due_date, completed_at, estimated_hours)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertWoPart = db.prepare(
    `INSERT INTO work_order_parts (work_order_id, part_id, part_sku, part_name, quantity, unit_cost_usd)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  for (const wo of factoryData.workOrders) {
    const mId = machineIdByName.get(wo.machine) ?? null;
    const tId =
      wo.technicianId && techIdByName.has(wo.assignee)
        ? wo.technicianId
        : (techIdByName.get(wo.assignee) ?? null);
    insertWo.run(
      wo.id,
      wo.orderNumber,
      mId,
      wo.machine,
      wo.title,
      wo.description ?? null,
      tId,
      wo.assignee,
      wo.priority,
      wo.status,
      wo.dueDate,
      wo.completedAt ?? null,
      wo.estimatedHours
    );
    for (const p of wo.partsUsed ?? []) {
      if (invIds.has(p.partId)) {
        insertWoPart.run(
          wo.id,
          p.partId,
          p.partSku,
          p.partName,
          p.quantity,
          p.unitCostUsd
        );
      }
    }
  }

  const insertTx = db.prepare(
    `INSERT INTO stock_transactions (id, part_id, part_sku, part_name, type, quantity, balance_after, work_order_id, work_order_number, machine, performed_by, timestamp, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const tx of factoryData.stockTransactions) {
    if (!invIds.has(tx.partId)) continue;
    const safeWoId =
      tx.workOrderId && woIds.has(tx.workOrderId) ? tx.workOrderId : null;
    insertTx.run(
      tx.id,
      tx.partId,
      tx.partSku,
      tx.partName,
      tx.type,
      tx.quantity,
      tx.balanceAfter,
      safeWoId,
      tx.workOrderNumber ?? null,
      tx.machine ?? null,
      tx.performedBy,
      tx.timestamp,
      tx.note ?? null
    );
  }

  const insertProd = db.prepare(
    `INSERT INTO production_runs (id, batch_code, product_name, machine_name, line, shift, target_units, actual_units, defect_units, status, run_date, operator, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const run of factoryData.productionRuns ?? []) {
    insertProd.run(
      run.id,
      run.batchCode,
      run.productName,
      run.machine,
      run.line,
      run.shift,
      run.targetUnits,
      run.actualUnits,
      run.defectUnits,
      run.status,
      run.runDate,
      run.operator,
      run.notes ?? null
    );
  }

  const insertMaint = db.prepare(
    `INSERT INTO maintenance_schedules (id, schedule_code, machine_name, task_title, frequency, assignee, next_due_date, last_completed_date, estimated_hours, status, checklist)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const pm of factoryData.maintenanceSchedules ?? []) {
    insertMaint.run(
      pm.id,
      pm.scheduleCode,
      pm.machine,
      pm.taskTitle,
      pm.frequency,
      pm.assignee,
      pm.nextDueDate,
      pm.lastCompletedDate ?? null,
      pm.estimatedHours,
      pm.status,
      pm.checklist ?? null
    );
  }

  const insertMonth = db.prepare(
    `INSERT INTO monthly_downtime (month, sort_order, hours) VALUES (?, ?, ?)`
  );
  factoryData.monthlyDowntime.forEach((m, idx) => {
    insertMonth.run(m.month, idx, m.hours);
  });

  const insertCat = db.prepare(
    `INSERT INTO category_counts (category, count) VALUES (?, ?)`
  );
  for (const c of factoryData.baseCategoryCounts) {
    insertCat.run(c.category, c.count);
  }

  const insertAct = db.prepare(
    `INSERT INTO activities (id, sort_ts, message, timestamp, tone) VALUES (?, ?, ?, ?, ?)`
  );
  const baseTs = Date.now();
  factoryData.activities.forEach((a, idx) => {
    insertAct.run(a.id, baseTs - idx * 1000, a.message, a.timestamp, a.tone);
  });

  db.prepare(
    `INSERT INTO settings (id, facility_name, plant_manager, shift_schedule, hourly_downtime_cost_usd, auto_create_work_order, low_stock_alert_threshold_pct, demo_banner_dismissed)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    factoryData.settings.facilityName,
    factoryData.settings.plantManager,
    factoryData.settings.shiftSchedule,
    factoryData.settings.hourlyDowntimeCostUsd,
    factoryData.settings.autoCreateWorkOrder ? 1 : 0,
    factoryData.settings.lowStockAlertThresholdPct,
    factoryData.settings.demoBannerDismissed ? 1 : 0
  );
}

function ensureSeeded(): void {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM settings").get() as {
    cnt: number;
  };
  if (row.cnt === 0) {
    runInTransaction(() => {
      insertFactoryData(SEED_FACTORY_STATE);
    });
    return;
  }

  // Upgrade-safe seeding for newly added Production & Maintenance modules on existing DBs
  const prodCnt = db
    .prepare("SELECT COUNT(*) as cnt FROM production_runs")
    .get() as { cnt: number };
  if (prodCnt.cnt === 0) {
    const insertProd = db.prepare(
      `INSERT INTO production_runs (id, batch_code, product_name, machine_name, line, shift, target_units, actual_units, defect_units, status, run_date, operator, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const run of SEED_FACTORY_STATE.productionRuns) {
      insertProd.run(
        run.id,
        run.batchCode,
        run.productName,
        run.machine,
        run.line,
        run.shift,
        run.targetUnits,
        run.actualUnits,
        run.defectUnits,
        run.status,
        run.runDate,
        run.operator,
        run.notes ?? null
      );
    }
  }

  const maintCnt = db
    .prepare("SELECT COUNT(*) as cnt FROM maintenance_schedules")
    .get() as { cnt: number };
  if (maintCnt.cnt === 0) {
    const insertMaint = db.prepare(
      `INSERT INTO maintenance_schedules (id, schedule_code, machine_name, task_title, frequency, assignee, next_due_date, last_completed_date, estimated_hours, status, checklist)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const pm of SEED_FACTORY_STATE.maintenanceSchedules) {
      insertMaint.run(
        pm.id,
        pm.scheduleCode,
        pm.machine,
        pm.taskTitle,
        pm.frequency,
        pm.assignee,
        pm.nextDueDate,
        pm.lastCompletedDate ?? null,
        pm.estimatedHours,
        pm.status,
        pm.checklist ?? null
      );
    }
  }
}

ensureSeeded();

function addActivity(message: string, tone: ActivityEntry["tone"]): void {
  db.prepare(
    `INSERT INTO activities (id, sort_ts, message, timestamp, tone) VALUES (?, ?, ?, ?, ?)`
  ).run(
    `act-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    Date.now(),
    message,
    nowActivityTimestamp(),
    tone
  );
  // Keep recent 20 activities
  db.exec(`
    DELETE FROM activities WHERE id NOT IN (
      SELECT id FROM activities ORDER BY sort_ts DESC LIMIT 20
    );
  `);
}

export function writeAuditLog(input: {
  userId?: string;
  actorName: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details: string;
  status: "SUCCESS" | "DENIED" | "FAILED";
}): void {
  db.prepare(
    `INSERT INTO audit_logs (id, user_id, actor_name, actor_role, action, resource_type, resource_id, details, status, timestamp)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `aud-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    input.userId ?? null,
    input.actorName,
    input.actorRole,
    input.action,
    input.resourceType,
    input.resourceId ?? null,
    input.details,
    input.status,
    fullTimestamp()
  );
}

// ---------------- AUTH & USER MANAGEMENT ----------------

export function stripMatchingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function getConfiguredBootstrapPasscode(): string | undefined {
  const raw =
    process.env.ADMIN_BOOTSTRAP_PASSCODE ||
    process.env.ADMIN_BOOTSTRAP_PASSWORD ||
    "";
  const normalized = stripMatchingQuotes(raw);
  return normalized.length > 0 ? normalized : undefined;
}

export function getAuthStatus(): {
  needsAdminSetup: boolean;
  requiresBootstrapPasscode: boolean;
  facilityName: string;
} {
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'ADMIN'")
    .get() as { cnt: number };
  const settingsRow = db
    .prepare("SELECT facility_name FROM settings WHERE id = 1")
    .get() as { facility_name: string } | undefined;
  return {
    needsAdminSetup: row.cnt === 0,
    requiresBootstrapPasscode: Boolean(getConfiguredBootstrapPasscode()),
    facilityName:
      settingsRow?.facility_name || "Plant 04 · Midwest Assembly",
  };
}

function mapUserRow(r: Record<string, unknown>): UserProfile {
  return {
    id: String(r.id),
    name: String(r.name),
    email: String(r.email),
    role: String(r.role) as UserRole,
    technicianId: r.technician_id ? String(r.technician_id) : undefined,
    isActive: Number(r.is_active) === 1,
    createdAt: String(r.created_at),
    lastLoginAt: r.last_login_at ? String(r.last_login_at) : undefined,
  };
}

export function createSessionForUser(userId: string): {
  token: string;
  session: SessionInfo;
} {
  const token = generateSessionToken();
  const tokenHash = hashToken(token);
  const id = `sess-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const created = nowIso();
  const expires = new Date(Date.now() + 8 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");

  db.prepare(
    `INSERT INTO sessions (id, token_hash, user_id, created_at, last_active_at, expires_at, revoked)
     VALUES (?, ?, ?, ?, ?, ?, 0)`
  ).run(id, tokenHash, userId, created, created, expires);

  db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(
    created,
    userId
  );

  return {
    token,
    session: {
      id,
      createdAt: created,
      lastActiveAt: created,
      expiresAt: expires,
      isCurrent: true,
    },
  };
}

export function bootstrapFirstAdmin(input: {
  name: string;
  email: string;
  password: string;
  recoveryPhrase: string;
  passcode?: string;
}): { token: string; user: UserProfile } {
  const configuredPasscode = getConfiguredBootstrapPasscode();
  if (configuredPasscode) {
    const submitted = input.passcode
      ? stripMatchingQuotes(input.passcode)
      : "";
    if (!submitted || submitted !== configuredPasscode) {
      throw new Error(
        "Invalid setup passcode. Check ADMIN_BOOTSTRAP_PASSCODE (or ADMIN_BOOTSTRAP_PASSWORD) in your environment settings."
      );
    }
  }

  return runInTransaction(() => {
    const existing = db
      .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'ADMIN'")
      .get() as { cnt: number };
    if (existing.cnt > 0) {
      throw new Error("Administrator account is already initialized.");
    }

    const emailCheck = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(input.email);
    if (emailCheck) {
      throw new Error("An account with this email already exists.");
    }

    const userId = `usr-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    const createdAt = nowIso();
    db.prepare(
      `INSERT INTO users (id, name, email, role, password_hash, recovery_hash, technician_id, is_active, created_at)
       VALUES (?, ?, ?, 'ADMIN', ?, ?, NULL, 1, ?)`
    ).run(
      userId,
      input.name,
      input.email,
      hashSecret(input.password),
      hashSecret(input.recoveryPhrase.trim().toLowerCase()),
      createdAt
    );

    const row = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(userId) as Record<string, unknown>;
    const user = mapUserRow(row);
    const { token } = createSessionForUser(user.id);

    writeAuditLog({
      userId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: "AUTH_BOOTSTRAP_ADMIN",
      resourceType: "USER",
      resourceId: user.id,
      details: `Initialized primary administrator account (${user.email}).`,
      status: "SUCCESS",
    });

    return { token, user };
  });
}

export function registerUser(input: {
  name: string;
  email: string;
  password: string;
  recoveryPhrase: string;
  role: Exclude<UserRole, "ADMIN">;
  technicianId?: string;
}): { token: string; user: UserProfile } {
  return runInTransaction(() => {
    const existing = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(input.email);
    if (existing) {
      throw new Error("An account with this email already exists.");
    }

    let safeTechId: string | null = null;
    if (input.technicianId) {
      const t = db
        .prepare("SELECT id FROM technicians WHERE id = ?")
        .get(input.technicianId) as { id: string } | undefined;
      if (t) safeTechId = t.id;
    }

    const userId = `usr-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    const createdAt = nowIso();
    db.prepare(
      `INSERT INTO users (id, name, email, role, password_hash, recovery_hash, technician_id, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(
      userId,
      input.name,
      input.email,
      input.role,
      hashSecret(input.password),
      hashSecret(input.recoveryPhrase.trim().toLowerCase()),
      safeTechId,
      createdAt
    );

    const row = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(userId) as Record<string, unknown>;
    const user = mapUserRow(row);
    const { token } = createSessionForUser(user.id);

    writeAuditLog({
      userId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: "AUTH_REGISTER",
      resourceType: "USER",
      resourceId: user.id,
      details: `Registered new ${user.role} account (${user.email}).`,
      status: "SUCCESS",
    });

    return { token, user };
  });
}

export function authenticateUser(
  email: string,
  password: string
): { token: string; user: UserProfile } | null {
  const row = db
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(email) as Record<string, unknown> | undefined;

  if (!row) {
    writeAuditLog({
      actorName: email || "Unknown",
      actorRole: "GUEST",
      action: "AUTH_LOGIN_FAILED",
      resourceType: "SESSION",
      details: `Failed sign-in attempt for ${email}.`,
      status: "FAILED",
    });
    return null;
  }

  const ok = verifySecret(password, String(row.password_hash));
  if (!ok) {
    writeAuditLog({
      userId: String(row.id),
      actorName: String(row.name),
      actorRole: String(row.role),
      action: "AUTH_LOGIN_FAILED",
      resourceType: "SESSION",
      details: `Invalid password provided for ${email}.`,
      status: "FAILED",
    });
    return null;
  }

  if (Number(row.is_active) !== 1) {
    writeAuditLog({
      userId: String(row.id),
      actorName: String(row.name),
      actorRole: String(row.role),
      action: "AUTH_LOGIN_BLOCKED",
      resourceType: "SESSION",
      details: `Deactivated user attempted login (${email}).`,
      status: "DENIED",
    });
    throw new Error("This account has been deactivated by an administrator.");
  }

  const user = mapUserRow(row);
  const { token } = createSessionForUser(user.id);

  writeAuditLog({
    userId: user.id,
    actorName: user.name,
    actorRole: user.role,
    action: "AUTH_LOGIN_SUCCESS",
    resourceType: "SESSION",
    resourceId: user.id,
    details: `User signed in (${user.email}).`,
    status: "SUCCESS",
  });

  return { token, user };
}

export function verifySessionToken(
  token: string
): { user: UserProfile; sessionId: string } | null {
  if (!token) return null;
  const tokenHash = hashToken(token);
  const now = nowIso();
  const row = db
    .prepare(
      `SELECT s.id as session_id, s.expires_at, s.revoked, u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as Record<string, unknown> | undefined;

  if (!row) return null;
  if (Number(row.revoked) === 1 || Number(row.is_active) !== 1) return null;
  if (String(row.expires_at) <= now) return null;

  db.prepare("UPDATE sessions SET last_active_at = ? WHERE id = ?").run(
    now,
    String(row.session_id)
  );

  return {
    user: mapUserRow(row),
    sessionId: String(row.session_id),
  };
}

export function revokeSessionById(
  sessionId: string,
  actor: UserProfile,
  action = "AUTH_SESSION_REVOKED"
): boolean {
  const row = db
    .prepare("SELECT id, user_id FROM sessions WHERE id = ?")
    .get(sessionId) as { id: string; user_id: string } | undefined;
  if (!row) return false;
  if (row.user_id !== actor.id && actor.role !== "ADMIN") {
    return false;
  }
  db.prepare("UPDATE sessions SET revoked = 1 WHERE id = ?").run(sessionId);
  writeAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    resourceType: "SESSION",
    resourceId: sessionId,
    details: `Revoked session ${sessionId}.`,
    status: "SUCCESS",
  });
  return true;
}

export function revokeOtherSessions(
  currentSessionId: string,
  actor: UserProfile
): number {
  const res = db
    .prepare(
      "UPDATE sessions SET revoked = 1 WHERE user_id = ? AND id != ? AND revoked = 0"
    )
    .run(actor.id, currentSessionId);
  const count = Number(res.changes ?? 0);
  writeAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: "AUTH_REVOKE_OTHER_SESSIONS",
    resourceType: "SESSION",
    details: `Revoked ${count} other active session(s).`,
    status: "SUCCESS",
  });
  return count;
}

export function listUserSessions(
  userId: string,
  currentSessionId: string
): SessionInfo[] {
  const now = nowIso();
  const rows = db
    .prepare(
      `SELECT id, created_at, last_active_at, expires_at
       FROM sessions
       WHERE user_id = ? AND revoked = 0 AND expires_at > ?
       ORDER BY last_active_at DESC`
    )
    .all(userId, now) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    createdAt: String(r.created_at),
    lastActiveAt: String(r.last_active_at),
    expiresAt: String(r.expires_at),
    isCurrent: String(r.id) === currentSessionId,
  }));
}

export function resetPasswordWithVerification(input: {
  email: string;
  recoveryPhrase?: string;
  resetCode?: string;
  newPassword: string;
}): void {
  runInTransaction(() => {
    const userRow = db
      .prepare("SELECT * FROM users WHERE email = ?")
      .get(input.email) as Record<string, unknown> | undefined;

    if (!userRow || Number(userRow.is_active) !== 1) {
      throw new Error("Verification failed. Check your email and recovery details.");
    }

    const userId = String(userRow.id);
    let verified = false;
    let matchedResetId: string | null = null;

    if (input.recoveryPhrase && input.recoveryPhrase.trim().length > 0) {
      verified = verifySecret(
        input.recoveryPhrase.trim().toLowerCase(),
        String(userRow.recovery_hash)
      );
    }

    if (!verified && input.resetCode && input.resetCode.trim().length > 0) {
      const now = nowIso();
      const codes = db
        .prepare(
          `SELECT id, code_hash FROM password_resets
           WHERE user_id = ? AND used = 0 AND expires_at > ?`
        )
        .all(userId, now) as Array<{ id: string; code_hash: string }>;
      for (const c of codes) {
        if (verifySecret(input.resetCode.trim(), c.code_hash)) {
          verified = true;
          matchedResetId = c.id;
          break;
        }
      }
    }

    if (!verified) {
      writeAuditLog({
        userId,
        actorName: String(userRow.name),
        actorRole: String(userRow.role),
        action: "AUTH_PASSWORD_RESET_FAILED",
        resourceType: "USER",
        resourceId: userId,
        details: `Invalid recovery phrase or reset code for ${input.email}.`,
        status: "FAILED",
      });
      throw new Error("Verification failed. Check your email and recovery details.");
    }

    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
      hashSecret(input.newPassword),
      userId
    );
    if (matchedResetId) {
      db.prepare("UPDATE password_resets SET used = 1 WHERE id = ?").run(
        matchedResetId
      );
    }
    // Revoke active sessions after password reset
    db.prepare("UPDATE sessions SET revoked = 1 WHERE user_id = ?").run(
      userId
    );

    writeAuditLog({
      userId,
      actorName: String(userRow.name),
      actorRole: String(userRow.role),
      action: "AUTH_PASSWORD_RESET",
      resourceType: "USER",
      resourceId: userId,
      details: `Password reset completed and active sessions cleared.`,
      status: "SUCCESS",
    });
  });
}

export function changeOwnPassword(
  actor: UserProfile,
  currentPassword: string,
  newPassword: string
): void {
  runInTransaction(() => {
    const row = db
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .get(actor.id) as { password_hash: string } | undefined;
    if (!row || !verifySecret(currentPassword, row.password_hash)) {
      throw new Error("Current password is incorrect.");
    }
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
      hashSecret(newPassword),
      actor.id
    );
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "AUTH_PASSWORD_CHANGED",
      resourceType: "USER",
      resourceId: actor.id,
      details: `User updated account password.`,
      status: "SUCCESS",
    });
  });
}

export function listAllUsers(): UserProfile[] {
  const rows = db
    .prepare("SELECT * FROM users ORDER BY created_at DESC")
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapUserRow);
}

export function adminCreateUser(
  input: {
    name: string;
    email: string;
    password: string;
    recoveryPhrase: string;
    role: UserRole;
    technicianId?: string;
  },
  actor: UserProfile
): UserProfile {
  return runInTransaction(() => {
    const existing = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(input.email);
    if (existing) {
      throw new Error("An account with this email already exists.");
    }
    let safeTechId: string | null = null;
    if (input.technicianId) {
      const t = db
        .prepare("SELECT id FROM technicians WHERE id = ?")
        .get(input.technicianId) as { id: string } | undefined;
      if (t) safeTechId = t.id;
    }

    const userId = `usr-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    const createdAt = nowIso();
    db.prepare(
      `INSERT INTO users (id, name, email, role, password_hash, recovery_hash, technician_id, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(
      userId,
      input.name,
      input.email,
      input.role,
      hashSecret(input.password),
      hashSecret(input.recoveryPhrase.trim().toLowerCase()),
      safeTechId,
      createdAt
    );
    const row = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(userId) as Record<string, unknown>;
    const created = mapUserRow(row);
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "USER_CREATED",
      resourceType: "USER",
      resourceId: created.id,
      details: `Created user ${created.email} with role ${created.role}.`,
      status: "SUCCESS",
    });
    return created;
  });
}

export function adminUpdateUser(
  targetUserId: string,
  updates: {
    role?: UserRole;
    isActive?: boolean;
    technicianId?: string | null;
  },
  actor: UserProfile
): UserProfile {
  return runInTransaction(() => {
    const targetRow = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(targetUserId) as Record<string, unknown> | undefined;
    if (!targetRow) {
      throw new Error("User account not found.");
    }
    const target = mapUserRow(targetRow);
    const nextRole = updates.role ?? target.role;
    const nextActive =
      updates.isActive !== undefined ? updates.isActive : target.isActive;

    // Prevent removing the last active administrator
    if (
      target.role === "ADMIN" &&
      (nextRole !== "ADMIN" || !nextActive)
    ) {
      const activeAdmins = db
        .prepare(
          "SELECT COUNT(*) as cnt FROM users WHERE role = 'ADMIN' AND is_active = 1"
        )
        .get() as { cnt: number };
      if (activeAdmins.cnt <= 1) {
        throw new Error(
          "Cannot deactivate or demote the last active administrator."
        );
      }
    }

    let nextTechId: string | null = target.technicianId ?? null;
    if (updates.technicianId !== undefined) {
      if (updates.technicianId === null || updates.technicianId === "") {
        nextTechId = null;
      } else {
        const t = db
          .prepare("SELECT id FROM technicians WHERE id = ?")
          .get(updates.technicianId) as { id: string } | undefined;
        nextTechId = t ? t.id : null;
      }
    }

    db.prepare(
      `UPDATE users SET role = ?, is_active = ?, technician_id = ? WHERE id = ?`
    ).run(nextRole, nextActive ? 1 : 0, nextTechId, targetUserId);

    if (!nextActive) {
      db.prepare("UPDATE sessions SET revoked = 1 WHERE user_id = ?").run(
        targetUserId
      );
    }

    const updatedRow = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(targetUserId) as Record<string, unknown>;
    const updated = mapUserRow(updatedRow);

    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "USER_UPDATED",
      resourceType: "USER",
      resourceId: updated.id,
      details: `Updated ${updated.email}: role=${updated.role}, active=${updated.isActive}.`,
      status: "SUCCESS",
    });
    return updated;
  });
}

export function adminIssueResetCode(
  targetUserId: string,
  actor: UserProfile
): { resetCode: string; expiresAt: string } {
  return runInTransaction(() => {
    const targetRow = db
      .prepare("SELECT id, email FROM users WHERE id = ?")
      .get(targetUserId) as { id: string; email: string } | undefined;
    if (!targetRow) {
      throw new Error("User account not found.");
    }
    const resetCode = generateResetCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000)
      .toISOString()
      .slice(0, 19)
      .replace("T", " ");

    db.prepare(
      `INSERT INTO password_resets (id, user_id, code_hash, expires_at, used)
       VALUES (?, ?, ?, ?, 0)`
    ).run(
      `rst-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      targetUserId,
      hashSecret(resetCode),
      expiresAt
    );

    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "USER_RESET_CODE_ISSUED",
      resourceType: "USER",
      resourceId: targetUserId,
      details: `Issued 15-minute single-use password reset code for ${targetRow.email}.`,
      status: "SUCCESS",
    });
    return { resetCode, expiresAt };
  });
}

// ---------------- FACTORY STATE READ & MUTATIONS ----------------

export function getFactoryState(): FactoryState {
  const machinesRows = db
    .prepare("SELECT * FROM machines ORDER BY rowid ASC")
    .all() as Array<Record<string, unknown>>;
  const machines: Machine[] = machinesRows.map((m) => ({
    id: String(m.id),
    assetCode: String(m.asset_code),
    name: String(m.name),
    category: String(m.category),
    location: String(m.location),
    line: String(m.line),
    model: String(m.model),
    status: String(m.status) as MachineStatus,
    runtimeHours: Number(m.runtime_hours),
    temperatureC: Number(m.temperature_c),
    utilizationPct: Number(m.utilization_pct),
    lastServiced: String(m.last_serviced),
  }));

  const bdRows = db
    .prepare("SELECT * FROM breakdowns ORDER BY reported_at DESC, rowid DESC")
    .all() as Array<Record<string, unknown>>;
  const bdHistRows = db
    .prepare("SELECT * FROM breakdown_history ORDER BY id ASC")
    .all() as Array<Record<string, unknown>>;
  const histByBd = new Map<string, BreakdownHistoryEntry[]>();
  for (const h of bdHistRows) {
    const bdId = String(h.breakdown_id);
    const list = histByBd.get(bdId) ?? [];
    list.push({
      status: String(h.status) as BreakdownStatus,
      timestamp: String(h.timestamp),
      note: String(h.note),
    });
    histByBd.set(bdId, list);
  }
  const breakdowns: BreakdownReport[] = bdRows.map((b) => ({
    id: String(b.id),
    machine: String(b.machine_name),
    issue: String(b.issue),
    category: String(b.category) as BreakdownCategory,
    priority: String(b.priority) as BreakdownPriority,
    status: String(b.status) as BreakdownStatus,
    reportedAt: String(b.reported_at),
    resolvedAt: b.resolved_at ? String(b.resolved_at) : undefined,
    downtimeHours: Number(b.downtime_hours),
    notes: b.notes ? String(b.notes) : undefined,
    history: histByBd.get(String(b.id)) ?? [],
  }));

  const woPartsRows = db
    .prepare("SELECT * FROM work_order_parts ORDER BY id ASC")
    .all() as Array<Record<string, unknown>>;
  const partsByWo = new Map<string, WorkOrderPartUsage[]>();
  for (const p of woPartsRows) {
    const woId = String(p.work_order_id);
    const list = partsByWo.get(woId) ?? [];
    list.push({
      partId: String(p.part_id),
      partSku: String(p.part_sku),
      partName: String(p.part_name),
      quantity: Number(p.quantity),
      unitCostUsd: Number(p.unit_cost_usd),
    });
    partsByWo.set(woId, list);
  }

  const woRows = db
    .prepare("SELECT * FROM work_orders ORDER BY due_date DESC, order_number DESC")
    .all() as Array<Record<string, unknown>>;
  const workOrders: WorkOrder[] = woRows.map((w) => ({
    id: String(w.id),
    orderNumber: String(w.order_number),
    machine: String(w.machine_name),
    title: String(w.title),
    description: w.description ? String(w.description) : undefined,
    assignee: String(w.assignee),
    technicianId: w.technician_id ? String(w.technician_id) : undefined,
    priority: String(w.priority) as BreakdownPriority,
    status: String(w.status) as WorkOrderStatus,
    dueDate: String(w.due_date),
    completedAt: w.completed_at ? String(w.completed_at) : undefined,
    estimatedHours: Number(w.estimated_hours),
    partsUsed: partsByWo.get(String(w.id)),
  }));

  const techRows = db
    .prepare("SELECT * FROM technicians ORDER BY tech_code ASC")
    .all() as Array<Record<string, unknown>>;
  const technicians: Technician[] = techRows.map((t) => ({
    id: String(t.id),
    techCode: String(t.tech_code),
    name: String(t.name),
    role: String(t.role),
    skills: JSON.parse(String(t.skills_json)) as string[],
    availability: String(t.availability) as TechnicianAvailability,
    shift: String(t.shift),
    contact: String(t.contact),
  }));

  const invRows = db
    .prepare("SELECT * FROM inventory ORDER BY sku ASC")
    .all() as Array<Record<string, unknown>>;
  const inventory: InventoryItem[] = invRows.map((i) => ({
    id: String(i.id),
    sku: String(i.sku),
    name: String(i.name),
    category: String(i.category),
    compatibleMachine: String(i.compatible_machine),
    supplier: String(i.supplier),
    quantity: Number(i.quantity),
    reorderLevel: Number(i.reorder_level),
    unitCostUsd: Number(i.unit_cost_usd),
  }));

  const txRows = db
    .prepare("SELECT * FROM stock_transactions ORDER BY timestamp DESC, rowid DESC")
    .all() as Array<Record<string, unknown>>;
  const stockTransactions: StockTransaction[] = txRows.map((tx) => ({
    id: String(tx.id),
    partId: String(tx.part_id),
    partSku: String(tx.part_sku),
    partName: String(tx.part_name),
    type: String(tx.type) as "Incoming" | "Issued",
    quantity: Number(tx.quantity),
    balanceAfter: Number(tx.balance_after),
    workOrderId: tx.work_order_id ? String(tx.work_order_id) : undefined,
    workOrderNumber: tx.work_order_number
      ? String(tx.work_order_number)
      : undefined,
    machine: tx.machine ? String(tx.machine) : undefined,
    performedBy: String(tx.performed_by),
    timestamp: String(tx.timestamp),
    note: tx.note ? String(tx.note) : undefined,
  }));

  const prodRows = db
    .prepare("SELECT * FROM production_runs ORDER BY run_date DESC, rowid DESC")
    .all() as Array<Record<string, unknown>>;
  const productionRuns: ProductionRun[] = prodRows.map((p) => ({
    id: String(p.id),
    batchCode: String(p.batch_code),
    productName: String(p.product_name),
    machine: String(p.machine_name),
    line: String(p.line),
    shift: String(p.shift),
    targetUnits: Number(p.target_units),
    actualUnits: Number(p.actual_units),
    defectUnits: Number(p.defect_units),
    status: String(p.status) as ProductionStatus,
    runDate: String(p.run_date),
    operator: String(p.operator),
    notes: p.notes ? String(p.notes) : undefined,
  }));

  const maintRows = db
    .prepare("SELECT * FROM maintenance_schedules ORDER BY next_due_date ASC, rowid ASC")
    .all() as Array<Record<string, unknown>>;
  const maintenanceSchedules: MaintenanceSchedule[] = maintRows.map((m) => ({
    id: String(m.id),
    scheduleCode: String(m.schedule_code),
    machine: String(m.machine_name),
    taskTitle: String(m.task_title),
    frequency: String(m.frequency) as MaintenanceFrequency,
    assignee: String(m.assignee),
    nextDueDate: String(m.next_due_date),
    lastCompletedDate: m.last_completed_date
      ? String(m.last_completed_date)
      : undefined,
    estimatedHours: Number(m.estimated_hours),
    status: String(m.status) as MaintenanceScheduleStatus,
    checklist: m.checklist ? String(m.checklist) : undefined,
  }));

  const monthRows = db
    .prepare("SELECT month, hours FROM monthly_downtime ORDER BY sort_order ASC")
    .all() as Array<{ month: string; hours: number }>;

  const catRows = db
    .prepare("SELECT category, count FROM category_counts")
    .all() as Array<{ category: BreakdownCategory; count: number }>;

  const actRows: ActivityEntry[] = (
    db
      .prepare("SELECT id, message, timestamp, tone FROM activities ORDER BY sort_ts DESC LIMIT 14")
      .all() as Array<Record<string, unknown>>
  ).map((a) => ({
    id: String(a.id),
    message: String(a.message),
    timestamp: String(a.timestamp),
    tone: String(a.tone) as ActivityEntry["tone"],
  }));

  const sRow = db
    .prepare("SELECT * FROM settings WHERE id = 1")
    .get() as Record<string, unknown>;
  const settings: PlantSettings = {
    facilityName: String(sRow.facility_name),
    plantManager: String(sRow.plant_manager),
    shiftSchedule: String(sRow.shift_schedule),
    hourlyDowntimeCostUsd: Number(sRow.hourly_downtime_cost_usd),
    autoCreateWorkOrder: Number(sRow.auto_create_work_order) === 1,
    lowStockAlertThresholdPct: Number(sRow.low_stock_alert_threshold_pct),
    demoBannerDismissed: Number(sRow.demo_banner_dismissed) === 1,
  };

  return {
    machines,
    breakdowns,
    workOrders,
    technicians,
    inventory,
    stockTransactions,
    productionRuns,
    maintenanceSchedules,
    monthlyDowntime: monthRows,
    baseCategoryCounts: catRows,
    activities: actRows,
    settings,
  };
}

export function addMachineRecord(
  input: Omit<Machine, "id">,
  actor: UserProfile
): Machine {
  return runInTransaction(() => {
    const duplicate = db
      .prepare("SELECT id FROM machines WHERE asset_code = ? OR name = ?")
      .get(input.assetCode, input.name);
    if (duplicate) {
      throw new Error("A machine with that Machine ID or Name already exists.");
    }
    const id = `m-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    db.prepare(
      `INSERT INTO machines (id, asset_code, name, category, location, line, model, status, runtime_hours, temperature_c, utilization_pct, last_serviced)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.assetCode,
      input.name,
      input.category,
      input.location,
      input.line,
      input.model,
      input.status,
      input.runtimeHours,
      input.temperatureC,
      input.utilizationPct,
      input.lastServiced
    );
    addActivity(
      `Added ${input.name} (${input.assetCode}) to fleet.`,
      input.status === "Running"
        ? "running"
        : input.status === "Breakdown"
          ? "breakdown"
          : "maintenance"
    );
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "MACHINE_CREATED",
      resourceType: "MACHINE",
      resourceId: id,
      details: `Added machine ${input.name} (${input.assetCode}).`,
      status: "SUCCESS",
    });
    return { ...input, id };
  });
}

export function updateMachineRecord(
  machineId: string,
  updates: Partial<Omit<Machine, "id">>,
  actor: UserProfile
): void {
  runInTransaction(() => {
    const existing = db
      .prepare("SELECT * FROM machines WHERE id = ?")
      .get(machineId) as Record<string, unknown> | undefined;
    if (!existing) throw new Error("Machine not found.");

    const prevName = String(existing.name);
    const nextName = updates.name?.trim() || prevName;
    const nextAsset = updates.assetCode?.trim().toUpperCase() || String(existing.asset_code);
    const nextStatus = updates.status ?? (String(existing.status) as MachineStatus);
    const nextUtil =
      nextStatus === "Running"
        ? Math.max(Number(existing.utilization_pct) || 85, 80)
        : 0;

    db.prepare(
      `UPDATE machines
       SET asset_code = ?, name = ?, category = ?, location = ?, line = ?, model = ?, status = ?, utilization_pct = ?
       WHERE id = ?`
    ).run(
      nextAsset,
      nextName,
      updates.category ?? String(existing.category),
      updates.location ?? String(existing.location),
      updates.line ?? updates.location ?? String(existing.line),
      updates.model ?? String(existing.model),
      nextStatus,
      nextUtil,
      machineId
    );

    if (nextName !== prevName) {
      db.prepare("UPDATE breakdowns SET machine_name = ? WHERE machine_id = ?").run(
        nextName,
        machineId
      );
      db.prepare("UPDATE work_orders SET machine_name = ? WHERE machine_id = ?").run(
        nextName,
        machineId
      );
      db.prepare(
        "UPDATE inventory SET compatible_machine = ? WHERE compatible_machine = ?"
      ).run(nextName, prevName);
    }

    addActivity(
      `Updated machine profile for ${nextName} (${nextAsset}).`,
      nextStatus === "Running"
        ? "running"
        : nextStatus === "Breakdown"
          ? "breakdown"
          : "maintenance"
    );
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "MACHINE_UPDATED",
      resourceType: "MACHINE",
      resourceId: machineId,
      details: `Updated machine ${nextName} (${nextAsset}) status=${nextStatus}.`,
      status: "SUCCESS",
    });
  });
}

export function updateMachineStatusRecord(
  machineId: string,
  status: MachineStatus,
  actor: UserProfile
): void {
  runInTransaction(() => {
    const existing = db
      .prepare("SELECT name, status, utilization_pct FROM machines WHERE id = ?")
      .get(machineId) as
      | { name: string; status: MachineStatus; utilization_pct: number }
      | undefined;
    if (!existing) throw new Error("Machine not found.");
    if (existing.status === status) return;

    const util =
      status === "Running" ? Math.max(existing.utilization_pct || 85, 80) : 0;
    db.prepare("UPDATE machines SET status = ?, utilization_pct = ? WHERE id = ?").run(
      status,
      util,
      machineId
    );

    const tone: ActivityEntry["tone"] =
      status === "Running"
        ? "running"
        : status === "Breakdown"
          ? "breakdown"
          : "maintenance";
    const verb =
      status === "Running"
        ? "is now running."
        : status === "Breakdown"
          ? "status changed to Breakdown."
          : status === "Idle"
            ? "is now idle."
            : "entered Maintenance mode.";
    addActivity(`${existing.name} ${verb}`, tone);
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "MACHINE_STATUS_CHANGED",
      resourceType: "MACHINE",
      resourceId: machineId,
      details: `${existing.name} status changed from ${existing.status} to ${status}.`,
      status: "SUCCESS",
    });
  });
}

export function deleteMachineRecord(machineId: string, actor: UserProfile): void {
  runInTransaction(() => {
    const existing = db
      .prepare("SELECT name, asset_code FROM machines WHERE id = ?")
      .get(machineId) as { name: string; asset_code: string } | undefined;
    if (!existing) throw new Error("Machine not found.");
    db.prepare("DELETE FROM machines WHERE id = ?").run(machineId);
    addActivity(
      `Removed ${existing.name} (${existing.asset_code}) from fleet.`,
      "maintenance"
    );
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "MACHINE_DELETED",
      resourceType: "MACHINE",
      resourceId: machineId,
      details: `Removed machine ${existing.name} (${existing.asset_code}).`,
      status: "SUCCESS",
    });
  });
}

function nextWorkOrderNumberFromDb(): string {
  const rows = db
    .prepare("SELECT order_number FROM work_orders")
    .all() as Array<{ order_number: string }>;
  const maxNum = rows.reduce((max, r) => {
    const m = r.order_number.match(/WO-(\d+)/i);
    if (!m) return max;
    const val = Number(m[1]);
    return Number.isFinite(val) && val > max ? val : max;
  }, 2408);
  return `WO-${maxNum + 1}`;
}

export function addBreakdownRecord(
  input: {
    machine: string;
    issue: string;
    category: BreakdownCategory;
    priority: BreakdownPriority;
    downtimeHours: number;
    notes?: string;
    createWorkOrder?: boolean;
    assignee?: string;
  },
  actor: UserProfile
): void {
  runInTransaction(() => {
    const machineRow = db
      .prepare("SELECT id, name FROM machines WHERE name = ?")
      .get(input.machine) as { id: string; name: string } | undefined;
    if (!machineRow) throw new Error("Selected machine does not exist.");

    const stamp = fullTimestamp();
    const dateStr = new Date().toISOString().slice(0, 10);
    const bdId = `bd-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;

    db.prepare(
      `INSERT INTO breakdowns (id, machine_id, machine_name, issue, category, priority, status, reported_at, resolved_at, downtime_hours, notes)
       VALUES (?, ?, ?, ?, ?, ?, 'Open', ?, NULL, ?, ?)`
    ).run(
      bdId,
      machineRow.id,
      machineRow.name,
      input.issue,
      input.category,
      input.priority,
      stamp,
      input.downtimeHours,
      input.notes ?? null
    );

    db.prepare(
      `INSERT INTO breakdown_history (breakdown_id, status, timestamp, note) VALUES (?, 'Open', ?, ?)`
    ).run(
      bdId,
      stamp,
      input.notes?.trim() || `Breakdown reported: ${input.issue}`
    );

    db.prepare(
      "UPDATE machines SET status = 'Breakdown', utilization_pct = 0 WHERE id = ?"
    ).run(machineRow.id);

    db.prepare(
      "UPDATE category_counts SET count = count + 1 WHERE category = ?"
    ).run(input.category);

    const lastMonth = db
      .prepare("SELECT month, hours FROM monthly_downtime ORDER BY sort_order DESC LIMIT 1")
      .get() as { month: string; hours: number } | undefined;
    if (lastMonth) {
      db.prepare("UPDATE monthly_downtime SET hours = ? WHERE month = ?").run(
        Number((lastMonth.hours + input.downtimeHours).toFixed(1)),
        lastMonth.month
      );
    }

    const sRow = db
      .prepare("SELECT auto_create_work_order FROM settings WHERE id = 1")
      .get() as { auto_create_work_order: number };
    const shouldCreateWo =
      input.createWorkOrder ?? sRow.auto_create_work_order === 1;

    if (shouldCreateWo) {
      const tech = input.assignee
        ? (db
            .prepare("SELECT id, name FROM technicians WHERE name = ?")
            .get(input.assignee) as { id: string; name: string } | undefined)
        : undefined;
      const woId = `wo-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
      const orderNumber = nextWorkOrderNumberFromDb();
      db.prepare(
        `INSERT INTO work_orders (id, order_number, machine_id, machine_name, title, description, technician_id, assignee, priority, status, due_date, completed_at, estimated_hours)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, NULL, ?)`
      ).run(
        woId,
        orderNumber,
        machineRow.id,
        machineRow.name,
        `Resolve: ${input.issue}`,
        input.notes ?? null,
        tech?.id ?? null,
        tech?.name || input.assignee || "Unassigned",
        input.priority,
        dateStr,
        Math.max(1, Math.round(input.downtimeHours))
      );
    }

    addActivity(
      `${machineRow.name} breakdown reported: ${input.issue}.`,
      "breakdown"
    );
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "BREAKDOWN_REPORTED",
      resourceType: "BREAKDOWN",
      resourceId: bdId,
      details: `Reported ${input.priority} ${input.category} breakdown on ${machineRow.name}: ${input.issue}.`,
      status: "SUCCESS",
    });
  });
}

export function updateBreakdownStatusRecord(
  breakdownId: string,
  status: BreakdownStatus,
  note: string | undefined,
  actor: UserProfile
): void {
  runInTransaction(() => {
    const target = db
      .prepare("SELECT * FROM breakdowns WHERE id = ?")
      .get(breakdownId) as Record<string, unknown> | undefined;
    if (!target) throw new Error("Breakdown report not found.");
    const currentStatus = String(target.status) as BreakdownStatus;
    if (currentStatus === status) return;

    const stamp = fullTimestamp();
    const defaultNote =
      status === "Resolved"
        ? "Repair completed and verified."
        : status === "In Progress"
          ? "Repair moved to active troubleshooting."
          : "Breakdown report reopened.";

    let resolvedAt = target.resolved_at ? String(target.resolved_at) : null;
    let nextDowntime = Number(target.downtime_hours);
    let downtimeDelta = 0;

    if (status === "Resolved") {
      resolvedAt = stamp;
      const computed = computeElapsedHours(String(target.reported_at), stamp);
      if (computed !== null && computed >= 0.2) {
        downtimeDelta = Number((computed - nextDowntime).toFixed(1));
        nextDowntime = computed;
      }
    } else if (status === "Open") {
      resolvedAt = null;
    }

    db.prepare(
      `UPDATE breakdowns SET status = ?, resolved_at = ?, downtime_hours = ? WHERE id = ?`
    ).run(status, resolvedAt, nextDowntime, breakdownId);

    db.prepare(
      `INSERT INTO breakdown_history (breakdown_id, status, timestamp, note) VALUES (?, ?, ?, ?)`
    ).run(breakdownId, status, stamp, note?.trim() || defaultNote);

    if (downtimeDelta !== 0) {
      const lastMonth = db
        .prepare("SELECT month, hours FROM monthly_downtime ORDER BY sort_order DESC LIMIT 1")
        .get() as { month: string; hours: number } | undefined;
      if (lastMonth) {
        db.prepare("UPDATE monthly_downtime SET hours = ? WHERE month = ?").run(
          Math.max(0, Number((lastMonth.hours + downtimeDelta).toFixed(1))),
          lastMonth.month
        );
      }
    }

    const machineName = String(target.machine_name);
    if (status === "Resolved") {
      const stillOpen = db
        .prepare(
          "SELECT COUNT(*) as cnt FROM breakdowns WHERE machine_name = ? AND status != 'Resolved'"
        )
        .get(machineName) as { cnt: number };
      if (stillOpen.cnt === 0) {
        db.prepare(
          "UPDATE machines SET status = 'Idle', utilization_pct = 0 WHERE name = ? AND status = 'Breakdown'"
        ).run(machineName);
      }
    } else if (status === "Open") {
      db.prepare(
        "UPDATE machines SET status = 'Breakdown', utilization_pct = 0 WHERE name = ?"
      ).run(machineName);
    } else if (status === "In Progress") {
      db.prepare(
        "UPDATE machines SET status = 'Maintenance', utilization_pct = 0 WHERE name = ? AND status != 'Breakdown'"
      ).run(machineName);
    }

    const tone: ActivityEntry["tone"] =
      status === "Resolved"
        ? "resolved"
        : status === "In Progress"
          ? "maintenance"
          : "breakdown";
    const msg =
      status === "Resolved"
        ? `${machineName} repair (${String(target.issue)}) marked as resolved (${nextDowntime.toFixed(1)}h downtime).`
        : status === "In Progress"
          ? `${machineName} repair is now in progress.`
          : `${machineName} breakdown reopened.`;
    addActivity(msg, tone);

    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "BREAKDOWN_STATUS_CHANGED",
      resourceType: "BREAKDOWN",
      resourceId: breakdownId,
      details: `${machineName} breakdown moved from ${currentStatus} to ${status}.`,
      status: "SUCCESS",
    });
  });
}

export function deleteBreakdownRecord(
  breakdownId: string,
  actor: UserProfile
): void {
  runInTransaction(() => {
    const target = db
      .prepare("SELECT machine_name, issue FROM breakdowns WHERE id = ?")
      .get(breakdownId) as { machine_name: string; issue: string } | undefined;
    if (!target) throw new Error("Breakdown report not found.");
    db.prepare("DELETE FROM breakdowns WHERE id = ?").run(breakdownId);
    addActivity(
      `Removed breakdown record for ${target.machine_name} (${target.issue}).`,
      "maintenance"
    );
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "BREAKDOWN_DELETED",
      resourceType: "BREAKDOWN",
      resourceId: breakdownId,
      details: `Deleted breakdown record for ${target.machine_name} (${target.issue}).`,
      status: "SUCCESS",
    });
  });
}

export function addWorkOrderRecord(
  input: Omit<WorkOrder, "id" | "orderNumber">,
  actor: UserProfile
): WorkOrder {
  return runInTransaction(() => {
    const machineRow = db
      .prepare("SELECT id, name FROM machines WHERE name = ?")
      .get(input.machine) as { id: string; name: string } | undefined;
    if (!machineRow) throw new Error("Selected machine does not exist.");

    const tech =
      input.technicianId || (input.assignee && input.assignee !== "Unassigned")
        ? (db
            .prepare("SELECT id, name FROM technicians WHERE id = ? OR name = ?")
            .get(input.technicianId ?? "", input.assignee ?? "") as
            | { id: string; name: string }
            | undefined)
        : undefined;

    const id = `wo-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    const orderNumber = nextWorkOrderNumberFromDb();
    const assignee = tech?.name || input.assignee || "Unassigned";

    db.prepare(
      `INSERT INTO work_orders (id, order_number, machine_id, machine_name, title, description, technician_id, assignee, priority, status, due_date, completed_at, estimated_hours)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
    ).run(
      id,
      orderNumber,
      machineRow.id,
      machineRow.name,
      input.title,
      input.description ?? null,
      tech?.id ?? null,
      assignee,
      input.priority,
      input.status || "Pending",
      input.dueDate,
      input.estimatedHours
    );

    addActivity(`Created ${orderNumber} for ${machineRow.name}.`, "maintenance");
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "WORK_ORDER_CREATED",
      resourceType: "WORK_ORDER",
      resourceId: id,
      details: `Created ${orderNumber} on ${machineRow.name} assigned to ${assignee}.`,
      status: "SUCCESS",
    });

    return {
      ...input,
      id,
      orderNumber,
      assignee,
      technicianId: tech?.id,
    };
  });
}

export function updateWorkOrderRecord(
  workOrderId: string,
  updates: Partial<Omit<WorkOrder, "id" | "orderNumber">>,
  actor: UserProfile
): void {
  runInTransaction(() => {
    const existing = db
      .prepare("SELECT * FROM work_orders WHERE id = ?")
      .get(workOrderId) as Record<string, unknown> | undefined;
    if (!existing) throw new Error("Work order not found.");

    const nextMachineName = updates.machine ?? String(existing.machine_name);
    const machineRow = db
      .prepare("SELECT id FROM machines WHERE name = ?")
      .get(nextMachineName) as { id: string } | undefined;

    let nextAssignee = updates.assignee ?? String(existing.assignee);
    let nextTechId: string | null = existing.technician_id
      ? String(existing.technician_id)
      : null;

    if (updates.assignee === "Unassigned") {
      nextAssignee = "Unassigned";
      nextTechId = null;
    } else if (updates.technicianId || updates.assignee) {
      const tech = db
        .prepare("SELECT id, name FROM technicians WHERE id = ? OR name = ?")
        .get(updates.technicianId ?? "", updates.assignee ?? "") as
        | { id: string; name: string }
        | undefined;
      if (tech) {
        nextAssignee = tech.name;
        nextTechId = tech.id;
      }
    }

    db.prepare(
      `UPDATE work_orders
       SET machine_id = ?, machine_name = ?, title = ?, description = ?, technician_id = ?, assignee = ?, priority = ?, due_date = ?, estimated_hours = ?
       WHERE id = ?`
    ).run(
      machineRow?.id ?? (existing.machine_id ? String(existing.machine_id) : null),
      nextMachineName,
      updates.title ?? String(existing.title),
      updates.description !== undefined
        ? updates.description ?? null
        : existing.description
          ? String(existing.description)
          : null,
      nextTechId,
      nextAssignee,
      updates.priority ?? String(existing.priority),
      updates.dueDate ?? String(existing.due_date),
      updates.estimatedHours ?? Number(existing.estimated_hours),
      workOrderId
    );

    const orderNumber = String(existing.order_number);
    addActivity(`Updated ${orderNumber} (${nextMachineName}).`, "maintenance");
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "WORK_ORDER_UPDATED",
      resourceType: "WORK_ORDER",
      resourceId: workOrderId,
      details: `Updated ${orderNumber} (${nextMachineName}, assignee=${nextAssignee}).`,
      status: "SUCCESS",
    });
  });
}

export function updateWorkOrderStatusRecord(
  workOrderId: string,
  status: WorkOrderStatus,
  actor: UserProfile
): void {
  runInTransaction(() => {
    const existing = db
      .prepare("SELECT * FROM work_orders WHERE id = ?")
      .get(workOrderId) as Record<string, unknown> | undefined;
    if (!existing) throw new Error("Work order not found.");

    // Technicians may only update status on orders assigned to them (or matching their technicianId/name)
    if (actor.role === "TECHNICIAN") {
      const matchesTechId =
        actor.technicianId &&
        existing.technician_id &&
        String(existing.technician_id) === actor.technicianId;
      const matchesName =
        String(existing.assignee).toLowerCase() === actor.name.toLowerCase();
      if (!matchesTechId && !matchesName) {
        writeAuditLog({
          userId: actor.id,
          actorName: actor.name,
          actorRole: actor.role,
          action: "ACCESS_DENIED",
          resourceType: "WORK_ORDER",
          resourceId: workOrderId,
          details: `Technician ${actor.name} attempted to modify unassigned work order ${String(existing.order_number)}.`,
          status: "DENIED",
        });
        throw new Error(
          "Permission denied: technicians can only update work orders assigned to them."
        );
      }
    }

    if (String(existing.status) === status) return;
    const completedAt =
      status === "Completed" ? new Date().toISOString().slice(0, 10) : null;
    db.prepare(
      "UPDATE work_orders SET status = ?, completed_at = ? WHERE id = ?"
    ).run(status, completedAt, workOrderId);

    const orderNumber = String(existing.order_number);
    const machineName = String(existing.machine_name);
    addActivity(
      `${orderNumber} (${machineName}) marked ${status}.`,
      status === "Completed" ? "resolved" : "maintenance"
    );
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "WORK_ORDER_STATUS_CHANGED",
      resourceType: "WORK_ORDER",
      resourceId: workOrderId,
      details: `${orderNumber} status updated to ${status}.`,
      status: "SUCCESS",
    });
  });
}

export function deleteWorkOrderRecord(
  workOrderId: string,
  actor: UserProfile
): void {
  runInTransaction(() => {
    const existing = db
      .prepare("SELECT order_number FROM work_orders WHERE id = ?")
      .get(workOrderId) as { order_number: string } | undefined;
    if (!existing) throw new Error("Work order not found.");
    db.prepare("DELETE FROM work_orders WHERE id = ?").run(workOrderId);
    addActivity(`Deleted work order ${existing.order_number}.`, "maintenance");
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "WORK_ORDER_DELETED",
      resourceType: "WORK_ORDER",
      resourceId: workOrderId,
      details: `Deleted work order ${existing.order_number}.`,
      status: "SUCCESS",
    });
  });
}

function nextTechCodeFromDb(): string {
  const rows = db
    .prepare("SELECT tech_code FROM technicians")
    .all() as Array<{ tech_code: string }>;
  const maxNum = rows.reduce((max, r) => {
    const m = r.tech_code.match(/TECH-(\d+)/i);
    if (!m) return max;
    const val = Number(m[1]);
    return Number.isFinite(val) && val > max ? val : max;
  }, 0);
  return `TECH-${String(maxNum + 1).padStart(2, "0")}`;
}

export function addTechnicianRecord(
  input: Omit<Technician, "id" | "techCode"> & { techCode?: string },
  actor: UserProfile
): Technician {
  return runInTransaction(() => {
    const code = input.techCode?.trim().toUpperCase() || nextTechCodeFromDb();
    const dup = db
      .prepare("SELECT id FROM technicians WHERE tech_code = ?")
      .get(code);
    if (dup) throw new Error("A technician with that Technician ID already exists.");

    const id = `tech-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    db.prepare(
      `INSERT INTO technicians (id, tech_code, name, role, skills_json, availability, shift, contact)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      code,
      input.name,
      input.role,
      JSON.stringify(input.skills),
      input.availability,
      input.shift,
      input.contact
    );
    addActivity(`Added technician ${input.name} (${code}).`, "running");
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "TECHNICIAN_CREATED",
      resourceType: "TECHNICIAN",
      resourceId: id,
      details: `Added technician ${input.name} (${code}).`,
      status: "SUCCESS",
    });
    return { ...input, id, techCode: code };
  });
}

export function updateTechnicianRecord(
  techId: string,
  updates: Partial<Omit<Technician, "id">>,
  actor: UserProfile
): void {
  runInTransaction(() => {
    const existing = db
      .prepare("SELECT * FROM technicians WHERE id = ?")
      .get(techId) as Record<string, unknown> | undefined;
    if (!existing) throw new Error("Technician not found.");

    const prevName = String(existing.name);
    const nextName = updates.name?.trim() || prevName;
    const nextSkills = updates.skills
      ? JSON.stringify(updates.skills)
      : String(existing.skills_json);

    db.prepare(
      `UPDATE technicians
       SET tech_code = ?, name = ?, role = ?, skills_json = ?, availability = ?, shift = ?, contact = ?
       WHERE id = ?`
    ).run(
      updates.techCode?.trim().toUpperCase() || String(existing.tech_code),
      nextName,
      updates.role ?? String(existing.role),
      nextSkills,
      updates.availability ?? String(existing.availability),
      updates.shift ?? String(existing.shift),
      updates.contact ?? String(existing.contact),
      techId
    );

    if (nextName !== prevName) {
      db.prepare(
        "UPDATE work_orders SET assignee = ? WHERE technician_id = ? OR assignee = ?"
      ).run(nextName, techId, prevName);
    }

    addActivity(`Updated technician profile for ${nextName}.`, "running");
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "TECHNICIAN_UPDATED",
      resourceType: "TECHNICIAN",
      resourceId: techId,
      details: `Updated technician ${nextName}.`,
      status: "SUCCESS",
    });
  });
}

export function updateTechnicianAvailabilityRecord(
  techId: string,
  availability: TechnicianAvailability,
  actor: UserProfile
): void {
  runInTransaction(() => {
    const existing = db
      .prepare("SELECT name, availability FROM technicians WHERE id = ?")
      .get(techId) as { name: string; availability: string } | undefined;
    if (!existing) throw new Error("Technician not found.");
    if (existing.availability === availability) return;

    db.prepare("UPDATE technicians SET availability = ? WHERE id = ?").run(
      availability,
      techId
    );
    addActivity(
      `${existing.name} availability set to ${availability}.`,
      availability === "Available" ? "running" : "maintenance"
    );
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "TECHNICIAN_AVAILABILITY_UPDATED",
      resourceType: "TECHNICIAN",
      resourceId: techId,
      details: `${existing.name} availability set to ${availability}.`,
      status: "SUCCESS",
    });
  });
}

export function deleteTechnicianRecord(techId: string, actor: UserProfile): void {
  runInTransaction(() => {
    const existing = db
      .prepare("SELECT name, tech_code FROM technicians WHERE id = ?")
      .get(techId) as { name: string; tech_code: string } | undefined;
    if (!existing) throw new Error("Technician not found.");

    db.prepare(
      "UPDATE work_orders SET assignee = 'Unassigned', technician_id = NULL WHERE technician_id = ? OR assignee = ?"
    ).run(techId, existing.name);
    db.prepare("DELETE FROM technicians WHERE id = ?").run(techId);

    addActivity(
      `Removed technician ${existing.name} (${existing.tech_code}).`,
      "maintenance"
    );
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "TECHNICIAN_DELETED",
      resourceType: "TECHNICIAN",
      resourceId: techId,
      details: `Removed technician ${existing.name} (${existing.tech_code}).`,
      status: "SUCCESS",
    });
  });
}

function nextPartSkuFromDb(): string {
  const rows = db
    .prepare("SELECT sku FROM inventory")
    .all() as Array<{ sku: string }>;
  const maxNum = rows.reduce((max, r) => {
    const m = r.sku.match(/(\d+)$/);
    if (!m) return max;
    const val = Number(m[1]);
    return Number.isFinite(val) && val >= 1000 && val > max ? val : max;
  }, 1000);
  let candidate = `SP-${maxNum + 1}`;
  const skus = new Set(rows.map((r) => r.sku.toUpperCase()));
  while (skus.has(candidate)) {
    candidate = `SP-${Number(candidate.replace("SP-", "")) + 1}`;
  }
  return candidate;
}

export function addInventoryItemRecord(
  input: Omit<InventoryItem, "id" | "sku"> & { sku?: string },
  actor: UserProfile
): InventoryItem {
  return runInTransaction(() => {
    const sku = input.sku?.trim().toUpperCase() || nextPartSkuFromDb();
    const dup = db.prepare("SELECT id FROM inventory WHERE sku = ?").get(sku);
    if (dup) throw new Error(`Part ID ${sku} already exists.`);

    const id = `inv-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    const supplier = input.supplier.trim() || "Grainger Industrial";
    const qty = Math.max(0, Math.floor(input.quantity));
    const reorderLevel = Math.max(1, Math.floor(input.reorderLevel));
    const unitCostUsd = Math.max(1, Number(input.unitCostUsd));

    db.prepare(
      `INSERT INTO inventory (id, sku, name, category, compatible_machine, supplier, quantity, reorder_level, unit_cost_usd)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      sku,
      input.name,
      input.category,
      input.compatibleMachine,
      supplier,
      qty,
      reorderLevel,
      unitCostUsd
    );

    if (qty > 0) {
      db.prepare(
        `INSERT INTO stock_transactions (id, part_id, part_sku, part_name, type, quantity, balance_after, work_order_id, work_order_number, machine, performed_by, timestamp, note)
         VALUES (?, ?, ?, ?, 'Incoming', ?, ?, NULL, NULL, ?, ?, ?, ?)`
      ).run(
        `tx-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
        id,
        sku,
        input.name,
        qty,
        qty,
        input.compatibleMachine,
        actor.name,
        fullTimestamp(),
        `Initial stock received from ${supplier}.`
      );
    }

    addActivity(
      `Added spare part ${sku} (${input.name}).`,
      qty <= reorderLevel ? "maintenance" : "running"
    );
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "PART_CREATED",
      resourceType: "INVENTORY",
      resourceId: id,
      details: `Added spare part ${sku} (${input.name}) qty=${qty}.`,
      status: "SUCCESS",
    });

    return {
      id,
      sku,
      name: input.name,
      category: input.category,
      compatibleMachine: input.compatibleMachine,
      supplier,
      quantity: qty,
      reorderLevel,
      unitCostUsd,
    };
  });
}

export function updateInventoryItemRecord(
  itemId: string,
  updates: Partial<Omit<InventoryItem, "id">>,
  actor: UserProfile
): void {
  runInTransaction(() => {
    const existing = db
      .prepare("SELECT * FROM inventory WHERE id = ?")
      .get(itemId) as Record<string, unknown> | undefined;
    if (!existing) throw new Error("Spare part not found.");

    const nextSku = updates.sku?.trim().toUpperCase() || String(existing.sku);
    const nextName = updates.name?.trim() || String(existing.name);
    const nextQty =
      updates.quantity !== undefined
        ? Math.max(0, Math.floor(updates.quantity))
        : Number(existing.quantity);
    const nextReorder =
      updates.reorderLevel !== undefined
        ? Math.max(1, Math.floor(updates.reorderLevel))
        : Number(existing.reorder_level);
    const nextCost =
      updates.unitCostUsd !== undefined
        ? Math.max(1, Number(updates.unitCostUsd))
        : Number(existing.unit_cost_usd);

    db.prepare(
      `UPDATE inventory
       SET sku = ?, name = ?, category = ?, compatible_machine = ?, supplier = ?, quantity = ?, reorder_level = ?, unit_cost_usd = ?
       WHERE id = ?`
    ).run(
      nextSku,
      nextName,
      updates.category ?? String(existing.category),
      updates.compatibleMachine ?? String(existing.compatible_machine),
      updates.supplier?.trim() || String(existing.supplier),
      nextQty,
      nextReorder,
      nextCost,
      itemId
    );

    addActivity(`Updated spare part ${nextSku} (${nextName}).`, "running");
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "PART_UPDATED",
      resourceType: "INVENTORY",
      resourceId: itemId,
      details: `Updated spare part ${nextSku} (${nextName}).`,
      status: "SUCCESS",
    });
  });
}

export function deleteInventoryItemRecord(
  itemId: string,
  actor: UserProfile
): void {
  runInTransaction(() => {
    const existing = db
      .prepare("SELECT sku, name FROM inventory WHERE id = ?")
      .get(itemId) as { sku: string; name: string } | undefined;
    if (!existing) throw new Error("Spare part not found.");
    db.prepare("DELETE FROM inventory WHERE id = ?").run(itemId);
    addActivity(
      `Removed spare part ${existing.sku} (${existing.name}).`,
      "maintenance"
    );
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "PART_DELETED",
      resourceType: "INVENTORY",
      resourceId: itemId,
      details: `Removed spare part ${existing.sku} (${existing.name}).`,
      status: "SUCCESS",
    });
  });
}

export function receiveStockRecord(
  input: {
    partId: string;
    quantity: number;
    performedBy?: string;
    note?: string;
  },
  actor: UserProfile
): void {
  const qty = Math.floor(input.quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error("Incoming quantity must be at least 1.");
  }

  runInTransaction(() => {
    const target = db
      .prepare("SELECT * FROM inventory WHERE id = ?")
      .get(input.partId) as Record<string, unknown> | undefined;
    if (!target) throw new Error("Selected spare part was not found.");

    const nextQty = Number(target.quantity) + qty;
    db.prepare("UPDATE inventory SET quantity = ? WHERE id = ?").run(
      nextQty,
      input.partId
    );

    const performer = input.performedBy?.trim() || actor.name;
    const note =
      input.note?.trim() ||
      `Incoming stock from ${String(target.supplier)}`;

    db.prepare(
      `INSERT INTO stock_transactions (id, part_id, part_sku, part_name, type, quantity, balance_after, work_order_id, work_order_number, machine, performed_by, timestamp, note)
       VALUES (?, ?, ?, ?, 'Incoming', ?, ?, NULL, NULL, ?, ?, ?, ?)`
    ).run(
      `tx-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      String(target.id),
      String(target.sku),
      String(target.name),
      qty,
      nextQty,
      String(target.compatible_machine),
      performer,
      fullTimestamp(),
      note
    );

    addActivity(
      `Received +${qty} ${String(target.name)} (${nextQty} in stock).`,
      "running"
    );
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "STOCK_RECEIVED",
      resourceType: "INVENTORY",
      resourceId: String(target.id),
      details: `Received +${qty} ${String(target.sku)} (balance=${nextQty}).`,
      status: "SUCCESS",
    });
  });
}

export function issueStockRecord(
  input: {
    partId: string;
    quantity: number;
    workOrderId?: string;
    performedBy?: string;
    note?: string;
  },
  actor: UserProfile
): void {
  const qty = Math.floor(input.quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error("Issued quantity must be at least 1.");
  }

  runInTransaction(() => {
    const target = db
      .prepare("SELECT * FROM inventory WHERE id = ?")
      .get(input.partId) as Record<string, unknown> | undefined;
    if (!target) throw new Error("Selected spare part was not found.");

    const currentQty = Number(target.quantity);
    if (qty > currentQty) {
      throw new Error(
        `Cannot issue ${qty} unit(s): only ${currentQty} unit(s) of ${String(target.name)} available.`
      );
    }

    let wo: Record<string, unknown> | undefined;
    if (input.workOrderId) {
      wo = db
        .prepare("SELECT * FROM work_orders WHERE id = ?")
        .get(input.workOrderId) as Record<string, unknown> | undefined;
      if (!wo) throw new Error("Linked work order not found.");

      if (actor.role === "TECHNICIAN") {
        const matchesTech =
          actor.technicianId &&
          wo.technician_id &&
          String(wo.technician_id) === actor.technicianId;
        const matchesName =
          String(wo.assignee).toLowerCase() === actor.name.toLowerCase();
        if (!matchesTech && !matchesName) {
          throw new Error(
            "Technicians can only issue parts to work orders assigned to them."
          );
        }
      }
    }

    const nextQty = currentQty - qty;
    db.prepare("UPDATE inventory SET quantity = ? WHERE id = ?").run(
      nextQty,
      input.partId
    );

    if (wo) {
      db.prepare(
        `INSERT INTO work_order_parts (work_order_id, part_id, part_sku, part_name, quantity, unit_cost_usd)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        String(wo.id),
        String(target.id),
        String(target.sku),
        String(target.name),
        qty,
        Number(target.unit_cost_usd)
      );
    }

    const performer =
      input.performedBy?.trim() ||
      (wo ? String(wo.assignee) : "") ||
      actor.name;
    const note =
      input.note?.trim() ||
      (wo
        ? `Issued to ${String(wo.order_number)} (${String(wo.machine_name)})`
        : "Issued for maintenance");

    db.prepare(
      `INSERT INTO stock_transactions (id, part_id, part_sku, part_name, type, quantity, balance_after, work_order_id, work_order_number, machine, performed_by, timestamp, note)
       VALUES (?, ?, ?, ?, 'Issued', ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `tx-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      String(target.id),
      String(target.sku),
      String(target.name),
      qty,
      nextQty,
      wo ? String(wo.id) : null,
      wo ? String(wo.order_number) : null,
      wo ? String(wo.machine_name) : String(target.compatible_machine),
      performer,
      fullTimestamp(),
      note
    );

    const isLow = nextQty <= Number(target.reorder_level);
    addActivity(
      `Issued ${qty}x ${String(target.name)}${wo ? ` to ${String(wo.order_number)}` : ""} (${nextQty} left${isLow ? " · Low Stock" : ""}).`,
      isLow ? "maintenance" : "running"
    );
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "STOCK_ISSUED",
      resourceType: "INVENTORY",
      resourceId: String(target.id),
      details: `Issued ${qty}x ${String(target.sku)}${wo ? ` to ${String(wo.order_number)}` : ""} (balance=${nextQty}).`,
      status: "SUCCESS",
    });
  });
}

export function updateSettingsRecord(
  partial: Partial<PlantSettings>,
  actor: UserProfile
): void {
  runInTransaction(() => {
    const s = db
      .prepare("SELECT * FROM settings WHERE id = 1")
      .get() as Record<string, unknown>;

    const nextFacility = partial.facilityName?.trim() || String(s.facility_name);
    const nextManager = partial.plantManager?.trim() || String(s.plant_manager);
    const nextShift = partial.shiftSchedule?.trim() || String(s.shift_schedule);
    const nextRate =
      partial.hourlyDowntimeCostUsd !== undefined
        ? Math.max(50, Number(partial.hourlyDowntimeCostUsd))
        : Number(s.hourly_downtime_cost_usd);
    const nextAuto =
      partial.autoCreateWorkOrder !== undefined
        ? partial.autoCreateWorkOrder
          ? 1
          : 0
        : Number(s.auto_create_work_order);
    const nextLow =
      partial.lowStockAlertThresholdPct !== undefined
        ? Number(partial.lowStockAlertThresholdPct)
        : Number(s.low_stock_alert_threshold_pct);
    const nextBanner =
      partial.demoBannerDismissed !== undefined
        ? partial.demoBannerDismissed
          ? 1
          : 0
        : Number(s.demo_banner_dismissed);

    db.prepare(
      `UPDATE settings
       SET facility_name = ?, plant_manager = ?, shift_schedule = ?, hourly_downtime_cost_usd = ?, auto_create_work_order = ?, low_stock_alert_threshold_pct = ?, demo_banner_dismissed = ?
       WHERE id = 1`
    ).run(
      nextFacility,
      nextManager,
      nextShift,
      nextRate,
      nextAuto,
      nextLow,
      nextBanner
    );

    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "SETTINGS_UPDATED",
      resourceType: "SETTINGS",
      resourceId: "1",
      details: `Updated plant settings (${nextFacility}, lead=${nextManager}).`,
      status: "SUCCESS",
    });
  });
}

// ---------------- AUDIT LOGS & DATABASE BACKUPS / RECOVERY ----------------

export function listAuditLogs(limit = 150): AuditLogEntry[] {
  const rows = db
    .prepare("SELECT * FROM audit_logs ORDER BY timestamp DESC, rowid DESC LIMIT ?")
    .all(limit) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    userId: r.user_id ? String(r.user_id) : undefined,
    actorName: String(r.actor_name),
    actorRole: String(r.actor_role),
    action: String(r.action),
    resourceType: String(r.resource_type),
    resourceId: r.resource_id ? String(r.resource_id) : undefined,
    details: String(r.details),
    status: String(r.status) as AuditLogEntry["status"],
    timestamp: String(r.timestamp),
  }));
}

function clearOperationalTables(): void {
  db.exec(`
    DELETE FROM stock_transactions;
    DELETE FROM work_order_parts;
    DELETE FROM work_orders;
    DELETE FROM breakdown_history;
    DELETE FROM breakdowns;
    DELETE FROM production_runs;
    DELETE FROM maintenance_schedules;
    DELETE FROM inventory;
    DELETE FROM machines;
    DELETE FROM technicians;
    DELETE FROM monthly_downtime;
    DELETE FROM category_counts;
    DELETE FROM activities;
    DELETE FROM settings;
  `);
}

function buildBackupPayload(): {
  schemaVersion: number;
  exportedAt: string;
  data: FactoryState;
} {
  return {
    schemaVersion: 4,
    exportedAt: nowIso(),
    data: getFactoryState(),
  };
}

export function createDatabaseBackup(
  label: string,
  actor: UserProfile
): DatabaseBackupSummary {
  return runInTransaction(() => {
    const payload = buildBackupPayload();
    const json = JSON.stringify(payload);
    const id = `bak-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    const createdAt = fullTimestamp();
    const sizeBytes = Buffer.byteLength(json, "utf8");

    db.prepare(
      `INSERT INTO backups (id, label, created_by, created_at, size_bytes, snapshot_json)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, label.trim() || "Manual Backup", actor.name, createdAt, sizeBytes, json);

    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "DB_BACKUP_CREATED",
      resourceType: "DATABASE",
      resourceId: id,
      details: `Created database backup "${label}" (${sizeBytes} bytes).`,
      status: "SUCCESS",
    });

    return {
      id,
      label: label.trim() || "Manual Backup",
      createdBy: actor.name,
      createdAt,
      sizeBytes,
    };
  });
}

export function listDatabaseBackups(): DatabaseBackupSummary[] {
  const rows = db
    .prepare(
      "SELECT id, label, created_by, created_at, size_bytes FROM backups ORDER BY created_at DESC, rowid DESC"
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    label: String(r.label),
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
    sizeBytes: Number(r.size_bytes),
  }));
}

export function getDatabaseBackupPayload(backupId: string): string | null {
  const row = db
    .prepare("SELECT snapshot_json FROM backups WHERE id = ?")
    .get(backupId) as { snapshot_json: string } | undefined;
  return row ? row.snapshot_json : null;
}

export function validateBackupSnapshot(raw: unknown): FactoryState {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid backup format: expected JSON object.");
  }
  const obj = raw as Record<string, unknown>;
  const candidate = (obj.data && typeof obj.data === "object"
    ? obj.data
    : obj) as Partial<FactoryState>;

  if (
    !Array.isArray(candidate.machines) ||
    !Array.isArray(candidate.breakdowns) ||
    !Array.isArray(candidate.workOrders) ||
    !Array.isArray(candidate.technicians) ||
    !Array.isArray(candidate.inventory) ||
    !Array.isArray(candidate.stockTransactions) ||
    !candidate.settings ||
    typeof candidate.settings !== "object"
  ) {
    throw new Error(
      "Backup validation failed: missing required machines, breakdowns, workOrders, technicians, inventory, stockTransactions, or settings."
    );
  }

  return {
    machines: candidate.machines,
    breakdowns: candidate.breakdowns,
    workOrders: candidate.workOrders,
    technicians: candidate.technicians,
    inventory: candidate.inventory,
    stockTransactions: candidate.stockTransactions,
    productionRuns: Array.isArray(candidate.productionRuns)
      ? candidate.productionRuns
      : SEED_FACTORY_STATE.productionRuns,
    maintenanceSchedules: Array.isArray(candidate.maintenanceSchedules)
      ? candidate.maintenanceSchedules
      : SEED_FACTORY_STATE.maintenanceSchedules,
    monthlyDowntime: Array.isArray(candidate.monthlyDowntime)
      ? candidate.monthlyDowntime
      : SEED_FACTORY_STATE.monthlyDowntime,
    baseCategoryCounts: Array.isArray(candidate.baseCategoryCounts)
      ? candidate.baseCategoryCounts
      : SEED_FACTORY_STATE.baseCategoryCounts,
    activities: Array.isArray(candidate.activities)
      ? candidate.activities
      : [],
    settings: {
      ...SEED_FACTORY_STATE.settings,
      ...candidate.settings,
    },
  };
}

export function restoreFromBackupId(backupId: string, actor: UserProfile): void {
  const rawJson = getDatabaseBackupPayload(backupId);
  if (!rawJson) throw new Error("Backup snapshot not found.");
  const parsed = JSON.parse(rawJson) as unknown;
  const validated = validateBackupSnapshot(parsed);

  runInTransaction(() => {
    // Save automatic safety backup first to prevent accidental data loss
    const safetyJson = JSON.stringify(buildBackupPayload());
    db.prepare(
      `INSERT INTO backups (id, label, created_by, created_at, size_bytes, snapshot_json)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      `bak-auto-${Date.now()}`,
      `Auto Safety Backup (Before Restore ${backupId})`,
      actor.name,
      fullTimestamp(),
      Buffer.byteLength(safetyJson, "utf8"),
      safetyJson
    );

    clearOperationalTables();
    insertFactoryData(validated);
    addActivity(`Database restored from snapshot ${backupId}.`, "resolved");

    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "DB_RESTORED",
      resourceType: "DATABASE",
      resourceId: backupId,
      details: `Restored factory database from backup ${backupId}.`,
      status: "SUCCESS",
    });
  });
}

export function restoreFromUploadedPayload(
  rawPayload: unknown,
  actor: UserProfile
): void {
  const validated = validateBackupSnapshot(rawPayload);

  runInTransaction(() => {
    const safetyJson = JSON.stringify(buildBackupPayload());
    db.prepare(
      `INSERT INTO backups (id, label, created_by, created_at, size_bytes, snapshot_json)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      `bak-auto-${Date.now()}`,
      `Auto Safety Backup (Before JSON Import)`,
      actor.name,
      fullTimestamp(),
      Buffer.byteLength(safetyJson, "utf8"),
      safetyJson
    );

    clearOperationalTables();
    insertFactoryData(validated);
    addActivity(`Database recovered from imported backup file.`, "resolved");

    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "DB_IMPORTED_RESTORE",
      resourceType: "DATABASE",
      details: `Recovered database from uploaded JSON backup (${validated.machines.length} machines, ${validated.inventory.length} parts).`,
      status: "SUCCESS",
    });
  });
}

export function resetDemoDatabase(actor: UserProfile): void {
  runInTransaction(() => {
    const safetyJson = JSON.stringify(buildBackupPayload());
    db.prepare(
      `INSERT INTO backups (id, label, created_by, created_at, size_bytes, snapshot_json)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      `bak-auto-${Date.now()}`,
      "Auto Safety Backup (Before Demo Reset)",
      actor.name,
      fullTimestamp(),
      Buffer.byteLength(safetyJson, "utf8"),
      safetyJson
    );

    clearOperationalTables();
    insertFactoryData(SEED_FACTORY_STATE);

    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "DB_DEMO_RESET",
      resourceType: "DATABASE",
      details: `Reset factory operational records to baseline demo dataset.`,
      status: "SUCCESS",
    });
  });
}

// ---------------- PRODUCTION RUNS CRUD ----------------

export function addProductionRunRecord(
  input: Omit<ProductionRun, "id" | "batchCode"> & { batchCode?: string },
  actor: UserProfile
): ProductionRun {
  return runInTransaction(() => {
    const existingCodes = db
      .prepare("SELECT batch_code FROM production_runs")
      .all() as Array<{ batch_code: string }>;
    const maxNum = existingCodes.reduce((max, r) => {
      const m = r.batch_code.match(/(\d+)$/);
      if (!m) return max;
      const n = Number(m[1]);
      return Number.isFinite(n) && n >= 4100 && n > max ? n : max;
    }, 4100);
    const batchCode = input.batchCode?.trim().toUpperCase() || `BATCH-${maxNum + 1}`;
    const dup = db
      .prepare("SELECT id FROM production_runs WHERE batch_code = ?")
      .get(batchCode);
    if (dup) {
      throw new Error(`Batch code ${batchCode} already exists.`);
    }

    const id = `prod-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    db.prepare(
      `INSERT INTO production_runs (id, batch_code, product_name, machine_name, line, shift, target_units, actual_units, defect_units, status, run_date, operator, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      batchCode,
      input.productName,
      input.machine,
      input.line,
      input.shift,
      input.targetUnits,
      input.actualUnits,
      input.defectUnits,
      input.status,
      input.runDate,
      input.operator,
      input.notes ?? null
    );

    addActivity(
      `Production batch ${batchCode} (${input.productName}) scheduled on ${input.machine}.`,
      input.status === "Halted" ? "breakdown" : "running"
    );
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "PRODUCTION_CREATED",
      resourceType: "PRODUCTION_RUN",
      resourceId: id,
      details: `Created production batch ${batchCode} (${input.productName}).`,
      status: "SUCCESS",
    });

    return { ...input, id, batchCode };
  });
}

export function updateProductionRunRecord(
  id: string,
  updates: Partial<Omit<ProductionRun, "id">>,
  actor: UserProfile
): void {
  runInTransaction(() => {
    const row = db
      .prepare("SELECT * FROM production_runs WHERE id = ?")
      .get(id) as Record<string, unknown> | undefined;
    if (!row) throw new Error("Production batch not found.");

    const nextBatchCode =
      updates.batchCode !== undefined
        ? updates.batchCode.trim().toUpperCase()
        : String(row.batch_code);
    const nextProduct =
      updates.productName !== undefined
        ? updates.productName
        : String(row.product_name);
    const nextMachine =
      updates.machine !== undefined ? updates.machine : String(row.machine_name);
    const nextLine = updates.line !== undefined ? updates.line : String(row.line);
    const nextShift = updates.shift !== undefined ? updates.shift : String(row.shift);
    const nextTarget =
      updates.targetUnits !== undefined
        ? updates.targetUnits
        : Number(row.target_units);
    const nextActual =
      updates.actualUnits !== undefined
        ? updates.actualUnits
        : Number(row.actual_units);
    const nextDefects =
      updates.defectUnits !== undefined
        ? updates.defectUnits
        : Number(row.defect_units);
    const nextStatus =
      updates.status !== undefined
        ? updates.status
        : (String(row.status) as ProductionStatus);
    const nextDate =
      updates.runDate !== undefined ? updates.runDate : String(row.run_date);
    const nextOperator =
      updates.operator !== undefined ? updates.operator : String(row.operator);
    const nextNotes =
      updates.notes !== undefined
        ? updates.notes ?? null
        : (row.notes ? String(row.notes) : null);

    db.prepare(
      `UPDATE production_runs
       SET batch_code = ?, product_name = ?, machine_name = ?, line = ?, shift = ?,
           target_units = ?, actual_units = ?, defect_units = ?, status = ?, run_date = ?, operator = ?, notes = ?
       WHERE id = ?`
    ).run(
      nextBatchCode,
      nextProduct,
      nextMachine,
      nextLine,
      nextShift,
      nextTarget,
      nextActual,
      nextDefects,
      nextStatus,
      nextDate,
      nextOperator,
      nextNotes,
      id
    );

    if (updates.status && updates.status !== String(row.status)) {
      addActivity(
        `Production batch ${nextBatchCode} updated to ${nextStatus}.`,
        nextStatus === "Halted" ? "breakdown" : "resolved"
      );
    }

    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "PRODUCTION_UPDATED",
      resourceType: "PRODUCTION_RUN",
      resourceId: id,
      details: `Updated production batch ${nextBatchCode} (${nextStatus}).`,
      status: "SUCCESS",
    });
  });
}

export function deleteProductionRunRecord(id: string, actor: UserProfile): void {
  runInTransaction(() => {
    const row = db
      .prepare("SELECT batch_code FROM production_runs WHERE id = ?")
      .get(id) as { batch_code: string } | undefined;
    if (!row) throw new Error("Production batch not found.");
    db.prepare("DELETE FROM production_runs WHERE id = ?").run(id);
    addActivity(`Removed production batch ${row.batch_code}.`, "maintenance");
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "PRODUCTION_DELETED",
      resourceType: "PRODUCTION_RUN",
      resourceId: id,
      details: `Deleted production batch ${row.batch_code}.`,
      status: "SUCCESS",
    });
  });
}

// ---------------- MAINTENANCE SCHEDULES CRUD ----------------

export function addMaintenanceScheduleRecord(
  input: Omit<MaintenanceSchedule, "id" | "scheduleCode"> & {
    scheduleCode?: string;
  },
  actor: UserProfile
): MaintenanceSchedule {
  return runInTransaction(() => {
    const existingCodes = db
      .prepare("SELECT schedule_code FROM maintenance_schedules")
      .all() as Array<{ schedule_code: string }>;
    const maxNum = existingCodes.reduce((max, r) => {
      const m = r.schedule_code.match(/(\d+)$/);
      if (!m) return max;
      const n = Number(m[1]);
      return Number.isFinite(n) && n >= 100 && n > max ? n : max;
    }, 100);
    const scheduleCode =
      input.scheduleCode?.trim().toUpperCase() || `PM-${maxNum + 1}`;
    const dup = db
      .prepare("SELECT id FROM maintenance_schedules WHERE schedule_code = ?")
      .get(scheduleCode);
    if (dup) {
      throw new Error(`Schedule code ${scheduleCode} already exists.`);
    }

    const id = `pm-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    db.prepare(
      `INSERT INTO maintenance_schedules (id, schedule_code, machine_name, task_title, frequency, assignee, next_due_date, last_completed_date, estimated_hours, status, checklist)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      scheduleCode,
      input.machine,
      input.taskTitle,
      input.frequency,
      input.assignee,
      input.nextDueDate,
      input.lastCompletedDate ?? null,
      input.estimatedHours,
      input.status,
      input.checklist ?? null
    );

    addActivity(
      `Preventive maintenance ${scheduleCode} scheduled for ${input.machine}.`,
      "maintenance"
    );
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "MAINTENANCE_CREATED",
      resourceType: "MAINTENANCE_SCHEDULE",
      resourceId: id,
      details: `Created PM schedule ${scheduleCode} for ${input.machine}.`,
      status: "SUCCESS",
    });

    return { ...input, id, scheduleCode };
  });
}

export function updateMaintenanceScheduleRecord(
  id: string,
  updates: Partial<Omit<MaintenanceSchedule, "id">>,
  actor: UserProfile
): void {
  runInTransaction(() => {
    const row = db
      .prepare("SELECT * FROM maintenance_schedules WHERE id = ?")
      .get(id) as Record<string, unknown> | undefined;
    if (!row) throw new Error("Maintenance schedule not found.");

    const nextCode =
      updates.scheduleCode !== undefined
        ? updates.scheduleCode.trim().toUpperCase()
        : String(row.schedule_code);
    const nextMachine =
      updates.machine !== undefined ? updates.machine : String(row.machine_name);
    const nextTitle =
      updates.taskTitle !== undefined
        ? updates.taskTitle
        : String(row.task_title);
    const nextFreq =
      updates.frequency !== undefined
        ? updates.frequency
        : (String(row.frequency) as MaintenanceFrequency);
    const nextAssignee =
      updates.assignee !== undefined ? updates.assignee : String(row.assignee);
    const nextDue =
      updates.nextDueDate !== undefined
        ? updates.nextDueDate
        : String(row.next_due_date);
    const nextLastCompleted =
      updates.lastCompletedDate !== undefined
        ? updates.lastCompletedDate ?? null
        : updates.status === "Completed"
          ? new Date().toISOString().slice(0, 10)
          : row.last_completed_date
            ? String(row.last_completed_date)
            : null;
    const nextHours =
      updates.estimatedHours !== undefined
        ? updates.estimatedHours
        : Number(row.estimated_hours);
    const nextStatus =
      updates.status !== undefined
        ? updates.status
        : (String(row.status) as MaintenanceScheduleStatus);
    const nextChecklist =
      updates.checklist !== undefined
        ? updates.checklist ?? null
        : row.checklist
          ? String(row.checklist)
          : null;

    db.prepare(
      `UPDATE maintenance_schedules
       SET schedule_code = ?, machine_name = ?, task_title = ?, frequency = ?, assignee = ?,
           next_due_date = ?, last_completed_date = ?, estimated_hours = ?, status = ?, checklist = ?
       WHERE id = ?`
    ).run(
      nextCode,
      nextMachine,
      nextTitle,
      nextFreq,
      nextAssignee,
      nextDue,
      nextLastCompleted,
      nextHours,
      nextStatus,
      nextChecklist,
      id
    );

    if (updates.status && updates.status !== String(row.status)) {
      addActivity(
        `Maintenance schedule ${nextCode} (${nextMachine}) marked ${nextStatus}.`,
        nextStatus === "Completed" ? "resolved" : "maintenance"
      );
    }

    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "MAINTENANCE_UPDATED",
      resourceType: "MAINTENANCE_SCHEDULE",
      resourceId: id,
      details: `Updated PM schedule ${nextCode} (${nextStatus}).`,
      status: "SUCCESS",
    });
  });
}

export function deleteMaintenanceScheduleRecord(
  id: string,
  actor: UserProfile
): void {
  runInTransaction(() => {
    const row = db
      .prepare("SELECT schedule_code FROM maintenance_schedules WHERE id = ?")
      .get(id) as { schedule_code: string } | undefined;
    if (!row) throw new Error("Maintenance schedule not found.");
    db.prepare("DELETE FROM maintenance_schedules WHERE id = ?").run(id);
    addActivity(`Removed PM schedule ${row.schedule_code}.`, "maintenance");
    writeAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: "MAINTENANCE_DELETED",
      resourceType: "MAINTENANCE_SCHEDULE",
      resourceId: id,
      details: `Deleted PM schedule ${row.schedule_code}.`,
      status: "SUCCESS",
    });
  });
}

