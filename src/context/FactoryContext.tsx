import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { INITIAL_FACTORY_STATE } from "../data/demoData";
import {
  ActivityEntry,
  BreakdownCategory,
  BreakdownPriority,
  BreakdownReport,
  BreakdownStatus,
  FactoryState,
  InventoryItem,
  Machine,
  MachineStatus,
  MaintenanceSchedule,
  PlantSettings,
  ProductionRun,
  StockTransaction,
  Technician,
  TechnicianAvailability,
  WorkOrder,
  WorkOrderStatus,
} from "../types/factory";
import { ApiError, apiFetch } from "../utils/apiClient";
import { useAuth } from "./AuthContext";

const DEMO_STORAGE_KEY = "factoryflow_demo_sandbox_v1";

export interface StockActionResult {
  ok: boolean;
  error?: string;
}

interface FactoryContextValue {
  state: FactoryState;
  loadingState: boolean;
  apiError: string | null;
  clearApiError: () => void;
  refreshState: () => Promise<void>;
  replaceStateFromServer: (nextState: FactoryState) => void;
  kpis: {
    totalMachines: number;
    runningMachines: number;
    openBreakdowns: number;
    pendingWorkOrders: number;
    totalDowntimeHours: number;
    lowStockItems: number;
  };
  categoryTotals: { category: BreakdownCategory; count: number }[];
  updateMachineStatus: (
    machineId: string,
    status: MachineStatus
  ) => Promise<void>;
  addMachine: (machine: Omit<Machine, "id">) => Promise<void>;
  updateMachine: (
    machineId: string,
    updates: Partial<Omit<Machine, "id">>
  ) => Promise<void>;
  deleteMachine: (machineId: string) => Promise<void>;
  addBreakdown: (input: {
    machine: string;
    issue: string;
    category: BreakdownCategory;
    priority: BreakdownPriority;
    downtimeHours: number;
    notes?: string;
    createWorkOrder?: boolean;
    assignee?: string;
  }) => Promise<void>;
  updateBreakdownStatus: (
    breakdownId: string,
    status: BreakdownStatus,
    note?: string
  ) => Promise<void>;
  deleteBreakdown: (breakdownId: string) => Promise<void>;
  addWorkOrder: (input: Omit<WorkOrder, "id" | "orderNumber">) => Promise<void>;
  updateWorkOrder: (
    workOrderId: string,
    updates: Partial<Omit<WorkOrder, "id" | "orderNumber">>
  ) => Promise<void>;
  updateWorkOrderStatus: (
    workOrderId: string,
    status: WorkOrderStatus
  ) => Promise<void>;
  deleteWorkOrder: (workOrderId: string) => Promise<void>;
  addTechnician: (
    input: Omit<Technician, "id" | "techCode"> & { techCode?: string }
  ) => Promise<void>;
  updateTechnician: (
    techId: string,
    updates: Partial<Omit<Technician, "id">>
  ) => Promise<void>;
  updateTechnicianAvailability: (
    techId: string,
    availability: TechnicianAvailability
  ) => Promise<void>;
  deleteTechnician: (techId: string) => Promise<void>;
  adjustInventoryQty: (
    itemId: string,
    delta: number
  ) => Promise<StockActionResult>;
  addInventoryItem: (
    item: Omit<InventoryItem, "id" | "sku"> & { sku?: string }
  ) => Promise<InventoryItem | null>;
  updateInventoryItem: (
    itemId: string,
    updates: Partial<Omit<InventoryItem, "id">>
  ) => Promise<void>;
  deleteInventoryItem: (itemId: string) => Promise<void>;
  receiveStock: (input: {
    partId: string;
    quantity: number;
    performedBy?: string;
    note?: string;
  }) => Promise<StockActionResult>;
  issueStock: (input: {
    partId: string;
    quantity: number;
    workOrderId?: string;
    performedBy?: string;
    note?: string;
  }) => Promise<StockActionResult>;
  addProductionRun: (
    input: Omit<ProductionRun, "id" | "batchCode"> & { batchCode?: string }
  ) => Promise<void>;
  updateProductionRun: (
    runId: string,
    updates: Partial<Omit<ProductionRun, "id">>
  ) => Promise<void>;
  deleteProductionRun: (runId: string) => Promise<void>;
  addMaintenanceSchedule: (
    input: Omit<MaintenanceSchedule, "id" | "scheduleCode"> & {
      scheduleCode?: string;
    }
  ) => Promise<void>;
  updateMaintenanceSchedule: (
    scheduleId: string,
    updates: Partial<Omit<MaintenanceSchedule, "id">>
  ) => Promise<void>;
  deleteMaintenanceSchedule: (scheduleId: string) => Promise<void>;
  updateSettings: (partial: Partial<PlantSettings>) => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const FactoryContext = createContext<FactoryContextValue | null>(null);

export function generateNextPartSku(inventory: InventoryItem[]): string {
  const maxNum = inventory.reduce((max, item) => {
    const match = item.sku.match(/(\d+)$/);
    if (!match) return max;
    const val = Number(match[1]);
    return Number.isFinite(val) && val >= 1000 && val > max ? val : max;
  }, 1000);
  let candidate = `SP-${maxNum + 1}`;
  while (inventory.some((i) => i.sku.toUpperCase() === candidate)) {
    candidate = `SP-${Number(candidate.replace("SP-", "")) + 1}`;
  }
  return candidate;
}

function toErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError || err instanceof Error) {
    return err.message || fallback;
  }
  return fallback;
}

function nowStamp(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${d.toISOString().slice(0, 10)} ${hh}:${mm}`;
}

function nowActivityStamp(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `Today · ${hh}:${mm}`;
}

function prependActivity(
  list: ActivityEntry[],
  message: string,
  tone: ActivityEntry["tone"]
): ActivityEntry[] {
  return [
    {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      message,
      timestamp: nowActivityStamp(),
      tone,
    },
    ...list,
  ].slice(0, 14);
}

function loadDemoSandboxState(): FactoryState {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return INITIAL_FACTORY_STATE;
    const parsed = JSON.parse(raw) as Partial<FactoryState>;
    if (!parsed || !Array.isArray(parsed.machines)) {
      return INITIAL_FACTORY_STATE;
    }
    return {
      ...INITIAL_FACTORY_STATE,
      ...parsed,
      productionRuns: Array.isArray(parsed.productionRuns)
        ? parsed.productionRuns
        : INITIAL_FACTORY_STATE.productionRuns,
      maintenanceSchedules: Array.isArray(parsed.maintenanceSchedules)
        ? parsed.maintenanceSchedules
        : INITIAL_FACTORY_STATE.maintenanceSchedules,
      settings: {
        ...INITIAL_FACTORY_STATE.settings,
        ...(parsed.settings ?? {}),
      },
    };
  } catch {
    return INITIAL_FACTORY_STATE;
  }
}

function persistDemoSandboxState(next: FactoryState): void {
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
}

export function FactoryProvider({ children }: { children: React.ReactNode }) {
  const { user, isDemoMode } = useAuth();
  const [state, setState] = useState<FactoryState>(INITIAL_FACTORY_STATE);
  const [loadingState, setLoadingState] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const clearApiError = useCallback(() => setApiError(null), []);

  const replaceStateFromServer = useCallback((nextState: FactoryState) => {
    setState(nextState);
    setApiError(null);
  }, []);

  const updateDemoState = useCallback(
    (updater: (prev: FactoryState) => FactoryState) => {
      setState((prev) => {
        const next = updater(prev);
        persistDemoSandboxState(next);
        return next;
      });
      setApiError(null);
    },
    []
  );

  const refreshState = useCallback(async () => {
    if (isDemoMode) {
      setState(loadDemoSandboxState());
      setLoadingState(false);
      setApiError(null);
      return;
    }
    if (!user) {
      setState(INITIAL_FACTORY_STATE);
      return;
    }
    setLoadingState(true);
    try {
      const next = await apiFetch<FactoryState>("/api/factory/state");
      setState(next);
      setApiError(null);
    } catch (err) {
      setApiError(toErrorMessage(err, "Failed to load factory state."));
    } finally {
      setLoadingState(false);
    }
  }, [user, isDemoMode]);

  useEffect(() => {
    if (isDemoMode) {
      setState(loadDemoSandboxState());
      setApiError(null);
      setLoadingState(false);
      return;
    }
    if (!user) {
      setState(INITIAL_FACTORY_STATE);
      setApiError(null);
      setLoadingState(false);
      return;
    }
    void refreshState();
  }, [user, isDemoMode, refreshState]);

  const kpis = useMemo(() => {
    const totalMachines = state.machines.length;
    const runningMachines = state.machines.filter(
      (m) => m.status === "Running"
    ).length;
    const openBreakdowns = state.breakdowns.filter(
      (b) => b.status === "Open"
    ).length;
    const pendingWorkOrders = state.workOrders.filter(
      (w) => w.status === "Pending"
    ).length;
    const totalDowntimeHours = Number(
      state.monthlyDowntime.reduce((acc, m) => acc + m.hours, 0).toFixed(1)
    );
    const lowStockItems = state.inventory.filter(
      (item) => item.quantity <= item.reorderLevel
    ).length;
    return {
      totalMachines,
      runningMachines,
      openBreakdowns,
      pendingWorkOrders,
      totalDowntimeHours,
      lowStockItems,
    };
  }, [state]);

  const categoryTotals = useMemo(() => {
    return state.baseCategoryCounts;
  }, [state.baseCategoryCounts]);

  const runMutation = async (
    url: string,
    method: "POST" | "PATCH" | "DELETE",
    body?: unknown
  ): Promise<boolean> => {
    try {
      const res = await apiFetch<{ state: FactoryState }>(url, {
        method,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      if (res?.state) {
        setState(res.state);
      }
      setApiError(null);
      return true;
    } catch (err) {
      setApiError(toErrorMessage(err, "Unable to save change."));
      return false;
    }
  };

  // ---------------- MACHINES ----------------

  const updateMachineStatus = async (
    machineId: string,
    status: MachineStatus
  ) => {
    if (isDemoMode) {
      updateDemoState((prev) => {
        const target = prev.machines.find((m) => m.id === machineId);
        return {
          ...prev,
          machines: prev.machines.map((m) =>
            m.id === machineId
              ? {
                  ...m,
                  status,
                  utilizationPct:
                    status === "Running" ? Math.max(m.utilizationPct, 82) : 0,
                }
              : m
          ),
          activities: target
            ? prependActivity(
                prev.activities,
                `${target.name} status changed to ${status}.`,
                status === "Running"
                  ? "running"
                  : status === "Breakdown"
                    ? "breakdown"
                    : "maintenance"
              )
            : prev.activities,
        };
      });
      return;
    }
    await runMutation(
      `/api/machines/${encodeURIComponent(machineId)}/status`,
      "PATCH",
      { status }
    );
  };

  const addMachine = async (machine: Omit<Machine, "id">) => {
    if (isDemoMode) {
      updateDemoState((prev) => {
        const created: Machine = {
          ...machine,
          id: `m-demo-${Date.now()}`,
        };
        return {
          ...prev,
          machines: [...prev.machines, created],
          activities: prependActivity(
            prev.activities,
            `Added machine ${created.assetCode} · ${created.name}.`,
            "running"
          ),
        };
      });
      return;
    }
    await runMutation("/api/machines", "POST", machine);
  };

  const updateMachine = async (
    machineId: string,
    updates: Partial<Omit<Machine, "id">>
  ) => {
    if (isDemoMode) {
      updateDemoState((prev) => ({
        ...prev,
        machines: prev.machines.map((m) =>
          m.id === machineId ? { ...m, ...updates } : m
        ),
        activities: prependActivity(
          prev.activities,
          `Updated machine profile ${updates.name || machineId}.`,
          "maintenance"
        ),
      }));
      return;
    }
    await runMutation(
      `/api/machines/${encodeURIComponent(machineId)}`,
      "PATCH",
      updates
    );
  };

  const deleteMachine = async (machineId: string) => {
    if (isDemoMode) {
      updateDemoState((prev) => {
        const target = prev.machines.find((m) => m.id === machineId);
        return {
          ...prev,
          machines: prev.machines.filter((m) => m.id !== machineId),
          activities: target
            ? prependActivity(
                prev.activities,
                `Removed machine ${target.name} (${target.assetCode}).`,
                "maintenance"
              )
            : prev.activities,
        };
      });
      return;
    }
    await runMutation(
      `/api/machines/${encodeURIComponent(machineId)}`,
      "DELETE"
    );
  };

  // ---------------- BREAKDOWNS ----------------

  const addBreakdown: FactoryContextValue["addBreakdown"] = async (input) => {
    if (isDemoMode) {
      updateDemoState((prev) => {
        const stamp = nowStamp();
        const report: BreakdownReport = {
          id: `bd-demo-${Date.now()}`,
          machine: input.machine,
          issue: input.issue,
          category: input.category,
          priority: input.priority,
          status: "Open",
          reportedAt: stamp,
          downtimeHours: input.downtimeHours,
          notes: input.notes,
          history: [
            {
              status: "Open",
              timestamp: stamp,
              note: input.notes || input.issue,
            },
          ],
        };

        const shouldAutoWo =
          input.createWorkOrder ?? prev.settings.autoCreateWorkOrder;
        let nextWorkOrders = prev.workOrders;
        if (shouldAutoWo) {
          const maxNum = prev.workOrders.reduce((max, w) => {
            const m = w.orderNumber.match(/(\d+)$/);
            const n = m ? Number(m[1]) : 2400;
            return n > max ? n : max;
          }, 2400);
          const assigneeName =
            input.assignee ||
            prev.technicians.find((t) => t.availability === "Available")
              ?.name ||
            "Unassigned";
          const tech = prev.technicians.find((t) => t.name === assigneeName);
          nextWorkOrders = [
            {
              id: `wo-demo-${Date.now()}`,
              orderNumber: `WO-${maxNum + 1}`,
              machine: input.machine,
              title: `Triage: ${input.issue}`,
              description: input.notes,
              assignee: assigneeName,
              technicianId: tech?.id,
              priority: input.priority,
              status: "Pending",
              dueDate: new Date().toISOString().slice(0, 10),
              estimatedHours: Math.max(1, Math.round(input.downtimeHours)),
            },
            ...prev.workOrders,
          ];
        }

        return {
          ...prev,
          machines: prev.machines.map((m) =>
            m.name === input.machine
              ? { ...m, status: "Breakdown", utilizationPct: 0 }
              : m
          ),
          breakdowns: [report, ...prev.breakdowns],
          workOrders: nextWorkOrders,
          baseCategoryCounts: prev.baseCategoryCounts.map((c) =>
            c.category === input.category ? { ...c, count: c.count + 1 } : c
          ),
          activities: prependActivity(
            prev.activities,
            `${input.machine} breakdown reported: ${input.issue}.`,
            "breakdown"
          ),
        };
      });
      return;
    }
    await runMutation("/api/breakdowns", "POST", input);
  };

  const updateBreakdownStatus = async (
    breakdownId: string,
    status: BreakdownStatus,
    note?: string
  ) => {
    if (isDemoMode) {
      updateDemoState((prev) => {
        const stamp = nowStamp();
        const target = prev.breakdowns.find((b) => b.id === breakdownId);
        return {
          ...prev,
          breakdowns: prev.breakdowns.map((b) =>
            b.id === breakdownId
              ? {
                  ...b,
                  status,
                  resolvedAt: status === "Resolved" ? stamp : undefined,
                  history: [
                    ...(b.history ?? []),
                    {
                      status,
                      timestamp: stamp,
                      note: note || `Status updated to ${status}.`,
                    },
                  ],
                }
              : b
          ),
          machines: target
            ? prev.machines.map((m) =>
                m.name === target.machine
                  ? {
                      ...m,
                      status:
                        status === "Resolved"
                          ? "Running"
                          : status === "In Progress"
                            ? "Maintenance"
                            : "Breakdown",
                      utilizationPct: status === "Resolved" ? 86 : 0,
                    }
                  : m
              )
            : prev.machines,
          activities: target
            ? prependActivity(
                prev.activities,
                `${target.machine} breakdown marked ${status}.`,
                status === "Resolved" ? "resolved" : "maintenance"
              )
            : prev.activities,
        };
      });
      return;
    }
    await runMutation(
      `/api/breakdowns/${encodeURIComponent(breakdownId)}/status`,
      "PATCH",
      { status, note }
    );
  };

  const deleteBreakdown = async (breakdownId: string) => {
    if (isDemoMode) {
      updateDemoState((prev) => ({
        ...prev,
        breakdowns: prev.breakdowns.filter((b) => b.id !== breakdownId),
      }));
      return;
    }
    await runMutation(
      `/api/breakdowns/${encodeURIComponent(breakdownId)}`,
      "DELETE"
    );
  };

  // ---------------- WORK ORDERS ----------------

  const addWorkOrder = async (input: Omit<WorkOrder, "id" | "orderNumber">) => {
    if (isDemoMode) {
      updateDemoState((prev) => {
        const maxNum = prev.workOrders.reduce((max, w) => {
          const m = w.orderNumber.match(/(\d+)$/);
          const n = m ? Number(m[1]) : 2400;
          return n > max ? n : max;
        }, 2400);
        const created: WorkOrder = {
          ...input,
          id: `wo-demo-${Date.now()}`,
          orderNumber: `WO-${maxNum + 1}`,
        };
        return {
          ...prev,
          workOrders: [created, ...prev.workOrders],
          activities: prependActivity(
            prev.activities,
            `Created ${created.orderNumber} for ${created.machine}.`,
            "maintenance"
          ),
        };
      });
      return;
    }
    await runMutation("/api/work-orders", "POST", input);
  };

  const updateWorkOrder = async (
    workOrderId: string,
    updates: Partial<Omit<WorkOrder, "id" | "orderNumber">>
  ) => {
    if (isDemoMode) {
      updateDemoState((prev) => ({
        ...prev,
        workOrders: prev.workOrders.map((w) =>
          w.id === workOrderId ? { ...w, ...updates } : w
        ),
      }));
      return;
    }
    await runMutation(
      `/api/work-orders/${encodeURIComponent(workOrderId)}`,
      "PATCH",
      updates
    );
  };

  const updateWorkOrderStatus = async (
    workOrderId: string,
    status: WorkOrderStatus
  ) => {
    if (isDemoMode) {
      updateDemoState((prev) => {
        const target = prev.workOrders.find((w) => w.id === workOrderId);
        return {
          ...prev,
          workOrders: prev.workOrders.map((w) =>
            w.id === workOrderId
              ? {
                  ...w,
                  status,
                  completedAt:
                    status === "Completed"
                      ? new Date().toISOString().slice(0, 10)
                      : undefined,
                }
              : w
          ),
          activities: target
            ? prependActivity(
                prev.activities,
                `${target.orderNumber} moved to ${status}.`,
                status === "Completed" ? "resolved" : "maintenance"
              )
            : prev.activities,
        };
      });
      return;
    }
    await runMutation(
      `/api/work-orders/${encodeURIComponent(workOrderId)}/status`,
      "PATCH",
      { status }
    );
  };

  const deleteWorkOrder = async (workOrderId: string) => {
    if (isDemoMode) {
      updateDemoState((prev) => ({
        ...prev,
        workOrders: prev.workOrders.filter((w) => w.id !== workOrderId),
      }));
      return;
    }
    await runMutation(
      `/api/work-orders/${encodeURIComponent(workOrderId)}`,
      "DELETE"
    );
  };

  // ---------------- EMPLOYEES / TECHNICIANS ----------------

  const addTechnician: FactoryContextValue["addTechnician"] = async (input) => {
    if (isDemoMode) {
      updateDemoState((prev) => {
        const techCode =
          input.techCode?.trim().toUpperCase() ||
          `TECH-${String(prev.technicians.length + 1).padStart(2, "0")}`;
        const created: Technician = {
          ...input,
          id: `tech-demo-${Date.now()}`,
          techCode,
        };
        return {
          ...prev,
          technicians: [...prev.technicians, created],
          activities: prependActivity(
            prev.activities,
            `Added employee ${created.name} (${created.techCode}).`,
            "running"
          ),
        };
      });
      return;
    }
    await runMutation("/api/technicians", "POST", input);
  };

  const updateTechnician: FactoryContextValue["updateTechnician"] = async (
    techId,
    updates
  ) => {
    if (isDemoMode) {
      updateDemoState((prev) => ({
        ...prev,
        technicians: prev.technicians.map((t) =>
          t.id === techId ? { ...t, ...updates } : t
        ),
      }));
      return;
    }
    await runMutation(
      `/api/technicians/${encodeURIComponent(techId)}`,
      "PATCH",
      updates
    );
  };

  const updateTechnicianAvailability = async (
    techId: string,
    availability: TechnicianAvailability
  ) => {
    if (isDemoMode) {
      updateDemoState((prev) => ({
        ...prev,
        technicians: prev.technicians.map((t) =>
          t.id === techId ? { ...t, availability } : t
        ),
      }));
      return;
    }
    await runMutation(
      `/api/technicians/${encodeURIComponent(techId)}/availability`,
      "PATCH",
      { availability }
    );
  };

  const deleteTechnician = async (techId: string) => {
    if (isDemoMode) {
      updateDemoState((prev) => ({
        ...prev,
        technicians: prev.technicians.filter((t) => t.id !== techId),
      }));
      return;
    }
    await runMutation(
      `/api/technicians/${encodeURIComponent(techId)}`,
      "DELETE"
    );
  };

  // ---------------- INVENTORY & STOCK ----------------

  const receiveStock: FactoryContextValue["receiveStock"] = async (input) => {
    const qty = Math.floor(input.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      return { ok: false, error: "Incoming quantity must be at least 1." };
    }
    if (isDemoMode) {
      let errMsg: string | undefined;
      updateDemoState((prev) => {
        const part = prev.inventory.find((i) => i.id === input.partId);
        if (!part) {
          errMsg = "Spare part not found.";
          return prev;
        }
        const nextBalance = part.quantity + qty;
        const tx: StockTransaction = {
          id: `tx-demo-${Date.now()}`,
          partId: part.id,
          partSku: part.sku,
          partName: part.name,
          type: "Incoming",
          quantity: qty,
          balanceAfter: nextBalance,
          performedBy: input.performedBy || prev.settings.plantManager,
          timestamp: nowStamp(),
          note: input.note,
        };
        return {
          ...prev,
          inventory: prev.inventory.map((i) =>
            i.id === part.id ? { ...i, quantity: nextBalance } : i
          ),
          stockTransactions: [tx, ...prev.stockTransactions],
          activities: prependActivity(
            prev.activities,
            `Received +${qty} ${part.sku} (${part.name}).`,
            "resolved"
          ),
        };
      });
      return errMsg ? { ok: false, error: errMsg } : { ok: true };
    }
    try {
      const res = await apiFetch<{ state: FactoryState }>(
        "/api/inventory/receive",
        {
          method: "POST",
          body: JSON.stringify({ ...input, quantity: qty }),
        }
      );
      if (res?.state) {
        setState(res.state);
      }
      setApiError(null);
      return { ok: true };
    } catch (err) {
      const message = toErrorMessage(err, "Unable to receive stock.");
      setApiError(message);
      return { ok: false, error: message };
    }
  };

  const issueStock: FactoryContextValue["issueStock"] = async (input) => {
    const qty = Math.floor(input.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      return { ok: false, error: "Issued quantity must be at least 1." };
    }
    if (isDemoMode) {
      const currentPart = state.inventory.find((i) => i.id === input.partId);
      if (!currentPart) {
        return { ok: false, error: "Spare part not found." };
      }
      if (qty > currentPart.quantity) {
        return {
          ok: false,
          error: `Insufficient stock: only ${currentPart.quantity} unit(s) of ${currentPart.sku} available.`,
        };
      }
      updateDemoState((prev) => {
        const part = prev.inventory.find((i) => i.id === input.partId);
        if (!part || qty > part.quantity) return prev;
        const nextBalance = part.quantity - qty;
        const wo = input.workOrderId
          ? prev.workOrders.find((w) => w.id === input.workOrderId)
          : undefined;
        const tx: StockTransaction = {
          id: `tx-demo-${Date.now()}`,
          partId: part.id,
          partSku: part.sku,
          partName: part.name,
          type: "Issued",
          quantity: qty,
          balanceAfter: nextBalance,
          workOrderId: wo?.id,
          workOrderNumber: wo?.orderNumber,
          machine: wo?.machine,
          performedBy: input.performedBy || prev.settings.plantManager,
          timestamp: nowStamp(),
          note: input.note,
        };
        return {
          ...prev,
          inventory: prev.inventory.map((i) =>
            i.id === part.id ? { ...i, quantity: nextBalance } : i
          ),
          workOrders: wo
            ? prev.workOrders.map((w) =>
                w.id === wo.id
                  ? {
                      ...w,
                      partsUsed: [
                        ...(w.partsUsed ?? []),
                        {
                          partId: part.id,
                          partSku: part.sku,
                          partName: part.name,
                          quantity: qty,
                          unitCostUsd: part.unitCostUsd,
                        },
                      ],
                    }
                  : w
              )
            : prev.workOrders,
          stockTransactions: [tx, ...prev.stockTransactions],
          activities: prependActivity(
            prev.activities,
            `Issued ${qty}x ${part.sku}${wo ? ` to ${wo.orderNumber}` : ""}.`,
            "maintenance"
          ),
        };
      });
      return { ok: true };
    }
    try {
      const res = await apiFetch<{ state: FactoryState }>(
        "/api/inventory/issue",
        {
          method: "POST",
          body: JSON.stringify({ ...input, quantity: qty }),
        }
      );
      if (res?.state) {
        setState(res.state);
      }
      setApiError(null);
      return { ok: true };
    } catch (err) {
      const message = toErrorMessage(err, "Unable to issue parts.");
      setApiError(message);
      return { ok: false, error: message };
    }
  };

  const adjustInventoryQty = async (
    itemId: string,
    delta: number
  ): Promise<StockActionResult> => {
    if (delta === 0) return { ok: true };
    if (delta > 0) {
      return receiveStock({
        partId: itemId,
        quantity: delta,
        note: "Quick stock adjustment (+)",
      });
    }
    return issueStock({
      partId: itemId,
      quantity: Math.abs(delta),
      note: "Quick maintenance issue (-)",
    });
  };

  const addInventoryItem: FactoryContextValue["addInventoryItem"] = async (
    item
  ) => {
    if (isDemoMode) {
      const created: InventoryItem = {
        ...item,
        id: `inv-demo-${Date.now()}`,
        sku: item.sku?.trim().toUpperCase() || generateNextPartSku(state.inventory),
      };
      updateDemoState((prev) => ({
        ...prev,
        inventory: [...prev.inventory, created],
        activities: prependActivity(
          prev.activities,
          `Added spare part ${created.sku} · ${created.name}.`,
          "running"
        ),
      }));
      return created;
    }
    try {
      const res = await apiFetch<{ item: InventoryItem; state: FactoryState }>(
        "/api/inventory",
        {
          method: "POST",
          body: JSON.stringify(item),
        }
      );
      if (res?.state) {
        setState(res.state);
      }
      setApiError(null);
      return res.item;
    } catch (err) {
      setApiError(toErrorMessage(err, "Unable to add spare part."));
      return null;
    }
  };

  const updateInventoryItem: FactoryContextValue["updateInventoryItem"] = async (
    itemId,
    updates
  ) => {
    if (isDemoMode) {
      updateDemoState((prev) => ({
        ...prev,
        inventory: prev.inventory.map((i) =>
          i.id === itemId ? { ...i, ...updates } : i
        ),
      }));
      return;
    }
    await runMutation(
      `/api/inventory/${encodeURIComponent(itemId)}`,
      "PATCH",
      updates
    );
  };

  const deleteInventoryItem = async (itemId: string) => {
    if (isDemoMode) {
      updateDemoState((prev) => ({
        ...prev,
        inventory: prev.inventory.filter((i) => i.id !== itemId),
      }));
      return;
    }
    await runMutation(
      `/api/inventory/${encodeURIComponent(itemId)}`,
      "DELETE"
    );
  };

  // ---------------- PRODUCTION RUNS ----------------

  const addProductionRun: FactoryContextValue["addProductionRun"] = async (
    input
  ) => {
    if (isDemoMode) {
      updateDemoState((prev) => {
        const maxNum = prev.productionRuns.reduce((max, r) => {
          const m = r.batchCode.match(/(\d+)$/);
          const n = m ? Number(m[1]) : 4100;
          return n > max ? n : max;
        }, 4100);
        const batchCode =
          input.batchCode?.trim().toUpperCase() || `BATCH-${maxNum + 1}`;
        const created: ProductionRun = {
          ...input,
          id: `prod-demo-${Date.now()}`,
          batchCode,
        };
        return {
          ...prev,
          productionRuns: [created, ...prev.productionRuns],
          activities: prependActivity(
            prev.activities,
            `Production batch ${batchCode} (${created.productName}) added.`,
            created.status === "Halted" ? "breakdown" : "running"
          ),
        };
      });
      return;
    }
    await runMutation("/api/production", "POST", input);
  };

  const updateProductionRun: FactoryContextValue["updateProductionRun"] = async (
    runId,
    updates
  ) => {
    if (isDemoMode) {
      updateDemoState((prev) => ({
        ...prev,
        productionRuns: prev.productionRuns.map((r) =>
          r.id === runId ? { ...r, ...updates } : r
        ),
      }));
      return;
    }
    await runMutation(
      `/api/production/${encodeURIComponent(runId)}`,
      "PATCH",
      updates
    );
  };

  const deleteProductionRun = async (runId: string) => {
    if (isDemoMode) {
      updateDemoState((prev) => ({
        ...prev,
        productionRuns: prev.productionRuns.filter((r) => r.id !== runId),
      }));
      return;
    }
    await runMutation(
      `/api/production/${encodeURIComponent(runId)}`,
      "DELETE"
    );
  };

  // ---------------- MAINTENANCE SCHEDULES ----------------

  const addMaintenanceSchedule: FactoryContextValue["addMaintenanceSchedule"] =
    async (input) => {
      if (isDemoMode) {
        updateDemoState((prev) => {
          const maxNum = prev.maintenanceSchedules.reduce((max, pm) => {
            const m = pm.scheduleCode.match(/(\d+)$/);
            const n = m ? Number(m[1]) : 100;
            return n > max ? n : max;
          }, 100);
          const scheduleCode =
            input.scheduleCode?.trim().toUpperCase() || `PM-${maxNum + 1}`;
          const created: MaintenanceSchedule = {
            ...input,
            id: `pm-demo-${Date.now()}`,
            scheduleCode,
          };
          return {
            ...prev,
            maintenanceSchedules: [created, ...prev.maintenanceSchedules],
            activities: prependActivity(
              prev.activities,
              `PM schedule ${scheduleCode} added for ${created.machine}.`,
              "maintenance"
            ),
          };
        });
        return;
      }
      await runMutation("/api/maintenance", "POST", input);
    };

  const updateMaintenanceSchedule: FactoryContextValue["updateMaintenanceSchedule"] =
    async (scheduleId, updates) => {
      if (isDemoMode) {
        updateDemoState((prev) => ({
          ...prev,
          maintenanceSchedules: prev.maintenanceSchedules.map((pm) =>
            pm.id === scheduleId
              ? {
                  ...pm,
                  ...updates,
                  lastCompletedDate:
                    updates.status === "Completed"
                      ? new Date().toISOString().slice(0, 10)
                      : updates.lastCompletedDate ?? pm.lastCompletedDate,
                }
              : pm
          ),
        }));
        return;
      }
      await runMutation(
        `/api/maintenance/${encodeURIComponent(scheduleId)}`,
        "PATCH",
        updates
      );
    };

  const deleteMaintenanceSchedule = async (scheduleId: string) => {
    if (isDemoMode) {
      updateDemoState((prev) => ({
        ...prev,
        maintenanceSchedules: prev.maintenanceSchedules.filter(
          (pm) => pm.id !== scheduleId
        ),
      }));
      return;
    }
    await runMutation(
      `/api/maintenance/${encodeURIComponent(scheduleId)}`,
      "DELETE"
    );
  };

  // ---------------- SETTINGS & RESET ----------------

  const updateSettings = async (partial: Partial<PlantSettings>) => {
    if (isDemoMode) {
      updateDemoState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...partial },
      }));
      return;
    }
    await runMutation("/api/settings", "PATCH", partial);
  };

  const resetDemoData = async () => {
    if (isDemoMode) {
      updateDemoState(() => INITIAL_FACTORY_STATE);
      return;
    }
    await runMutation("/api/settings/reset-demo", "POST");
  };

  return (
    <FactoryContext.Provider
      value={{
        state,
        loadingState,
        apiError,
        clearApiError,
        refreshState,
        replaceStateFromServer,
        kpis,
        categoryTotals,
        updateMachineStatus,
        addMachine,
        updateMachine,
        deleteMachine,
        addBreakdown,
        updateBreakdownStatus,
        deleteBreakdown,
        addWorkOrder,
        updateWorkOrder,
        updateWorkOrderStatus,
        deleteWorkOrder,
        addTechnician,
        updateTechnician,
        updateTechnicianAvailability,
        deleteTechnician,
        adjustInventoryQty,
        addInventoryItem,
        updateInventoryItem,
        deleteInventoryItem,
        receiveStock,
        issueStock,
        addProductionRun,
        updateProductionRun,
        deleteProductionRun,
        addMaintenanceSchedule,
        updateMaintenanceSchedule,
        deleteMaintenanceSchedule,
        updateSettings,
        resetDemoData,
      }}
    >
      {children}
    </FactoryContext.Provider>
  );
}

export function useFactory() {
  const ctx = useContext(FactoryContext);
  if (!ctx) {
    throw new Error("useFactory must be used inside FactoryProvider");
  }
  return ctx;
}
