import {
  BreakdownPriority,
  BreakdownStatus,
  MachineStatus,
  MaintenanceScheduleStatus,
  ProductionStatus,
  TechnicianAvailability,
  WorkOrderStatus,
} from "../types/factory";

type SemanticTone = "success" | "warning" | "danger" | "neutral";

const TONE_MAP: Record<string, SemanticTone> = {
  Running: "success",
  Resolved: "success",
  Completed: "success",
  "In Stock": "success",
  Available: "success",
  Maintenance: "warning",
  "In Progress": "warning",
  "Due Soon": "warning",
  Medium: "warning",
  Busy: "warning",
  Idle: "neutral",
  Pending: "neutral",
  Scheduled: "neutral",
  Low: "neutral",
  "Off Duty": "neutral",
  Breakdown: "danger",
  Halted: "danger",
  Overdue: "danger",
  Open: "danger",
  High: "danger",
  Critical: "danger",
  "Low Stock": "danger",
};

const TONE_CLASSES: Record<SemanticTone, { text: string; square: string }> = {
  success: {
    text: "text-[#15803D]",
    square: "bg-[#16A34A]",
  },
  warning: {
    text: "text-[#B45309]",
    square: "bg-[#D97706]",
  },
  danger: {
    text: "text-[#B91C1C]",
    square: "bg-[#DC2626]",
  },
  neutral: {
    text: "text-[#475569]",
    square: "bg-[#64748B]",
  },
};

export function StatusText({
  value,
}: {
  value:
    | MachineStatus
    | BreakdownStatus
    | BreakdownPriority
    | WorkOrderStatus
    | TechnicianAvailability
    | ProductionStatus
    | MaintenanceScheduleStatus
    | "Low Stock"
    | "In Stock";
}) {
  const tone = TONE_MAP[value] ?? "neutral";
  const styles = TONE_CLASSES[tone];

  return (
    <span
      className={`inline-flex items-center gap-2 text-[13px] font-medium whitespace-nowrap ${styles.text}`}
    >
      <span
        aria-hidden="true"
        className={`w-1.5 h-1.5 shrink-0 ${styles.square}`}
      />
      <span>{value}</span>
    </span>
  );
}
