import React, { useMemo, useState } from "react";
import { PackagePlus, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useFactory } from "../context/FactoryContext";
import {
  BreakdownPriority,
  WorkOrder,
  WorkOrderStatus,
} from "../types/factory";
import { StatusText } from "./StatusText";

export function WorkOrdersView() {
  const { user, permissions } = useAuth();
  const isTechnician = user?.role === "TECHNICIAN";
  const {
    state,
    addWorkOrder,
    updateWorkOrder,
    updateWorkOrderStatus,
    deleteWorkOrder,
    issueStock,
  } = useFactory();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | WorkOrderStatus>(
    "All"
  );
  const [onlyMine, setOnlyMine] = useState(isTechnician);

  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingOrder, setEditingOrder] = useState<WorkOrder | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkOrder | null>(null);
  const [issueTarget, setIssueTarget] = useState<WorkOrder | null>(null);
  const [issuePartId, setIssuePartId] = useState("");
  const [issueQty, setIssueQty] = useState("1");
  const [issueNote, setIssueNote] = useState("");
  const [issueError, setIssueError] = useState<string | null>(null);

  const [machine, setMachine] = useState(
    state.machines[0]?.name || "CNC Machine"
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignee, setAssignee] = useState(
    state.technicians[0]?.name || "Unassigned"
  );
  const [priority, setPriority] = useState<BreakdownPriority>("Medium");
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [estimatedHours, setEstimatedHours] = useState("2");

  const isAssignedToCurrentUser = (wo: WorkOrder) => {
    if (!user) return false;
    if (user.technicianId && wo.technicianId === user.technicianId) return true;
    return (
      wo.assignee.trim().toLowerCase() === user.name.trim().toLowerCase()
    );
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.workOrders.filter((wo) => {
      if (isTechnician && onlyMine) {
        const matchesUser =
          (user?.technicianId && wo.technicianId === user.technicianId) ||
          wo.assignee.trim().toLowerCase() ===
            (user?.name ?? "").trim().toLowerCase();
        if (!matchesUser) return false;
      }
      const matchStatus = statusFilter === "All" || wo.status === statusFilter;
      const matchQuery =
        !q ||
        wo.orderNumber.toLowerCase().includes(q) ||
        wo.machine.toLowerCase().includes(q) ||
        wo.title.toLowerCase().includes(q) ||
        (wo.description ?? "").toLowerCase().includes(q) ||
        wo.assignee.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [state.workOrders, search, statusFilter, isTechnician, onlyMine, user]);

  const tabs: Array<"All" | WorkOrderStatus> = [
    "All",
    "Pending",
    "In Progress",
    "Completed",
  ];

  const openCreateModal = () => {
    setModalMode("create");
    setEditingOrder(null);
    setMachine(state.machines[0]?.name || "CNC Machine");
    setTitle("");
    setDescription("");
    setAssignee(
      state.technicians.find((t) => t.availability === "Available")?.name ||
        state.technicians[0]?.name ||
        "Unassigned"
    );
    setPriority("Medium");
    setDueDate(new Date().toISOString().slice(0, 10));
    setEstimatedHours("2");
  };

  const openEditModal = (wo: WorkOrder) => {
    setModalMode("edit");
    setEditingOrder(wo);
    setMachine(wo.machine);
    setTitle(wo.title);
    setDescription(wo.description ?? "");
    setAssignee(wo.assignee);
    setPriority(wo.priority);
    setDueDate(wo.dueDate);
    setEstimatedHours(String(wo.estimatedHours));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const selectedTech = state.technicians.find((t) => t.name === assignee);

    if (modalMode === "edit" && editingOrder) {
      updateWorkOrder(editingOrder.id, {
        machine,
        title: title.trim(),
        description: description.trim() || undefined,
        assignee: selectedTech?.name || assignee || "Unassigned",
        technicianId: selectedTech?.id,
        priority,
        dueDate: dueDate || editingOrder.dueDate,
        estimatedHours: Math.max(0.5, Number(estimatedHours) || 1),
      });
    } else {
      addWorkOrder({
        machine,
        title: title.trim(),
        description: description.trim() || undefined,
        assignee: selectedTech?.name || assignee || "Unassigned",
        technicianId: selectedTech?.id,
        priority,
        status: "Pending",
        dueDate: dueDate || new Date().toISOString().slice(0, 10),
        estimatedHours: Math.max(0.5, Number(estimatedHours) || 1),
      });
    }
    setModalMode(null);
    setEditingOrder(null);
  };

  const openIssuePartModal = (wo: WorkOrder) => {
    const preferred =
      state.inventory.find(
        (i) => i.compatibleMachine === wo.machine && i.quantity > 0
      ) ||
      state.inventory.find((i) => i.quantity > 0) ||
      state.inventory[0];
    setIssueTarget(wo);
    setIssuePartId(preferred?.id || "");
    setIssueQty("1");
    setIssueNote("");
    setIssueError(null);
  };

  const handleIssuePartSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueTarget) return;
    const res = await issueStock({
      partId: issuePartId,
      quantity: Number(issueQty),
      workOrderId: issueTarget.id,
      performedBy:
        issueTarget.assignee !== "Unassigned"
          ? issueTarget.assignee
          : user?.name || state.settings.plantManager,
      note: issueNote,
    });
    if (!res.ok) {
      setIssueError(res.error || "Unable to issue part.");
      return;
    }
    setIssueTarget(null);
  };

  const selectedIssuePart = state.inventory.find((i) => i.id === issuePartId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-display font-bold tracking-tight text-[#142B3B]">
            Work Orders
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Generate tracked work orders, assign technicians, schedule dates,
            and manage execution.
          </p>
        </div>

        {permissions.canManageWorkOrders && (
          <button
            type="button"
            onClick={openCreateModal}
            className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New Work Order</span>
          </button>
        )}
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-4 rounded-lg border border-[#E5E9EF]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F4F6F9] rounded-md overflow-x-auto">
            {tabs.map((tab) => {
              const count =
                tab === "All"
                  ? state.workOrders.length
                  : state.workOrders.filter((w) => w.status === tab).length;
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

          {isTechnician && (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#334155] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyMine}
                onChange={(e) => setOnlyMine(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#142B3B]"
              />
              <span>My Assigned Orders Only</span>
            </label>
          )}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search WO #, machine, technician..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#142B3B] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#142B3B]"
          />
        </div>
      </div>

      <div className="bg-white rounded-lg border border-[#E5E9EF] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-[#142B3B]">
              No work orders match your filter
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Clear the search query or create a new maintenance work order.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E9EF] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                  <th className="py-3 px-5">Order #</th>
                  <th className="py-3 px-4">Machine &amp; Task</th>
                  <th className="py-3 px-4">Technician</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Scheduled</th>
                  <th className="py-3 px-4 text-right">Est.</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E9EF] text-sm">
                {filtered.map((wo) => (
                  <tr
                    key={wo.id}
                    className="hover:bg-[#F8FAFC] transition-colors align-top"
                  >
                    <td className="py-3.5 px-5 font-mono font-medium text-[#142B3B] whitespace-nowrap">
                      {wo.orderNumber}
                    </td>
                    <td className="py-3.5 px-4 max-w-md">
                      <div className="font-medium text-[#142B3B]">
                        {wo.title}
                      </div>
                      <div className="text-xs text-[#64748B] mt-0.5">
                        {wo.machine}
                      </div>
                      {wo.description && (
                        <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                          {wo.description}
                        </p>
                      )}
                      {wo.partsUsed && wo.partsUsed.length > 0 && (
                        <div className="mt-1.5 text-xs text-[#334155] font-mono tabular-nums">
                          Parts:{" "}
                          {wo.partsUsed
                            .map((p) => `${p.quantity}× ${p.partSku}`)
                            .join(", ")}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {permissions.canManageWorkOrders ? (
                        <select
                          aria-label={`Assign technician for ${wo.orderNumber}`}
                          value={wo.assignee}
                          onChange={(e) => {
                            const name = e.target.value;
                            const tech = state.technicians.find(
                              (t) => t.name === name
                            );
                            void updateWorkOrder(wo.id, {
                              assignee: name,
                              technicianId: tech?.id,
                            });
                          }}
                          className="px-2 py-1 text-xs font-medium bg-white border border-[#CBD5E1] rounded text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                        >
                          <option value="Unassigned">Unassigned</option>
                          {state.technicians.map((t) => (
                            <option key={t.id} value={t.name}>
                              {t.name}
                            </option>
                          ))}
                          {!state.technicians.some(
                            (t) => t.name === wo.assignee
                          ) &&
                            wo.assignee !== "Unassigned" && (
                              <option value={wo.assignee}>{wo.assignee}</option>
                            )}
                        </select>
                      ) : (
                        <span className="text-xs font-medium text-[#334155]">
                          {wo.assignee}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusText value={wo.priority} />
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#64748B] whitespace-nowrap">
                      {wo.dueDate}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#334155] whitespace-nowrap">
                      {wo.estimatedHours}h
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusText value={wo.status} />
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      {(() => {
                        const canProgress =
                          permissions.canManageWorkOrders ||
                          (permissions.canUpdateWorkOrderProgress &&
                            isAssignedToCurrentUser(wo));
                        const canUseParts =
                          permissions.canIssueParts &&
                          (permissions.canManageWorkOrders ||
                            isAssignedToCurrentUser(wo));

                        return (
                          <div className="inline-flex items-center gap-1.5">
                            {canProgress && wo.status === "Pending" && (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateWorkOrderStatus(
                                    wo.id,
                                    "In Progress"
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs font-medium text-[#142B3B] bg-[#F4F6F9] hover:bg-[#E5E9EF] rounded transition-colors"
                              >
                                Start Work
                              </button>
                            )}
                            {canProgress && wo.status === "In Progress" && (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateWorkOrderStatus(wo.id, "Completed")
                                }
                                className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#16A34A] hover:bg-[#15803D] rounded transition-colors"
                              >
                                Complete
                              </button>
                            )}
                            {canProgress && wo.status === "Completed" && (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateWorkOrderStatus(wo.id, "Pending")
                                }
                                className="px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:text-[#142B3B] rounded transition-colors"
                              >
                                Reopen
                              </button>
                            )}
                            {canUseParts && wo.status !== "Completed" && (
                              <button
                                type="button"
                                onClick={() => openIssuePartModal(wo)}
                                title="Issue spare part to work order"
                                aria-label={`Issue spare part to ${wo.orderNumber}`}
                                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-[#142B3B] bg-white hover:bg-[#F4F6F9] border border-[#CBD5E1] rounded transition-colors"
                              >
                                <PackagePlus className="w-3.5 h-3.5" />
                                <span>Parts</span>
                              </button>
                            )}
                            {permissions.canManageWorkOrders && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(wo)}
                                  aria-label={`Edit ${wo.orderNumber}`}
                                  className="p-1.5 text-[#475569] hover:text-[#142B3B] hover:bg-[#F4F6F9] border border-[#CBD5E1] rounded transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(wo)}
                                  aria-label={`Delete ${wo.orderNumber}`}
                                  className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] border border-[#FECACA] rounded transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {!canProgress &&
                              !canUseParts &&
                              !permissions.canManageWorkOrders && (
                                <span className="text-xs text-[#94A3B8]">
                                  Assigned to {wo.assignee}
                                </span>
                              )}
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Work Order Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-[#E5E9EF] rounded-lg shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
              <div>
                <h2 className="text-base font-display font-semibold text-[#142B3B]">
                  {modalMode === "edit"
                    ? `Edit Work Order · ${editingOrder?.orderNumber}`
                    : "Create Work Order"}
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {modalMode === "edit"
                    ? "Update machine assignment, scheduled date, or technician."
                    : "A unique Work Order ID will be generated automatically."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 text-[#64748B] hover:text-[#142B3B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Assigned Machine
                  </label>
                  <select
                    value={machine}
                    onChange={(e) => setMachine(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  >
                    {state.machines.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name} ({m.assetCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Assigned Technician
                  </label>
                  <select
                    value={assignee}
                    onChange={(e) => setAssignee(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  >
                    <option value="Unassigned">Unassigned</option>
                    {state.technicians.map((t) => (
                      <option key={t.id} value={t.name}>
                        {t.name} ({t.techCode} · {t.availability})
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
                  placeholder="Inspect spindle bearing play"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Maintenance Description
                </label>
                <textarea
                  rows={2}
                  placeholder="Scope of work, required lockout steps, and replacement parts..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as BreakdownPriority)
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Scheduled Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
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
                    value={estimatedHours}
                    onChange={(e) => setEstimatedHours(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E9EF]">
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
                  {modalMode === "edit" ? "Save Changes" : "Create Order"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Work Order Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white border border-[#E5E9EF] rounded-lg shadow-lg p-5 space-y-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Delete Work Order
              </h2>
              <p className="text-sm text-[#64748B] mt-1">
                Delete{" "}
                <strong className="text-[#142B3B]">
                  {deleteTarget.orderNumber}
                </strong>{" "}
                ({deleteTarget.title})?
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E9EF]">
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
                  deleteWorkOrder(deleteTarget.id);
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

      {/* Issue Spare Part to Work Order Modal */}
      {issueTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E9EF] rounded-lg shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
              <div>
                <h2 className="text-base font-display font-semibold text-[#142B3B]">
                  Issue Spare Part · {issueTarget.orderNumber}
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {issueTarget.machine} · {issueTarget.assignee}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIssueTarget(null)}
                className="p-1 text-[#64748B] hover:text-[#142B3B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleIssuePartSubmit} className="p-5 space-y-4">
              {issueError && (
                <div className="px-3 py-2 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-md">
                  {issueError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Spare Part
                </label>
                <select
                  value={issuePartId}
                  onChange={(e) => {
                    setIssuePartId(e.target.value);
                    setIssueError(null);
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                >
                  {state.inventory.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.sku} · {i.name} (Available: {i.quantity})
                    </option>
                  ))}
                </select>
                {selectedIssuePart && (
                  <p className="text-xs text-[#64748B] mt-1 font-mono tabular-nums">
                    Available: {selectedIssuePart.quantity} unit(s) · $
                    {selectedIssuePart.unitCostUsd}/unit
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Quantity
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={issueQty}
                  onChange={(e) => {
                    setIssueQty(e.target.value);
                    setIssueError(null);
                  }}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Maintenance Note
                </label>
                <input
                  type="text"
                  placeholder={`Issued for ${issueTarget.orderNumber}`}
                  value={issueNote}
                  onChange={(e) => setIssueNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E9EF]">
                <button
                  type="button"
                  onClick={() => setIssueTarget(null)}
                  className="px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F4F6F9] rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedIssuePart || selectedIssuePart.quantity === 0}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] disabled:opacity-40 rounded-md"
                >
                  Issue &amp; Deduct Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
