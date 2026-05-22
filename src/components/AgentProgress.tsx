"use client";

import { Bot, CheckCircle2, CircleDashed, Route } from "lucide-react";

export interface AgentStep {
  id: "analyst" | "grid" | "strategy";
  title: string;
  subtitle: string;
  status: "pending" | "in_progress" | "complete";
  detail: string;
}

interface AgentProgressProps {
  steps: AgentStep[];
  compact?: boolean;
  fullHeight?: boolean;
}

export function AgentProgress({ steps, compact = false, fullHeight = false }: AgentProgressProps) {
  return (
    <section
      className={`rounded-[28px] border border-white/10 bg-slate-950/60 shadow-[0_22px_70px_-34px_rgba(3,10,28,0.72)] backdrop-blur-xl ${
        compact ? "p-4 md:p-5" : "p-6 md:p-8"
      } ${fullHeight ? "h-full" : ""}`}
    >
      <div className={`flex items-center gap-3 ${compact ? "mb-3" : "mb-5"}`}>
        <div className={`rounded-xl bg-cyan-400/10 text-cyan-200 ${compact ? "p-1.5" : "p-2"}`}>
          <Route className={compact ? "h-4 w-4" : "h-5 w-5"} />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-cyan-200/80">Agentic workflow</p>
          <h3 className={`font-semibold text-white ${compact ? "text-base" : "text-lg"}`}>
            Proof engine orchestration
          </h3>
        </div>
      </div>

      <div className={compact ? "space-y-2.5" : "space-y-4"}>
        {steps.map((step, idx) => (
          <div
            key={step.id}
            className={`rounded-2xl border transition-all ${compact ? "p-3" : "p-4"} ${
              step.status === "complete"
                ? "border-emerald-400/20 bg-emerald-400/8"
                : step.status === "in_progress"
                  ? "border-cyan-400/25 bg-cyan-400/8"
                  : "border-white/8 bg-white/4"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`mt-0.5 rounded-full p-1.5 ${
                    step.status === "complete"
                      ? "bg-emerald-400/15 text-emerald-200"
                      : step.status === "in_progress"
                        ? "bg-cyan-400/15 text-cyan-200"
                        : "bg-white/8 text-slate-400"
                  }`}
                >
                  {step.status === "complete" ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : step.status === "in_progress" ? (
                    <Bot className="h-4 w-4 animate-pulse" />
                  ) : (
                    <CircleDashed className="h-4 w-4" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Agent {idx + 1}</p>
                  <h4 className={`font-semibold text-white ${compact ? "text-sm" : "text-base"}`}>{step.title}</h4>
                  <p className={`${compact ? "text-xs" : "text-sm"} text-slate-400`}>{step.subtitle}</p>
                </div>
              </div>
              <span
                className={`rounded-full font-medium ${compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"} ${
                  step.status === "complete"
                    ? "bg-emerald-400/12 text-emerald-100"
                    : step.status === "in_progress"
                      ? "bg-cyan-400/12 text-cyan-100"
                      : "bg-white/8 text-slate-400"
                }`}
              >
                {step.status === "complete"
                  ? "Completed"
                  : step.status === "in_progress"
                    ? "In progress"
                    : "Queued"}
              </span>
            </div>
            <p className={`mt-2 ${compact ? "text-xs" : "text-sm"} text-slate-300`}>{step.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
