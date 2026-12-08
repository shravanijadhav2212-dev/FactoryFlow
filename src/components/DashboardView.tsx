import { ArrowUpRight, Info, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useFactory } from "../context/FactoryContext";
import { BreakdownStatus, NavPage } from "../types/factory";
import {
  DonutChart,
  MachineStatusBarChart,
  MonthlyDowntimeChart,
} from "./Charts";
import { StatusText } from "./StatusText";

export function DashboardView({
  onNavigate,
}: {
  onNavigate: (page: NavPage) => void;
}) {
  const { permissions, canAccessPage } = useAuth();
  const { state, kpis, categoryTotals, updateBreakdownStatus, updateSettings } =
    useFactory();

  const kpiCards: Array<{
    label: string;
    value: string | number;
    subtext: string;
    targetPage: NavPage;
    tone?: "danger" | "warning" | "success";
  }> = [
    {
      label: "Total Machines",
      value: kpis.totalMachines,
      subtext: "Registered floor assets",
      targetPage: "Machines",
    },
    {
      label: "Running Machines",
      value: kpis.runningMachines,
      subtext: `${Math.round((kpis.runningMachines / Math.max(kpis.totalMachines, 1)) * 100)}% fleet availability`,
      targetPage: "Machines",
      tone: "success",
    },
    {
      label: "Open Breakdowns",
      value: kpis.openBreakdowns,
      subtext: "Requiring immediate triage",
      targetPage: "Breakdown Reports",
      tone: kpis.openBreakdowns > 0 ? "danger" : "success",
    },
    {
      label: "Pending Work Orders",
      value: kpis.pendingWorkOrders,
      subtext: "Queued for technician dispatch",
      targetPage: "Work Orders",
      tone: kpis.pendingWorkOrders > 5 ? "warning" : undefined,
    },
    {
      label: "Total Downtime",
      value: `${kpis.totalDowntimeHours} hrs`,
      subtext: "6-month cumulative loss",
      targetPage: "Analytics",
    },
    {
      label: "Low Stock Items",
      value: kpis.lowStockItems,
      subtext: "SKUs at or below reorder point",
      targetPage: "Inventory",
      tone: kpis.lowStockItems > 0 ? "warning" : "success",
    },
  ];

  const categorySlices = [
    {
      label: "Motor",
      value: categoryTotals.find((c) => c.category === "Motor")?.count ?? 0,
      color: "#142B3B",
    },
    {
      label: "Electrical",
      value:
        categoryTotals.find((c) => c.category === "Electrical")?.count ?? 0,
      color: "#2B5B7E",
    },
    {
      label: "Mechanical",
      value:
        categoryTotals.find((c) => c.category === "Mechanical")?.count ?? 0,
      color: "#D97706",
    },
    {
      label: "Other",
      value: categoryTotals.find((c) => c.category === "Other")?.count ?? 0,
      color: "#94A3B8",
    },
  ];

  const machineStatusCounts = [
    {
      label: "Running",
      value: state.machines.filter((m) => m.status === "Running").length,
      color: "#16A34A",
    },
    {
      label: "Idle",
      value: state.machines.filter((m) => m.status === "Idle").length,
      color: "#64748B",
    },
    {
      label: "Maintenance",
      value: state.machines.filter((m) => m.status === "Maintenance").length,
      color: "#D97706",
    },
    {
      label: "Breakdown",
      value: state.machines.filter((m) => m.status === "Breakdown").length,
      color: "#DC2626",
    },
  ];

  const workOrderSlices = [
    {
      label: "Pending",
      value: state.workOrders.filter((w) => w.status === "Pending").length,
      color: "#D97706",
    },
    {
      label: "In Progress",
      value: state.workOrders.filter((w) => w.status === "In Progress").length,
      color: "#2B5B7E",
    },
    {
      label: "Completed",
      value: state.workOrders.filter((w) => w.status === "Completed").length,
      color: "#16A34A",
    },
  ];

  const cycleBreakdownStatus = (current: BreakdownStatus): BreakdownStatus => {
    if (current === "Open") return "In Progress";
    if (current === "In Progress") return "Resolved";
    return "Open";
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-display font-bold tracking-tight text-[#142B3B]">
          Factory Dashboard
        </h1>
        <p className="text-sm text-[#64748B] mt-1">
          Smart Maintenance Response &amp; Downtime Intelligence ·{" "}
          {state.settings.facilityName}
        </p>
      </div>

      {!state.settings.demoBannerDismissed && permissions.canManageMachines && (
        <div className="flex items-center justify-between gap-4 px-4 py-3 bg-[#EBF1F6] border border-[#CFDCE7] rounded-lg text-sm text-[#142B3B]">
          <div className="flex items-center gap-2.5">
            <Info className="w-4 h-4 text-[#234964] shrink-0" />
            <span>
              <strong className="font-semibold">Demo Dataset Active:</strong>{" "}
              Sample factory records are loaded for evaluation. Changes you make
              update all metrics live.
            </span>
          </div>
          <button
            type="button"
            onClick={() => void updateSettings({ demoBannerDismissed: true })}
            aria-label="Dismiss demo notice"
            className="p-1 text-[#475569] hover:text-[#142B3B] rounded transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 6 KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpiCards.map((card) => {
          const valueColor =
            card.tone === "danger"
              ? "text-[#B91C1C]"
              : card.tone === "warning"
                ? "text-[#B45309]"
                : card.tone === "success"
                  ? "text-[#15803D]"
                  : "text-[#142B3B]";

          const canGo = canAccessPage(card.targetPage);
          return canGo ? (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.targetPage)}
              className="group text-left bg-white p-5 rounded-lg border border-[#E5E9EF] hover:border-[#94A3B8] transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#64748B]">
                  {card.label}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#94A3B8] group-hover:text-[#142B3B] transition-colors" />
              </div>
              <div
                className={`mt-2 text-[28px] leading-tight font-display font-bold font-mono tabular-nums ${valueColor}`}
              >
                {card.value}
              </div>
              <div className="mt-1.5 text-xs text-[#64748B]">{card.subtext}</div>
            </button>
          ) : (
            <div
              key={card.label}
              className="text-left bg-white p-5 rounded-lg border border-[#E5E9EF]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#64748B]">
                  {card.label}
                </span>
              </div>
              <div
                className={`mt-2 text-[28px] leading-tight font-display font-bold font-mono tabular-nums ${valueColor}`}
              >
                {card.value}
              </div>
              <div className="mt-1.5 text-xs text-[#64748B]">{card.subtext}</div>
            </div>
          );
        })}
      </div>

      {/* 2x2 Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Monthly Downtime
              </h2>
              <p className="text-xs text-[#64748B]">
                Unplanned stoppage hours (Jan–Jun)
              </p>
            </div>
            {canAccessPage("Analytics") && (
              <button
                type="button"
                onClick={() => onNavigate("Analytics")}
                className="text-xs font-medium text-[#234964] hover:underline whitespace-nowrap shrink-0"
              >
                View Analytics
              </button>
            )}
          </div>
          <MonthlyDowntimeChart data={state.monthlyDowntime} />
        </section>

        <section className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Breakdown Categories
              </h2>
              <p className="text-xs text-[#64748B]">
                Root failure classification across incidents
              </p>
            </div>
            {canAccessPage("Breakdown Reports") && (
              <button
                type="button"
                onClick={() => onNavigate("Breakdown Reports")}
                className="text-xs font-medium text-[#234964] hover:underline whitespace-nowrap shrink-0"
              >
                Inspect Log
              </button>
            )}
          </div>
          <DonutChart slices={categorySlices} centerLabel="Incidents" />
        </section>

        <section className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Machine Status
              </h2>
              <p className="text-xs text-[#64748B]">
                Live equipment operational distribution
              </p>
            </div>
            {canAccessPage("Machines") && (
              <button
                type="button"
                onClick={() => onNavigate("Machines")}
                className="text-xs font-medium text-[#234964] hover:underline whitespace-nowrap shrink-0"
              >
                Manage Fleet
              </button>
            )}
          </div>
          <MachineStatusBarChart
            data={machineStatusCounts}
            onSelectStatus={
              canAccessPage("Machines") ? () => onNavigate("Machines") : undefined
            }
          />
        </section>

        <section className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Work Order Status
              </h2>
              <p className="text-xs text-[#64748B]">
                Current maintenance backlog &amp; throughput
              </p>
            </div>
            {canAccessPage("Work Orders") && (
              <button
                type="button"
                onClick={() => onNavigate("Work Orders")}
                className="text-xs font-medium text-[#234964] hover:underline whitespace-nowrap shrink-0"
              >
                Open Queue
              </button>
            )}
          </div>
          <DonutChart slices={workOrderSlices} centerLabel="Work Orders" />
        </section>
      </div>

      {/* Bottom Split: Recent Breakdown Reports + Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <section className="xl:col-span-2 bg-white rounded-lg border border-[#E5E9EF] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
            <div>
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Recent Breakdown Reports
              </h2>
              <p className="text-xs text-[#64748B]">
                Click a status control to advance repair progress
              </p>
            </div>
            {canAccessPage("Breakdown Reports") && (
              <button
                type="button"
                onClick={() => onNavigate("Breakdown Reports")}
                className="text-xs font-medium text-[#234964] hover:underline whitespace-nowrap shrink-0"
              >
                All Reports ({state.breakdowns.length})
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E9EF] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                  <th className="py-2.5 px-5">Machine</th>
                  <th className="py-2.5 px-4">Issue</th>
                  <th className="py-2.5 px-4">Priority</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-5 text-right">Downtime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E9EF] text-sm">
                {state.breakdowns.slice(0, 6).map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-[#F8FAFC] transition-colors"
                  >
                    <td className="py-3 px-5 font-medium text-[#142B3B] whitespace-nowrap">
                      {item.machine}
                    </td>
                    <td className="py-3 px-4 text-[#334155]">
                      <span>{item.issue}</span>
                      <span className="text-xs text-[#64748B] ml-2">
                        · {item.category}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <StatusText value={item.priority} />
                    </td>
                    <td className="py-3 px-4">
                      {permissions.canReportBreakdown ? (
                        <button
                          type="button"
                          onClick={() =>
                            void updateBreakdownStatus(
                              item.id,
                              cycleBreakdownStatus(item.status)
                            )
                          }
                          title="Click to cycle status"
                          className="px-2 py-1 -ml-2 rounded hover:bg-[#EBF1F6] transition-colors"
                        >
                          <StatusText value={item.status} />
                        </button>
                      ) : (
                        <StatusText value={item.status} />
                      )}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums text-[#334155]">
                      {item.downtimeHours.toFixed(1)}h
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white rounded-lg border border-[#E5E9EF] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E9EF]">
            <h2 className="text-base font-display font-semibold text-[#142B3B]">
              Recent Activity
            </h2>
            <p className="text-xs text-[#64748B]">
              Latest plant events and status transitions
            </p>
          </div>
          <ul className="divide-y divide-[#EEF2F6]">
            {state.activities.slice(0, 6).map((act) => {
              const barColor =
                act.tone === "running"
                  ? "bg-[#16A34A]"
                  : act.tone === "breakdown"
                    ? "bg-[#DC2626]"
                    : act.tone === "maintenance"
                      ? "bg-[#D97706]"
                      : "bg-[#234964]";
              return (
                <li key={act.id} className="px-5 py-3.5 flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 mt-1.5 shrink-0 ${barColor}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-[#142B3B] leading-snug">
                      {act.message}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-[#64748B] mt-1">
                      {act.timestamp}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
