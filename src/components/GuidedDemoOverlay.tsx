interface GuidedDemoOverlayProps {
  active: boolean;
  stepTitle: string;
  message: string;
  currentStep: number;
  totalSteps: number;
  onStop: () => void;
}

export function GuidedDemoOverlay({
  active,
  stepTitle,
  message,
  currentStep,
  totalSteps,
  onStop,
}: GuidedDemoOverlayProps) {
  if (!active) return null;

  const progress = totalSteps ? ((currentStep + 1) / totalSteps) * 100 : 0;

  return (
    <div className="fixed bottom-5 right-5 z-50 w-[min(360px,calc(100vw-2rem))] rounded-3xl border border-cyan-400/25 bg-slate-950/88 p-4 shadow-[0_24px_80px_rgba(3,10,28,0.65)] backdrop-blur-xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-cyan-200/75">Guided demo</p>
          <h3 className="mt-1 text-base font-semibold text-white">{stepTitle}</h3>
        </div>
        <button
          onClick={onStop}
          className="rounded-full border border-white/12 bg-white/6 px-3 py-1 text-xs font-medium text-slate-200 transition hover:bg-white/10"
        >
          Stop
        </button>
      </div>

      <p className="mt-2 text-sm leading-6 text-slate-300">{message}</p>

      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between text-[11px] uppercase tracking-[0.22em] text-slate-400">
          <span>
            Step {Math.min(currentStep + 1, totalSteps)} / {totalSteps}
          </span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-white/8">
          <div
            className="h-full rounded-full bg-[linear-gradient(90deg,rgba(34,211,238,0.9),rgba(99,102,241,0.85),rgba(217,70,239,0.8))] transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
}
