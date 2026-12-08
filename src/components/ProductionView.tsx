import React, { useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useFactory } from "../context/FactoryContext";
import { ProductionRun, ProductionStatus } from "../types/factory";
import { StatusText } from "./StatusText";

const STATUS_OPTIONS: ProductionStatus[] = [
  "Scheduled",
  "In Progress",
  "Completed",
  "Halted",
];

export function ProductionView() {
  const { permissions } = useAuth();
  const { state, addProductionRun, updateProductionRun, deleteProductionRun } =
    useFactory();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | ProductionStatus>(
    "All"
  );
  const [lineFilter, setLineFilter] = useState<string>("All");

  const [modalMode, setModalMode] = useState<"add" | "edit" | null>(null);
  const [editingRun, setEditingRun] = useState<ProductionRun | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductionRun | null>(null);

  const [batchCode, setBatchCode] = useState("");
  const [productName, setProductName] = useState("");
  const [machine, setMachine] = useState(
    state.machines[0]?.name || "CNC Machine"
  );
  const [line, setLine] = useState("Bay A · Precision Milling");
  const [shift, setShift] = useState("Shift A · 06:00–14:00");
  const [targetUnits, setTargetUnits] = useState("500");
  const [actualUnits, setActualUnits] = useState("0");
  const [defectUnits, setDefectUnits] = useState("0");
  const [status, setStatus] = useState<ProductionStatus>("Scheduled");
  const [runDate, setRunDate] = useState(new Date().toISOString().slice(0, 10));
  const [operator, setOperator] = useState(
    state.technicians[0]?.name || "R. Chen"
  );
  const [notes, setNotes] = useState("");

  const lines = useMemo(() => {
    const set = new Set<string>();
    state.productionRuns.forEach((r) => {
      if (r.line) set.add(r.line);
    });
    state.machines.forEach((m) => {
      if (m.line) set.add(m.line);
    });
    return Array.from(set);
  }, [state.productionRuns, state.machines]);

  const metrics = useMemo(() => {
    const totalTarget = state.productionRuns.reduce(
      (sum, r) => sum + r.targetUnits,
      0
    );
    const totalActual = state.productionRuns.reduce(
      (sum, r) => sum + r.actualUnits,
      0
    );
    const totalDefects = state.productionRuns.reduce(
      (sum, r) => sum + r.defectUnits,
      0
    );
    const activeRuns = state.productionRuns.filter(
      (r) => r.status === "In Progress"
    ).length;
    const yieldPct =
      totalActual > 0
        ? Math.max(0, Math.round(((totalActual - totalDefects) / totalActual) * 100))
        : 100;
    const attainmentPct =
      totalTarget > 0 ? Math.round((totalActual / totalTarget) * 100) : 0;
    return {
      totalRuns: state.productionRuns.length,
      activeRuns,
      totalActual,
      yieldPct,
      attainmentPct,
    };
  }, [state.productionRuns]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.productionRuns.filter((r) => {
      const matchStatus = statusFilter === "All" || r.status === statusFilter;
      const matchLine = lineFilter === "All" || r.line === lineFilter;
      const matchQuery =
        !q ||
        r.batchCode.toLowerCase().includes(q) ||
        r.productName.toLowerCase().includes(q) ||
        r.machine.toLowerCase().includes(q) ||
        r.operator.toLowerCase().includes(q) ||
        r.line.toLowerCase().includes(q);
      return matchStatus && matchLine && matchQuery;
    });
  }, [state.productionRuns, search, statusFilter, lineFilter]);

  const openAddModal = () => {
    const defaultMachine = state.machines[0];
    setModalMode("add");
    setEditingRun(null);
    setBatchCode("");
    setProductName("");
    setMachine(defaultMachine?.name || "CNC Machine");
    setLine(defaultMachine?.line || "Bay A · Precision Milling");
    setShift("Shift A · 06:00–14:00");
    setTargetUnits("400");
    setActualUnits("0");
    setDefectUnits("0");
    setStatus("Scheduled");
    setRunDate(new Date().toISOString().slice(0, 10));
    setOperator(state.technicians[0]?.name || "R. Chen");
    setNotes("");
  };

  const openEditModal = (run: ProductionRun) => {
    setModalMode("edit");
    setEditingRun(run);
    setBatchCode(run.batchCode);
    setProductName(run.productName);
    setMachine(run.machine);
    setLine(run.line);
    setShift(run.shift);
    setTargetUnits(String(run.targetUnits));
    setActualUnits(String(run.actualUnits));
    setDefectUnits(String(run.defectUnits));
    setStatus(run.status);
    setRunDate(run.runDate);
    setOperator(run.operator);
    setNotes(run.notes ?? "");
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!productName.trim() || !machine.trim()) return;
    const payload = {
      batchCode: batchCode.trim().toUpperCase() || undefined,
      productName: productName.trim(),
      machine: machine.trim(),
      line: line.trim() || "Bay A · Main Line",
      shift: shift.trim() || "Shift A · 06:00–14:00",
      targetUnits: Math.max(1, Math.floor(Number(targetUnits) || 100)),
      actualUnits: Math.max(0, Math.floor(Number(actualUnits) || 0)),
      defectUnits: Math.max(0, Math.floor(Number(defectUnits) || 0)),
      status,
      runDate: runDate || new Date().toISOString().slice(0, 10),
      operator: operator.trim() || "Floor Operator",
      notes: notes.trim() || undefined,
    };

    if (modalMode === "edit" && editingRun) {
      void updateProductionRun(editingRun.id, payload);
    } else {
      void addProductionRun(payload);
    }
    setModalMode(null);
  };

  const tabs: Array<"All" | ProductionStatus> = [
    "All",
    "Scheduled",
    "In Progress",
    "Completed",
    "Halted",
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-display font-bold tracking-tight text-[#142B3B]">
            Production Runs
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Schedule manufacturing batches, track shift output attainment, and
            monitor defect yield across floor lines.
          </p>
        </div>

        {permissions.canManageMachines && (
          <button
            type="button"
            onClick={openAddModal}
            className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Batch</span>
          </button>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-lg border border-[#E5E9EF]">
          <div className="text-xs font-medium text-[#64748B]">Total Batches</div>
          <div className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-[#142B3B]">
            {metrics.totalRuns}
          </div>
          <div className="text-xs text-[#64748B] mt-1">
            {metrics.activeRuns} currently running
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg border border-[#E5E9EF]">
          <div className="text-xs font-medium text-[#64748B]">Units Produced</div>
          <div className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-[#142B3B]">
            {metrics.totalActual.toLocaleString()}
          </div>
          <div className="text-xs text-[#64748B] mt-1">
            Across scheduled floor shifts
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg border border-[#E5E9EF]">
          <div className="text-xs font-medium text-[#64748B]">Plan Attainment</div>
          <div className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-[#234964]">
            {metrics.attainmentPct}%
          </div>
          <div className="text-xs text-[#64748B] mt-1">
            Actual vs. target batch volume
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg border border-[#E5E9EF]">
          <div className="text-xs font-medium text-[#64748B]">Quality Yield</div>
          <div className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-[#15803D]">
            {metrics.yieldPct}%
          </div>
          <div className="text-xs text-[#64748B] mt-1">
            First-pass good unit ratio
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 rounded-lg border border-[#E5E9EF]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F4F6F9] rounded-md overflow-x-auto">
            {tabs.map((tab) => {
              const count =
                tab === "All"
                  ? state.productionRuns.length
                  : state.productionRuns.filter((r) => r.status === tab).length;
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
            value={lineFilter}
            onChange={(e) => setLineFilter(e.target.value)}
            aria-label="Filter by production line"
            className="px-3 py-1.5 text-xs font-medium bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
          >
            <option value="All">All Lines</option>
            {lines.map((l) => (
              <option key={l} value={l}>
                {l}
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
            placeholder="Search batch, product, machine..."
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
                <th className="py-3 px-5">Batch</th>
                <th className="py-3 px-4">Product &amp; Line</th>
                <th className="py-3 px-4">Machine</th>
                <th className="py-3 px-4">Output</th>
                <th className="py-3 px-4">Defects</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Lead / Date</th>
                {permissions.canManageMachines && (
                  <th className="py-3 px-5 text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9EF] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={permissions.canManageMachines ? 8 : 7}
                    className="py-10 px-5 text-center text-sm text-[#64748B]"
                  >
                    No production runs match the active filters.
                  </td>
                </tr>
              ) : (
                filtered.map((run) => {
                  const pct = Math.min(
                    100,
                    Math.round((run.actualUnits / Math.max(run.targetUnits, 1)) * 100)
                  );
                  return (
                    <tr
                      key={run.id}
                      className="hover:bg-[#F8FAFC] transition-colors"
                    >
                      <td className="py-3.5 px-5 font-mono text-xs font-semibold text-[#142B3B] whitespace-nowrap">
                        {run.batchCode}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#142B3B]">
                          {run.productName}
                        </div>
                        <div className="text-xs text-[#64748B]">
                          {run.line} · {run.shift}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-[#334155] whitespace-nowrap">
                        {run.machine}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#142B3B] whitespace-nowrap">
                        <div>
                          {run.actualUnits} / {run.targetUnits}{" "}
                          <span className="text-[#64748B]">({pct}%)</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#475569] whitespace-nowrap">
                        {run.defectUnits}
                      </td>
                      <td className="py-3.5 px-4">
                        {permissions.canManageMachines ? (
                          <select
                            aria-label={`Change status for ${run.batchCode}`}
                            value={run.status}
                            onChange={(e) =>
                              void updateProductionRun(run.id, {
                                status: e.target.value as ProductionStatus,
                              })
                            }
                            className="px-2 py-1 text-xs font-medium bg-[#F8FAFC] border border-[#CBD5E1] rounded text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <StatusText value={run.status} />
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#475569] whitespace-nowrap">
                        <div>{run.operator}</div>
                        <div className="font-mono text-[#64748B]">
                          {run.runDate}
                        </div>
                      </td>
                      {permissions.canManageMachines && (
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(run)}
                              title="Edit production run"
                              className="p-1.5 text-[#475569] hover:text-[#142B3B] hover:bg-[#EEF2F6] rounded transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(run)}
                              title="Delete production run"
                              className="p-1.5 text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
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
                  ? "Edit Production Batch"
                  : "Schedule Production Batch"}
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
                    Batch Code
                  </label>
                  <input
                    type="text"
                    value={batchCode}
                    onChange={(e) => setBatchCode(e.target.value)}
                    placeholder="Auto-generated if blank"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Run Date
                  </label>
                  <input
                    type="date"
                    required
                    value={runDate}
                    onChange={(e) => setRunDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Product / Part Name
                </label>
                <input
                  type="text"
                  required
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="e.g., Precision Aluminum Housing A4"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Assigned Machine
                  </label>
                  <select
                    value={machine}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setMachine(nextName);
                      const found = state.machines.find(
                        (m) => m.name === nextName
                      );
                      if (found?.line) setLine(found.line);
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B]"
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
                    Production Line
                  </label>
                  <input
                    type="text"
                    required
                    value={line}
                    onChange={(e) => setLine(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Target Units
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={targetUnits}
                    onChange={(e) => setTargetUnits(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Actual Units
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={actualUnits}
                    onChange={(e) => setActualUnits(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Defect Units
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={defectUnits}
                    onChange={(e) => setDefectUnits(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as ProductionStatus)
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Operator Lead
                  </label>
                  <input
                    type="text"
                    required
                    value={operator}
                    onChange={(e) => setOperator(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Shift
                  </label>
                  <input
                    type="text"
                    required
                    value={shift}
                    onChange={(e) => setShift(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Run Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional inspection or stoppage notes..."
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
                  {modalMode === "edit" ? "Save Batch" : "Create Batch"}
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
              Delete Production Batch?
            </h2>
            <p className="text-sm text-[#475569]">
              Remove{" "}
              <strong className="text-[#142B3B]">
                {deleteTarget.batchCode} ({deleteTarget.productName})
              </strong>{" "}
              from production records?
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
                  void deleteProductionRun(deleteTarget.id);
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
