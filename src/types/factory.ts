export type NavPage =
  | "Dashboard"
  | "Machines"
  | "Production"
  | "Maintenance"
  | "Breakdown Reports"
  | "Work Orders"
  | "Employees"
  | "Inventory"
  | "Analytics"
  | "AI Assistant"
  | "Security & Access"
  | "Settings";

export type UserRole =
  | "ADMIN"
  | "FACTORY_MANAGER"
  | "TECHNICIAN"
  | "INVENTORY_MANAGER";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  technicianId?: string;
  isActive: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export interface SessionInfo {
  id: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface AuditLogEntry {
  id: string;
  userId?: string;
  actorName: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details: string;
  status: "SUCCESS" | "DENIED" | "FAILED";
  timestamp: string;
}

export interface DatabaseBackupSummary {
  id: string;
  label: string;
  createdBy: string;
  createdAt: string;
  sizeBytes: number;
}

export type MachineStatus = "Running" | "Idle" | "Maintenance" | "Breakdown";
export type BreakdownPriority = "Critical" | "High" | "Medium" | "Low";
export type BreakdownStatus = "Open" | "In Progress" | "Resolved";
export type BreakdownCategory = "Motor" | "Electrical" | "Mechanical" | "Other";
export type WorkOrderStatus = "Pending" | "In Progress" | "Completed";
export type TechnicianAvailability = "Available" | "Busy" | "Off Duty";
export type StockTransactionType = "Incoming" | "Issued";
export type ProductionStatus =
  | "Scheduled"
  | "In Progress"
  | "Completed"
  | "Halted";
export type MaintenanceFrequency =
  | "Daily"
  | "Weekly"
  | "Monthly"
  | "Quarterly";
export type MaintenanceScheduleStatus =
  | "Scheduled"
  | "Due Soon"
  | "Overdue"
  | "Completed";

export interface Machine {
  id: string;
  assetCode: string;
  name: string;
  category: string;
  location: string;
  line: string;
  model: string;
  status: MachineStatus;
  runtimeHours: number;
  temperatureC: number;
  utilizationPct: number;
  lastServiced: string;
}

export interface BreakdownHistoryEntry {
  status: BreakdownStatus;
  timestamp: string;
  note: string;
}

export interface BreakdownReport {
  id: string;
  machine: string;
  issue: string;
  category: BreakdownCategory;
  priority: BreakdownPriority;
  status: BreakdownStatus;
  reportedAt: string;
  resolvedAt?: string;
  downtimeHours: number;
  notes?: string;
  history?: BreakdownHistoryEntry[];
}

export interface WorkOrderPartUsage {
  partId: string;
  partSku: string;
  partName: string;
  quantity: number;
  unitCostUsd: number;
}

export interface WorkOrder {
  id: string;
  orderNumber: string;
  machine: string;
  title: string;
  description?: string;
  assignee: string;
  technicianId?: string;
  priority: BreakdownPriority;
  status: WorkOrderStatus;
  dueDate: string;
  completedAt?: string;
  estimatedHours: number;
  partsUsed?: WorkOrderPartUsage[];
}

export interface Technician {
  id: string;
  techCode: string;
  name: string;
  role: string;
  skills: string[];
  availability: TechnicianAvailability;
  shift: string;
  contact: string;
}

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  compatibleMachine: string;
  supplier: string;
  quantity: number;
  reorderLevel: number;
  unitCostUsd: number;
}

export interface StockTransaction {
  id: string;
  partId: string;
  partSku: string;
  partName: string;
  type: StockTransactionType;
  quantity: number;
  balanceAfter: number;
  workOrderId?: string;
  workOrderNumber?: string;
  machine?: string;
  performedBy: string;
  timestamp: string;
  note?: string;
}

export interface ProductionRun {
  id: string;
  batchCode: string;
  productName: string;
  machine: string;
  line: string;
  shift: string;
  targetUnits: number;
  actualUnits: number;
  defectUnits: number;
  status: ProductionStatus;
  runDate: string;
  operator: string;
  notes?: string;
}

export interface MaintenanceSchedule {
  id: string;
  scheduleCode: string;
  machine: string;
  taskTitle: string;
  frequency: MaintenanceFrequency;
  assignee: string;
  nextDueDate: string;
  lastCompletedDate?: string;
  estimatedHours: number;
  status: MaintenanceScheduleStatus;
  checklist?: string;
}

export interface MonthlyDowntime {
  month: string;
  hours: number;
}

export interface CategoryBreakdownCount {
  category: BreakdownCategory;
  count: number;
}

export interface ActivityEntry {
  id: string;
  message: string;
  timestamp: string;
  tone: "running" | "breakdown" | "maintenance" | "resolved";
}

export interface PlantSettings {
  facilityName: string;
  plantManager: string;
  shiftSchedule: string;
  hourlyDowntimeCostUsd: number;
  autoCreateWorkOrder: boolean;
  lowStockAlertThresholdPct: number;
  demoBannerDismissed: boolean;
}

export interface FactoryState {
  machines: Machine[];
  breakdowns: BreakdownReport[];
  workOrders: WorkOrder[];
  technicians: Technician[];
  inventory: InventoryItem[];
  stockTransactions: StockTransaction[];
  productionRuns: ProductionRun[];
  maintenanceSchedules: MaintenanceSchedule[];
  monthlyDowntime: MonthlyDowntime[];
  baseCategoryCounts: CategoryBreakdownCount[];
  activities: ActivityEntry[];
  settings: PlantSettings;
}
