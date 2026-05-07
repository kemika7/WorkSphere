import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card } from "../ui/Card";
import type { GitEvent, Task } from "../../types";

interface Props {
  tasks: Task[];
  git: GitEvent[];
}

function bucketLast14Days<T>(items: T[], dateOf: (t: T) => Date) {
  const days: { date: Date; key: string; label: string; count: number }[] = [];
  const today = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(today);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    days.push({
      date: d,
      key: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString(undefined, { weekday: "short" }),
      count: 0,
    });
  }
  const byKey = new Map(days.map((d) => [d.key, d]));
  for (const it of items) {
    const k = dateOf(it).toISOString().slice(0, 10);
    const day = byKey.get(k);
    if (day) day.count += 1;
  }
  return days;
}

export function ProductivityChart({ tasks, git }: Props) {
  const data = useMemo(() => {
    const completedDays = bucketLast14Days(
      tasks.filter((t) => t.status === "done"),
      (t) => new Date(t.updated_at),
    );
    const commitDays = bucketLast14Days(
      git.filter((g) => g.type === "commit"),
      (g) => new Date(g.occurred_at),
    );
    return completedDays.map((d, i) => ({
      label: d.label,
      completed: d.count,
      commits: commitDays[i]?.count ?? 0,
    }));
  }, [tasks, git]);

  return (
    <Card title="Productivity" subtitle="Last 14 days">
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="gComplete" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4F7CFF" stopOpacity={0.6} />
                <stop offset="100%" stopColor="#4F7CFF" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="gCommits" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22D3EE" stopOpacity={0.5} />
                <stop offset="100%" stopColor="#22D3EE" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#1f2a44" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
            <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} width={28} />
            <Tooltip
              cursor={{ stroke: "#4F7CFF", strokeOpacity: 0.2 }}
              contentStyle={{
                background: "#111A2E",
                border: "1px solid rgba(255,255,255,0.06)",
                borderRadius: 12,
                fontSize: 12,
              }}
            />
            <Area
              type="monotone"
              dataKey="completed"
              stroke="#4F7CFF"
              strokeWidth={2}
              fill="url(#gComplete)"
              name="Completed"
            />
            <Area
              type="monotone"
              dataKey="commits"
              stroke="#22D3EE"
              strokeWidth={2}
              fill="url(#gCommits)"
              name="Commits"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
