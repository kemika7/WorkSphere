import { useMemo } from "react";
import clsx from "clsx";

import { Card } from "../ui/Card";

export interface HeatmapPoint {
  date: string;
  commits: number;
  prs: number;
  total: number;
}

interface Props {
  data: HeatmapPoint[];
  weeks?: number;
}

const WEEK_LABELS = ["Mon", "Wed", "Fri"];

export function ActivityHeatmap({ data, weeks = 13 }: Props) {
  const cells = useMemo(() => buildGrid(data, weeks), [data, weeks]);
  const max = Math.max(1, ...cells.flat().map((c) => c?.total ?? 0));

  return (
    <Card title="Activity heatmap" subtitle="GitHub commits + pull requests">
      <div className="flex gap-2">
        <div className="grid grid-rows-7 gap-1 pt-4 text-[10px] text-text-muted">
          {WEEK_LABELS.map((l, i) => (
            <span key={l} className="row-span-2" style={{ marginTop: i === 0 ? 0 : -2 }}>
              {l}
            </span>
          ))}
        </div>
        <div className="flex-1 overflow-x-auto pb-1">
          <div className="grid grid-flow-col grid-rows-7 gap-1">
            {cells.flatMap((week, w) =>
              week.map((cell, d) => (
                <div
                  key={`${w}-${d}`}
                  title={cell ? `${cell.date}: ${cell.total} events` : ""}
                  className={clsx(
                    "h-3 w-3 rounded-[3px]",
                    cell ? heatColor(cell.total, max) : "bg-white/[0.03]",
                  )}
                />
              )),
            )}
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 text-[11px] text-text-muted">
        <span>less</span>
        {[0.05, 0.25, 0.5, 0.75, 1].map((level) => (
          <span
            key={level}
            className={clsx("h-3 w-3 rounded-[3px]", heatColor(level * max, max))}
          />
        ))}
        <span>more</span>
      </div>
    </Card>
  );
}

function buildGrid(data: HeatmapPoint[], weeks: number): (HeatmapPoint | null)[][] {
  const byDate = new Map(data.map((p) => [p.date, p]));
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const start = new Date(today);
  start.setDate(start.getDate() - (weeks * 7 - 1));
  const dow = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - dow);

  const grid: (HeatmapPoint | null)[][] = [];
  const cursor = new Date(start);
  for (let w = 0; w < weeks + 1; w++) {
    const week: (HeatmapPoint | null)[] = [];
    for (let d = 0; d < 7; d++) {
      const key = cursor.toISOString().slice(0, 10);
      const cell = cursor > today ? null : byDate.get(key) ?? { date: key, commits: 0, prs: 0, total: 0 };
      week.push(cell);
      cursor.setDate(cursor.getDate() + 1);
    }
    grid.push(week);
  }
  return grid;
}

function heatColor(value: number, max: number): string {
  if (!value) return "bg-white/[0.05]";
  const ratio = value / max;
  if (ratio < 0.25) return "bg-primary/25";
  if (ratio < 0.5) return "bg-primary/45";
  if (ratio < 0.75) return "bg-primary/65";
  return "bg-primary/90";
}
