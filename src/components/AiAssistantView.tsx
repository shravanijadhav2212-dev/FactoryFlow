import React, { useState } from "react";
import { Bot, RotateCcw, Send, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useFactory } from "../context/FactoryContext";
import { apiFetch } from "../utils/apiClient";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

const SUGGESTED_PROMPTS = [
  "Diagnose current open breakdowns and recommend immediate triage steps.",
  "Which pending work orders should be prioritized first based on machine status?",
  "Summarize low-stock spare parts and affected equipment.",
  "Identify production bottlenecks or halted batches across our lines.",
];

export function AiAssistantView() {
  const { isDemoMode } = useAuth();
  const { state, kpis } = useFactory();
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const stamp = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    setMessages((prev) => [
      ...prev,
      {
        id: `msg-u-${Date.now()}`,
        role: "user",
        content: trimmed,
        timestamp: stamp,
      },
    ]);
    setInput("");
    setError(null);
    setLoading(true);

    try {
      const demoContext = isDemoMode
        ? {
            facility: state.settings,
            machines: state.machines,
            openBreakdowns: state.breakdowns.filter(
              (b) => b.status !== "Resolved"
            ),
            pendingWorkOrders: state.workOrders.filter(
              (w) => w.status !== "Completed"
            ),
            lowStockParts: state.inventory.filter(
              (i) => i.quantity <= i.reorderLevel
            ),
            productionRuns: state.productionRuns,
            maintenanceSchedules: state.maintenanceSchedules,
          }
        : undefined;

      const res = await apiFetch<{ reply: string; model?: string }>(
        "/api/ai/diagnose",
        {
          method: "POST",
          body: JSON.stringify({
            prompt: trimmed,
            demoMode: isDemoMode,
            demoContext,
          }),
        }
      );

      setMessages((prev) => [
        ...prev,
        {
          id: `msg-a-${Date.now()}`,
          role: "assistant",
          content: res.reply,
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to reach the AI diagnostic service."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-display font-bold tracking-tight text-[#142B3B]">
            AI Maintenance Assistant
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Ask operational, troubleshooting, inventory, or scheduling questions
            grounded in your live plant state.
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setError(null);
            }}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#475569] bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear Thread</span>
          </button>
        )}
      </div>

      {/* Live Plant Context Strip */}
      <div className="bg-white p-4 rounded-lg border border-[#E5E9EF] grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
        <div>
          <span className="text-[#64748B] block">Running Fleet</span>
          <span className="font-mono tabular-nums font-semibold text-sm text-[#142B3B]">
            {kpis.runningMachines} / {kpis.totalMachines}
          </span>
        </div>
        <div>
          <span className="text-[#64748B] block">Open Breakdowns</span>
          <span className="font-mono tabular-nums font-semibold text-sm text-[#B91C1C]">
            {kpis.openBreakdowns}
          </span>
        </div>
        <div>
          <span className="text-[#64748B] block">Pending Work Orders</span>
          <span className="font-mono tabular-nums font-semibold text-sm text-[#B45309]">
            {kpis.pendingWorkOrders}
          </span>
        </div>
        <div>
          <span className="text-[#64748B] block">Low-Stock SKUs</span>
          <span className="font-mono tabular-nums font-semibold text-sm text-[#142B3B]">
            {kpis.lowStockItems}
          </span>
        </div>
      </div>

      {/* Diagnostic Chat Surface */}
      <section className="bg-white rounded-lg border border-[#E5E9EF] flex flex-col min-h-[420px]">
        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[520px]">
          {messages.length === 0 ? (
            <div className="py-6 space-y-5">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-md bg-[#EBF1F6] flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4 text-[#142B3B]" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#142B3B]">
                    Ready for Plant Diagnostics
                  </h2>
                  <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                    Select a quick diagnostic prompt below or ask any question
                    about machine faults, maintenance backlog, production runs,
                    or spare parts replenishment.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SUGGESTED_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={loading}
                    onClick={() => void sendPrompt(q)}
                    className="text-left p-3 text-xs text-[#142B3B] bg-[#F8FAFC] hover:bg-[#EBF1F6] border border-[#E5E9EF] rounded-md transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex items-start gap-3 ${
                  m.role === "user" ? "justify-end" : ""
                }`}
              >
                {m.role === "assistant" && (
                  <div className="w-7 h-7 rounded-md bg-[#142B3B] text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] rounded-lg px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-[#142B3B] text-white"
                      : "bg-[#F8FAFC] border border-[#E5E9EF] text-[#142B3B]"
                  }`}
                >
                  <div>{m.content}</div>
                  <div
                    className={`mt-1.5 text-[11px] font-mono ${
                      m.role === "user" ? "text-slate-300" : "text-[#64748B]"
                    }`}
                  >
                    {m.timestamp}
                  </div>
                </div>
                {m.role === "user" && (
                  <div className="w-7 h-7 rounded-md bg-[#EBF1F6] text-[#142B3B] flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            ))
          )}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <Bot className="w-4 h-4 text-[#234964]" />
              <span>Analyzing live plant records...</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="px-4 py-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-md"
            >
              {error}
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-[#E5E9EF] flex items-center gap-3 bg-[#F8FAFC]"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about breakdowns, work orders, parts, or production..."
            disabled={loading}
            className="flex-1 px-3.5 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#142B3B] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#142B3B]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>Ask AI</span>
          </button>
        </form>
      </section>
    </div>
  );
}
