import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { NavPage, SessionInfo, UserProfile, UserRole } from "../types/factory";
import {
  apiFetch,
  registerUnauthorizedHandler,
  setAuthToken,
} from "../utils/apiClient";

const DEMO_ACTIVE_KEY = "factoryflow_demo_mode_active_v1";

const DEMO_USER_PROFILE: UserProfile = {
  id: "demo-evaluator",
  name: "Shravani Jadhav",
  email: "demo.evaluator@factoryflow.local",
  role: "ADMIN",
  isActive: true,
  createdAt: "2026-12-01 08:00:00",
  lastLoginAt: "Demo Sandbox",
};

export interface RolePermissions {
  isAdmin: boolean;
  canManageMachines: boolean;
  canReportBreakdown: boolean;
  canDeleteBreakdown: boolean;
  canManageWorkOrders: boolean;
  canUpdateWorkOrderProgress: boolean;
  canManageTechnicians: boolean;
  canManageInventory: boolean;
  canIssueParts: boolean;
  canViewAnalytics: boolean;
  canEditSettings: boolean;
  canManageUsers: boolean;
  canManageBackups: boolean;
  canViewAuditLogs: boolean;
}

const ROLE_ALLOWED_PAGES: Record<UserRole, NavPage[]> = {
  ADMIN: [
    "Dashboard",
    "Machines",
    "Production",
    "Maintenance",
    "Breakdown Reports",
    "Work Orders",
    "Employees",
    "Inventory",
    "Analytics",
    "AI Assistant",
    "Security & Access",
    "Settings",
  ],
  FACTORY_MANAGER: [
    "Dashboard",
    "Machines",
    "Production",
    "Maintenance",
    "Breakdown Reports",
    "Work Orders",
    "Employees",
    "Analytics",
    "AI Assistant",
    "Security & Access",
  ],
  TECHNICIAN: [
    "Dashboard",
    "Machines",
    "Maintenance",
    "Breakdown Reports",
    "Work Orders",
    "AI Assistant",
    "Security & Access",
  ],
  INVENTORY_MANAGER: [
    "Dashboard",
    "Inventory",
    "Analytics",
    "AI Assistant",
    "Security & Access",
  ],
};

export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case "ADMIN":
      return "System Admin";
    case "FACTORY_MANAGER":
      return "Factory Manager";
    case "TECHNICIAN":
      return "Technician";
    case "INVENTORY_MANAGER":
      return "Inventory Manager";
  }
}

interface AuthStatusInfo {
  loading: boolean;
  needsAdminSetup: boolean;
  requiresBootstrapPasscode: boolean;
  facilityName: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  isDemoMode: boolean;
  sessions: SessionInfo[];
  authStatus: AuthStatusInfo;
  permissions: RolePermissions;
  canAccessPage: (page: NavPage) => boolean;
  allowedPages: NavPage[];
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  refreshAuthStatus: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  bootstrapAdmin: (input: {
    name: string;
    email: string;
    password: string;
    recoveryPhrase: string;
    passcode?: string;
  }) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (input: {
    name: string;
    email: string;
    password: string;
    recoveryPhrase: string;
    role: Exclude<UserRole, "ADMIN">;
  }) => Promise<void>;
  resetPassword: (input: {
    email: string;
    recoveryPhrase?: string;
    resetCode?: string;
    newPassword: string;
  }) => Promise<void>;
  changePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<void>;
  logout: () => Promise<void>;
  revokeSession: (sessionId: string) => Promise<void>;
  revokeOtherSessions: () => Promise<number>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readInitialDemoFlag(): boolean {
  try {
    return window.localStorage.getItem(DEMO_ACTIVE_KEY) === "true";
  } catch {
    return false;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isDemoMode, setIsDemoMode] = useState<boolean>(readInitialDemoFlag);
  const [user, setUser] = useState<UserProfile | null>(() =>
    readInitialDemoFlag() ? DEMO_USER_PROFILE : null
  );
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [authStatus, setAuthStatus] = useState<AuthStatusInfo>({
    loading: true,
    needsAdminSetup: false,
    requiresBootstrapPasscode: false,
    facilityName: "Plant 04 · Midwest Assembly",
  });

  const refreshAuthStatus = useCallback(async () => {
    try {
      const data = await apiFetch<{
        needsAdminSetup: boolean;
        requiresBootstrapPasscode: boolean;
        facilityName: string;
      }>("/api/auth/status");
      setAuthStatus({
        loading: false,
        needsAdminSetup: data.needsAdminSetup,
        requiresBootstrapPasscode: data.requiresBootstrapPasscode,
        facilityName: data.facilityName,
      });
    } catch {
      setAuthStatus((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setAuthToken(null);
      setIsDemoMode(false);
      setUser(null);
      setSessions([]);
    });
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  const enterDemoMode = useCallback(() => {
    setAuthToken(null);
    setSessions([]);
    try {
      window.localStorage.setItem(DEMO_ACTIVE_KEY, "true");
    } catch {
      // Ignore storage restrictions
    }
    setIsDemoMode(true);
    setUser(DEMO_USER_PROFILE);
  }, []);

  const exitDemoMode = useCallback(() => {
    setAuthToken(null);
    setSessions([]);
    try {
      window.localStorage.removeItem(DEMO_ACTIVE_KEY);
    } catch {
      // Ignore storage restrictions
    }
    setIsDemoMode(false);
    setUser(null);
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  const refreshProfile = useCallback(async () => {
    if (isDemoMode) return;
    try {
      const res = await apiFetch<{ user: UserProfile; sessions: SessionInfo[] }>(
        "/api/auth/me"
      );
      setUser(res.user);
      setSessions(res.sessions);
    } catch {
      setAuthToken(null);
      setUser(null);
      setSessions([]);
    }
  }, [isDemoMode]);

  const bootstrapAdmin: AuthContextValue["bootstrapAdmin"] = async (input) => {
    const res = await apiFetch<{ token: string; user: UserProfile }>(
      "/api/auth/bootstrap-admin",
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    try {
      window.localStorage.removeItem(DEMO_ACTIVE_KEY);
    } catch {
      // ignore
    }
    setIsDemoMode(false);
    setAuthToken(res.token);
    setUser(res.user);
    setAuthStatus((prev) => ({ ...prev, needsAdminSetup: false }));
    await refreshProfile();
  };

  const login: AuthContextValue["login"] = async (email, password) => {
    const res = await apiFetch<{ token: string; user: UserProfile }>(
      "/api/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }
    );
    try {
      window.localStorage.removeItem(DEMO_ACTIVE_KEY);
    } catch {
      // ignore
    }
    setIsDemoMode(false);
    setAuthToken(res.token);
    setUser(res.user);
    await refreshProfile();
  };

  const register: AuthContextValue["register"] = async (input) => {
    const res = await apiFetch<{ token: string; user: UserProfile }>(
      "/api/auth/register",
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    try {
      window.localStorage.removeItem(DEMO_ACTIVE_KEY);
    } catch {
      // ignore
    }
    setIsDemoMode(false);
    setAuthToken(res.token);
    setUser(res.user);
    await refreshProfile();
  };

  const resetPassword: AuthContextValue["resetPassword"] = async (input) => {
    await apiFetch<{ ok: boolean }>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(input),
    });
  };

  const changePassword: AuthContextValue["changePassword"] = async (
    currentPassword,
    newPassword
  ) => {
    if (isDemoMode) {
      throw new Error("Password changes are disabled in Demo Mode.");
    }
    await apiFetch<{ ok: boolean }>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  };

  const logout = async () => {
    if (isDemoMode) {
      exitDemoMode();
      return;
    }
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore error on logout cleanup
    } finally {
      setAuthToken(null);
      setIsDemoMode(false);
      setUser(null);
      setSessions([]);
      void refreshAuthStatus();
    }
  };

  const revokeSession = async (sessionId: string) => {
    if (isDemoMode) return;
    const current = sessions.find((s) => s.id === sessionId)?.isCurrent;
    await apiFetch(`/api/auth/sessions/${encodeURIComponent(sessionId)}/revoke`, {
      method: "POST",
    });
    if (current) {
      setAuthToken(null);
      setUser(null);
      setSessions([]);
    } else {
      await refreshProfile();
    }
  };

  const revokeOtherSessions = async (): Promise<number> => {
    if (isDemoMode) return 0;
    const res = await apiFetch<{ ok: boolean; revokedCount: number }>(
      "/api/auth/sessions/revoke-others",
      { method: "POST" }
    );
    await refreshProfile();
    return res.revokedCount;
  };

  const permissions = useMemo<RolePermissions>(() => {
    const r = user?.role;
    return {
      isAdmin: r === "ADMIN",
      canManageMachines: r === "ADMIN" || r === "FACTORY_MANAGER",
      canReportBreakdown:
        r === "ADMIN" || r === "FACTORY_MANAGER" || r === "TECHNICIAN",
      canDeleteBreakdown: r === "ADMIN" || r === "FACTORY_MANAGER",
      canManageWorkOrders: r === "ADMIN" || r === "FACTORY_MANAGER",
      canUpdateWorkOrderProgress:
        r === "ADMIN" || r === "FACTORY_MANAGER" || r === "TECHNICIAN",
      canManageTechnicians: r === "ADMIN" || r === "FACTORY_MANAGER",
      canManageInventory: r === "ADMIN" || r === "INVENTORY_MANAGER",
      canIssueParts:
        r === "ADMIN" || r === "INVENTORY_MANAGER" || r === "TECHNICIAN",
      canViewAnalytics:
        r === "ADMIN" || r === "FACTORY_MANAGER" || r === "INVENTORY_MANAGER",
      canEditSettings: r === "ADMIN",
      canManageUsers: r === "ADMIN" && !isDemoMode,
      canManageBackups: r === "ADMIN" && !isDemoMode,
      canViewAuditLogs: r === "ADMIN" && !isDemoMode,
    };
  }, [user?.role, isDemoMode]);

  const allowedPages = useMemo<NavPage[]>(() => {
    if (!user) return [];
    return ROLE_ALLOWED_PAGES[user.role] ?? ["Dashboard"];
  }, [user]);

  const canAccessPage = useCallback(
    (page: NavPage) => {
      if (!user) return false;
      return ROLE_ALLOWED_PAGES[user.role]?.includes(page) ?? false;
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isDemoMode,
        sessions,
        authStatus,
        permissions,
        canAccessPage,
        allowedPages,
        enterDemoMode,
        exitDemoMode,
        refreshAuthStatus,
        refreshProfile,
        bootstrapAdmin,
        login,
        register,
        resetPassword,
        changePassword,
        logout,
        revokeSession,
        revokeOtherSessions,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
