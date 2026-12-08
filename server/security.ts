import crypto from "node:crypto";
import type { UserRole } from "../src/types/factory.ts";

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString("hex");

function getSigningSecret(): string {
  return process.env.SESSION_SECRET?.trim() || EPHEMERAL_FALLBACK_SECRET;
}

export function hashSecret(value: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(value, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifySecret(value: string, stored: string): boolean {
  if (!stored || !stored.includes(":")) return false;
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(value, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function hashToken(token: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(token)
    .digest("hex");
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function generateResetCode(): string {
  const digits = crypto.randomInt(100000, 999999);
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `FF-${digits}-${suffix}`;
}

export function normalizeEmail(email: unknown): string {
  if (typeof email !== "string") return "";
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

export function validatePasswordStrength(password: unknown): string | null {
  if (typeof password !== "string") return "Password is required.";
  if (password.length < 8) return "Password must be at least 8 characters.";
  if (password.length > 128) return "Password must be 128 characters or fewer.";
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must include at least one letter and one number.";
  }
  return null;
}

export function sanitizeString(
  val: unknown,
  maxLen = 200,
  fallback = ""
): string {
  if (typeof val !== "string") return fallback;
  return val.trim().slice(0, maxLen);
}

export function isValidUserRole(role: unknown): role is UserRole {
  return (
    role === "ADMIN" ||
    role === "FACTORY_MANAGER" ||
    role === "TECHNICIAN" ||
    role === "INVENTORY_MANAGER"
  );
}

const RATE_BUCKETS = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(
  key: string,
  maxAttempts = 25,
  windowMs = 10 * 60 * 1000
): boolean {
  const now = Date.now();
  const existing = RATE_BUCKETS.get(key);
  if (!existing || existing.resetAt <= now) {
    RATE_BUCKETS.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxAttempts) {
    return false;
  }
  existing.count += 1;
  return true;
}
