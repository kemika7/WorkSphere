import { useMemo } from "react";
import { Activity } from "lucide-react";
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
import { EmptyState } from "../ui/EmptyState";
import { TimeframePicker } from "./TimeframePicker";
import type { ProjectTrendPoint } from "../../types";

interface Props {
  trend: ProjectTrendPoint[] | undefined;
  days: number;
  loading?: boolean;
  emptyHint?: string;
}

function formatLabel(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function ProductivityChart({ trend, days, loading, emptyHint }: Props) {
  const data = useMemo(
    () =>
      (trend ?? []).map((p) => ({
        label: formatLabel(p.date),
        completed: p.completed,
        commits: p.commits,
      })),
    [trend],
  );

  const totalActivity = data.reduce(
    (sum, p) => sum + p.completed + p.commits,
    0,
  );

  return (
    <Card
      title="Productivity"
      subtitle={`Last ${days} days`}
      action={<TimeframePicker />}
    >
      <div className="h-64">
        {loading ? (
          <div className="h-full animate-pulse rounded-xl bg-white/[0.04]" />
        ) : totalActivity === 0 ? (
          <EmptyState
            icon={Activity}
            title="No activity yet"
            description={
              emptyHint ?? "Complete tasks or sync commits to start charting velocity."
            }
            size="lg"
          />
        ) : (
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
        )}
      </div>
    </Card>
  );
}
