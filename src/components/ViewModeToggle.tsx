interface ViewModeToggleProps {
  focusMode: boolean;
  onChange: (focusMode: boolean) => void;
}

export function ViewModeToggle({ focusMode, onChange }: ViewModeToggleProps) {
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/60 p-1 backdrop-blur-xl">
      <button
        onClick={() => onChange(true)}
        className={`rounded-full px-4 py-2 text-sm font-medium transition ${
          focusMode ? "bg-cyan-400/12 text-cyan-100" : "text-slate-300 hover:bg-white/6"
        }`}
      >
        Focus Mode
      </button>
      <button
        onClick={() => onChange(false)}
        className={`rounded-full px-4 py-2 text-sm font-medium transition ${
          !focusMode ? "bg-violet-400/14 text-violet-100" : "text-slate-300 hover:bg-white/6"
        }`}
      >
        Full System View
      </button>
    </div>
  );
}
