import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Plus, Search, Trash2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useFactory } from "../context/FactoryContext";
import {
  BreakdownPriority,
  BreakdownReport,
  BreakdownStatus,
} from "../types/factory";
import { StatusText } from "./StatusText";

export function BreakdownsView({
  onOpenReportModal,
}: {
  onOpenReportModal: () => void;
}) {
  const { permissions } = useAuth();
  const { state, updateBreakdownStatus, deleteBreakdown } = useFactory();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | BreakdownStatus>(
    "All"
  );
  const [severityFilter, setSeverityFilter] = useState<
    "All" | BreakdownPriority
  >("All");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<BreakdownReport | null>(
    null
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.breakdowns.filter((b) => {
      const matchStatus = statusFilter === "All" || b.status === statusFilter;
      const matchSeverity =
        severityFilter === "All" || b.priority === severityFilter;
      const matchQuery =
        !q ||
        b.machine.toLowerCase().includes(q) ||
        b.issue.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        (b.notes ?? "").toLowerCase().includes(q);
      return matchStatus && matchSeverity && matchQuery;
    });
  }, [state.breakdowns, search, statusFilter, severityFilter]);

  const statusTabs: Array<"All" | BreakdownStatus> = [
    "All",
    "Open",
    "In Progress",
    "Resolved",
  ];

  const handleStatusChange = (id: string, nextStatus: BreakdownStatus) => {
    updateBreakdownStatus(id, nextStatus, statusNote.trim() || undefined);
    setStatusNote("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-display font-bold tracking-tight text-[#142B3B]">
            Breakdown Reports
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Create incident reports, track severity, and inspect full resolution
            history.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenReportModal}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Report Breakdown</span>
        </button>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 rounded-lg border border-[#E5E9EF]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F4F6F9] rounded-md">
            {statusTabs.map((tab) => {
              const count =
                tab === "All"
                  ? state.breakdowns.length
                  : state.breakdowns.filter((b) => b.status === tab).length;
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
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) =>
              setSeverityFilter(e.target.value as "All" | BreakdownPriority)
            }
            className="px-3 py-1.5 text-xs font-medium bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
          >
            <option value="All">All Severities</option>
            <option value="Critical">Critical Severity</option>
            <option value="High">High Severity</option>
            <option value="Medium">Medium Severity</option>
            <option value="Low">Low Severity</option>
          </select>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search machine, issue, description..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#142B3B] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#142B3B]"
          />
        </div>
      </div>

      <div className="bg-white rounded-lg border border-[#E5E9EF] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-[#142B3B]">
              No breakdown reports found
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Adjust your search or status filter, or log a new breakdown.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E9EF] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                  <th className="py-3 px-5">Machine</th>
                  <th className="py-3 px-4">Issue &amp; Description</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4">Reported</th>
                  <th className="py-3 px-4 text-right">Downtime</th>
                  <th className="py-3 px-5">Status &amp; History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E9EF] text-sm">
                {filtered.map((item) => {
                  const isExpanded = expandedId === item.id;
                  const historyEntries = item.history ?? [];

                  return (
                    <React.Fragment key={item.id}>
                      <tr className="hover:bg-[#F8FAFC] transition-colors align-top">
                        <td className="py-3.5 px-5 font-semibold text-[#142B3B] whitespace-nowrap">
                          {item.machine}
                        </td>
                        <td className="py-3.5 px-4 max-w-md">
                          <div className="font-medium text-[#142B3B]">
                            {item.issue}
                          </div>
                          {item.notes && (
                            <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                              {item.notes}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-[#334155] whitespace-nowrap">
                          {item.category}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusText value={item.priority} />
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#64748B] whitespace-nowrap">
                          {item.reportedAt}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#334155] whitespace-nowrap">
                          {item.downtimeHours.toFixed(1)}h
                        </td>
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <select
                              aria-label={`Status for ${item.machine} ${item.issue}`}
                              value={item.status}
                              onChange={(e) =>
                                handleStatusChange(
                                  item.id,
                                  e.target.value as BreakdownStatus
                                )
                              }
                              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                            >
                              <option value="Open">Open</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Resolved">Resolved</option>
                            </select>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedId(isExpanded ? null : item.id)
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#142B3B] bg-[#F4F6F9] hover:bg-[#E5E9EF] rounded transition-colors"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                              <span>
                                History ({historyEntries.length})
                              </span>
                            </button>

                            {permissions.canDeleteBreakdown && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                aria-label={`Delete breakdown ${item.issue}`}
                                className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] border border-[#FECACA] rounded transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[#F8FAFC]">
                          <td colSpan={7} className="px-5 py-4">
                            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                              <div className="space-y-2.5 flex-1">
                                <div className="text-xs font-semibold text-[#142B3B]">
                                  Status Audit History
                                </div>
                                <ul className="space-y-2 border-l border-[#CBD5E1] pl-3.5">
                                  {historyEntries.map((entry, idx) => (
                                    <li
                                      key={`${item.id}-hist-${idx}`}
                                      className="text-xs flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5"
                                    >
                                      <StatusText value={entry.status} />
                                      <span className="font-mono tabular-nums text-[#64748B]">
                                        {entry.timestamp}
                                      </span>
                                      <span className="text-[#334155]">
                                        — {entry.note}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>

                              <div className="w-full md:w-80 space-y-2">
                                <label className="block text-xs font-medium text-[#334155]">
                                  Optional Note for Next Status Update
                                </label>
                                <input
                                  type="text"
                                  value={statusNote}
                                  onChange={(e) => setStatusNote(e.target.value)}
                                  placeholder="e.g., Replaced motor relay, testing..."
                                  className="w-full px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
                                />
                                <div className="flex items-center gap-2">
                                  {item.status !== "In Progress" && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleStatusChange(
                                          item.id,
                                          "In Progress"
                                        )
                                      }
                                      className="px-3 py-1.5 text-xs font-medium text-[#142B3B] bg-white border border-[#CBD5E1] hover:border-[#142B3B] rounded"
                                    >
                                      Mark In Progress
                                    </button>
                                  )}
                                  {item.status !== "Resolved" && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleStatusChange(item.id, "Resolved")
                                      }
                                      className="px-3 py-1.5 text-xs font-medium text-white bg-[#16A34A] hover:bg-[#15803D] rounded"
                                    >
                                      Resolve Breakdown
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white border border-[#E5E9EF] rounded-lg shadow-lg p-5 space-y-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Delete Breakdown Report
              </h2>
              <p className="text-sm text-[#64748B] mt-1">
                Remove the breakdown report for{" "}
                <strong className="text-[#142B3B]">
                  {deleteTarget.machine}
                </strong>{" "}
                ({deleteTarget.issue})?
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
                  deleteBreakdown(deleteTarget.id);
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
