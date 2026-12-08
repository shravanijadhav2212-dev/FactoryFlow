import React, { useMemo, useState } from "react";
import { Calendar, Download, FileSpreadsheet, FileText } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useFactory } from "../context/FactoryContext";
import { exportReportCsv, exportReportPdf } from "../utils/reportExport";
import {
  DonutChart,
  MachineStatusBarChart,
  MonthlyDowntimeChart,
  PartConsumptionDatum,
  SparePartsConsumptionChart,
  TechnicianPerformanceChart,
  TechnicianPerformanceDatum,
} from "./Charts";

type AnalyticsTab = "analytics" | "reports";

type ReportType =
  | "daily"
  | "weekly"
  | "monthly"
  | "machine-downtime"
  | "breakdown-history"
  | "work-orders"
  | "inventory-usage"
  | "low-stock";

const REPORT_CATALOG: Array<{
  id: ReportType;
  label: string;
  description: string;
}> = [
  {
    id: "daily",
    label: "Daily Factory Report",
    description:
      "Shift-level breakdown events, scheduled/completed work orders, and stock movements.",
  },
  {
    id: "weekly",
    label: "Weekly Performance Report",
    description:
      "7-day asset reliability, repair throughput, and technician execution summary.",
  },
  {
    id: "monthly",
    label: "Monthly Performance Report",
    description:
      "Monthly stoppage hours, downtime loss cost, and operational availability.",
  },
  {
    id: "machine-downtime",
    label: "Machine Downtime Report",
    description:
      "Asset-by-asset breakdown duration derived from reported and resolution timestamps.",
  },
  {
    id: "breakdown-history",
    label: "Breakdown History Report",
    description:
      "Full incident audit trail including reported/resolved timestamps and downtime hours.",
  },
  {
    id: "work-orders",
    label: "Work Order Completion Report",
    description:
      "Maintenance order status, assigned technicians, completion dates, and parts spend.",
  },
  {
    id: "inventory-usage",
    label: "Inventory Usage Report",
    description:
      "Incoming deliveries and spare parts issued to maintenance work orders.",
  },
  {
    id: "low-stock",
    label: "Low-Stock Report",
    description:
      "Parts at or below minimum threshold with replenishment quantities and cost.",
  },
];

function formatDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function isDateWithin(
  dateValue: string | undefined,
  startDate: string,
  endDate: string
): boolean {
  if (!startDate && !endDate) return true;
  if (!dateValue) return false;
  const day = dateValue.slice(0, 10);
  if (startDate && day < startDate) return false;
  if (endDate && day > endDate) return false;
  return true;
}

export function AnalyticsView() {
  const { user } = useAuth();
  const isInventoryOnly = user?.role === "INVENTORY_MANAGER";
  const visibleReports = useMemo(
    () =>
      isInventoryOnly
        ? REPORT_CATALOG.filter(
            (r) => r.id === "inventory-usage" || r.id === "low-stock"
          )
        : REPORT_CATALOG,
    [isInventoryOnly]
  );

  const { state, kpis, categoryTotals } = useFactory();
  const [activeTab, setActiveTab] = useState<AnalyticsTab>(
    isInventoryOnly ? "reports" : "analytics"
  );

  const [reportType, setReportType] = useState<ReportType>(
    isInventoryOnly ? "inventory-usage" : "daily"
  );
  const [datePreset, setDatePreset] = useState<
    "today" | "7d" | "30d" | "all" | "custom"
  >("30d");
  const [startDate, setStartDate] = useState<string>(() =>
    formatDateDaysAgo(30)
  );
  const [endDate, setEndDate] = useState<string>(() => formatDateDaysAgo(0));

  const applyDatePreset = (preset: "today" | "7d" | "30d" | "all") => {
    setDatePreset(preset);
    const today = formatDateDaysAgo(0);
    if (preset === "today") {
      setStartDate(today);
      setEndDate(today);
    } else if (preset === "7d") {
      setStartDate(formatDateDaysAgo(6));
      setEndDate(today);
    } else if (preset === "30d") {
      setStartDate(formatDateDaysAgo(30));
      setEndDate(today);
    } else {
      setStartDate("");
      setEndDate("");
    }
  };

  // --- Module 3: Live Analytics Calculations ---
  const machinesUnderMaintenance = useMemo(
    () => state.machines.filter((m) => m.status === "Maintenance").length,
    [state.machines]
  );

  const machinesInBreakdown = useMemo(
    () => state.machines.filter((m) => m.status === "Breakdown").length,
    [state.machines]
  );

  const completedWorkOrders = useMemo(
    () => state.workOrders.filter((w) => w.status === "Completed").length,
    [state.workOrders]
  );

  const inProgressWorkOrders = useMemo(
    () => state.workOrders.filter((w) => w.status === "In Progress").length,
    [state.workOrders]
  );

  const recordedBreakdownHours = useMemo(
    () =>
      Number(
        state.breakdowns.reduce((sum, b) => sum + b.downtimeHours, 0).toFixed(1)
      ),
    [state.breakdowns]
  );

  const totalCostUsd =
    kpis.totalDowntimeHours * state.settings.hourlyDowntimeCostUsd;

  const fleetAvailabilityPct = Math.round(
    (kpis.runningMachines / Math.max(kpis.totalMachines, 1)) * 100
  );

  const inventoryCostMap = useMemo(() => {
    const map = new Map<string, number>();
    state.inventory.forEach((i) => map.set(i.sku, i.unitCostUsd));
    return map;
  }, [state.inventory]);

  const partsConsumptionData = useMemo<PartConsumptionDatum[]>(() => {
    const map = new Map<string, PartConsumptionDatum>();
    state.stockTransactions
      .filter((tx) => tx.type === "Issued")
      .forEach((tx) => {
        const unitPrice = inventoryCostMap.get(tx.partSku) ?? 85;
        const existing = map.get(tx.partSku);
        if (existing) {
          existing.unitsIssued += tx.quantity;
          existing.totalCostUsd += tx.quantity * unitPrice;
        } else {
          map.set(tx.partSku, {
            partSku: tx.partSku,
            partName: tx.partName,
            unitsIssued: tx.quantity,
            totalCostUsd: tx.quantity * unitPrice,
          });
        }
      });
    return Array.from(map.values());
  }, [state.stockTransactions, inventoryCostMap]);

  const totalPartsConsumedUnits = useMemo(
    () => partsConsumptionData.reduce((s, p) => s + p.unitsIssued, 0),
    [partsConsumptionData]
  );

  const totalPartsConsumedCost = useMemo(
    () => partsConsumptionData.reduce((s, p) => s + p.totalCostUsd, 0),
    [partsConsumptionData]
  );

  const technicianPerformance = useMemo<TechnicianPerformanceDatum[]>(() => {
    return state.technicians.map((tech) => {
      const assigned = state.workOrders.filter(
        (w) => w.technicianId === tech.id || w.assignee === tech.name
      );
      const completed = assigned.filter((w) => w.status === "Completed").length;
      const inProgress = assigned.filter(
        (w) => w.status === "In Progress"
      ).length;
      const pending = assigned.filter((w) => w.status === "Pending").length;
      const total = assigned.length;
      const completionRatePct =
        total > 0 ? Math.round((completed / total) * 100) : 0;
      return {
        name: tech.name,
        role: tech.role,
        completed,
        inProgress,
        pending,
        total,
        completionRatePct,
      };
    });
  }, [state.technicians, state.workOrders]);

  const perMachineStats = useMemo(() => {
    return state.machines.map((m) => {
      const machineBreakdowns = state.breakdowns.filter(
        (b) => b.machine === m.name
      );
      const hours = machineBreakdowns.reduce((s, b) => s + b.downtimeHours, 0);
      const orders = state.workOrders.filter((w) => w.machine === m.name);
      const completedOrders = orders.filter(
        (w) => w.status === "Completed"
      ).length;
      const partsCost = state.stockTransactions
        .filter((tx) => tx.type === "Issued" && tx.machine === m.name)
        .reduce(
          (sum, tx) =>
            sum + tx.quantity * (inventoryCostMap.get(tx.partSku) ?? 85),
          0
        );
      return {
        name: m.name,
        assetCode: m.assetCode,
        status: m.status,
        incidents: machineBreakdowns.length,
        openIncidents: machineBreakdowns.filter((b) => b.status !== "Resolved")
          .length,
        hours,
        costUsd: hours * state.settings.hourlyDowntimeCostUsd,
        orders: orders.length,
        completedOrders,
        partsCost,
      };
    });
  }, [
    state.machines,
    state.breakdowns,
    state.workOrders,
    state.stockTransactions,
    state.settings.hourlyDowntimeCostUsd,
    inventoryCostMap,
  ]);

  const maxMachineHours = Math.max(...perMachineStats.map((x) => x.hours), 1);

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
      value: machinesUnderMaintenance,
      color: "#D97706",
    },
    {
      label: "Breakdown",
      value: machinesInBreakdown,
      color: "#DC2626",
    },
  ];

  const workOrderSlices = [
    {
      label: "Completed",
      value: completedWorkOrders,
      color: "#16A34A",
    },
    {
      label: "In Progress",
      value: inProgressWorkOrders,
      color: "#2B5B7E",
    },
    {
      label: "Pending",
      value: kpis.pendingWorkOrders,
      color: "#D97706",
    },
  ];

  // --- Module 4: Dynamic Report Builder ---
  const dateRangeLabel = useMemo(() => {
    if (!startDate && !endDate) return "All Recorded Dates";
    if (startDate && endDate && startDate === endDate) return startDate;
    return `${startDate || "Start"} to ${endDate || "Latest"}`;
  }, [startDate, endDate]);

  const activeReportData = useMemo(() => {
    const meta =
      REPORT_CATALOG.find((r) => r.id === reportType) ?? REPORT_CATALOG[0];

    const filteredBreakdowns = state.breakdowns.filter((b) =>
      isDateWithin(b.reportedAt, startDate, endDate)
    );
    const filteredWorkOrders = state.workOrders.filter((w) =>
      isDateWithin(w.completedAt || w.dueDate, startDate, endDate)
    );
    const filteredTx = state.stockTransactions.filter((t) =>
      isDateWithin(t.timestamp, startDate, endDate)
    );

    if (reportType === "daily") {
      const events: Array<Array<string | number>> = [];
      filteredBreakdowns.forEach((b) => {
        events.push([
          b.reportedAt,
          "Breakdown",
          b.machine,
          b.issue,
          b.status,
          `${b.downtimeHours.toFixed(1)}h downtime`,
        ]);
      });
      filteredWorkOrders.forEach((w) => {
        events.push([
          w.completedAt || w.dueDate,
          "Work Order",
          w.machine,
          `${w.orderNumber} · ${w.title}`,
          w.status,
          `Assigned: ${w.assignee}`,
        ]);
      });
      filteredTx.forEach((t) => {
        events.push([
          t.timestamp,
          `Stock ${t.type}`,
          t.machine || "Warehouse",
          `${t.partSku} · ${t.partName}`,
          `${t.type === "Incoming" ? "+" : "-"}${t.quantity} units`,
          t.performedBy,
        ]);
      });
      events.sort((a, b) => String(b[0]).localeCompare(String(a[0])));

      return {
        meta,
        summaryItems: [
          {
            label: "Logged Breakdowns",
            value: String(filteredBreakdowns.length),
          },
          {
            label: "Work Orders in Window",
            value: String(filteredWorkOrders.length),
          },
          {
            label: "Stock Movements",
            value: String(filteredTx.length),
          },
          {
            label: "Fleet Online",
            value: `${kpis.runningMachines}/${kpis.totalMachines}`,
          },
        ],
        headers: ["Timestamp", "Module", "Asset", "Event", "Status / Qty", "Detail"],
        rows: events,
      };
    }

    if (reportType === "weekly") {
      const rows = state.machines.map((m) => {
        const bds = filteredBreakdowns.filter((b) => b.machine === m.name);
        const wos = filteredWorkOrders.filter((w) => w.machine === m.name);
        const done = wos.filter((w) => w.status === "Completed").length;
        const hrs = bds.reduce((s, b) => s + b.downtimeHours, 0);
        const partsIssued = filteredTx
          .filter((t) => t.type === "Issued" && t.machine === m.name)
          .reduce((s, t) => s + t.quantity, 0);
        return [
          m.assetCode,
          m.name,
          m.status,
          bds.length,
          `${hrs.toFixed(1)}h`,
          `${done}/${wos.length}`,
          partsIssued,
        ];
      });
      const totalHrs = filteredBreakdowns.reduce(
        (s, b) => s + b.downtimeHours,
        0
      );
      const completedCount = filteredWorkOrders.filter(
        (w) => w.status === "Completed"
      ).length;
      return {
        meta,
        summaryItems: [
          {
            label: "Window Breakdowns",
            value: String(filteredBreakdowns.length),
          },
          {
            label: "Recorded Downtime",
            value: `${totalHrs.toFixed(1)} hrs`,
          },
          {
            label: "Completed Work Orders",
            value: `${completedCount}/${filteredWorkOrders.length}`,
          },
          {
            label: "Parts Consumed",
            value: `${filteredTx.filter((t) => t.type === "Issued").reduce((s, t) => s + t.quantity, 0)} units`,
          },
        ],
        headers: [
          "Asset ID",
          "Machine",
          "Current Status",
          "Breakdowns",
          "Downtime",
          "WO Done/Total",
          "Parts Issued",
        ],
        rows,
      };
    }

    if (reportType === "monthly") {
      const rows = state.monthlyDowntime.map((m) => [
        m.month,
        `${m.hours.toFixed(1)} hrs`,
        `$${(m.hours * state.settings.hourlyDowntimeCostUsd).toLocaleString()}`,
        `${Math.max(0, Math.round(100 - (m.hours / 160) * 100))}%`,
      ]);
      return {
        meta,
        summaryItems: [
          {
            label: "6-Month Stoppage",
            value: `${kpis.totalDowntimeHours} hrs`,
          },
          {
            label: "Cumulative Loss",
            value: `$${totalCostUsd.toLocaleString()}`,
          },
          {
            label: "Fleet Availability",
            value: `${fleetAvailabilityPct}%`,
          },
          {
            label: "Work Order Completion",
            value: `${Math.round((completedWorkOrders / Math.max(state.workOrders.length, 1)) * 100)}%`,
          },
        ],
        headers: ["Month", "Stoppage Hours", "Downtime Cost", "Est. Availability"],
        rows,
      };
    }

    if (reportType === "machine-downtime") {
      const rows = state.machines.map((m) => {
        const bds = filteredBreakdowns.filter((b) => b.machine === m.name);
        const hrs = bds.reduce((s, b) => s + b.downtimeHours, 0);
        const resolvedCount = bds.filter((b) => b.status === "Resolved").length;
        return [
          m.assetCode,
          m.name,
          m.category,
          m.status,
          bds.length,
          resolvedCount,
          `${hrs.toFixed(1)}h`,
          `$${(hrs * state.settings.hourlyDowntimeCostUsd).toLocaleString()}`,
        ];
      });
      const totalHrs = filteredBreakdowns.reduce(
        (s, b) => s + b.downtimeHours,
        0
      );
      return {
        meta,
        summaryItems: [
          { label: "Total Machines", value: String(kpis.totalMachines) },
          {
            label: "Incidents in Window",
            value: String(filteredBreakdowns.length),
          },
          { label: "Downtime Hours", value: `${totalHrs.toFixed(1)} hrs` },
          {
            label: "Est. Production Loss",
            value: `$${(totalHrs * state.settings.hourlyDowntimeCostUsd).toLocaleString()}`,
          },
        ],
        headers: [
          "Asset ID",
          "Machine",
          "Category",
          "Status",
          "Incidents",
          "Resolved",
          "Downtime",
          "Est. Loss",
        ],
        rows,
      };
    }

    if (reportType === "breakdown-history") {
      const rows = filteredBreakdowns.map((b) => [
        b.machine,
        b.issue,
        b.category,
        b.priority,
        b.status,
        b.reportedAt,
        b.resolvedAt || "Open / Ongoing",
        `${b.downtimeHours.toFixed(1)}h`,
        `$${(b.downtimeHours * state.settings.hourlyDowntimeCostUsd).toLocaleString()}`,
      ]);
      const openCount = filteredBreakdowns.filter(
        (b) => b.status !== "Resolved"
      ).length;
      const totalHrs = filteredBreakdowns.reduce(
        (s, b) => s + b.downtimeHours,
        0
      );
      return {
        meta,
        summaryItems: [
          { label: "Total Incidents", value: String(filteredBreakdowns.length) },
          { label: "Open / Active", value: String(openCount) },
          { label: "Total Downtime", value: `${totalHrs.toFixed(1)} hrs` },
          {
            label: "Est. Loss",
            value: `$${(totalHrs * state.settings.hourlyDowntimeCostUsd).toLocaleString()}`,
          },
        ],
        headers: [
          "Machine",
          "Issue",
          "Category",
          "Priority",
          "Status",
          "Reported At",
          "Resolved At",
          "Duration",
          "Est. Cost",
        ],
        rows,
      };
    }

    if (reportType === "work-orders") {
      const rows = filteredWorkOrders.map((w) => {
        const partsCost = (w.partsUsed ?? []).reduce(
          (s, p) => s + p.quantity * p.unitCostUsd,
          0
        );
        return [
          w.orderNumber,
          w.machine,
          w.title,
          w.assignee,
          w.priority,
          w.status,
          w.dueDate,
          w.completedAt || "—",
          `${w.estimatedHours}h`,
          `$${partsCost.toLocaleString()}`,
        ];
      });
      const done = filteredWorkOrders.filter(
        (w) => w.status === "Completed"
      ).length;
      const pending = filteredWorkOrders.filter(
        (w) => w.status === "Pending"
      ).length;
      return {
        meta,
        summaryItems: [
          {
            label: "Orders in Window",
            value: String(filteredWorkOrders.length),
          },
          { label: "Completed", value: String(done) },
          { label: "Pending", value: String(pending) },
          {
            label: "Est. Labor Hours",
            value: `${filteredWorkOrders.reduce((s, w) => s + w.estimatedHours, 0).toFixed(1)} hrs`,
          },
        ],
        headers: [
          "Order #",
          "Machine",
          "Task",
          "Technician",
          "Priority",
          "Status",
          "Scheduled",
          "Completed",
          "Est. Hrs",
          "Parts Cost",
        ],
        rows,
      };
    }

    if (reportType === "inventory-usage") {
      const rows = filteredTx.map((t) => {
        const unitCost = inventoryCostMap.get(t.partSku) ?? 85;
        return [
          t.timestamp,
          t.type,
          t.partSku,
          t.partName,
          t.type === "Incoming" ? `+${t.quantity}` : `-${t.quantity}`,
          t.balanceAfter,
          t.workOrderNumber || "—",
          t.machine || "Warehouse",
          t.performedBy,
          `$${(t.quantity * unitCost).toLocaleString()}`,
        ];
      });
      const issuedUnits = filteredTx
        .filter((t) => t.type === "Issued")
        .reduce((s, t) => s + t.quantity, 0);
      const receivedUnits = filteredTx
        .filter((t) => t.type === "Incoming")
        .reduce((s, t) => s + t.quantity, 0);
      const issuedSpend = filteredTx
        .filter((t) => t.type === "Issued")
        .reduce(
          (s, t) => s + t.quantity * (inventoryCostMap.get(t.partSku) ?? 85),
          0
        );
      return {
        meta,
        summaryItems: [
          { label: "Movements Logged", value: String(filteredTx.length) },
          { label: "Units Issued", value: String(issuedUnits) },
          { label: "Units Received", value: String(receivedUnits) },
          {
            label: "Issued Parts Value",
            value: `$${issuedSpend.toLocaleString()}`,
          },
        ],
        headers: [
          "Timestamp",
          "Type",
          "Part ID",
          "Part Name",
          "Qty",
          "Balance",
          "Work Order",
          "Machine",
          "Performed By",
          "Value",
        ],
        rows,
      };
    }

    // low-stock report
    const lowItems = state.inventory.filter(
      (i) => i.quantity <= i.reorderLevel
    );
    const rows = lowItems.map((i) => {
      const suggestedOrder = Math.max(1, i.reorderLevel * 2 - i.quantity);
      return [
        i.sku,
        i.name,
        i.category,
        i.supplier,
        i.compatibleMachine,
        i.quantity,
        i.reorderLevel,
        suggestedOrder,
        `$${i.unitCostUsd}`,
        `$${(suggestedOrder * i.unitCostUsd).toLocaleString()}`,
      ];
    });
    const totalReplenishCost = lowItems.reduce((sum, i) => {
      const suggested = Math.max(1, i.reorderLevel * 2 - i.quantity);
      return sum + suggested * i.unitCostUsd;
    }, 0);

    return {
      meta,
      summaryItems: [
        { label: "Low-Stock SKUs", value: String(lowItems.length) },
        {
          label: "Out of Stock",
          value: String(lowItems.filter((i) => i.quantity === 0).length),
        },
        {
          label: "Total Catalog SKUs",
          value: String(state.inventory.length),
        },
        {
          label: "Est. Replenishment",
          value: `$${totalReplenishCost.toLocaleString()}`,
        },
      ],
      headers: [
        "Part ID",
        "Part Name",
        "Category",
        "Supplier",
        "Machine",
        "On Hand",
        "Min Stock",
        "Order Qty",
        "Unit Price",
        "Restock Cost",
      ],
      rows,
    };
  }, [
    reportType,
    state,
    startDate,
    endDate,
    kpis,
    totalCostUsd,
    fleetAvailabilityPct,
    completedWorkOrders,
    inventoryCostMap,
  ]);

  const handleExportCsv = () => {
    exportReportCsv(
      `factoryflow-${reportType}-${formatDateDaysAgo(0)}.csv`,
      activeReportData.headers,
      activeReportData.rows
    );
  };

  const handleExportPdf = () => {
    exportReportPdf({
      title: activeReportData.meta.label,
      subtitle: activeReportData.meta.description,
      facilityName: state.settings.facilityName,
      plantManager: state.settings.plantManager,
      dateRangeLabel:
        reportType === "low-stock" || reportType === "monthly"
          ? "Current Snapshot"
          : dateRangeLabel,
      summaryItems: activeReportData.summaryItems,
      headers: activeReportData.headers,
      rows: activeReportData.rows,
      filename: `factoryflow-${reportType}-${formatDateDaysAgo(0)}.pdf`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-display font-bold tracking-tight text-[#142B3B]">
            Analytics &amp; Factory Reports
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Live equipment availability, technician throughput, spare parts
            consumption, and exportable operational reports.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#E5E9EF]/70 rounded-md w-fit shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("analytics")}
            className={`px-4 py-1.5 text-sm font-medium rounded transition-colors whitespace-nowrap ${
              activeTab === "analytics"
                ? "bg-white text-[#142B3B] shadow-xs"
                : "text-[#475569] hover:text-[#142B3B]"
            }`}
          >
            Factory Analytics
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("reports")}
            className={`px-4 py-1.5 text-sm font-medium rounded transition-colors whitespace-nowrap ${
              activeTab === "reports"
                ? "bg-white text-[#142B3B] shadow-xs"
                : "text-[#475569] hover:text-[#142B3B]"
            }`}
          >
            Reports &amp; Insights
          </button>
        </div>
      </div>

      {activeTab === "analytics" ? (
        <>
          {/* Live Factory Analytics KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
              <div className="text-xs font-medium text-[#64748B]">
                Total Machines
              </div>
              <div className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-[#142B3B]">
                {kpis.totalMachines}
              </div>
              <div className="mt-1 text-xs text-[#64748B]">
                {fleetAvailabilityPct}% fleet availability
              </div>
            </div>

            <div className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
              <div className="text-xs font-medium text-[#64748B]">
                Running Machines
              </div>
              <div className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-[#15803D]">
                {kpis.runningMachines}
              </div>
              <div className="mt-1 text-xs text-[#64748B]">
                Active production assets
              </div>
            </div>

            <div className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
              <div className="text-xs font-medium text-[#64748B]">
                Under Maintenance
              </div>
              <div className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-[#B45309]">
                {machinesUnderMaintenance}
              </div>
              <div className="mt-1 text-xs text-[#64748B]">
                +{machinesInBreakdown} in breakdown state
              </div>
            </div>

            <div className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
              <div className="text-xs font-medium text-[#64748B]">
                Total Breakdowns
              </div>
              <div className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-[#B91C1C]">
                {state.breakdowns.length}
              </div>
              <div className="mt-1 text-xs text-[#64748B]">
                {kpis.openBreakdowns} currently open
              </div>
            </div>

            <div className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
              <div className="text-xs font-medium text-[#64748B]">
                Total Downtime
              </div>
              <div className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-[#142B3B]">
                {kpis.totalDowntimeHours} hrs
              </div>
              <div className="mt-1 text-xs text-[#64748B]">
                ${totalCostUsd.toLocaleString()} cumulative loss ({recordedBreakdownHours}h logged)
              </div>
            </div>

            <div className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
              <div className="text-xs font-medium text-[#64748B]">
                Completed Work Orders
              </div>
              <div className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-[#15803D]">
                {completedWorkOrders}
              </div>
              <div className="mt-1 text-xs text-[#64748B]">
                {Math.round(
                  (completedWorkOrders / Math.max(state.workOrders.length, 1)) *
                    100
                )}
                % completion rate
              </div>
            </div>

            <div className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
              <div className="text-xs font-medium text-[#64748B]">
                Pending Work Orders
              </div>
              <div className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-[#B45309]">
                {kpis.pendingWorkOrders}
              </div>
              <div className="mt-1 text-xs text-[#64748B]">
                +{inProgressWorkOrders} in progress
              </div>
            </div>

            <div className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
              <div className="text-xs font-medium text-[#64748B]">
                Spare Parts Consumed
              </div>
              <div className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-[#142B3B]">
                {totalPartsConsumedUnits} units
              </div>
              <div className="mt-1 text-xs text-[#64748B]">
                ${totalPartsConsumedCost.toLocaleString()} maintenance spend
              </div>
            </div>
          </div>

          {/* Charts Grid Row 1 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                6-Month Downtime Trend
              </h2>
              <p className="text-xs text-[#64748B] mb-4">
                Total stoppage hours per month across all production bays
              </p>
              <MonthlyDowntimeChart data={state.monthlyDowntime} />
            </section>

            <section className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Machine Operational Status
              </h2>
              <p className="text-xs text-[#64748B] mb-4">
                Live breakdown of Running, Idle, Maintenance, and Breakdown assets
              </p>
              <MachineStatusBarChart data={machineStatusCounts} />
            </section>
          </div>

          {/* Charts Grid Row 2 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Technician Performance
              </h2>
              <p className="text-xs text-[#64748B] mb-4">
                Work order completion and active backlog per technician
              </p>
              <TechnicianPerformanceChart data={technicianPerformance} />
            </section>

            <section className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Spare Parts Consumption
              </h2>
              <p className="text-xs text-[#64748B] mb-4">
                Parts issued to maintenance work orders by volume and cost
              </p>
              <SparePartsConsumptionChart data={partsConsumptionData} />
            </section>
          </div>

          {/* Charts Grid Row 3 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Failure Mode Distribution
              </h2>
              <p className="text-xs text-[#64748B] mb-4">
                Cumulative incidents grouped by subsystem
              </p>
              <DonutChart slices={categorySlices} centerLabel="Incidents" />
            </section>

            <section className="bg-white p-5 rounded-lg border border-[#E5E9EF]">
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Work Order Execution Split
              </h2>
              <p className="text-xs text-[#64748B] mb-4">
                Completed vs in-progress vs pending maintenance orders
              </p>
              <DonutChart slices={workOrderSlices} centerLabel="Work Orders" />
            </section>
          </div>

          {/* Asset Attribution Table */}
          <section className="bg-white rounded-lg border border-[#E5E9EF] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E9EF]">
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Asset Downtime &amp; Maintenance Cost Attribution
              </h2>
              <p className="text-xs text-[#64748B]">
                Downtime calculated from breakdown &amp; resolution timestamps,
                combined with work order load and parts spend
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E9EF] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                    <th className="py-3 px-5">Machine</th>
                    <th className="py-3 px-4 text-right">Incidents</th>
                    <th className="py-3 px-4 text-right">Work Orders</th>
                    <th className="py-3 px-4 w-48">Downtime Share</th>
                    <th className="py-3 px-4 text-right">Hours</th>
                    <th className="py-3 px-4 text-right">Parts Spend</th>
                    <th className="py-3 px-5 text-right">Est. Loss</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E9EF] text-sm">
                  {perMachineStats.map((row) => (
                    <tr key={row.assetCode} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-5">
                        <span className="font-medium text-[#142B3B]">
                          {row.name}
                        </span>
                        <span className="text-xs font-mono text-[#64748B] ml-2">
                          {row.assetCode}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {row.incidents}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {row.completedOrders}/{row.orders}
                      </td>
                      <td className="py-3 px-4">
                        <div className="w-full h-2 bg-[#EEF2F6] rounded-sm overflow-hidden">
                          <div
                            className="h-full bg-[#142B3B]"
                            style={{
                              width: `${Math.round((row.hours / maxMachineHours) * 100)}%`,
                            }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#334155]">
                        {row.hours.toFixed(1)}h
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#334155]">
                        ${row.partsCost.toLocaleString()}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-medium text-[#142B3B]">
                        ${row.costUsd.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        /* Module 4: Reports & Insights */
        <div className="space-y-5">
          {/* Report Selector Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {visibleReports.map((rep) => {
              const selected = reportType === rep.id;
              return (
                <button
                  key={rep.id}
                  type="button"
                  onClick={() => setReportType(rep.id)}
                  className={`text-left p-4 rounded-lg border transition-colors ${
                    selected
                      ? "bg-[#142B3B] text-white border-[#142B3B]"
                      : "bg-white text-[#142B3B] border-[#E5E9EF] hover:border-[#94A3B8]"
                  }`}
                >
                  <div className="text-sm font-display font-semibold">
                    {rep.label}
                  </div>
                  <div
                    className={`text-xs mt-1 leading-relaxed ${
                      selected ? "text-slate-300" : "text-[#64748B]"
                    }`}
                  >
                    {rep.description}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Date Filter & Export Toolbar */}
          <div className="bg-white p-4 rounded-lg border border-[#E5E9EF] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#F4F6F9] rounded-md">
                {(
                  [
                    { id: "today", label: "Today" },
                    { id: "7d", label: "Last 7 Days" },
                    { id: "30d", label: "Last 30 Days" },
                    { id: "all", label: "All Dates" },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyDatePreset(preset.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      datePreset === preset.id
                        ? "bg-white text-[#142B3B] shadow-xs"
                        : "text-[#64748B] hover:text-[#142B3B]"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                <Calendar className="w-4 h-4 text-[#64748B]" />
                <label className="flex items-center gap-1.5">
                  <span>From</span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setDatePreset("custom");
                    }}
                    className="px-2.5 py-1.5 text-xs font-mono bg-[#F8FAFC] border border-[#CBD5E1] rounded text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span>To</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setDatePreset("custom");
                    }}
                    className="px-2.5 py-1.5 text-xs font-mono bg-[#F8FAFC] border border-[#CBD5E1] rounded text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                  />
                </label>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-[#142B3B] bg-white border border-[#CBD5E1] hover:border-[#142B3B] rounded-md transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#15803D]" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md transition-colors whitespace-nowrap"
              >
                <FileText className="w-4 h-4" />
                <span>Export PDF</span>
              </button>
            </div>
          </div>

          {/* Report Summary Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {activeReportData.summaryItems.map((item) => (
              <div
                key={item.label}
                className="bg-white p-4 rounded-lg border border-[#E5E9EF]"
              >
                <div className="text-xs font-medium text-[#64748B]">
                  {item.label}
                </div>
                <div className="mt-1.5 text-xl font-display font-bold font-mono tabular-nums text-[#142B3B]">
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          {/* Report Data Preview Table */}
          <section className="bg-white rounded-lg border border-[#E5E9EF] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E9EF] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-display font-semibold text-[#142B3B]">
                  {activeReportData.meta.label}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {state.settings.facilityName} · Lead:{" "}
                  {state.settings.plantManager} · Window:{" "}
                  {reportType === "low-stock" || reportType === "monthly"
                    ? "Current Snapshot"
                    : dateRangeLabel}
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-[#64748B]">
                <Download className="w-3.5 h-3.5" />
                <span>{activeReportData.rows.length} row(s)</span>
              </div>
            </div>

            {activeReportData.rows.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-[#142B3B]">
                  No records in selected date window
                </p>
                <p className="text-xs text-[#64748B] mt-1">
                  Expand the date range or switch to All Dates to inspect all
                  logged records.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E9EF] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                      {activeReportData.headers.map((header) => (
                        <th key={header} className="py-3 px-4 whitespace-nowrap">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E9EF] text-sm">
                    {activeReportData.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-[#F8FAFC]">
                        {row.map((cell, cellIdx) => (
                          <td
                            key={cellIdx}
                            className="py-3 px-4 text-[#334155] whitespace-nowrap font-mono tabular-nums text-xs sm:text-sm"
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
