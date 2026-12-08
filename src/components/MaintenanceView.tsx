import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useFactory } from "../context/FactoryContext";
import {
  MaintenanceFrequency,
  MaintenanceSchedule,
  MaintenanceScheduleStatus,
  NavPage,
} from "../types/factory";
import { StatusText } from "./StatusText";

const FREQUENCIES: MaintenanceFrequency[] = [
  "Daily",
  "Weekly",
  "Monthly",
  "Quarterly",
];

const STATUSES: MaintenanceScheduleStatus[] = [
  "Scheduled",
  "Due Soon",
  "Overdue",
  "Completed",
];

export function MaintenanceView({
  onNavigate,
}: {
  onNavigate: (page: NavPage) => void;
}) {
  const { permissions } = useAuth();
  const {
    state,
    addMaintenanceSchedule,
    updateMaintenanceSchedule,
    deleteMaintenanceSchedule,
  } = useFactory();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "All" | MaintenanceScheduleStatus
  >("All");
  const [freqFilter, setFreqFilter] = useState<"All" | MaintenanceFrequency>(
    "All"
  );

  const [modalMode, setModalMode] = useState<"add" | "edit" | null>(null);
  const [editingItem, setEditingItem] = useState<MaintenanceSchedule | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<MaintenanceSchedule | null>(
    null
  );

  const [scheduleCode, setScheduleCode] = useState("");
  const [machine, setMachine] = useState(
    state.machines[0]?.name || "CNC Machine"
  );
  const [taskTitle, setTaskTitle] = useState("");
  const [frequency, setFrequency] = useState<MaintenanceFrequency>("Monthly");
  const [assignee, setAssignee] = useState(
    state.technicians[0]?.name || "R. Chen"
  );
  const [nextDueDate, setNextDueDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [estimatedHours, setEstimatedHours] = useState("2");
  const [status, setStatus] = useState<MaintenanceScheduleStatus>("Scheduled");
  const [checklist, setChecklist] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.maintenanceSchedules.filter((pm) => {
      const matchStatus = statusFilter === "All" || pm.status === statusFilter;
      const matchFreq = freqFilter === "All" || pm.frequency === freqFilter;
      const matchQuery =
        !q ||
        pm.scheduleCode.toLowerCase().includes(q) ||
        pm.machine.toLowerCase().includes(q) ||
        pm.taskTitle.toLowerCase().includes(q) ||
        pm.assignee.toLowerCase().includes(q) ||
        (pm.checklist ?? "").toLowerCase().includes(q);
      return matchStatus && matchFreq && matchQuery;
    });
  }, [state.maintenanceSchedules, search, statusFilter, freqFilter]);

  const summary = useMemo(() => {
    return {
      total: state.maintenanceSchedules.length,
      overdue: state.maintenanceSchedules.filter((p) => p.status === "Overdue")
        .length,
      dueSoon: state.maintenanceSchedules.filter((p) => p.status === "Due Soon")
        .length,
      completed: state.maintenanceSchedules.filter(
        (p) => p.status === "Completed"
      ).length,
    };
  }, [state.maintenanceSchedules]);

  const openAddModal = () => {
    setModalMode("add");
    setEditingItem(null);
    setScheduleCode("");
    setMachine(state.machines[0]?.name || "CNC Machine");
    setTaskTitle("");
    setFrequency("Monthly");
    setAssignee(state.technicians[0]?.name || "R. Chen");
    setNextDueDate(new Date().toISOString().slice(0, 10));
    setEstimatedHours("2");
    setStatus("Scheduled");
    setChecklist("");
  };

  const openEditModal = (pm: MaintenanceSchedule) => {
    setModalMode("edit");
    setEditingItem(pm);
    setScheduleCode(pm.scheduleCode);
    setMachine(pm.machine);
    setTaskTitle(pm.taskTitle);
    setFrequency(pm.frequency);
    setAssignee(pm.assignee);
    setNextDueDate(pm.nextDueDate);
    setEstimatedHours(String(pm.estimatedHours));
    setStatus(pm.status);
    setChecklist(pm.checklist ?? "");
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!machine.trim() || !taskTitle.trim()) return;
    const payload = {
      scheduleCode: scheduleCode.trim().toUpperCase() || undefined,
      machine: machine.trim(),
      taskTitle: taskTitle.trim(),
      frequency,
      assignee: assignee.trim() || "Unassigned",
      nextDueDate: nextDueDate || new Date().toISOString().slice(0, 10),
      estimatedHours: Math.max(0.5, Number(estimatedHours) || 1),
      status,
      checklist: checklist.trim() || undefined,
    };
    if (modalMode === "edit" && editingItem) {
      void updateMaintenanceSchedule(editingItem.id, payload);
    } else {
      void addMaintenanceSchedule(payload);
    }
    setModalMode(null);
  };

  const tabs: Array<"All" | MaintenanceScheduleStatus> = [
    "All",
    "Scheduled",
    "Due Soon",
    "Overdue",
    "Completed",
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-display font-bold tracking-tight text-[#142B3B]">
            Preventive Maintenance
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Plan recurring inspection checklists, track overdue service windows,
            and coordinate reactive breakdown repairs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate("Breakdown Reports")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#142B3B] bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <AlertTriangle className="w-4 h-4 text-[#D97706]" />
            <span>Breakdown Log ({state.breakdowns.length})</span>
          </button>

          {permissions.canManageMachines && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add PM Schedule</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-lg border border-[#E5E9EF]">
          <div className="text-xs font-medium text-[#64748B]">PM Schedules</div>
          <div className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-[#142B3B]">
            {summary.total}
          </div>
          <div className="text-xs text-[#64748B] mt-1">
            Active recurring plans
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg border border-[#E5E9EF]">
          <div className="text-xs font-medium text-[#64748B]">Overdue Tasks</div>
          <div
            className={`mt-1.5 text-2xl font-display font-bold font-mono tabular-nums ${
              summary.overdue > 0 ? "text-[#B91C1C]" : "text-[#15803D]"
            }`}
          >
            {summary.overdue}
          </div>
          <div className="text-xs text-[#64748B] mt-1">
            Past target inspection date
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg border border-[#E5E9EF]">
          <div className="text-xs font-medium text-[#64748B]">Due Soon</div>
          <div className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-[#B45309]">
            {summary.dueSoon}
          </div>
          <div className="text-xs text-[#64748B] mt-1">
            Upcoming service window
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg border border-[#E5E9EF]">
          <div className="text-xs font-medium text-[#64748B]">Completed</div>
          <div className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-[#15803D]">
            {summary.completed}
          </div>
          <div className="text-xs text-[#64748B] mt-1">
            Verified inspections
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 rounded-lg border border-[#E5E9EF]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F4F6F9] rounded-md overflow-x-auto">
            {tabs.map((tab) => {
              const count =
                tab === "All"
                  ? state.maintenanceSchedules.length
                  : state.maintenanceSchedules.filter((p) => p.status === tab)
                      .length;
              const active = statusFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-white text-[#142B3B] shadow-xs"
                      : "text-[#64748B] hover:text-[#142B3B]"
                  }`}
                >
                  {tab} ({count})
                </button>
              );
            })}
          </div>

          <select
            value={freqFilter}
            onChange={(e) =>
              setFreqFilter(e.target.value as "All" | MaintenanceFrequency)
            }
            aria-label="Filter by frequency"
            className="px-3 py-1.5 text-xs font-medium bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#142B3B]"
          >
            <option value="All">All Frequencies</option>
            {FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PM ID, machine, task..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#142B3B] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#142B3B]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-[#E5E9EF] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5E9EF] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                <th className="py-3 px-5">PM ID</th>
                <th className="py-3 px-4">Machine &amp; Task</th>
                <th className="py-3 px-4">Frequency</th>
                <th className="py-3 px-4">Assignee</th>
                <th className="py-3 px-4">Due Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9EF] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 px-5 text-center text-sm text-[#64748B]"
                  >
                    No preventive maintenance schedules match your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((pm) => (
                  <tr
                    key={pm.id}
                    className="hover:bg-[#F8FAFC] transition-colors"
                  >
                    <td className="py-3.5 px-5 font-mono text-xs font-semibold text-[#142B3B] whitespace-nowrap">
                      {pm.scheduleCode}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#142B3B]">
                        {pm.machine} — {pm.taskTitle}
                      </div>
                      {pm.checklist && (
                        <div className="text-xs text-[#64748B] mt-0.5 line-clamp-1">
                          {pm.checklist}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#475569] whitespace-nowrap">
                      {pm.frequency} · {pm.estimatedHours}h
                    </td>
                    <td className="py-3.5 px-4 text-[#334155] whitespace-nowrap">
                      {pm.assignee}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#334155] whitespace-nowrap">
                      <div>{pm.nextDueDate}</div>
                      {pm.lastCompletedDate && (
                        <div className="text-[#64748B]">
                          Last: {pm.lastCompletedDate}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      {permissions.canUpdateWorkOrderProgress ? (
                        <select
                          aria-label={`Change status for ${pm.scheduleCode}`}
                          value={pm.status}
                          onChange={(e) =>
                            void updateMaintenanceSchedule(pm.id, {
                              status: e.target.value as MaintenanceScheduleStatus,
                            })
                          }
                          className="px-2 py-1 text-xs font-medium bg-[#F8FAFC] border border-[#CBD5E1] rounded text-[#142B3B]"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <StatusText value={pm.status} />
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {permissions.canUpdateWorkOrderProgress &&
                          pm.status !== "Completed" && (
                            <button
                              type="button"
                              onClick={() =>
                                void updateMaintenanceSchedule(pm.id, {
                                  status: "Completed",
                                })
                              }
                              title="Mark completed"
                              className="p-1.5 text-[#15803D] hover:bg-[#F0FDF4] rounded transition-colors"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        {permissions.canManageMachines && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(pm)}
                              title="Edit schedule"
                              className="p-1.5 text-[#475569] hover:text-[#142B3B] hover:bg-[#EEF2F6] rounded transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(pm)}
                              title="Delete schedule"
                              className="p-1.5 text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4">
          <div className="bg-white w-full max-w-lg rounded-lg border border-[#E5E9EF] shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E9EF]">
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                {modalMode === "edit"
                  ? "Edit PM Schedule"
                  : "Create PM Schedule"}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 text-[#64748B] hover:text-[#142B3B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Schedule ID
                  </label>
                  <input
                    type="text"
                    value={scheduleCode}
                    onChange={(e) => setScheduleCode(e.target.value)}
                    placeholder="Auto-generated if blank"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Machine
                  </label>
                  <select
                    value={machine}
                    onChange={(e) => setMachine(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  >
                    {state.machines.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name} ({m.assetCode})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Maintenance Task Title
                </label>
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g., Spindle coolant flush & calibration"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Frequency
                  </label>
                  <select
                    value={frequency}
                    onChange={(e) =>
                      setFrequency(e.target.value as MaintenanceFrequency)
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  >
                    {FREQUENCIES.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Next Due Date
                  </label>
                  <input
                    type="date"
                    required
                    value={nextDueDate}
                    onChange={(e) => setNextDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Est. Hours
                  </label>
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    required
                    value={estimatedHours}
                    onChange={(e) => setEstimatedHours(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Assigned Technician
                  </label>
                  <select
                    value={assignee}
                    onChange={(e) => setAssignee(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  >
                    {state.technicians.map((t) => (
                      <option key={t.id} value={t.name}>
                        {t.name} ({t.techCode})
                      </option>
                    ))}
                    <option value="Unassigned">Unassigned</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as MaintenanceScheduleStatus)
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Inspection Checklist
                </label>
                <textarea
                  rows={2}
                  value={checklist}
                  onChange={(e) => setChecklist(e.target.value)}
                  placeholder="Steps, torque specs, or part checks..."
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F4F6F9] rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md"
                >
                  {modalMode === "edit" ? "Save Schedule" : "Create Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4">
          <div className="bg-white w-full max-w-sm rounded-lg border border-[#E5E9EF] p-6 space-y-4">
            <h2 className="text-base font-display font-semibold text-[#142B3B]">
              Delete Maintenance Schedule?
            </h2>
            <p className="text-sm text-[#475569]">
              Remove{" "}
              <strong className="text-[#142B3B]">
                {deleteTarget.scheduleCode} ({deleteTarget.machine})
              </strong>{" "}
              from preventive maintenance?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F4F6F9] rounded-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  void deleteMaintenanceSchedule(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-md"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
