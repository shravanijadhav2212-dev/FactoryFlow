import React, { useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useFactory } from "../context/FactoryContext";
import { Machine, MachineStatus } from "../types/factory";
import { StatusText } from "./StatusText";

const MACHINE_CATEGORIES = [
  "Machining",
  "Press & Forming",
  "Material Handling",
  "Packaging",
  "Assembly",
  "Welding",
];

export function MachinesView({
  onReportBreakdownForMachine,
}: {
  onReportBreakdownForMachine: (machineName: string) => void;
}) {
  const { permissions } = useAuth();
  const {
    state,
    updateMachineStatus,
    addMachine,
    updateMachine,
    deleteMachine,
  } = useFactory();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | MachineStatus>("All");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");

  const [modalMode, setModalMode] = useState<"add" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Machine | null>(null);

  const [assetCode, setAssetCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Machining");
  const [location, setLocation] = useState("Bay A · North");
  const [model, setModel] = useState("");
  const [status, setStatus] = useState<MachineStatus>("Running");

  const categories = useMemo(() => {
    const set = new Set(MACHINE_CATEGORIES);
    state.machines.forEach((m) => {
      if (m.category) set.add(m.category);
    });
    return Array.from(set);
  }, [state.machines]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.machines.filter((m) => {
      const matchesStatus = statusFilter === "All" || m.status === statusFilter;
      const matchesCategory =
        categoryFilter === "All" || m.category === categoryFilter;
      const matchesQuery =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.assetCode.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.location.toLowerCase().includes(q) ||
        m.line.toLowerCase().includes(q) ||
        m.model.toLowerCase().includes(q);
      return matchesStatus && matchesCategory && matchesQuery;
    });
  }, [state.machines, search, statusFilter, categoryFilter]);

  const openAddModal = () => {
    setModalMode("add");
    setEditingId(null);
    setAssetCode(`FF-EQ-${String(state.machines.length + 1).padStart(2, "0")}`);
    setName("");
    setCategory("Machining");
    setLocation("Bay A · North");
    setModel("");
    setStatus("Running");
  };

  const openEditModal = (m: Machine) => {
    setModalMode("edit");
    setEditingId(m.id);
    setAssetCode(m.assetCode);
    setName(m.name);
    setCategory(m.category || "Machining");
    setLocation(m.location || m.line);
    setModel(m.model);
    setStatus(m.status);
  };

  const handleSaveMachine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !assetCode.trim()) return;

    if (modalMode === "edit" && editingId) {
      updateMachine(editingId, {
        assetCode: assetCode.trim().toUpperCase(),
        name: name.trim(),
        category: category.trim() || "Machining",
        location: location.trim() || "Bay A",
        line: location.trim() || "Bay A",
        model: model.trim() || "Standard Industrial Unit",
        status,
      });
    } else {
      addMachine({
        assetCode: assetCode.trim().toUpperCase(),
        name: name.trim(),
        category: category.trim() || "Machining",
        location: location.trim() || "Bay A",
        line: location.trim() || "Bay A",
        model: model.trim() || "Standard Industrial Unit",
        status,
        runtimeHours: 0,
        temperatureC: status === "Running" ? 52 : 26,
        utilizationPct: status === "Running" ? 85 : 0,
        lastServiced: new Date().toISOString().slice(0, 10),
      });
    }
    setModalMode(null);
    setEditingId(null);
  };

  const tabs: Array<"All" | MachineStatus> = [
    "All",
    "Running",
    "Idle",
    "Maintenance",
    "Breakdown",
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-display font-bold tracking-tight text-[#142B3B]">
            Machines
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Add, edit, or remove machines and track operational status across
            factory bays.
          </p>
        </div>

        {permissions.canManageMachines && (
          <button
            type="button"
            onClick={openAddModal}
            className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Machine</span>
          </button>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 rounded-lg border border-[#E5E9EF]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F4F6F9] rounded-md overflow-x-auto">
            {tabs.map((tab) => {
              const count =
                tab === "All"
                  ? state.machines.length
                  : state.machines.filter((m) => m.status === tab).length;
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
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
          >
            <option value="All">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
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
            placeholder="Search ID, name, category, location..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#142B3B] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#142B3B]"
          />
        </div>
      </div>

      {/* Machines Data Table */}
      <div className="bg-white rounded-lg border border-[#E5E9EF] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-[#142B3B]">
              No machines match your filter
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Clear the search query or switch status/category filters to view
              equipment.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStatusFilter("All");
                setCategoryFilter("All");
              }}
              className="mt-4 px-4 py-2 text-xs font-medium text-[#142B3B] bg-[#F4F6F9] hover:bg-[#E5E9EF] rounded-md transition-colors"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E9EF] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                  <th className="py-3 px-5">Machine ID &amp; Name</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Utilization</th>
                  <th className="py-3 px-4 text-right">Runtime</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E9EF] text-sm">
                {filtered.map((m) => (
                  <tr
                    key={m.id}
                    className="hover:bg-[#F8FAFC] transition-colors"
                  >
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <div className="font-semibold text-[#142B3B]">
                        {m.name}
                      </div>
                      <div className="text-xs font-mono text-[#64748B] mt-0.5">
                        {m.assetCode} · {m.model}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[#334155] whitespace-nowrap">
                      {m.category}
                    </td>
                    <td className="py-3.5 px-4 text-[#334155]">
                      <div>{m.location}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusText value={m.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#334155]">
                      {m.utilizationPct}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#334155]">
                      {m.runtimeHours.toLocaleString()}h
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {permissions.canManageMachines && (
                          <>
                            <select
                              aria-label={`Change status for ${m.name}`}
                              value={m.status}
                              onChange={(e) =>
                                void updateMachineStatus(
                                  m.id,
                                  e.target.value as MachineStatus
                                )
                              }
                              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                            >
                              <option value="Running">Running</option>
                              <option value="Idle">Idle</option>
                              <option value="Maintenance">Maintenance</option>
                              <option value="Breakdown">Breakdown</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => openEditModal(m)}
                              aria-label={`Edit ${m.name}`}
                              className="p-1.5 text-[#475569] hover:text-[#142B3B] hover:bg-[#F4F6F9] border border-[#CBD5E1] rounded transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(m)}
                              aria-label={`Delete ${m.name}`}
                              className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] border border-[#FECACA] rounded transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {permissions.canReportBreakdown && (
                          <button
                            type="button"
                            onClick={() => onReportBreakdownForMachine(m.name)}
                            className="px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] rounded transition-colors whitespace-nowrap shrink-0"
                          >
                            Log Fault
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Machine Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E9EF] rounded-lg shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                {modalMode === "edit" ? "Edit Machine" : "Register New Machine"}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 text-[#64748B] hover:text-[#142B3B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveMachine} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Machine ID
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="FF-WLD-07"
                    value={assetCode}
                    onChange={(e) => setAssetCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as MachineStatus)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  >
                    <option value="Running">Running</option>
                    <option value="Idle">Idle</option>
                    <option value="Maintenance">Maintenance</option>
                    <option value="Breakdown">Breakdown</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Machine Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="Robotic Weld Cell"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Bay B · West"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Model / OEM
                </label>
                <input
                  type="text"
                  placeholder="Fanuc ARC Mate 100iD"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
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
                  {modalMode === "edit" ? "Save Changes" : "Add Machine"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Machine Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white border border-[#E5E9EF] rounded-lg shadow-lg p-5 space-y-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Delete Machine
              </h2>
              <p className="text-sm text-[#64748B] mt-1">
                Remove{" "}
                <strong className="text-[#142B3B]">{deleteTarget.name}</strong>{" "}
                ({deleteTarget.assetCode}) from the active equipment fleet?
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
                  deleteMachine(deleteTarget.id);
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
