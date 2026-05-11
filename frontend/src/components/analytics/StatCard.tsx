import { motion, useMotionValue, useTransform, animate } from "framer-motion";
import { useEffect } from "react";
import clsx from "clsx";
import { type LucideIcon } from "lucide-react";

interface Props {
  label: string;
  value: number | null | undefined;
  suffix?: string;
  delta?: number | null;
  icon: LucideIcon;
  accent?: "primary" | "success" | "warning" | "accent";
  loading?: boolean;
  emptyHint?: string;
}

const ACCENT: Record<NonNullable<Props["accent"]>, string> = {
  primary: "from-primary/40 to-accent/40 text-primary",
  success: "from-success/30 to-success/10 text-success",
  warning: "from-warning/30 to-warning/10 text-warning",
  accent: "from-accent/40 to-primary/30 text-accent",
};

export function StatCard({
  label,
  value,
  suffix,
  delta,
  icon: Icon,
  accent = "primary",
  loading,
  emptyHint,
}: Props) {
  const motionVal = useMotionValue(0);
  const display = useTransform(motionVal, (v) => Math.round(v));

  useEffect(() => {
    const target = typeof value === "number" ? value : 0;
    const controls = animate(motionVal, target, { duration: 0.6, ease: "easeOut" });
    return controls.stop;
  }, [motionVal, value]);

  const isEmpty = value === null || value === undefined;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass relative overflow-hidden p-5"
    >
      <div
        className={clsx(
          "pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gradient-to-br opacity-50 blur-2xl",
          ACCENT[accent].split(" ").slice(0, 2).join(" "),
        )}
      />
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wide text-text-muted">{label}</span>
        <span
          className={clsx(
            "grid h-8 w-8 place-items-center rounded-lg bg-white/5",
            ACCENT[accent].split(" ").pop(),
          )}
        >
          <Icon size={14} />
        </span>
      </div>

      {loading ? (
        <div className="mt-3 h-7 w-16 animate-pulse rounded-md bg-white/5" />
      ) : isEmpty ? (
        <div className="mt-3">
          <div className="stat-num text-text-muted">—</div>
          {emptyHint && (
            <p className="mt-1 text-[11px] text-text-muted">{emptyHint}</p>
          )}
        </div>
      ) : (
        <>
          <div className="mt-3 flex items-baseline gap-1">
            <motion.span className="stat-num">{display}</motion.span>
            {suffix && <span className="text-sm text-text-muted">{suffix}</span>}
          </div>
          {typeof delta === "number" && (
            <div
              className={clsx(
                "mt-1 text-xs",
                delta >= 0 ? "text-success" : "text-danger",
              )}
            >
              {delta >= 0 ? "▲" : "▼"} {Math.abs(delta)}% vs prior window
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}
