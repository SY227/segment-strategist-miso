"use client";

import type { FrequencyBand, RecencyBand, SegmentCell } from "@/types/segmentation";
import { formatPct } from "@/lib/segmentation";

const RECENCY_ORDER: RecencyBand[] = ["Recent", "Not Recent", "Dormant"];
const FREQUENCY_ORDER: FrequencyBand[] = ["High Frequency", "Medium Frequency", "Low Frequency"];

const moneyTone: Record<SegmentCell["monetaryBand"], string> = {
  High: "bg-cyan-400/12 text-cyan-100 border border-cyan-400/20",
  Medium: "bg-indigo-400/12 text-indigo-100 border border-indigo-400/20",
  Low: "bg-white/8 text-slate-300 border border-white/10",
};

interface SegmentationMatrixProps {
  cells: SegmentCell[];
  selectedKey: string;
  onSelect: (key: string) => void;
}

export function SegmentationMatrix({ cells, selectedKey, onSelect }: SegmentationMatrixProps) {
  const map = new Map(cells.map((cell) => [cell.key, cell]));

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[760px] rounded-[26px] border border-white/10 bg-slate-950/50 p-4 shadow-[0_18px_44px_-28px_rgba(3,10,28,0.72)] backdrop-blur-xl">
        <div className="mb-3 grid grid-cols-[210px_repeat(3,minmax(0,1fr))] gap-2 px-1">
          <div />
          {FREQUENCY_ORDER.map((frequency) => (
            <div key={frequency} className="rounded-xl border border-white/8 bg-white/6 p-3 text-center">
              <p className="text-sm font-semibold text-white">{frequency}</p>
            </div>
          ))}
        </div>

        <div className="space-y-2">
          {RECENCY_ORDER.map((recency) => (
            <div key={recency} className="grid grid-cols-[210px_repeat(3,minmax(0,1fr))] gap-2">
              <div className="flex items-center rounded-xl border border-white/8 bg-white/5 px-3 py-4">
                <p className="text-sm font-semibold text-slate-200">{recency}</p>
              </div>

              {FREQUENCY_ORDER.map((frequency) => {
                const key = `${recency}|${frequency}`;
                const cell = map.get(key);

                if (!cell) {
                  return <div key={key} className="rounded-xl border border-white/8 bg-white/5 p-4" />;
                }

                const isSelected = selectedKey === key;

                return (
                  <button
                    key={key}
                    onClick={() => onSelect(key)}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      isSelected
                        ? "border-cyan-400/35 bg-cyan-400/10 shadow-[0_12px_28px_-18px_rgba(34,211,238,0.6)]"
                        : "border-white/8 bg-white/4 hover:border-cyan-400/25 hover:bg-cyan-400/6"
                    }`}
                  >
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-white">{cell.label}</p>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${moneyTone[cell.monetaryBand]}`}>
                        M {cell.monetaryBand}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{cell.customerCount.toLocaleString()} customers</p>
                    <p className="text-xs text-slate-500">{formatPct(cell.revenueShare)} revenue share</p>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
