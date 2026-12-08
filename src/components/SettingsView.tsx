import React, { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useFactory } from "../context/FactoryContext";

export function SettingsView() {
  const { state, updateSettings, resetDemoData } = useFactory();
  const [facilityName, setFacilityName] = useState(state.settings.facilityName);
  const [plantManager, setPlantManager] = useState(state.settings.plantManager);
  const [shiftSchedule, setShiftSchedule] = useState(
    state.settings.shiftSchedule
  );
  const [hourlyRate, setHourlyRate] = useState(
    String(state.settings.hourlyDowntimeCostUsd)
  );
  const [autoWorkOrder, setAutoWorkOrder] = useState(
    state.settings.autoCreateWorkOrder
  );
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setFacilityName(state.settings.facilityName);
    setPlantManager(state.settings.plantManager);
    setShiftSchedule(state.settings.shiftSchedule);
    setHourlyRate(String(state.settings.hourlyDowntimeCostUsd));
    setAutoWorkOrder(state.settings.autoCreateWorkOrder);
  }, [state.settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      facilityName: facilityName.trim() || state.settings.facilityName,
      plantManager: plantManager.trim() || state.settings.plantManager,
      shiftSchedule: shiftSchedule.trim() || state.settings.shiftSchedule,
      hourlyDowntimeCostUsd: Math.max(50, Number(hourlyRate) || 480),
      autoCreateWorkOrder: autoWorkOrder,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleReset = async () => {
    await resetDemoData();
    setFacilityName("Plant 04 · Midwest Assembly");
    setPlantManager("Shravani Jadhav");
    setShiftSchedule("3 Shifts · 24/6 Continuous");
    setHourlyRate("480");
    setAutoWorkOrder(true);
    setConfirmReset(false);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-display font-bold tracking-tight text-[#142B3B]">
          Settings
        </h1>
        <p className="text-sm text-[#64748B] mt-1">
          Configure facility metadata, downtime cost assumptions, and automation
          defaults.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white p-6 rounded-lg border border-[#E5E9EF] space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              Facility Name
            </label>
            <input
              type="text"
              value={facilityName}
              onChange={(e) => setFacilityName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              Plant Operations Lead
            </label>
            <input
              type="text"
              value={plantManager}
              onChange={(e) => setPlantManager(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              Active Shift Schedule
            </label>
            <input
              type="text"
              value={shiftSchedule}
              onChange={(e) => setShiftSchedule(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              Hourly Downtime Cost (USD / hr)
            </label>
            <input
              type="number"
              min="50"
              step="10"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-md text-[#142B3B] focus:outline-none focus:border-[#142B3B]"
            />
          </div>
        </div>

        <label className="flex items-start gap-3 pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={autoWorkOrder}
            onChange={(e) => setAutoWorkOrder(e.target.checked)}
            className="w-4 h-4 mt-0.5 accent-[#142B3B]"
          />
          <div>
            <span className="text-sm font-medium text-[#142B3B] block">
              Auto-create Work Orders on Breakdown Reports
            </span>
            <span className="text-xs text-[#64748B]">
              Automatically queues a Pending work order whenever an operator logs
              an unplanned breakdown.
            </span>
          </div>
        </label>

        <div className="flex items-center justify-between pt-4 border-t border-[#E5E9EF]">
          <div className="text-xs text-[#15803D] font-medium">
            {savedNotice ? "Settings saved." : ""}
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium text-white bg-[#142B3B] hover:bg-[#1C3B51] rounded-md transition-colors"
          >
            Save Changes
          </button>
        </div>
      </form>

      <section className="bg-white p-6 rounded-lg border border-[#E5E9EF] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-display font-semibold text-[#142B3B]">
            Reset Demo Dataset
          </h2>
          <p className="text-xs text-[#64748B] mt-1">
            Restore all machines, breakdowns, work orders, and inventory to the
            original factory baseline.
          </p>
        </div>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Demo Data</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-3 py-2 text-xs font-medium text-[#475569] hover:bg-[#F4F6F9] rounded-md"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-3 py-2 text-xs font-medium text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-md"
            >
              Confirm Reset
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
