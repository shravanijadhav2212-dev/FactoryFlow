import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Database,
  Download,
  History,
  KeyRound,
  LogOut,
  Plus,
  RotateCcw,
  Search,
  Shield,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { formatRoleLabel, useAuth } from "../context/AuthContext";
import { useFactory } from "../context/FactoryContext";
import {
  AuditLogEntry,
  DatabaseBackupSummary,
  FactoryState,
  UserProfile,
  UserRole,
} from "../types/factory";
import {
  ApiError,
  apiFetch,
  downloadAuthorizedFile,
} from "../utils/apiClient";

type SecurityTab = "profile" | "users" | "backups" | "audit";

const ROLE_OPTIONS: UserRole[] = [
  "ADMIN",
  "FACTORY_MANAGER",
  "TECHNICIAN",
  "INVENTORY_MANAGER",
];

const RBAC_MATRIX: Array<{
  role: UserRole;
  scope: string;
}> = [
  {
    role: "ADMIN",
    scope:
      "Full system control: users, roles, password reset codes, audit logs, SQLite backup & recovery, plant settings, and all modules.",
  },
  {
    role: "FACTORY_MANAGER",
    scope:
      "Manage machine fleet, triage & resolve breakdown reports, schedule work orders, manage technicians, and view analytics & factory reports.",
  },
  {
    role: "TECHNICIAN",
    scope:
      "View machine fleet (read-only), report breakdowns, update assigned work orders, and issue spare parts against assigned orders.",
  },
  {
    role: "INVENTORY_MANAGER",
    scope:
      "Manage spare parts catalog, receive supplier deliveries, issue maintenance stock, and export inventory & low-stock reports.",
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SecurityAdminView() {
  const {
    user,
    isDemoMode,
    sessions,
    permissions,
    changePassword,
    logout,
    exitDemoMode,
    revokeSession,
    revokeOtherSessions,
  } = useAuth();
  const { state, replaceStateFromServer } = useFactory();

  const [activeTab, setActiveTab] = useState<SecurityTab>("profile");
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Profile & Change Password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);

  // Admin: Users
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserRole, setNewUserRole] = useState<UserRole>("TECHNICIAN");
  const [newUserTechId, setNewUserTechId] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserPhrase, setNewUserPhrase] = useState("");
  const [issuedResetInfo, setIssuedResetInfo] = useState<{
    email: string;
    resetCode: string;
    expiresAt: string;
  } | null>(null);

  // Admin: Backups
  const [backups, setBackups] = useState<DatabaseBackupSummary[]>([]);
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [backupLabel, setBackupLabel] = useState("");
  const [restoreTarget, setRestoreTarget] =
    useState<DatabaseBackupSummary | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);

  // Admin: Audit Logs
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditStatusFilter, setAuditStatusFilter] = useState<
    "ALL" | "SUCCESS" | "DENIED" | "FAILED"
  >("ALL");

  const showNotice = (type: "success" | "error", text: string) => {
    setBanner({ type, text });
  };

  const loadUsers = useCallback(async () => {
    if (isDemoMode || !permissions.canManageUsers) return;
    setUsersLoading(true);
    try {
      const res = await apiFetch<{ users: UserProfile[] }>("/api/admin/users");
      setUsersList(res.users);
    } catch (err) {
      showNotice(
        "error",
        err instanceof ApiError ? err.message : "Failed to load user accounts."
      );
    } finally {
      setUsersLoading(false);
    }
  }, [isDemoMode, permissions.canManageUsers]);

  const loadBackups = useCallback(async () => {
    if (isDemoMode || !permissions.canManageBackups) return;
    setBackupsLoading(true);
    try {
      const res = await apiFetch<{ backups: DatabaseBackupSummary[] }>(
        "/api/admin/backups"
      );
      setBackups(res.backups);
    } catch (err) {
      showNotice(
        "error",
        err instanceof ApiError
          ? err.message
          : "Failed to load database backups."
      );
    } finally {
      setBackupsLoading(false);
    }
  }, [isDemoMode, permissions.canManageBackups]);

  const loadAuditLogs = useCallback(async () => {
    if (isDemoMode || !permissions.canViewAuditLogs) return;
    setAuditLoading(true);
    try {
      const res = await apiFetch<{ logs: AuditLogEntry[] }>(
        "/api/admin/audit-logs"
      );
      setAuditLogs(res.logs);
    } catch (err) {
      showNotice(
        "error",
        err instanceof ApiError ? err.message : "Failed to load audit logs."
      );
    } finally {
      setAuditLoading(false);
    }
  }, [isDemoMode, permissions.canViewAuditLogs]);

  useEffect(() => {
    if (isDemoMode) return;
    if (activeTab === "users" && permissions.canManageUsers) {
      void loadUsers();
    } else if (activeTab === "backups" && permissions.canManageBackups) {
      void loadBackups();
    } else if (activeTab === "audit" && permissions.canViewAuditLogs) {
      void loadAuditLogs();
    }
  }, [
    isDemoMode,
    activeTab,
    permissions.canManageUsers,
    permissions.canManageBackups,
    permissions.canViewAuditLogs,
    loadUsers,
    loadBackups,
    loadAuditLogs,
  ]);

  const linkedTechnician = useMemo(
    () =>
      user?.technicianId
        ? state.technicians.find((t) => t.id === user.technicianId)
        : state.technicians.find(
            (t) => t.name.toLowerCase() === (user?.name ?? "").toLowerCase()
          ),
    [state.technicians, user]
  );

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      const matchStatus =
        auditStatusFilter === "ALL" || entry.status === auditStatusFilter;
      const matchQuery =
        !q ||
        entry.actorName.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.resourceType.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [auditLogs, auditSearch, auditStatusFilter]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showNotice("error", "New password and confirmation do not match.");
      return;
    }
    setPasswordBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      showNotice("success", "Your password has been updated securely.");
    } catch (err) {
      showNotice(
        "error",
        err instanceof ApiError ? err.message : "Unable to change password."
      );
    } finally {
      setPasswordBusy(false);
    }
  };

  const handleRevokeOtherSessions = async () => {
    try {
      const count = await revokeOtherSessions();
      showNotice(
        "success",
        count > 0
          ? `Signed out ${count} other active session(s).`
          : "No other active sessions found."
      );
    } catch (err) {
      showNotice(
        "error",
        err instanceof ApiError ? err.message : "Unable to revoke sessions."
      );
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch<{ user: UserProfile }>("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          name: newUserName,
          email: newUserEmail,
          role: newUserRole,
          technicianId:
            newUserRole === "TECHNICIAN" && newUserTechId
              ? newUserTechId
              : undefined,
          password: newUserPassword,
          recoveryPhrase: newUserPhrase,
        }),
      });
      setCreateUserOpen(false);
      setNewUserName("");
      setNewUserEmail("");
      setNewUserTechId("");
      setNewUserPassword("");
      setNewUserPhrase("");
      showNotice("success", "New user account provisioned.");
      await loadUsers();
    } catch (err) {
      showNotice(
        "error",
        err instanceof ApiError ? err.message : "Unable to create user."
      );
    }
  };

  const handleUpdateUser = async (
    userId: string,
    updates: {
      role?: UserRole;
      isActive?: boolean;
      technicianId?: string | null;
    }
  ) => {
    try {
      await apiFetch<{ user: UserProfile }>(
        `/api/admin/users/${encodeURIComponent(userId)}`,
        {
          method: "PATCH",
          body: JSON.stringify(updates),
        }
      );
      showNotice("success", "User permissions updated.");
      await loadUsers();
    } catch (err) {
      showNotice(
        "error",
        err instanceof ApiError ? err.message : "Unable to update user."
      );
    }
  };

  const handleIssueResetCode = async (target: UserProfile) => {
    try {
      const res = await apiFetch<{ resetCode: string; expiresAt: string }>(
        `/api/admin/users/${encodeURIComponent(target.id)}/reset-code`,
        { method: "POST" }
      );
      setIssuedResetInfo({
        email: target.email,
        resetCode: res.resetCode,
        expiresAt: res.expiresAt,
      });
      showNotice(
        "success",
        `Generated single-use reset code for ${target.email}.`
      );
    } catch (err) {
      showNotice(
        "error",
        err instanceof ApiError
          ? err.message
          : "Unable to generate password reset code."
      );
    }
  };

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{
        backup: DatabaseBackupSummary;
        backups: DatabaseBackupSummary[];
      }>("/api/admin/backups", {
        method: "POST",
        body: JSON.stringify({
          label: backupLabel.trim() || `Manual Snapshot · ${new Date().toISOString().slice(0, 10)}`,
        }),
      });
      setBackups(res.backups);
      setBackupLabel("");
      showNotice(
        "success",
        `Database snapshot "${res.backup.label}" created (${formatBytes(res.backup.sizeBytes)}).`
      );
    } catch (err) {
      showNotice(
        "error",
        err instanceof ApiError ? err.message : "Failed to create backup."
      );
    }
  };

  const handleDownloadBackup = async (bak: DatabaseBackupSummary) => {
    try {
      await downloadAuthorizedFile(
        `/api/admin/backups/${encodeURIComponent(bak.id)}/download`,
        `factoryflow-backup-${bak.id}.json`
      );
    } catch (err) {
      showNotice(
        "error",
        err instanceof ApiError ? err.message : "Failed to download backup."
      );
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    setRestoreBusy(true);
    try {
      const res = await apiFetch<{
        state: FactoryState;
        backups: DatabaseBackupSummary[];
      }>(
        `/api/admin/backups/${encodeURIComponent(restoreTarget.id)}/restore`,
        { method: "POST" }
      );
      replaceStateFromServer(res.state);
      setBackups(res.backups);
      setRestoreTarget(null);
      showNotice(
        "success",
        `Database restored from "${restoreTarget.label}". A pre-restore safety snapshot was saved automatically.`
      );
    } catch (err) {
      showNotice(
        "error",
        err instanceof ApiError ? err.message : "Database restore failed."
      );
    } finally {
      setRestoreBusy(false);
    }
  };

  const handleImportBackupFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const res = await apiFetch<{
        state: FactoryState;
        backups: DatabaseBackupSummary[];
      }>("/api/admin/backups/import", {
        method: "POST",
        body: JSON.stringify({ snapshot: parsed }),
      });
      replaceStateFromServer(res.state);
      setBackups(res.backups);
      showNotice(
        "success",
        `Recovered database from "${file.name}". Pre-restore safety snapshot saved automatically.`
      );
    } catch (err) {
      showNotice(
        "error",
        err instanceof ApiError
          ? err.message
          : "Backup file failed schema validation."
      );
    }
  };

  if (!user) return null;

  if (isDemoMode) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-display font-bold tracking-tight text-[#142B3B]">
            Security &amp; Access Control
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Demo Sandbox Mode uses isolated browser persistence without touching
            real user accounts or the SQLite production database.
          </p>
        </div>

        <section className="bg-white p-6 rounded-lg border border-[#E5E9EF] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] px-2.5 py-1 rounded">
                <Shield className="w-3.5 h-3.5" />
                <span>Demo Sandbox Isolation Active</span>
              </div>
              <h2 className="text-base font-display font-semibold text-[#142B3B] pt-1">
                Real Authentication &amp; Database Backups Are Protected
              </h2>
              <p className="text-xs text-[#64748B] max-w-2xl leading-relaxed">
                Password updates, user provisioning, SQLite snapshots, and
                security audit trails require an authenticated session against
                the backend server. Exit Demo Mode to sign in or initialize your
                primary administrator account.
              </p>
            </div>
            <button
              type="button"
              onClick={exitDemoMode}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              <LogOut className="w-4 h-4" />
              <span>Exit Demo &amp; Sign In</span>
            </button>
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {RBAC_MATRIX.map((item) => (
            <div
              key={item.role}
              className="bg-white p-4 rounded-lg border border-[#E5E9EF]"
            >
              <div className="text-xs font-semibold text-[#142B3B]">
                {formatRoleLabel(item.role)}
              </div>
              <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                {item.scope}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-display font-bold tracking-tight text-[#142B3B]">
            Security &amp; Access Control
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Manage authenticated session security, role-based access control,
            SQLite database backups, and compliance audit logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E5E9EF]/70 rounded-md w-fit">
          <button
            type="button"
            onClick={() => setActiveTab("profile")}
            className={`px-3.5 py-1.5 text-sm font-medium rounded transition-colors whitespace-nowrap ${
              activeTab === "profile"
                ? "bg-white text-[#142B3B] shadow-xs"
                : "text-[#475569] hover:text-[#142B3B]"
            }`}
          >
            Profile &amp; Sessions
          </button>
          {permissions.canManageUsers && (
            <button
              type="button"
              onClick={() => setActiveTab("users")}
              className={`px-3.5 py-1.5 text-sm font-medium rounded transition-colors whitespace-nowrap ${
                activeTab === "users"
                  ? "bg-white text-[#142B3B] shadow-xs"
                  : "text-[#475569] hover:text-[#142B3B]"
              }`}
            >
              Users &amp; Roles
            </button>
          )}
          {permissions.canManageBackups && (
            <button
              type="button"
              onClick={() => setActiveTab("backups")}
              className={`px-3.5 py-1.5 text-sm font-medium rounded transition-colors whitespace-nowrap ${
                activeTab === "backups"
                  ? "bg-white text-[#142B3B] shadow-xs"
                  : "text-[#475569] hover:text-[#142B3B]"
              }`}
            >
              Database &amp; Backups
            </button>
          )}
          {permissions.canViewAuditLogs && (
            <button
              type="button"
              onClick={() => setActiveTab("audit")}
              className={`px-3.5 py-1.5 text-sm font-medium rounded transition-colors whitespace-nowrap ${
                activeTab === "audit"
                  ? "bg-white text-[#142B3B] shadow-xs"
                  : "text-[#475569] hover:text-[#142B3B]"
              }`}
            >
              Audit Logs
            </button>
          )}
        </div>
      </div>

      {/* Status Notice Banner */}
      {banner && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border text-sm ${
            banner.type === "success"
              ? "bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]"
              : "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <Shield className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Dismiss notice"
            className="p-1 opacity-75 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: PROFILE & SESSIONS */}
      {activeTab === "profile" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* User Identity Card */}
          <section className="bg-white p-6 rounded-lg border border-[#E5E9EF] space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-md bg-[#142B3B] text-white flex items-center justify-center font-display font-bold text-base">
                  {user.name
                    .split(" ")
                    .map((p) => p[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                <div>
                  <h2 className="text-base font-display font-semibold text-[#142B3B]">
                    {user.name}
                  </h2>
                  <p className="text-xs text-[#64748B] font-mono">
                    {user.email}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 text-xs font-medium text-[#142B3B] bg-[#F4F6F9] border border-[#CBD5E1] rounded">
                {formatRoleLabel(user.role)}
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-4 pt-4 border-t border-[#E5E9EF] text-xs">
              <div>
                <dt className="text-[#64748B]">Account Status</dt>
                <dd className="mt-1 font-medium text-[#15803D]">
                  Active · Verified
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Access Role</dt>
                <dd className="mt-1 font-medium text-[#142B3B]">
                  {formatRoleLabel(user.role)}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Member Since</dt>
                <dd className="mt-1 font-mono tabular-nums text-[#334155]">
                  {user.createdAt}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Last Sign-In</dt>
                <dd className="mt-1 font-mono tabular-nums text-[#334155]">
                  {user.lastLoginAt || "Current session"}
                </dd>
              </div>
              {linkedTechnician && (
                <div className="col-span-2">
                  <dt className="text-[#64748B]">Linked Technician Profile</dt>
                  <dd className="mt-1 font-medium text-[#142B3B]">
                    {linkedTechnician.name} ({linkedTechnician.techCode} ·{" "}
                    {linkedTechnician.role})
                  </dd>
                </div>
              )}
            </dl>

            <div className="pt-4 border-t border-[#E5E9EF] flex items-center justify-between">
              <div className="text-xs text-[#64748B]">
                End current authenticated session
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] rounded-md transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </section>

          {/* Change Password */}
          <section className="bg-white p-6 rounded-lg border border-[#E5E9EF] space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#142B3B]" />
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Update Password
              </h2>
            </div>
            <p className="text-xs text-[#64748B]">
              Passwords must be at least 8 characters and include both letters
              and numbers. Stored using per-user salted scrypt hashing.
            </p>
            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    New Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={passwordBusy}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] disabled:opacity-50 rounded-md transition-colors"
                >
                  {passwordBusy ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          </section>

          {/* Active Sessions */}
          <section className="lg:col-span-2 bg-white rounded-lg border border-[#E5E9EF] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E9EF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-display font-semibold text-[#142B3B]">
                  Active Sessions ({sessions.length})
                </h2>
                <p className="text-xs text-[#64748B]">
                  Server-verified HMAC session tokens with automatic 12-hour
                  expiration.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRevokeOtherSessions}
                disabled={sessions.length <= 1}
                className="px-3 py-1.5 text-xs font-medium text-[#142B3B] bg-[#F4F6F9] hover:bg-[#E5E9EF] disabled:opacity-40 border border-[#CBD5E1] rounded transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                Revoke All Other Sessions
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E9EF] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                    <th className="py-3 px-5">Session ID</th>
                    <th className="py-3 px-4">Started</th>
                    <th className="py-3 px-4">Last Activity</th>
                    <th className="py-3 px-4">Expires</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E9EF] text-sm">
                  {sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-5 font-mono text-xs text-[#142B3B] whitespace-nowrap">
                        {s.id}
                        {s.isCurrent && (
                          <span className="ml-2 px-1.5 py-0.5 text-[11px] font-sans font-medium text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded">
                            Current
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#64748B]">
                        {s.createdAt}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#334155]">
                        {s.lastActiveAt}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#64748B]">
                        {s.expiresAt}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => void revokeSession(s.id)}
                          className="px-2.5 py-1 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] border border-[#FECACA] rounded transition-colors"
                        >
                          {s.isCurrent ? "Sign Out" : "Revoke"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: USERS & ROLES (ADMIN) */}
      {activeTab === "users" && permissions.canManageUsers && (
        <div className="space-y-6">
          {/* Role Matrix Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {RBAC_MATRIX.map((item) => (
              <div
                key={item.role}
                className="bg-white p-4 rounded-lg border border-[#E5E9EF]"
              >
                <div className="text-xs font-semibold text-[#142B3B]">
                  {formatRoleLabel(item.role)}
                </div>
                <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                  {item.scope}
                </p>
              </div>
            ))}
          </div>

          {/* Issued Reset Code Callout */}
          {issuedResetInfo && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-xs text-[#92400E]">
              <div>
                <span className="font-semibold text-[#78350F]">
                  Single-Use Password Reset Code for {issuedResetInfo.email}:
                </span>{" "}
                <code className="px-2 py-0.5 bg-white border border-[#F59E0B] rounded font-mono font-bold text-[#142B3B] mx-1">
                  {issuedResetInfo.resetCode}
                </code>
                <span>(Valid for 15 minutes until {issuedResetInfo.expiresAt})</span>
              </div>
              <button
                type="button"
                onClick={() => setIssuedResetInfo(null)}
                className="p-1 text-[#78350F] hover:opacity-75 self-end sm:self-auto"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Users Table */}
          <section className="bg-white rounded-lg border border-[#E5E9EF] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E9EF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#142B3B]" />
                <div>
                  <h2 className="text-base font-display font-semibold text-[#142B3B]">
                    User Directory ({usersList.length})
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Assign least-privilege roles, link technicians, and issue
                    password reset codes.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCreateUserOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add User Account</span>
              </button>
            </div>

            {usersLoading ? (
              <div className="p-8 text-center text-sm text-[#64748B]">
                Loading user directory...
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E9EF] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                      <th className="py-3 px-5">User</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Technician Link</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Last Login</th>
                      <th className="py-3 px-5 text-right">Security Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E9EF] text-sm">
                    {usersList.map((u) => {
                      const isSelf = u.id === user.id;
                      return (
                        <tr key={u.id} className="hover:bg-[#F8FAFC]">
                          <td className="py-3.5 px-5">
                            <div className="font-medium text-[#142B3B]">
                              {u.name}
                              {isSelf && (
                                <span className="ml-2 text-xs text-[#64748B]">
                                  (You)
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-mono text-[#64748B]">
                              {u.email}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <select
                              aria-label={`Role for ${u.email}`}
                              value={u.role}
                              disabled={isSelf}
                              onChange={(e) =>
                                void handleUpdateUser(u.id, {
                                  role: e.target.value as UserRole,
                                })
                              }
                              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded text-[#142B3B] disabled:opacity-60 focus:outline-none focus:border-[#142B3B]"
                            >
                              {ROLE_OPTIONS.map((r) => (
                                <option key={r} value={r}>
                                  {formatRoleLabel(r)}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {u.role === "TECHNICIAN" ? (
                              <select
                                aria-label={`Linked technician for ${u.email}`}
                                value={u.technicianId ?? ""}
                                onChange={(e) =>
                                  void handleUpdateUser(u.id, {
                                    technicianId: e.target.value || null,
                                  })
                                }
                                className="px-2.5 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                              >
                                <option value="">Match by Name</option>
                                {state.technicians.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.name} ({t.techCode})
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-xs text-[#94A3B8]">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`text-xs font-medium ${
                                u.isActive ? "text-[#15803D]" : "text-[#B91C1C]"
                              }`}
                            >
                              {u.isActive ? "Active" : "Suspended"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#64748B] whitespace-nowrap">
                            {u.lastLoginAt || "Never"}
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleIssueResetCode(u)}
                                className="px-2.5 py-1.5 text-xs font-medium text-[#142B3B] bg-[#F4F6F9] hover:bg-[#E5E9EF] border border-[#CBD5E1] rounded transition-colors"
                              >
                                Issue Reset Code
                              </button>
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUpdateUser(u.id, {
                                      isActive: !u.isActive,
                                    })
                                  }
                                  className={`px-2.5 py-1.5 text-xs font-medium rounded border transition-colors ${
                                    u.isActive
                                      ? "text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] border-[#FECACA]"
                                      : "text-[#15803D] bg-[#F0FDF4] hover:bg-[#DCFCE7] border-[#BBF7D0]"
                                  }`}
                                >
                                  {u.isActive ? "Suspend" : "Activate"}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: DATABASE BACKUPS & RECOVERY (ADMIN) */}
      {activeTab === "backups" && permissions.canManageBackups && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Create Backup Snapshot */}
            <section className="bg-white p-5 rounded-lg border border-[#E5E9EF] space-y-4">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#142B3B]" />
                <h2 className="text-base font-display font-semibold text-[#142B3B]">
                  Create SQLite Snapshot
                </h2>
              </div>
              <p className="text-xs text-[#64748B]">
                Captures all machines, breakdowns, work orders, technicians,
                spare parts, stock transactions, and settings in an atomic
                transaction.
              </p>
              <form onSubmit={handleCreateBackup} className="flex gap-2">
                <input
                  type="text"
                  value={backupLabel}
                  onChange={(e) => setBackupLabel(e.target.value)}
                  placeholder="Snapshot label (e.g., Pre-Upgrade Backup)"
                  className="flex-1 px-3 py-2 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:bg-white focus:border-[#142B3B]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Backup</span>
                </button>
              </form>
            </section>

            {/* Upload / Recover from JSON */}
            <section className="bg-white p-5 rounded-lg border border-[#E5E9EF] space-y-4">
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#142B3B]" />
                <h2 className="text-base font-display font-semibold text-[#142B3B]">
                  Recover from External Backup File
                </h2>
              </div>
              <p className="text-xs text-[#64748B]">
                Upload a previously exported FactoryFlow JSON backup. Files are
                schema-validated and a pre-restore safety snapshot is saved
                automatically before overwriting active tables.
              </p>
              <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#142B3B] bg-[#F4F6F9] hover:bg-[#E5E9EF] border border-[#CBD5E1] rounded-md cursor-pointer transition-colors">
                <Upload className="w-4 h-4" />
                <span>Choose Backup JSON &amp; Restore</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportBackupFile}
                  className="hidden"
                />
              </label>
            </section>
          </div>

          {/* Backups History Table */}
          <section className="bg-white rounded-lg border border-[#E5E9EF] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E9EF]">
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Stored Recovery Snapshots ({backups.length})
              </h2>
              <p className="text-xs text-[#64748B]">
                Download encrypted-at-rest snapshots or restore the database to
                a prior point in time.
              </p>
            </div>

            {backupsLoading ? (
              <div className="p-8 text-center text-sm text-[#64748B]">
                Loading backup snapshots...
              </div>
            ) : backups.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-[#142B3B]">
                  No database snapshots created yet
                </p>
                <p className="text-xs text-[#64748B] mt-1">
                  Create your first snapshot above before performing bulk
                  operations.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E9EF] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                      <th className="py-3 px-5">Snapshot Label</th>
                      <th className="py-3 px-4">Created By</th>
                      <th className="py-3 px-4">Timestamp</th>
                      <th className="py-3 px-4 text-right">Payload Size</th>
                      <th className="py-3 px-5 text-right">Recovery Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E9EF] text-sm">
                    {backups.map((bak) => (
                      <tr key={bak.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3.5 px-5">
                          <div className="font-medium text-[#142B3B]">
                            {bak.label}
                          </div>
                          <div className="text-xs font-mono text-[#64748B]">
                            {bak.id}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#334155]">
                          {bak.createdBy}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#64748B]">
                          {bak.createdAt}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#334155]">
                          {formatBytes(bak.sizeBytes)}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDownloadBackup(bak)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#142B3B] bg-white hover:bg-[#F4F6F9] border border-[#CBD5E1] rounded transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Export JSON</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setRestoreTarget(bak)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#B45309] bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FDE68A] rounded transition-colors"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Restore</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: AUDIT LOGS (ADMIN) */}
      {activeTab === "audit" && permissions.canViewAuditLogs && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-4 rounded-lg border border-[#E5E9EF]">
            <div className="flex items-center gap-1 p-1 bg-[#F4F6F9] rounded-md">
              {(["ALL", "SUCCESS", "DENIED", "FAILED"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setAuditStatusFilter(st)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    auditStatusFilter === st
                      ? "bg-white text-[#142B3B] shadow-xs"
                      : "text-[#64748B] hover:text-[#142B3B]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter actor, action, resource..."
                  className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#142B3B] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#142B3B]"
                />
              </div>
              <button
                type="button"
                onClick={() => void loadAuditLogs()}
                className="px-3 py-1.5 text-xs font-medium text-[#142B3B] bg-[#F4F6F9] hover:bg-[#E5E9EF] border border-[#CBD5E1] rounded-md whitespace-nowrap"
              >
                Refresh
              </button>
            </div>
          </div>

          <section className="bg-white rounded-lg border border-[#E5E9EF] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E9EF] flex items-center gap-2">
              <History className="w-4 h-4 text-[#142B3B]" />
              <div>
                <h2 className="text-base font-display font-semibold text-[#142B3B]">
                  Security &amp; Operations Audit Trail ({filteredLogs.length})
                </h2>
                <p className="text-xs text-[#64748B]">
                  Immutable SQLite log of authentication attempts, role blocks,
                  database mutations, and recovery actions.
                </p>
              </div>
            </div>

            {auditLoading ? (
              <div className="p-8 text-center text-sm text-[#64748B]">
                Loading audit logs...
              </div>
            ) : filteredLogs.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#64748B]">
                No audit events match your filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E9EF] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                      <th className="py-3 px-5">Timestamp</th>
                      <th className="py-3 px-4">Outcome</th>
                      <th className="py-3 px-4">Actor &amp; Role</th>
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-4">Resource</th>
                      <th className="py-3 px-5">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E9EF] text-sm">
                    {filteredLogs.map((entry) => (
                      <tr key={entry.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-5 font-mono tabular-nums text-xs text-[#64748B] whitespace-nowrap">
                          {entry.timestamp}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`text-xs font-semibold ${
                              entry.status === "SUCCESS"
                                ? "text-[#15803D]"
                                : entry.status === "DENIED"
                                  ? "text-[#B45309]"
                                  : "text-[#B91C1C]"
                            }`}
                          >
                            {entry.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="text-xs font-medium text-[#142B3B]">
                            {entry.actorName}
                          </div>
                          <div className="text-[11px] font-mono text-[#64748B]">
                            {entry.actorRole}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#142B3B] whitespace-nowrap">
                          {entry.action}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#475569] whitespace-nowrap">
                          {entry.resourceType}
                          {entry.resourceId ? ` · ${entry.resourceId}` : ""}
                        </td>
                        <td className="py-3 px-5 text-xs text-[#334155] max-w-md">
                          {entry.details}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Create User Modal */}
      {createUserOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E9EF] rounded-lg shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#142B3B]" />
                <h2 className="text-base font-display font-semibold text-[#142B3B]">
                  Provision User Account
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateUserOpen(false)}
                className="p-1 text-[#64748B] hover:text-[#142B3B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="R. Chen"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="r.chen@factoryflow.local"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Assigned Role
                  </label>
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {formatRoleLabel(r)}
                      </option>
                    ))}
                  </select>
                </div>
                {newUserRole === "TECHNICIAN" && (
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Technician Record
                    </label>
                    <select
                      value={newUserTechId}
                      onChange={(e) => setNewUserTechId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                    >
                      <option value="">Match by Name</option>
                      {state.technicians.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.techCode})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Initial Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    placeholder="Min 8 chars + number"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Recovery Phrase
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    value={newUserPhrase}
                    onChange={(e) => setNewUserPhrase(e.target.value)}
                    placeholder="Self-reset phrase"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E9EF]">
                <button
                  type="button"
                  onClick={() => setCreateUserOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F4F6F9] rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Restore Backup Confirmation Modal */}
      {restoreTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E9EF] rounded-lg shadow-lg p-5 space-y-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Confirm Database Recovery
              </h2>
              <p className="text-sm text-[#64748B] mt-1">
                Restore the SQLite operational database to snapshot{" "}
                <strong className="text-[#142B3B]">{restoreTarget.label}</strong>{" "}
                ({restoreTarget.createdAt})? A safety backup of your current data
                will be saved automatically before restoring.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E9EF]">
              <button
                type="button"
                disabled={restoreBusy}
                onClick={() => setRestoreTarget(null)}
                className="px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F4F6F9] rounded-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={restoreBusy}
                onClick={() => void handleConfirmRestore()}
                className="px-4 py-2 text-sm font-medium text-white bg-[#B45309] hover:bg-[#92400E] disabled:opacity-50 rounded-md"
              >
                {restoreBusy ? "Restoring..." : "Restore Database"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
