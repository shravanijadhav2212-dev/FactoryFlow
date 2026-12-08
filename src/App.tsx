import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  ClipboardList,
  Cog,
  Factory,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  RotateCcw,
  Settings,
  Shield,
  Users,
  Wrench,
  X,
} from "lucide-react";
import {
  AuthProvider,
  formatRoleLabel,
  useAuth,
} from "./context/AuthContext";
import { FactoryProvider, useFactory } from "./context/FactoryContext";
import { NavPage } from "./types/factory";
import { AuthScreen } from "./components/AuthScreen";
import { DashboardView } from "./components/DashboardView";
import { MachinesView } from "./components/MachinesView";
import { ProductionView } from "./components/ProductionView";
import { MaintenanceView } from "./components/MaintenanceView";
import { BreakdownsView } from "./components/BreakdownsView";
import { WorkOrdersView } from "./components/WorkOrdersView";
import { TechniciansView } from "./components/TechniciansView";
import { InventoryView } from "./components/InventoryView";
import { AnalyticsView } from "./components/AnalyticsView";
import { AiAssistantView } from "./components/AiAssistantView";
import { SecurityAdminView } from "./components/SecurityAdminView";
import { SettingsView } from "./components/SettingsView";
import { ReportBreakdownModal } from "./components/ReportBreakdownModal";

const AVATAR_URL = "/src/assets/images/avatar_plant_lead_1796704562724.jpg";

const NAV_ITEMS: Array<{
  page: NavPage;
  icon: typeof LayoutDashboard;
}> = [
  { page: "Dashboard", icon: LayoutDashboard },
  { page: "Machines", icon: Cog },
  { page: "Production", icon: Layers },
  { page: "Maintenance", icon: Wrench },
  { page: "Breakdown Reports", icon: AlertTriangle },
  { page: "Work Orders", icon: ClipboardList },
  { page: "Employees", icon: Users },
  { page: "Inventory", icon: Package },
  { page: "Analytics", icon: BarChart3 },
  { page: "AI Assistant", icon: Bot },
  { page: "Security & Access", icon: Shield },
  { page: "Settings", icon: Settings },
];

function FactoryWorkspace() {
  const {
    user,
    isDemoMode,
    authStatus,
    permissions,
    canAccessPage,
    logout,
    exitDemoMode,
  } = useAuth();
  const { state, kpis, loadingState, apiError, clearApiError, resetDemoData } =
    useFactory();
  const [activePage, setActivePage] = useState<NavPage>("Dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportDefaultMachine, setReportDefaultMachine] = useState<
    string | undefined
  >(undefined);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const visibleNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => canAccessPage(item.page)),
    [canAccessPage]
  );

  useEffect(() => {
    if (user && !canAccessPage(activePage)) {
      setActivePage("Dashboard");
    }
  }, [user, activePage, canAccessPage]);

  if (authStatus.loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F9] text-sm text-[#64748B]">
        Initializing FactoryFlow AI workspace...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const openReportModal = (machineName?: string) => {
    if (!permissions.canReportBreakdown) return;
    setReportDefaultMachine(machineName);
    setReportModalOpen(true);
  };

  const handleSelectPage = (page: NavPage) => {
    if (!canAccessPage(page)) return;
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const currentPage: NavPage = canAccessPage(activePage)
    ? activePage
    : "Dashboard";

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#142B3B] text-white select-none">
      {/* Brand Lockup */}
      <div className="px-5 pt-6 pb-5 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-white/10 flex items-center justify-center shrink-0">
            <Factory className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-base font-display font-bold tracking-tight text-white truncate">
              FactoryFlow AI
            </div>
            <div className="text-xs text-slate-300 truncate">
              Smart Maintenance Intelligence
            </div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav
        aria-label="Primary Navigation"
        className="flex-1 px-3 py-4 space-y-1 overflow-y-auto"
      >
        {visibleNavItems.map(({ page, icon: Icon }) => {
          const isActive = currentPage === page;
          const badgeCount =
            page === "Breakdown Reports" && kpis.openBreakdowns > 0
              ? kpis.openBreakdowns
              : page === "Inventory" && kpis.lowStockItems > 0
                ? kpis.lowStockItems
                : null;

          return (
            <button
              key={page}
              type="button"
              onClick={() => handleSelectPage(page)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? "bg-white/15 text-white"
                  : "text-slate-300 hover:bg-white/8 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{page}</span>
              </span>
              {badgeCount !== null && (
                <span className="text-xs font-mono tabular-nums text-slate-200 shrink-0">
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Signed-in User Profile + Logout */}
      <div className="px-4 py-4 border-t border-white/10 space-y-3">
        <button
          type="button"
          onClick={() => handleSelectPage("Security & Access")}
          className="w-full flex items-center gap-3 text-left hover:bg-white/5 p-1.5 -m-1.5 rounded-md transition-colors"
        >
          {user.name === state.settings.plantManager && !avatarFailed ? (
            <img
              src={AVATAR_URL}
              alt={user.name}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-9 h-9 rounded-md object-cover border border-white/15 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-md bg-white/15 flex items-center justify-center text-xs font-semibold text-white shrink-0">
              {initials || "OP"}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-white truncate">
              {user.name}
            </div>
            <div className="text-xs text-slate-300 truncate">
              {formatRoleLabel(user.role)}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => (isDemoMode ? exitDemoMode() : void logout())}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/8 hover:bg-white/15 border border-white/10 rounded-md transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{isDemoMode ? "Exit Demo" : "Sign Out"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F6F9] text-[#142B3B]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[256px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw] h-full">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-3 p-1.5 text-slate-300 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (Contextual Breadcrumb + Plant Lead + Primary Action) */}
        <header className="sticky top-0 z-20 h-[60px] bg-white border-b border-[#E5E9EF] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-[#142B3B] hover:bg-[#F4F6F9] rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-[#64748B] hidden sm:inline whitespace-nowrap">
                {state.settings.facilityName}
              </span>
              <span className="text-[#CBD5E1] hidden sm:inline">/</span>
              <span className="font-medium text-[#142B3B] truncate">
                {currentPage}
              </span>
              <span className="text-[#CBD5E1] hidden md:inline">·</span>
              <span className="text-xs text-[#64748B] hidden md:inline whitespace-nowrap">
                Lead: {state.settings.plantManager}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {permissions.canReportBreakdown && (
              <button
                type="button"
                onClick={() => openReportModal()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Report Breakdown</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1360px] w-full mx-auto space-y-5">
          {isDemoMode && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-xs text-[#92400E]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-semibold text-[#78350F] whitespace-nowrap">
                  DEMO MODE
                </span>
                <span className="truncate">
                  Exploring isolated sample factory data in your browser. Changes
                  persist locally and do not modify the real database.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void resetDemoData()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#78350F] bg-white hover:bg-[#FEF3C7] border border-[#F59E0B]/40 rounded transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Demo</span>
                </button>
                <button
                  type="button"
                  onClick={exitDemoMode}
                  className="px-2.5 py-1 text-xs font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded transition-colors whitespace-nowrap"
                >
                  Exit Demo / Sign In
                </button>
              </div>
            </div>
          )}

          {apiError && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-sm text-[#B91C1C]">
              <span>{apiError}</span>
              <button
                type="button"
                onClick={clearApiError}
                aria-label="Dismiss error"
                className="p-1 text-[#B91C1C] hover:text-[#7F1D1D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {loadingState ? (
            <div className="bg-white p-10 rounded-lg border border-[#E5E9EF] text-center text-sm text-[#64748B]">
              Syncing factory database...
            </div>
          ) : (
            <>
              {currentPage === "Dashboard" && (
                <DashboardView onNavigate={handleSelectPage} />
              )}
              {currentPage === "Machines" && (
                <MachinesView
                  onReportBreakdownForMachine={(name) => openReportModal(name)}
                />
              )}
              {currentPage === "Production" && <ProductionView />}
              {currentPage === "Maintenance" && (
                <MaintenanceView onNavigate={handleSelectPage} />
              )}
              {currentPage === "Breakdown Reports" && (
                <BreakdownsView onOpenReportModal={() => openReportModal()} />
              )}
              {currentPage === "Work Orders" && <WorkOrdersView />}
              {currentPage === "Employees" && (
                <TechniciansView onNavigate={handleSelectPage} />
              )}
              {currentPage === "Inventory" && <InventoryView />}
              {currentPage === "Analytics" && <AnalyticsView />}
              {currentPage === "AI Assistant" && <AiAssistantView />}
              {currentPage === "Security & Access" && <SecurityAdminView />}
              {currentPage === "Settings" && <SettingsView />}
            </>
          )}
        </main>

        {/* Quiet Footer */}
        <footer className="px-4 sm:px-8 py-4 border-t border-[#E5E9EF] bg-white/60 text-xs text-[#64748B] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-3.5 h-3.5 text-[#64748B]" />
            <span>
              FactoryFlow AI · {state.settings.shiftSchedule} · Plant Leader:{" "}
              {state.settings.plantManager}
            </span>
          </div>
          <span>Maintenance &amp; Downtime Intelligence Workspace</span>
        </footer>
      </div>

      {permissions.canReportBreakdown && (
        <ReportBreakdownModal
          key={reportDefaultMachine || "default"}
          open={reportModalOpen}
          defaultMachine={reportDefaultMachine}
          onClose={() => setReportModalOpen(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <FactoryProvider>
        <FactoryWorkspace />
      </FactoryProvider>
    </AuthProvider>
  );
}
