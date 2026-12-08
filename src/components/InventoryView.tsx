import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Minus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { generateNextPartSku, useFactory } from "../context/FactoryContext";
import { InventoryItem } from "../types/factory";
import { StatusText } from "./StatusText";

export function InventoryView() {
  const { permissions } = useAuth();
  const {
    state,
    adjustInventoryQty,
    addInventoryItem,
    updateInventoryItem,
    deleteInventoryItem,
    receiveStock,
    issueStock,
  } = useFactory();

  const [activeTab, setActiveTab] = useState<"catalog" | "transactions">(
    "catalog"
  );
  const [search, setSearch] = useState("");
  const [stockFilter, setStockFilter] = useState<"All" | "Low Stock" | "In Stock">(
    "All"
  );
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [txTypeFilter, setTxTypeFilter] = useState<"All" | "Incoming" | "Issued">(
    "All"
  );
  const [txSearch, setTxSearch] = useState("");
  const [inlineError, setInlineError] = useState<string | null>(null);

  // Add / Edit Part Modal
  const [partModalMode, setPartModalMode] = useState<"add" | "edit" | null>(null);
  const [editingPart, setEditingPart] = useState<InventoryItem | null>(null);
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Mechanical");
  const [compatibleMachine, setCompatibleMachine] = useState(
    state.machines[0]?.name || "CNC Machine"
  );
  const [supplier, setSupplier] = useState("");
  const [quantity, setQuantity] = useState("4");
  const [reorderLevel, setReorderLevel] = useState("3");
  const [unitCostUsd, setUnitCostUsd] = useState("75");

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<InventoryItem | null>(null);

  // Receive Stock Modal
  const [receiveModalOpen, setReceiveModalOpen] = useState(false);
  const [receivePartId, setReceivePartId] = useState("");
  const [receiveQty, setReceiveQty] = useState("5");
  const [receiveBy, setReceiveBy] = useState(state.settings.plantManager);
  const [receiveNote, setReceiveNote] = useState("");
  const [receiveError, setReceiveError] = useState<string | null>(null);

  // Issue Stock Modal
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [issuePartId, setIssuePartId] = useState("");
  const [issueQty, setIssueQty] = useState("1");
  const [issueWorkOrderId, setIssueWorkOrderId] = useState("");
  const [issueBy, setIssueBy] = useState(
    state.technicians[0]?.name || state.settings.plantManager
  );
  const [issueNote, setIssueNote] = useState("");
  const [issueError, setIssueError] = useState<string | null>(null);

  const categories = useMemo(() => {
    const base = new Set(["Mechanical", "Motor", "Electrical", "Consumable"]);
    state.inventory.forEach((i) => base.add(i.category));
    return Array.from(base);
  }, [state.inventory]);

  const lowStockItems = useMemo(
    () => state.inventory.filter((i) => i.quantity <= i.reorderLevel),
    [state.inventory]
  );

  const totalUnits = useMemo(
    () => state.inventory.reduce((sum, i) => sum + i.quantity, 0),
    [state.inventory]
  );

  const totalInventoryValue = useMemo(
    () =>
      state.inventory.reduce(
        (sum, i) => sum + i.quantity * i.unitCostUsd,
        0
      ),
    [state.inventory]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.inventory.filter((item) => {
      const isLow = item.quantity <= item.reorderLevel;
      const matchFilter =
        stockFilter === "All" ||
        (stockFilter === "Low Stock" && isLow) ||
        (stockFilter === "In Stock" && !isLow);
      const matchCategory =
        categoryFilter === "All" || item.category === categoryFilter;
      const matchQuery =
        !q ||
        item.sku.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.supplier.toLowerCase().includes(q) ||
        item.compatibleMachine.toLowerCase().includes(q);
      return matchFilter && matchCategory && matchQuery;
    });
  }, [state.inventory, search, stockFilter, categoryFilter]);

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return state.stockTransactions.filter((tx) => {
      const matchType = txTypeFilter === "All" || tx.type === txTypeFilter;
      const matchQuery =
        !q ||
        tx.partSku.toLowerCase().includes(q) ||
        tx.partName.toLowerCase().includes(q) ||
        (tx.workOrderNumber ?? "").toLowerCase().includes(q) ||
        (tx.machine ?? "").toLowerCase().includes(q) ||
        tx.performedBy.toLowerCase().includes(q) ||
        (tx.note ?? "").toLowerCase().includes(q);
      return matchType && matchQuery;
    });
  }, [state.stockTransactions, txTypeFilter, txSearch]);

  const activeWorkOrders = useMemo(
    () => state.workOrders.filter((w) => w.status !== "Completed"),
    [state.workOrders]
  );

  const openAddModal = () => {
    setPartModalMode("add");
    setEditingPart(null);
    setSku(generateNextPartSku(state.inventory));
    setName("");
    setCategory("Mechanical");
    setCompatibleMachine(state.machines[0]?.name || "Universal / Floor Fleet");
    setSupplier("");
    setQuantity("5");
    setReorderLevel("3");
    setUnitCostUsd("75");
  };

  const openEditModal = (item: InventoryItem) => {
    setPartModalMode("edit");
    setEditingPart(item);
    setSku(item.sku);
    setName(item.name);
    setCategory(item.category);
    setCompatibleMachine(item.compatibleMachine);
    setSupplier(item.supplier);
    setQuantity(String(item.quantity));
    setReorderLevel(String(item.reorderLevel));
    setUnitCostUsd(String(item.unitCostUsd));
  };

  const handleSavePart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (partModalMode === "edit" && editingPart) {
      await updateInventoryItem(editingPart.id, {
        sku: sku.trim().toUpperCase() || editingPart.sku,
        name: name.trim(),
        category,
        compatibleMachine,
        supplier: supplier.trim() || "Grainger Industrial",
        quantity: Math.max(0, Math.floor(Number(quantity) || 0)),
        reorderLevel: Math.max(1, Math.floor(Number(reorderLevel) || 2)),
        unitCostUsd: Math.max(1, Number(unitCostUsd) || 50),
      });
    } else {
      await addInventoryItem({
        sku: sku.trim().toUpperCase() || undefined,
        name: name.trim(),
        category,
        compatibleMachine,
        supplier: supplier.trim() || "Grainger Industrial",
        quantity: Math.max(0, Math.floor(Number(quantity) || 0)),
        reorderLevel: Math.max(1, Math.floor(Number(reorderLevel) || 2)),
        unitCostUsd: Math.max(1, Number(unitCostUsd) || 50),
      });
    }
    setPartModalMode(null);
    setEditingPart(null);
  };

  const openReceiveModal = (partId?: string) => {
    setReceivePartId(partId || state.inventory[0]?.id || "");
    setReceiveQty("5");
    setReceiveBy(state.settings.plantManager);
    setReceiveNote("");
    setReceiveError(null);
    setReceiveModalOpen(true);
  };

  const handleReceiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await receiveStock({
      partId: receivePartId,
      quantity: Number(receiveQty),
      performedBy: receiveBy,
      note: receiveNote,
    });
    if (!res.ok) {
      setReceiveError(res.error || "Unable to receive stock.");
      return;
    }
    setReceiveModalOpen(false);
    setInlineError(null);
  };

  const openIssueModal = (partId?: string) => {
    const defaultPart =
      (partId && state.inventory.find((i) => i.id === partId)) ||
      state.inventory.find((i) => i.quantity > 0) ||
      state.inventory[0];
    setIssuePartId(defaultPart?.id || "");
    setIssueQty("1");
    const matchingWo = activeWorkOrders.find(
      (w) => defaultPart && w.machine === defaultPart.compatibleMachine
    );
    setIssueWorkOrderId(matchingWo?.id || "");
    setIssueBy(
      matchingWo?.assignee && matchingWo.assignee !== "Unassigned"
        ? matchingWo.assignee
        : state.technicians[0]?.name || state.settings.plantManager
    );
    setIssueNote("");
    setIssueError(null);
    setIssueModalOpen(true);
  };

  const selectedIssuePart = state.inventory.find((i) => i.id === issuePartId);

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await issueStock({
      partId: issuePartId,
      quantity: Number(issueQty),
      workOrderId: issueWorkOrderId || undefined,
      performedBy: issueBy,
      note: issueNote,
    });
    if (!res.ok) {
      setIssueError(res.error || "Unable to issue parts.");
      return;
    }
    setIssueModalOpen(false);
    setInlineError(null);
  };

  const handleQuickAdjust = async (itemId: string, delta: number) => {
    const res = await adjustInventoryQty(itemId, delta);
    if (!res.ok) {
      setInlineError(res.error || "Unable to adjust stock level.");
    } else {
      setInlineError(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-display font-bold tracking-tight text-[#142B3B]">
            Spare Parts Inventory
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Manage replacement catalog, suppliers, incoming deliveries, and
            work-order stock issuance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {permissions.canManageInventory && (
            <button
              type="button"
              onClick={() => openReceiveModal()}
              disabled={state.inventory.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#142B3B] bg-white border border-[#CBD5E1] hover:border-[#142B3B] disabled:opacity-40 rounded-md transition-colors whitespace-nowrap"
            >
              <ArrowDownLeft className="w-4 h-4 text-[#15803D]" />
              <span>Receive Stock</span>
            </button>
          )}
          {permissions.canIssueParts && (
            <button
              type="button"
              onClick={() => openIssueModal()}
              disabled={state.inventory.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#142B3B] bg-white border border-[#CBD5E1] hover:border-[#142B3B] disabled:opacity-40 rounded-md transition-colors whitespace-nowrap"
            >
              <ArrowUpRight className="w-4 h-4 text-[#B45309]" />
              <span>Issue Parts</span>
            </button>
          )}
          {permissions.canManageInventory && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Spare Part</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-lg border border-[#E5E9EF]">
          <div className="text-xs font-medium text-[#64748B]">Catalog SKUs</div>
          <div className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-[#142B3B]">
            {state.inventory.length}
          </div>
          <div className="mt-0.5 text-xs text-[#64748B]">Tracked part types</div>
        </div>
        <div className="bg-white p-4 rounded-lg border border-[#E5E9EF]">
          <div className="text-xs font-medium text-[#64748B]">Units On Hand</div>
          <div className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-[#142B3B]">
            {totalUnits}
          </div>
          <div className="mt-0.5 text-xs text-[#64748B]">Total bin quantity</div>
        </div>
        <div className="bg-white p-4 rounded-lg border border-[#E5E9EF]">
          <div className="text-xs font-medium text-[#64748B]">
            Low-Stock Alerts
          </div>
          <div
            className={`mt-1.5 text-2xl font-display font-bold font-mono tabular-nums ${
              lowStockItems.length > 0 ? "text-[#B45309]" : "text-[#15803D]"
            }`}
          >
            {lowStockItems.length}
          </div>
          <div className="mt-0.5 text-xs text-[#64748B]">
            At or below minimum level
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg border border-[#E5E9EF]">
          <div className="text-xs font-medium text-[#64748B]">
            Inventory Value
          </div>
          <div className="mt-1.5 text-2xl font-display font-bold font-mono tabular-nums text-[#142B3B]">
            ${totalInventoryValue.toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-[#64748B]">
            {state.stockTransactions.length} logged movements
          </div>
        </div>
      </div>

      {/* Low Stock Alert Strip */}
      {lowStockItems.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-sm text-[#92400E]">
          <div className="flex items-start sm:items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <span className="font-semibold text-[#78350F]">
                Low-Stock Alert ({lowStockItems.length}):
              </span>{" "}
              <span>
                {lowStockItems
                  .map((i) => `${i.name} (${i.quantity}/${i.reorderLevel})`)
                  .join(" · ")}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openReceiveModal(lowStockItems[0].id)}
            className="self-start sm:self-auto px-3 py-1.5 text-xs font-medium text-[#78350F] bg-white border border-[#F59E0B] hover:bg-[#FEF3C7] rounded transition-colors whitespace-nowrap shrink-0"
          >
            Restock Priority Item
          </button>
        </div>
      )}

      {/* Inline Stock Action Error */}
      {inlineError && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-sm text-[#B91C1C]">
          <span>{inlineError}</span>
          <button
            type="button"
            onClick={() => setInlineError(null)}
            className="p-1 text-[#B91C1C] hover:text-[#7F1D1D]"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sub-view Switcher: Catalog vs Transactions */}
      <div className="flex items-center gap-1 p-1 bg-[#E5E9EF]/70 rounded-md w-fit">
        <button
          type="button"
          onClick={() => setActiveTab("catalog")}
          className={`px-4 py-1.5 text-sm font-medium rounded transition-colors whitespace-nowrap ${
            activeTab === "catalog"
              ? "bg-white text-[#142B3B] shadow-xs"
              : "text-[#475569] hover:text-[#142B3B]"
          }`}
        >
          Parts Catalog ({state.inventory.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("transactions")}
          className={`px-4 py-1.5 text-sm font-medium rounded transition-colors whitespace-nowrap ${
            activeTab === "transactions"
              ? "bg-white text-[#142B3B] shadow-xs"
              : "text-[#475569] hover:text-[#142B3B]"
          }`}
        >
          Stock Transactions ({state.stockTransactions.length})
        </button>
      </div>

      {activeTab === "catalog" ? (
        <>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 rounded-lg border border-[#E5E9EF]">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#F4F6F9] rounded-md">
                {(["All", "Low Stock", "In Stock"] as const).map((tab) => {
                  const count =
                    tab === "All"
                      ? state.inventory.length
                      : tab === "Low Stock"
                        ? lowStockItems.length
                        : state.inventory.length - lowStockItems.length;
                  const active = stockFilter === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setStockFilter(tab)}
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

            <div className="relative w-full lg:w-80">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Part ID, name, supplier, machine..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#142B3B] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#142B3B]"
              />
            </div>
          </div>

          <div className="bg-white rounded-lg border border-[#E5E9EF] overflow-hidden">
            {filtered.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-[#142B3B]">
                  No spare parts match your filter
                </p>
                <p className="text-xs text-[#64748B] mt-1">
                  Adjust the search or category filter, or add a new spare part.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E9EF] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                      <th className="py-3 px-5">Part ID</th>
                      <th className="py-3 px-4">Part Name &amp; Machine</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Supplier</th>
                      <th className="py-3 px-4 text-right">Unit Price</th>
                      <th className="py-3 px-4 text-right">Min Stock</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">On Hand</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E9EF] text-sm">
                    {filtered.map((item) => {
                      const isLow = item.quantity <= item.reorderLevel;
                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-[#F8FAFC] transition-colors"
                        >
                          <td className="py-3.5 px-5 font-mono text-xs font-medium text-[#142B3B] whitespace-nowrap">
                            {item.sku}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-[#142B3B]">
                              {item.name}
                            </div>
                            <div className="text-xs text-[#64748B] mt-0.5">
                              Fits: {item.compatibleMachine}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-[#334155] whitespace-nowrap">
                            {item.category}
                          </td>
                          <td className="py-3.5 px-4 text-[#475569] text-xs whitespace-nowrap">
                            {item.supplier}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#334155]">
                            ${item.unitCostUsd}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#64748B]">
                            {item.reorderLevel}
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusText
                              value={isLow ? "Low Stock" : "In Stock"}
                            />
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {permissions.canIssueParts && (
                                <button
                                  type="button"
                                  onClick={() => void handleQuickAdjust(item.id, -1)}
                                  aria-label={`Issue one ${item.name}`}
                                  disabled={item.quantity === 0}
                                  className="w-7 h-7 inline-flex items-center justify-center border border-[#CBD5E1] rounded hover:bg-[#F4F6F9] disabled:opacity-40 text-[#142B3B] transition-colors"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <span className="w-8 text-center font-mono font-semibold tabular-nums text-[#142B3B]">
                                {item.quantity}
                              </span>
                              {permissions.canManageInventory && (
                                <button
                                  type="button"
                                  onClick={() => void handleQuickAdjust(item.id, 1)}
                                  aria-label={`Restock one ${item.name}`}
                                  className="w-7 h-7 inline-flex items-center justify-center border border-[#CBD5E1] rounded hover:bg-[#F4F6F9] text-[#142B3B] transition-colors"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {permissions.canManageInventory && (
                                <button
                                  type="button"
                                  onClick={() => openReceiveModal(item.id)}
                                  className="px-2 py-1 text-xs font-medium text-[#15803D] bg-[#F0FDF4] hover:bg-[#DCFCE7] border border-[#BBF7D0] rounded transition-colors"
                                >
                                  Receive
                                </button>
                              )}
                              {permissions.canIssueParts && (
                                <button
                                  type="button"
                                  onClick={() => openIssueModal(item.id)}
                                  disabled={item.quantity === 0}
                                  className="px-2 py-1 text-xs font-medium text-[#142B3B] bg-[#F4F6F9] hover:bg-[#E5E9EF] disabled:opacity-40 border border-[#CBD5E1] rounded transition-colors"
                                >
                                  Issue
                                </button>
                              )}
                              {permissions.canManageInventory && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(item)}
                                    aria-label={`Edit ${item.sku}`}
                                    className="p-1.5 text-[#475569] hover:text-[#142B3B] hover:bg-[#F4F6F9] border border-[#CBD5E1] rounded transition-colors"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(item)}
                                    aria-label={`Delete ${item.sku}`}
                                    className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] border border-[#FECACA] rounded transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Stock Transactions Ledger */
        <>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-4 rounded-lg border border-[#E5E9EF]">
            <div className="flex items-center gap-1 p-1 bg-[#F4F6F9] rounded-md">
              {(["All", "Incoming", "Issued"] as const).map((tab) => {
                const count =
                  tab === "All"
                    ? state.stockTransactions.length
                    : state.stockTransactions.filter((t) => t.type === tab)
                        .length;
                const active = txTypeFilter === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setTxTypeFilter(tab)}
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

            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Search part, work order #, technician..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#142B3B] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#142B3B]"
              />
            </div>
          </div>

          <div className="bg-white rounded-lg border border-[#E5E9EF] overflow-hidden">
            {filteredTransactions.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-[#142B3B]">
                  No stock transactions match your filter
                </p>
                <p className="text-xs text-[#64748B] mt-1">
                  Receive or issue spare parts to log stock movements.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E9EF] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                      <th className="py-3 px-5">Timestamp</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Part</th>
                      <th className="py-3 px-4 text-right">Qty</th>
                      <th className="py-3 px-4 text-right">Balance</th>
                      <th className="py-3 px-4">Work Order / Machine</th>
                      <th className="py-3 px-4">Performed By</th>
                      <th className="py-3 px-5">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E9EF] text-sm">
                    {filteredTransactions.map((tx) => {
                      const isIncoming = tx.type === "Incoming";
                      return (
                        <tr
                          key={tx.id}
                          className="hover:bg-[#F8FAFC] transition-colors"
                        >
                          <td className="py-3 px-5 font-mono text-xs tabular-nums text-[#64748B] whitespace-nowrap">
                            {tx.timestamp}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-2 text-[13px] font-medium ${
                                isIncoming
                                  ? "text-[#15803D]"
                                  : "text-[#B45309]"
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`w-1.5 h-1.5 shrink-0 ${
                                  isIncoming
                                    ? "bg-[#16A34A]"
                                    : "bg-[#D97706]"
                                }`}
                              />
                              <span>{tx.type}</span>
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-[#142B3B]">
                              {tx.partName}
                            </div>
                            <div className="text-xs font-mono text-[#64748B]">
                              {tx.partSku}
                            </div>
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                              isIncoming ? "text-[#15803D]" : "text-[#B45309]"
                            }`}
                          >
                            {isIncoming ? `+${tx.quantity}` : `-${tx.quantity}`}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#334155]">
                            {tx.balanceAfter}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#334155] whitespace-nowrap">
                            {tx.workOrderNumber ? (
                              <div>
                                <span className="font-mono font-medium text-[#142B3B]">
                                  {tx.workOrderNumber}
                                </span>
                                {tx.machine && (
                                  <span className="text-[#64748B]">
                                    {" "}
                                    · {tx.machine}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[#64748B]">
                                {tx.machine || "Warehouse Stock"}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs font-medium text-[#142B3B] whitespace-nowrap">
                            {tx.performedBy}
                          </td>
                          <td className="py-3 px-5 text-xs text-[#64748B] max-w-xs">
                            {tx.note || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Add / Edit Spare Part Modal */}
      {partModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-[#E5E9EF] rounded-lg shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
              <div>
                <h2 className="text-base font-display font-semibold text-[#142B3B]">
                  {partModalMode === "edit"
                    ? `Edit Spare Part · ${editingPart?.sku}`
                    : "Add Spare Part"}
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {partModalMode === "edit"
                    ? "Update supplier, minimum stock threshold, and pricing."
                    : "Unique Part ID is auto-assigned and editable if needed."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPartModalMode(null)}
                className="p-1 text-[#64748B] hover:text-[#142B3B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePart} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Part ID (SKU)
                  </label>
                  <input
                    type="text"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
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
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Part Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="Cabinet Axial Cooling Fan 24V"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Supplier
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Motion Industries"
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Compatible Machine
                  </label>
                  <select
                    value={compatibleMachine}
                    onChange={(e) => setCompatibleMachine(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  >
                    <option value="Universal / Floor Fleet">
                      Universal / Floor Fleet
                    </option>
                    {state.machines.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name} ({m.assetCode})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Min Stock Level
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Unit Price ($)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={unitCostUsd}
                    onChange={(e) => setUnitCostUsd(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E9EF]">
                <button
                  type="button"
                  onClick={() => setPartModalMode(null)}
                  className="px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F4F6F9] rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md"
                >
                  {partModalMode === "edit" ? "Save Changes" : "Save Part"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receive Stock Modal */}
      {receiveModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E9EF] rounded-lg shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
              <div>
                <h2 className="text-base font-display font-semibold text-[#142B3B]">
                  Receive Incoming Stock
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Log supplier shipment and increment bin quantity.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiveModalOpen(false)}
                className="p-1 text-[#64748B] hover:text-[#142B3B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleReceiveSubmit} className="p-5 space-y-4">
              {receiveError && (
                <div className="px-3 py-2 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-md">
                  {receiveError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Spare Part
                </label>
                <select
                  value={receivePartId}
                  onChange={(e) => {
                    setReceivePartId(e.target.value);
                    setReceiveError(null);
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                >
                  {state.inventory.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.sku} · {i.name} (On Hand: {i.quantity})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Incoming Quantity
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={receiveQty}
                    onChange={(e) => {
                      setReceiveQty(e.target.value);
                      setReceiveError(null);
                    }}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Received By
                  </label>
                  <input
                    type="text"
                    value={receiveBy}
                    onChange={(e) => setReceiveBy(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  PO / Delivery Reference
                </label>
                <input
                  type="text"
                  placeholder="PO-8912 · Supplier batch verified"
                  value={receiveNote}
                  onChange={(e) => setReceiveNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E9EF]">
                <button
                  type="button"
                  onClick={() => setReceiveModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F4F6F9] rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md"
                >
                  Confirm Receipt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Issue Parts Modal */}
      {issueModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-[#E5E9EF] rounded-lg shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E9EF]">
              <div>
                <h2 className="text-base font-display font-semibold text-[#142B3B]">
                  Issue Parts for Maintenance
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Deduct stock and attach part usage to a work order.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIssueModalOpen(false)}
                className="p-1 text-[#64748B] hover:text-[#142B3B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleIssueSubmit} className="p-5 space-y-4">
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
                    Available stock: {selectedIssuePart.quantity} unit(s) · Min
                    level: {selectedIssuePart.reorderLevel}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Quantity to Issue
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
                    Issued To
                  </label>
                  <select
                    value={issueBy}
                    onChange={(e) => setIssueBy(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                  >
                    {state.technicians.map((t) => (
                      <option key={t.id} value={t.name}>
                        {t.name}
                      </option>
                    ))}
                    <option value={state.settings.plantManager}>
                      {state.settings.plantManager}
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Linked Work Order
                </label>
                <select
                  value={issueWorkOrderId}
                  onChange={(e) => {
                    const woId = e.target.value;
                    setIssueWorkOrderId(woId);
                    const wo = state.workOrders.find((w) => w.id === woId);
                    if (wo && wo.assignee !== "Unassigned") {
                      setIssueBy(wo.assignee);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                >
                  <option value="">General Maintenance (No Work Order)</option>
                  {activeWorkOrders.map((wo) => (
                    <option key={wo.id} value={wo.id}>
                      {wo.orderNumber} · {wo.machine} · {wo.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Issue Note
                </label>
                <input
                  type="text"
                  placeholder="Replaced worn assembly during scheduled repair"
                  value={issueNote}
                  onChange={(e) => setIssueNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#142B3B]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E9EF]">
                <button
                  type="button"
                  onClick={() => setIssueModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F4F6F9] rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedIssuePart || selectedIssuePart.quantity === 0}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] disabled:opacity-40 rounded-md"
                >
                  Issue Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Part Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white border border-[#E5E9EF] rounded-lg shadow-lg p-5 space-y-4">
            <div>
              <h2 className="text-base font-display font-semibold text-[#142B3B]">
                Delete Spare Part
              </h2>
              <p className="text-sm text-[#64748B] mt-1">
                Remove{" "}
                <strong className="text-[#142B3B]">
                  {deleteTarget.sku} · {deleteTarget.name}
                </strong>{" "}
                from the inventory catalog? Existing stock transaction logs will
                be retained.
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
                  deleteInventoryItem(deleteTarget.id);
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
