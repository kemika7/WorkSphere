import clsx from "clsx";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

import { Card } from "../ui/Card";
import type { TeamScore } from "../../types";

const TREND_ICON = {
  improving: { icon: ArrowUpRight, className: "text-success" },
  stable: { icon: Minus, className: "text-text-muted" },
  declining: { icon: ArrowDownRight, className: "text-danger" },
} as const;

export function TeamPanel({ scores }: { scores: TeamScore[] }) {
  return (
    <Card title="Team" subtitle="Live activity & contribution scores">
      <ul className="divide-y divide-white/5">
        {scores.slice(0, 6).map((s) => {
          const Icon = TREND_ICON[s.trend].icon;
          const initials = s.name
            .split(" ")
            .map((p) => p[0])
            .slice(0, 2)
            .join("")
            .toUpperCase();
          return (
            <li key={s.user_id} className="flex items-center gap-3 py-3">
              <div className="relative">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary-grad text-xs font-semibold">
                  {initials}
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-success" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{s.name}</div>
                <div className="truncate text-xs text-text-muted">{s.title ?? "Member"}</div>
              </div>
              <div className="text-right">
                <div className="font-mono text-sm">{s.productivity.toFixed(0)}</div>
                <div
                  className={clsx(
                    "flex items-center justify-end gap-1 text-[11px]",
                    TREND_ICON[s.trend].className,
                  )}
                >
                  <Icon size={12} />
                  {s.trend}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
