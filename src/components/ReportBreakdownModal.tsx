import React, { useState } from "react";
import { X } from "lucide-react";
import { useFactory } from "../context/FactoryContext";
import { BreakdownCategory, BreakdownPriority } from "../types/factory";

export function ReportBreakdownModal({
  open,
  defaultMachine,
  onClose,
}: {
  open: boolean;
  defaultMachine?: string;
  onClose: () => void;
}) {
  const { state, addBreakdown } = useFactory();
  const [machine, setMachine] = useState(
    defaultMachine || state.machines[0]?.name || "Packaging Unit"
  );
  const [issue, setIssue] = useState("");
  const [category, setCategory] = useState<BreakdownCategory>("Mechanical");
  const [priority, setPriority] = useState<BreakdownPriority>("High");
  const [downtimeHours, setDowntimeHours] = useState("2.0");
  const [notes, setNotes] = useState("");
  const [createWorkOrder, setCreateWorkOrder] = useState(
    state.settings.autoCreateWorkOrder
  );
  const [assignee, setAssignee] = useState(
    state.technicians.find((t) => t.availability === "Available")?.name ||
      "Unassigned"
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issue.trim()) return;
    await addBreakdown({
      machine,
      issue: issue.trim(),
      category,
      priority,
      downtimeHours: Math.max(0.5, Number(downtimeHours) || 1),
      notes: notes.trim() || undefined,
      createWorkOrder,
      assignee: createWorkOrder ? assignee : undefined,
    });
    setIssue("");
    setNotes("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-breakdown-title"
    >
      <div className="w-full max-w-lg bg-white border border-[#E5E9EF] rounded-lg shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
          <div>
            <h2
              id="report-breakdown-title"
              className="text-base font-display font-semibold text-[#142B3B]"
            >
              Report Equipment Breakdown
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Updates machine status, breakdown history, and dispatch queue.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-[#64748B] hover:text-[#142B3B] rounded hover:bg-[#F4F6F9] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                Affected Machine
              </label>
              <select
                value={machine}
                onChange={(e) => setMachine(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
              >
                {state.machines.map((m) => (
                  <option key={m.id} value={m.name}>
                    {m.name} ({m.assetCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                Failure Category
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as BreakdownCategory)
                }
                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
              >
                <option value="Motor">Motor</option>
                <option value="Electrical">Electrical</option>
                <option value="Mechanical">Mechanical</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              Issue Summary
            </label>
            <input
              type="text"
              required
              placeholder="e.g., Spindle coolant pressure drop"
              value={issue}
              onChange={(e) => setIssue(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#142B3B] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#142B3B]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                Severity
              </label>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as BreakdownPriority)
                }
                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                Estimated Downtime (hrs)
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={downtimeHours}
                onChange={(e) => setDowntimeHours(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              Detailed Description
            </label>
            <textarea
              rows={2}
              placeholder="Observed fault codes, noises, or safety lockouts..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#142B3B] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#142B3B]"
            />
          </div>

          <div className="space-y-3 pt-1">
            <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={createWorkOrder}
                onChange={(e) => setCreateWorkOrder(e.target.checked)}
                className="w-4 h-4 accent-[#142B3B]"
              />
              <span>Automatically generate a linked Pending Work Order</span>
            </label>

            {createWorkOrder && (
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Assign Technician
                </label>
                <select
                  value={assignee}
                  onChange={(e) => setAssignee(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                >
                  <option value="Unassigned">Unassigned</option>
                  {state.technicians.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name} ({t.techCode} · {t.availability})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E5E9EF]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#142B3B] rounded-md hover:bg-[#F4F6F9] transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Submit Breakdown
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
