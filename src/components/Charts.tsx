import { useState } from "react";
import { MonthlyDowntime } from "../types/factory";

interface BarDatum {
  label: string;
  value: number;
  color: string;
}

export function MonthlyDowntimeChart({ data }: { data: MonthlyDowntime[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxVal = Math.max(...data.map((d) => d.hours), 30);
  const yCeiling = Math.ceil(maxVal / 10) * 10;
  const ticks = [0, Math.round(yCeiling / 2), yCeiling];

  const width = 460;
  const height = 220;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 30;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const slotW = chartW / Math.max(data.length, 1);
  const barW = Math.min(38, slotW * 0.56);

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Monthly downtime hours bar chart"
      >
        {ticks.map((tick) => {
          const y = padTop + chartH - (tick / yCeiling) * chartH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="#E5E9EF"
                strokeDasharray={tick === 0 ? undefined : "3 3"}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-[#64748B] text-[11px] font-mono tabular-nums"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {data.map((item, idx) => {
          const barH = Math.max(2, (item.hours / yCeiling) * chartH);
          const x = padLeft + idx * slotW + (slotW - barW) / 2;
          const y = padTop + chartH - barH;
          const isHovered = hoveredIdx === idx;
          const ratio = item.hours / maxVal;
          const fill =
            ratio >= 0.85
              ? "#142B3B"
              : ratio >= 0.65
                ? "#234964"
                : "#4A7494";

          return (
            <g
              key={item.month}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={3}
                fill={isHovered ? "#0E202C" : fill}
                className="transition-colors duration-150"
              />
              <text
                x={x + barW / 2}
                y={y - 6}
                textAnchor="middle"
                className={`text-[11px] font-mono tabular-nums transition-opacity duration-150 ${
                  isHovered ? "fill-[#142B3B] font-semibold opacity-100" : "fill-[#64748B] opacity-90"
                }`}
              >
                {item.hours}h
              </text>
              <text
                x={x + barW / 2}
                y={height - 8}
                textAnchor="middle"
                className="fill-[#64748B] text-[11px] font-medium"
              >
                {item.month}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function MachineStatusBarChart({
  data,
  onSelectStatus,
}: {
  data: BarDatum[];
  onSelectStatus?: (status: string) => void;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxVal = Math.max(...data.map((d) => d.value), 4);
  const yCeiling = Math.max(4, Math.ceil(maxVal / 2) * 2);
  const ticks = [0, Math.round(yCeiling / 2), yCeiling];

  const width = 460;
  const height = 220;
  const padLeft = 32;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 30;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const slotW = chartW / Math.max(data.length, 1);
  const barW = Math.min(54, slotW * 0.44);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto overflow-visible"
      role="img"
      aria-label="Machine status count bar chart"
    >
      {ticks.map((tick) => {
        const y = padTop + chartH - (tick / yCeiling) * chartH;
        return (
          <g key={tick}>
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={y}
              y2={y}
              stroke="#E5E9EF"
              strokeDasharray={tick === 0 ? undefined : "3 3"}
            />
            <text
              x={padLeft - 8}
              y={y + 4}
              textAnchor="end"
              className="fill-[#64748B] text-[11px] font-mono tabular-nums"
            >
              {tick}
            </text>
          </g>
        );
      })}

      {data.map((item, idx) => {
        const barH = item.value === 0 ? 2 : (item.value / yCeiling) * chartH;
        const x = padLeft + idx * slotW + (slotW - barW) / 2;
        const y = padTop + chartH - barH;
        const isHovered = hoveredIdx === idx;

        return (
          <g
            key={item.label}
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            onClick={() => onSelectStatus?.(item.label)}
            className="cursor-pointer"
          >
            <rect
              x={x}
              y={y}
              width={barW}
              height={barH}
              rx={3}
              fill={item.color}
              opacity={isHovered ? 1 : 0.88}
              className="transition-opacity duration-150"
            />
            <text
              x={x + barW / 2}
              y={y - 6}
              textAnchor="middle"
              className="fill-[#142B3B] text-[12px] font-mono font-semibold tabular-nums"
            >
              {item.value}
            </text>
            <text
              x={x + barW / 2}
              y={height - 8}
              textAnchor="middle"
              className="fill-[#475569] text-[12px] font-medium"
            >
              {item.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export function DonutChart({
  slices,
  centerLabel,
}: {
  slices: DonutSlice[];
  centerLabel: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const radius = 64;
  const strokeWidth = 24;
  const circumference = 2 * Math.PI * radius;

  let cumulativeFraction = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-6 py-2">
      <div className="relative w-[176px] h-[176px] shrink-0">
        <svg viewBox="0 0 176 176" className="w-full h-full -rotate-90">
          <circle
            cx={88}
            cy={88}
            r={radius}
            fill="none"
            stroke="#EEF2F6"
            strokeWidth={strokeWidth}
          />
          {total > 0 &&
            slices.map((slice, idx) => {
              const fraction = slice.value / total;
              const dash = fraction * circumference;
              const gap = circumference - dash;
              const offset = -cumulativeFraction * circumference;
              cumulativeFraction += fraction;
              const isHovered = hoveredIdx === idx;

              return (
                <circle
                  key={slice.label}
                  cx={88}
                  cy={88}
                  r={radius}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={isHovered ? strokeWidth + 3 : strokeWidth}
                  strokeDasharray={`${dash} ${gap}`}
                  strokeDashoffset={offset}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer transition-all duration-150"
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-2xl font-display font-bold text-[#142B3B] font-mono tabular-nums">
            {hoveredIdx !== null ? slices[hoveredIdx].value : total}
          </span>
          <span className="text-[11px] text-[#64748B] font-medium">
            {hoveredIdx !== null ? slices[hoveredIdx].label : centerLabel}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full divide-y divide-[#EEF2F6]">
        {slices.map((slice, idx) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          const isHovered = hoveredIdx === idx;
          return (
            <div
              key={slice.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`flex items-center justify-between py-2 px-2 rounded transition-colors cursor-default ${
                isHovered ? "bg-[#F4F6F9]" : ""
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 shrink-0"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="text-sm text-[#142B3B] font-medium">
                  {slice.label}
                </span>
              </div>
              <div className="flex items-center gap-3 font-mono tabular-nums text-xs">
                <span className="font-semibold text-[#142B3B]">
                  {slice.value}
                </span>
                <span className="text-[#64748B] w-9 text-right">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface TechnicianPerformanceDatum {
  name: string;
  role: string;
  completed: number;
  inProgress: number;
  pending: number;
  total: number;
  completionRatePct: number;
}

export function TechnicianPerformanceChart({
  data,
}: {
  data: TechnicianPerformanceDatum[];
}) {
  const [hoveredName, setHoveredName] = useState<string | null>(null);
  const maxTotal = Math.max(...data.map((d) => d.total), 1);

  if (data.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-[#64748B]">
        No technician workload records available.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-xs text-[#64748B] pb-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-[#16A34A] inline-block" />
          Completed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-[#2B5B7E] inline-block" />
          In Progress
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-[#D97706] inline-block" />
          Pending
        </span>
      </div>

      <div className="space-y-2.5">
        {data.map((tech) => {
          const isHovered = hoveredName === tech.name;
          const completedW = (tech.completed / maxTotal) * 100;
          const inProgW = (tech.inProgress / maxTotal) * 100;
          const pendingW = (tech.pending / maxTotal) * 100;

          return (
            <div
              key={tech.name}
              onMouseEnter={() => setHoveredName(tech.name)}
              onMouseLeave={() => setHoveredName(null)}
              className={`p-2 -mx-2 rounded transition-colors ${
                isHovered ? "bg-[#F4F6F9]" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                <div className="min-w-0">
                  <span className="font-semibold text-[#142B3B]">
                    {tech.name}
                  </span>
                  <span className="text-[#64748B] ml-2 hidden sm:inline">
                    {tech.role}
                  </span>
                </div>
                <div className="font-mono tabular-nums text-[#334155] shrink-0">
                  <span className="font-semibold text-[#15803D]">
                    {tech.completed}
                  </span>
                  /{tech.total} done ({tech.completionRatePct}%)
                </div>
              </div>

              <div className="w-full h-3 bg-[#EEF2F6] rounded-sm overflow-hidden flex">
                {tech.completed > 0 && (
                  <div
                    style={{ width: `${completedW}%` }}
                    className="h-full bg-[#16A34A] transition-all duration-150"
                    title={`Completed: ${tech.completed}`}
                  />
                )}
                {tech.inProgress > 0 && (
                  <div
                    style={{ width: `${inProgW}%` }}
                    className="h-full bg-[#2B5B7E] transition-all duration-150"
                    title={`In Progress: ${tech.inProgress}`}
                  />
                )}
                {tech.pending > 0 && (
                  <div
                    style={{ width: `${pendingW}%` }}
                    className="h-full bg-[#D97706] transition-all duration-150"
                    title={`Pending: ${tech.pending}`}
                  />
                )}
              </div>

              {isHovered && (
                <div className="mt-1.5 flex items-center gap-4 text-[11px] font-mono tabular-nums text-[#475569]">
                  <span>Completed: {tech.completed}</span>
                  <span>In Progress: {tech.inProgress}</span>
                  <span>Pending: {tech.pending}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface PartConsumptionDatum {
  partSku: string;
  partName: string;
  unitsIssued: number;
  totalCostUsd: number;
}

export function SparePartsConsumptionChart({
  data,
}: {
  data: PartConsumptionDatum[];
}) {
  const [metric, setMetric] = useState<"units" | "cost">("units");
  const [hoveredSku, setHoveredSku] = useState<string | null>(null);

  const sorted = [...data].sort((a, b) =>
    metric === "units"
      ? b.unitsIssued - a.unitsIssued
      : b.totalCostUsd - a.totalCostUsd
  );

  const maxVal = Math.max(
    ...sorted.map((d) => (metric === "units" ? d.unitsIssued : d.totalCostUsd)),
    1
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-[#64748B]">
          Click toggle to switch between units issued and spend
        </span>
        <div className="flex items-center gap-1 p-0.5 bg-[#F4F6F9] rounded border border-[#E5E9EF]">
          <button
            type="button"
            onClick={() => setMetric("units")}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
              metric === "units"
                ? "bg-white text-[#142B3B] shadow-xs"
                : "text-[#64748B] hover:text-[#142B3B]"
            }`}
          >
            Units
          </button>
          <button
            type="button"
            onClick={() => setMetric("cost")}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
              metric === "cost"
                ? "bg-white text-[#142B3B] shadow-xs"
                : "text-[#64748B] hover:text-[#142B3B]"
            }`}
          >
            Cost ($)
          </button>
        </div>
      </div>

      {sorted.length === 0 ? (
        <div className="py-8 text-center text-xs text-[#64748B]">
          No spare parts have been issued yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {sorted.slice(0, 7).map((item) => {
            const val = metric === "units" ? item.unitsIssued : item.totalCostUsd;
            const pct = Math.max(6, Math.round((val / maxVal) * 100));
            const isHovered = hoveredSku === item.partSku;

            return (
              <div
                key={item.partSku}
                onMouseEnter={() => setHoveredSku(item.partSku)}
                onMouseLeave={() => setHoveredSku(null)}
                className={`p-2 -mx-2 rounded transition-colors ${
                  isHovered ? "bg-[#F4F6F9]" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs mb-1">
                  <div className="min-w-0 truncate">
                    <span className="font-mono font-medium text-[#142B3B]">
                      {item.partSku}
                    </span>
                    <span className="text-[#475569] ml-2">{item.partName}</span>
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-[#142B3B] shrink-0">
                    {metric === "units"
                      ? `${item.unitsIssued} units`
                      : `$${item.totalCostUsd.toLocaleString()}`}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-[#EEF2F6] rounded-sm overflow-hidden">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full transition-all duration-150 ${
                      isHovered ? "bg-[#0E202C]" : "bg-[#234964]"
                    }`}
                  />
                </div>
                {isHovered && (
                  <div className="mt-1 text-[11px] font-mono tabular-nums text-[#64748B]">
                    {item.unitsIssued} unit(s) issued · Total value $
                    {item.totalCostUsd.toLocaleString()}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

