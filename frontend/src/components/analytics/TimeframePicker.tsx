import clsx from "clsx";

import { TIMEFRAMES, useProjectStore, type TimeframeDays } from "../../store/project";

const LABELS: Record<TimeframeDays, string> = {
  7: "7d",
  14: "14d",
  30: "30d",
  90: "90d",
};

export function TimeframePicker({ className }: { className?: string }) {
  const value = useProjectStore((s) => s.timeframeDays);
  const set = useProjectStore((s) => s.setTimeframe);

  return (
    <div
      className={clsx(
        "inline-flex items-center gap-0.5 rounded-xl border border-white/5 bg-surface/60 p-0.5",
        className,
      )}
      role="tablist"
      aria-label="Timeframe"
    >
      {TIMEFRAMES.map((d) => (
        <button
          key={d}
          type="button"
          role="tab"
          aria-selected={value === d}
          onClick={() => set(d)}
          className={clsx(
            "rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors",
            value === d
              ? "bg-primary/20 text-primary"
              : "text-text-muted hover:text-text",
          )}
        >
          {LABELS[d]}
        </button>
      ))}
    </div>
  );
}
