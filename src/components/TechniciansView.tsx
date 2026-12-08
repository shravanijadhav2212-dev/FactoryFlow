import React, { useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useFactory } from "../context/FactoryContext";
import {
  NavPage,
  Technician,
  TechnicianAvailability,
} from "../types/factory";
import { StatusText } from "./StatusText";

export function TechniciansView({
  onNavigate,
}: {
  onNavigate: (page: NavPage) => void;
}) {
  const { permissions } = useAuth();
  const {
    state,
    addTechnician,
    updateTechnician,
    updateTechnicianAvailability,
    updateWorkOrder,
    deleteTechnician,
  } = useFactory();

  const [search, setSearch] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState<
    "All" | TechnicianAvailability
  >("All");
  const [modalMode, setModalMode] = useState<"add" | "edit" | null>(null);
  const [editingTech, setEditingTech] = useState<Technician | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Technician | null>(null);
  const [assignModalTech, setAssignModalTech] = useState<Technician | null>(
    null
  );

  const [techCode, setTechCode] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("Maintenance Technician");
  const [skillsInput, setSkillsInput] = useState("");
  const [availability, setAvailability] =
    useState<TechnicianAvailability>("Available");
  const [shift, setShift] = useState("Shift A · 06:00–14:00");
  const [contact, setContact] = useState("");
  const [selectedWorkOrderId, setSelectedWorkOrderId] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.technicians.filter((t) => {
      const matchAvail =
        availabilityFilter === "All" || t.availability === availabilityFilter;
      const matchQuery =
        !q ||
        t.techCode.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        t.role.toLowerCase().includes(q) ||
        t.skills.some((s) => s.toLowerCase().includes(q));
      return matchAvail && matchQuery;
    });
  }, [state.technicians, search, availabilityFilter]);

  const activeWorkOrdersByTech = useMemo(() => {
    const map = new Map<string, typeof state.workOrders>();
    state.technicians.forEach((t) => map.set(t.id, []));
    state.workOrders.forEach((wo) => {
      if (wo.status === "Completed") return;
      const tech = state.technicians.find(
        (t) => t.id === wo.technicianId || t.name === wo.assignee
      );
      if (tech) {
        map.get(tech.id)?.push(wo);
      }
    });
    return map;
  }, [state.technicians, state.workOrders]);

  const unassignedOrPendingOrders = useMemo(
    () => state.workOrders.filter((w) => w.status !== "Completed"),
    [state.workOrders]
  );

  const openAddModal = () => {
    setModalMode("add");
    setEditingTech(null);
    setTechCode(
      `TECH-${String(state.technicians.length + 1).padStart(2, "0")}`
    );
    setName("");
    setRole("Maintenance Technician");
    setSkillsInput("");
    setAvailability("Available");
    setShift("Shift A · 06:00–14:00");
    setContact("ext. 4135");
  };

  const openEditModal = (t: Technician) => {
    setModalMode("edit");
    setEditingTech(t);
    setTechCode(t.techCode);
    setName(t.name);
    setRole(t.role);
    setSkillsInput(t.skills.join(", "));
    setAvailability(t.availability);
    setShift(t.shift);
    setContact(t.contact);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const skills = skillsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (modalMode === "edit" && editingTech) {
      updateTechnician(editingTech.id, {
        techCode: techCode.trim().toUpperCase() || editingTech.techCode,
        name: name.trim(),
        role: role.trim() || "Maintenance Technician",
        skills: skills.length > 0 ? skills : ["General Maintenance"],
        availability,
        shift: shift.trim() || "Shift A · 06:00–14:00",
        contact: contact.trim() || "ext. 4100",
      });
    } else {
      addTechnician({
        techCode: techCode.trim().toUpperCase() || undefined,
        name: name.trim(),
        role: role.trim() || "Maintenance Technician",
        skills: skills.length > 0 ? skills : ["General Maintenance"],
        availability,
        shift: shift.trim() || "Shift A · 06:00–14:00",
        contact: contact.trim() || "ext. 4100",
      });
    }
    setModalMode(null);
    setEditingTech(null);
  };

  const openAssignModal = (tech: Technician) => {
    setAssignModalTech(tech);
    const firstUnassigned =
      unassignedOrPendingOrders.find((w) => w.assignee === "Unassigned") ??
      unassignedOrPendingOrders[0];
    setSelectedWorkOrderId(firstUnassigned?.id ?? "");
  };

  const handleAssignOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalTech || !selectedWorkOrderId) return;
    updateWorkOrder(selectedWorkOrderId, {
      assignee: assignModalTech.name,
      technicianId: assignModalTech.id,
    });
    setAssignModalTech(null);
  };

  const tabs: Array<"All" | TechnicianAvailability> = [
    "All",
    "Available",
    "Busy",
    "Off Duty",
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-display font-bold tracking-tight text-[#142B3B]">
            Employees
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Manage plant technicians and maintenance staff profiles, certified
            skills, shift availability, and active work order load.
          </p>
        </div>

        {permissions.canManageTechnicians && (
          <button
            type="button"
            onClick={openAddModal}
            className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Employee</span>
          </button>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-4 rounded-lg border border-[#E5E9EF]">
        <div className="flex items-center gap-1 p-1 bg-[#F4F6F9] rounded-md overflow-x-auto">
          {tabs.map((tab) => {
            const count =
              tab === "All"
                ? state.technicians.length
                : state.technicians.filter((t) => t.availability === tab)
                    .length;
            const active = availabilityFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setAvailabilityFilter(tab)}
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

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, name, role, or skill..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#142B3B] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#142B3B]"
          />
        </div>
      </div>

      {/* Employees Table */}
      <div className="bg-white rounded-lg border border-[#E5E9EF] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-[#142B3B]">
              No employees match your filter
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Clear the search query or add an employee profile.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E9EF] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                  <th className="py-3 px-5">Employee</th>
                  <th className="py-3 px-4">Skills &amp; Shift</th>
                  <th className="py-3 px-4">Availability</th>
                  <th className="py-3 px-4">Assigned Work Orders</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E9EF] text-sm">
                {filtered.map((tech) => {
                  const assigned = activeWorkOrdersByTech.get(tech.id) ?? [];
                  return (
                    <tr
                      key={tech.id}
                      className="hover:bg-[#F8FAFC] transition-colors align-top"
                    >
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <div className="font-semibold text-[#142B3B]">
                          {tech.name}
                        </div>
                        <div className="text-xs font-mono text-[#64748B] mt-0.5">
                          {tech.techCode} · {tech.contact}
                        </div>
                        <div className="text-xs text-[#64748B] mt-0.5">
                          {tech.role}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 max-w-sm">
                        <div className="text-sm text-[#142B3B]">
                          {tech.skills.join(" · ")}
                        </div>
                        <div className="text-xs text-[#64748B] mt-1">
                          {tech.shift}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="space-y-1.5">
                          <StatusText value={tech.availability} />
                          <div>
                            <select
                              aria-label={`Change availability for ${tech.name}`}
                              value={tech.availability}
                              onChange={(e) =>
                                updateTechnicianAvailability(
                                  tech.id,
                                  e.target.value as TechnicianAvailability
                                )
                              }
                              className="px-2 py-1 text-xs font-medium bg-white border border-[#CBD5E1] rounded text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                            >
                              <option value="Available">Available</option>
                              <option value="Busy">Busy</option>
                              <option value="Off Duty">Off Duty</option>
                            </select>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {assigned.length === 0 ? (
                          <span className="text-xs text-[#64748B]">
                            No active work orders
                          </span>
                        ) : (
                          <div className="space-y-1">
                            {assigned.slice(0, 3).map((wo) => (
                              <div
                                key={wo.id}
                                className="text-xs text-[#334155] flex items-center gap-2"
                              >
                                <span className="font-mono font-medium text-[#142B3B]">
                                  {wo.orderNumber}
                                </span>
                                <span className="truncate max-w-[200px]">
                                  {wo.machine} — {wo.title}
                                </span>
                              </div>
                            ))}
                            {assigned.length > 3 && (
                              <button
                                type="button"
                                onClick={() => onNavigate("Work Orders")}
                                className="text-xs font-medium text-[#234964] hover:underline"
                              >
                                +{assigned.length - 3} more in Work Orders
                              </button>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        {permissions.canManageTechnicians ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openAssignModal(tech)}
                              disabled={unassignedOrPendingOrders.length === 0}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#142B3B] bg-[#F4F6F9] hover:bg-[#E5E9EF] disabled:opacity-50 rounded transition-colors"
                            >
                              Assign Order
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(tech)}
                              aria-label={`Edit ${tech.name}`}
                              className="p-1.5 text-[#475569] hover:text-[#142B3B] hover:bg-[#F4F6F9] border border-[#CBD5E1] rounded transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(tech)}
                              aria-label={`Delete ${tech.name}`}
                              className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] border border-[#FECACA] rounded transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">View only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Technician Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E9EF] rounded-lg shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                {modalMode === "edit"
                  ? "Edit Employee Profile"
                  : "Add Employee"}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 text-[#64748B] hover:text-[#142B3B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Employee ID
                  </label>
                  <input
                    type="text"
                    required
                    value={techCode}
                    onChange={(e) => setTechCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Availability
                  </label>
                  <select
                    value={availability}
                    onChange={(e) =>
                      setAvailability(e.target.value as TechnicianAvailability)
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  >
                    <option value="Available">Available</option>
                    <option value="Busy">Busy</option>
                    <option value="Off Duty">Off Duty</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="A. Kulkarni"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Contact / Ext.
                  </label>
                  <input
                    type="text"
                    placeholder="ext. 4135"
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Role / Trade
                </label>
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Skills (comma-separated)
                </label>
                <input
                  type="text"
                  required
                  placeholder="CNC Spindles, PLC Diagnostics, Hydraulics"
                  value={skillsInput}
                  onChange={(e) => setSkillsInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Assigned Shift
                </label>
                <input
                  type="text"
                  value={shift}
                  onChange={(e) => setShift(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                />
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
                  {modalMode === "edit" ? "Save Changes" : "Add Employee"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Work Order Modal */}
      {assignModalTech && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E9EF] rounded-lg shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Assign Work Order to {assignModalTech.name}
              </h2>
              <button
                type="button"
                onClick={() => setAssignModalTech(null)}
                className="p-1 text-[#64748B] hover:text-[#142B3B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAssignOrder} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Select Active Work Order
                </label>
                <select
                  value={selectedWorkOrderId}
                  onChange={(e) => setSelectedWorkOrderId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                >
                  {unassignedOrPendingOrders.map((wo) => (
                    <option key={wo.id} value={wo.id}>
                      {wo.orderNumber} · {wo.machine} — {wo.title} (Currently:{" "}
                      {wo.assignee})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E9EF]">
                <button
                  type="button"
                  onClick={() => setAssignModalTech(null)}
                  className="px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F4F6F9] rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md"
                >
                  Confirm Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Technician Confirmation */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white border border-[#E5E9EF] rounded-lg shadow-lg p-5 space-y-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Delete Employee
              </h2>
              <p className="text-sm text-[#64748B] mt-1">
                Remove{" "}
                <strong className="text-[#142B3B]">{deleteTarget.name}</strong>{" "}
                ({deleteTarget.techCode})? Assigned work orders will be set to
                Unassigned.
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
                  deleteTechnician(deleteTarget.id);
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
