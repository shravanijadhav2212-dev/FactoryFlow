import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Factory,
  KeyRound,
  Lock,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { UserRole } from "../types/factory";

type AuthMode = "setup" | "login" | "register" | "reset";

export function AuthScreen() {
  const {
    authStatus,
    enterDemoMode,
    bootstrapAdmin,
    login,
    register,
    resetPassword,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(
    authStatus.needsAdminSetup ? "setup" : "login"
  );

  useEffect(() => {
    if (authStatus.needsAdminSetup) {
      setMode("setup");
    } else if (mode === "setup") {
      setMode("login");
    }
  }, [authStatus.needsAdminSetup, mode]);

  // Setup Admin fields
  const [setupName, setSetupName] = useState("Shravani Jadhav");
  const [setupEmail, setSetupEmail] = useState(
    "shravani.jadhav@factoryflow.local"
  );
  const [setupPassword, setSetupPassword] = useState("");
  const [setupConfirm, setSetupConfirm] = useState("");
  const [setupRecovery, setSetupRecovery] = useState("");
  const [setupPasscode, setSetupPasscode] = useState("");

  // Login fields
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Register fields
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regRole, setRegRole] = useState<Exclude<UserRole, "ADMIN">>(
    "FACTORY_MANAGER"
  );
  const [regPassword, setRegPassword] = useState("");
  const [regConfirm, setRegConfirm] = useState("");
  const [regRecovery, setRegRecovery] = useState("");

  // Reset Password fields
  const [resetEmail, setResetEmail] = useState("");
  const [resetMethod, setResetMethod] = useState<"recovery" | "code">(
    "recovery"
  );
  const [resetSecret, setResetSecret] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [resetConfirmPassword, setResetConfirmPassword] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setSuccessMsg(null);
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (setupPassword !== setupConfirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await bootstrapAdmin({
        name: setupName.trim(),
        email: setupEmail.trim(),
        password: setupPassword,
        recoveryPhrase: setupRecovery.trim(),
        passcode: setupPasscode.trim() || undefined,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to initialize administrator account."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      await login(loginEmail.trim(), loginPassword);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Invalid login credentials."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (regPassword !== regConfirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await register({
        name: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        recoveryPhrase: regRecovery.trim(),
        role: regRole,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to register account."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (resetNewPassword !== resetConfirmPassword) {
      setError("New passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await resetPassword({
        email: resetEmail.trim(),
        recoveryPhrase: resetMethod === "recovery" ? resetSecret : undefined,
        resetCode: resetMethod === "code" ? resetSecret : undefined,
        newPassword: resetNewPassword,
      });
      setSuccessMsg(
        "Password updated and prior sessions cleared. Sign in with your new password."
      );
      setLoginEmail(resetEmail.trim());
      setLoginPassword("");
      setResetSecret("");
      setResetNewPassword("");
      setResetConfirmPassword("");
      setMode("login");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to reset password."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col lg:flex-row">
      {/* Left Industrial Identity & RBAC Overview */}
      <aside className="lg:w-[440px] xl:w-[480px] bg-[#142B3B] text-white p-8 sm:p-12 flex flex-col justify-between shrink-0">
        <div className="space-y-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-white/10 flex items-center justify-center shrink-0">
              <Factory className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-xl font-display font-bold tracking-tight">
                FactoryFlow AI
              </div>
              <div className="text-xs text-slate-300">
                Smart Maintenance &amp; Operations Intelligence
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight leading-snug text-balance">
              Authenticated Plant Operations Workspace
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Role-governed equipment monitoring, breakdown response, work
              orders, spare parts control, and relational audit trails for{" "}
              <span className="text-white font-medium">
                {authStatus.facilityName}
              </span>
              .
            </p>
          </div>

          <div className="border-t border-white/10 pt-6 space-y-3">
            <div className="text-xs font-medium text-slate-300">
              Role-Based Access Architecture
            </div>
            <ul className="space-y-2.5 text-xs text-slate-200">
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 bg-[#16A34A] mt-1.5 shrink-0" />
                <span>
                  <strong className="text-white">Admin:</strong> Full plant
                  control, user roles, audit logs, database backups &amp;
                  recovery
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 bg-[#38BDF8] mt-1.5 shrink-0" />
                <span>
                  <strong className="text-white">Factory Manager:</strong>{" "}
                  Machines, breakdowns, work orders, technicians &amp; analytics
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 bg-[#F59E0B] mt-1.5 shrink-0" />
                <span>
                  <strong className="text-white">Technician:</strong> Assigned
                  work orders, repair status updates &amp; machine diagnostics
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 bg-slate-300 mt-1.5 shrink-0" />
                <span>
                  <strong className="text-white">Inventory Manager:</strong>{" "}
                  Spare parts catalog, stock movements &amp; usage reports
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 mt-8 border-t border-white/10 text-xs text-slate-300 flex items-center justify-between">
          <span>Operations Lead: Shravani Jadhav</span>
          <span>SQLite ACID Persistence</span>
        </div>
      </aside>

      {/* Right Authentication Form Panel */}
      <main className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-4">
          {/* Isolated Demo Mode Card */}
          <div className="bg-white border border-[#CFDCE7] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#234964]">
                Interactive Demo Sandbox
              </div>
              <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">
                Test Dashboard, Machines, Production, Maintenance, Inventory,
                Analytics &amp; AI Assistant immediately with isolated sample
                data.
              </p>
            </div>
            <button
              type="button"
              onClick={enterDemoMode}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#234964] hover:bg-[#142B3B] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <span>Explore FactoryFlow AI</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="w-full bg-white border border-[#E5E9EF] rounded-lg p-6 sm:p-8 space-y-6">
          {authStatus.loading ? (
            <div className="py-10 text-center text-sm text-[#64748B]">
              Checking workspace authentication status...
            </div>
          ) : (
            <>
              {!authStatus.needsAdminSetup && (
                <div className="flex items-center gap-1 p-1 bg-[#F4F6F9] rounded-md">
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors ${
                      mode === "login"
                        ? "bg-white text-[#142B3B] shadow-xs"
                        : "text-[#64748B] hover:text-[#142B3B]"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode("register")}
                    className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors ${
                      mode === "register"
                        ? "bg-white text-[#142B3B] shadow-xs"
                        : "text-[#64748B] hover:text-[#142B3B]"
                    }`}
                  >
                    Register
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode("reset")}
                    className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors ${
                      mode === "reset"
                        ? "bg-white text-[#142B3B] shadow-xs"
                        : "text-[#64748B] hover:text-[#142B3B]"
                    }`}
                  >
                    Reset Password
                  </button>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-md"
                >
                  {error}
                </div>
              )}

              {successMsg && (
                <div className="px-3.5 py-2.5 text-xs text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-md">
                  {successMsg}
                </div>
              )}

              {/* First-Run Admin Initialization */}
              {mode === "setup" && (
                <form onSubmit={handleSetupSubmit} className="space-y-4">
                  <div className="flex items-start gap-3 pb-2 border-b border-[#E5E9EF]">
                    <ShieldCheck className="w-5 h-5 text-[#142B3B] shrink-0 mt-0.5" />
                    <div>
                      <h2 className="text-lg font-display font-bold text-[#142B3B]">
                        Initialize Primary Administrator
                      </h2>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Create the initial Admin account to lock setup and start
                        managing team access.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Administrator Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={setupName}
                      onChange={(e) => setSetupName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Work Email
                    </label>
                    <input
                      type="email"
                      required
                      value={setupEmail}
                      onChange={(e) => setSetupEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#334155] mb-1">
                        Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        placeholder="Min 8 chars + digit"
                        value={setupPassword}
                        onChange={(e) => setSetupPassword(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#334155] mb-1">
                        Confirm Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={setupConfirm}
                        onChange={(e) => setSetupConfirm(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Account Recovery Phrase
                    </label>
                    <input
                      type="text"
                      required
                      minLength={4}
                      placeholder="Secret phrase used if you ever reset password"
                      value={setupRecovery}
                      onChange={(e) => setSetupRecovery(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                    />
                  </div>

                  {authStatus.requiresBootstrapPasscode && (
                    <div>
                      <label className="block text-xs font-medium text-[#334155] mb-1">
                        Deployment Bootstrap Passcode
                      </label>
                      <input
                        type="password"
                        name="bootstrap_passcode"
                        autoComplete="new-password"
                        required
                        placeholder="Matches ADMIN_BOOTSTRAP_PASSCODE"
                        value={setupPasscode}
                        onChange={(e) => setSetupPasscode(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] disabled:opacity-50 rounded-md transition-colors"
                  >
                    {busy ? "Initializing Account..." : "Create Admin Account & Enter"}
                  </button>
                </form>
              )}

              {/* Standard Login */}
              {mode === "login" && (
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div className="flex items-start gap-3 pb-2 border-b border-[#E5E9EF]">
                    <Lock className="w-5 h-5 text-[#142B3B] shrink-0 mt-0.5" />
                    <div>
                      <h2 className="text-lg font-display font-bold text-[#142B3B]">
                        Sign In to FactoryFlow AI
                      </h2>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Sessions are verified server-side with role-based access
                        enforcement.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Work Email
                    </label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="name@factoryflow.local"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] disabled:opacity-50 rounded-md transition-colors"
                  >
                    {busy ? "Verifying Credentials..." : "Sign In"}
                  </button>
                </form>
              )}

              {/* User Registration */}
              {mode === "register" && (
                <form onSubmit={handleRegisterSubmit} className="space-y-4">
                  <div className="flex items-start gap-3 pb-2 border-b border-[#E5E9EF]">
                    <UserPlus className="w-5 h-5 text-[#142B3B] shrink-0 mt-0.5" />
                    <div>
                      <h2 className="text-lg font-display font-bold text-[#142B3B]">
                        Register Plant Account
                      </h2>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Create a staff account scoped to your operational role.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#334155] mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="M. Alvarez"
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#334155] mb-1">
                        Operational Role
                      </label>
                      <select
                        value={regRole}
                        onChange={(e) =>
                          setRegRole(
                            e.target.value as Exclude<UserRole, "ADMIN">
                          )
                        }
                        className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                      >
                        <option value="FACTORY_MANAGER">Factory Manager</option>
                        <option value="TECHNICIAN">Technician</option>
                        <option value="INVENTORY_MANAGER">
                          Inventory Manager
                        </option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Work Email
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="operator@factoryflow.local"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#334155] mb-1">
                        Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        placeholder="8+ chars & number"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#334155] mb-1">
                        Confirm Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={regConfirm}
                        onChange={(e) => setRegConfirm(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Recovery Phrase
                    </label>
                    <input
                      type="text"
                      required
                      minLength={4}
                      placeholder="Used to verify self-service password resets"
                      value={regRecovery}
                      onChange={(e) => setRegRecovery(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] disabled:opacity-50 rounded-md transition-colors"
                  >
                    {busy ? "Creating Account..." : "Create Account & Sign In"}
                  </button>
                </form>
              )}

              {/* Password Reset */}
              {mode === "reset" && (
                <form onSubmit={handleResetSubmit} className="space-y-4">
                  <div className="flex items-start gap-3 pb-2 border-b border-[#E5E9EF]">
                    <KeyRound className="w-5 h-5 text-[#142B3B] shrink-0 mt-0.5" />
                    <div>
                      <h2 className="text-lg font-display font-bold text-[#142B3B]">
                        Reset Account Password
                      </h2>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Verify via your personal recovery phrase or an
                        administrator-issued reset code.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Account Email
                    </label>
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                    />
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-[#F4F6F9] rounded-md">
                    <button
                      type="button"
                      onClick={() => setResetMethod("recovery")}
                      className={`flex-1 py-1.5 text-xs font-medium rounded ${
                        resetMethod === "recovery"
                          ? "bg-white text-[#142B3B] shadow-xs"
                          : "text-[#64748B]"
                      }`}
                    >
                      Recovery Phrase
                    </button>
                    <button
                      type="button"
                      onClick={() => setResetMethod("code")}
                      className={`flex-1 py-1.5 text-xs font-medium rounded ${
                        resetMethod === "code"
                          ? "bg-white text-[#142B3B] shadow-xs"
                          : "text-[#64748B]"
                      }`}
                    >
                      Admin Reset Code
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      {resetMethod === "recovery"
                        ? "Recovery Phrase"
                        : "Single-Use Admin Reset Code"}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={
                        resetMethod === "recovery"
                          ? "Enter your recovery phrase"
                          : "FF-123456-AB"
                      }
                      value={resetSecret}
                      onChange={(e) => setResetSecret(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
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
                        value={resetNewPassword}
                        onChange={(e) => setResetNewPassword(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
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
                        value={resetConfirmPassword}
                        onChange={(e) =>
                          setResetConfirmPassword(e.target.value)
                        }
                        className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] disabled:opacity-50 rounded-md transition-colors"
                  >
                    {busy ? "Resetting Password..." : "Reset Password"}
                  </button>
                </form>
              )}
            </>
          )}
          </div>
        </div>
      </main>
    </div>
  );
}
