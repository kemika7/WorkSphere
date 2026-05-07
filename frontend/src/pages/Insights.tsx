import { useMutation, useQuery } from "@tanstack/react-query";
import { Brain, RefreshCw } from "lucide-react";
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { ActivityHeatmap, type HeatmapPoint } from "../components/analytics/ActivityHeatmap";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { api } from "../lib/api";
import { useAuthStore } from "../store/auth";
import type { TeamScore } from "../types";

interface WeeklySummary {
  user_id: string;
  summary: string;
  highlights: string[];
  delta_productivity: number;
  score: { productivity: number; collaboration: number; efficiency: number };
}

interface ScoreRow {
  period_end: string;
  productivity: number;
  collaboration: number;
  efficiency: number;
  burnout_risk: number;
  trend: string;
}

interface Prediction {
  trend: string;
  source: "heuristic" | "xgboost";
  forecast: { predicted_productivity: number; source: string } | null;
}

export default function Insights() {
  const role = useAuthStore((s) => s.user?.role);
  const isAdmin = role === "owner" || role === "admin";

  const heat = useQuery({
    queryKey: ["ai", "heatmap", "me"],
    queryFn: () => api.get<HeatmapPoint[]>("/ai/heatmap?scope=me&days=120"),
  });
  const summary = useQuery({
    queryKey: ["ai", "summary", "me"],
    queryFn: () => api.get<WeeklySummary>("/ai/summary/weekly"),
  });
  const burnout = useQuery({
    queryKey: ["ai", "burnout"],
    queryFn: () => api.get<TeamScore[]>("/ai/burnout"),
  });
  const history = useQuery({
    queryKey: ["ai", "history", "me"],
    queryFn: () => api.get<ScoreRow[]>("/ai/history/me?weeks=12"),
  });
  const predict = useQuery({
    queryKey: ["ai", "predict", "me"],
    queryFn: () => api.get<Prediction>("/ai/predict/me"),
  });

  const snapshot = useMutation({
    mutationFn: () => api.post("/ai/snapshot/run"),
    onSuccess: () => {
      history.refetch();
      summary.refetch();
    },
  });
  const train = useMutation({
    mutationFn: () => api.post<{ trained: boolean; reason?: string; trend_accuracy?: number }>("/ai/train"),
  });

  const historyData = (history.data ?? []).map((r) => ({
    label: new Date(r.period_end).toLocaleDateString(undefined, { month: "short", day: "2-digit" }),
    productivity: r.productivity,
    collaboration: r.collaboration,
    efficiency: r.efficiency,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">AI Insights</h1>
          <p className="text-sm text-text-muted">
            Heuristic v1 today; XGBoost takes over once enough weekly snapshots exist.
          </p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => snapshot.mutate()}
              disabled={snapshot.isPending}
            >
              <RefreshCw size={14} className={snapshot.isPending ? "animate-spin" : ""} />
              Snapshot week
            </Button>
            <Button size="sm" onClick={() => train.mutate()} disabled={train.isPending}>
              <Brain size={14} />
              {train.isPending ? "Training…" : "Train models"}
            </Button>
          </div>
        )}
      </div>

      {train.data && (
        <div className="glass-card text-sm">
          {train.data.trained ? (
            <span className="text-success">
              Models trained · trend acc {((train.data.trend_accuracy ?? 0) * 100).toFixed(1)}%
            </span>
          ) : (
            <span className="text-text-muted">Skipped: {train.data.reason}</span>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2 space-y-4">
          <ActivityHeatmap data={heat.data ?? []} weeks={17} />

          <Card title="Score history" subtitle="Last 12 weekly snapshots">
            <div className="h-64">
              {historyData.length === 0 ? (
                <div className="grid h-full place-items-center text-sm text-text-muted">
                  No snapshots yet. Run "Snapshot week" once you have a few days of data.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={historyData} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
                    <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} />
                    <YAxis stroke="#94A3B8" fontSize={11} width={28} />
                    <Tooltip
                      contentStyle={{
                        background: "#111A2E",
                        border: "1px solid rgba(255,255,255,0.06)",
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Line type="monotone" dataKey="productivity" stroke="#4F7CFF" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="collaboration" stroke="#22D3EE" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="efficiency" stroke="#22C55E" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="This week" subtitle="Personal digest">
            {summary.data ? (
              <>
                <p className="text-sm leading-relaxed">{summary.data.summary}</p>
                <ul className="mt-3 space-y-2 text-sm text-text-muted">
                  {summary.data.highlights.map((h, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                      {h}
                    </li>
                  ))}
                </ul>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                  {(["productivity", "collaboration", "efficiency"] as const).map((k) => (
                    <div key={k} className="rounded-xl bg-white/5 p-2">
                      <div className="font-mono text-lg">{summary.data!.score[k].toFixed(0)}</div>
                      <div className="text-text-muted">{k}</div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="text-sm text-text-muted">Loading…</div>
            )}
          </Card>

          <Card title="Forecast" subtitle="Next-week productivity">
            {predict.data ? (
              <>
                <div className="text-3xl font-mono">
                  {predict.data.forecast
                    ? predict.data.forecast.predicted_productivity.toFixed(0)
                    : "—"}
                </div>
                <div className="mt-1 text-xs text-text-muted">
                  Trend: <span className="text-text">{predict.data.trend}</span> ·{" "}
                  source <span className="font-mono">{predict.data.source}</span>
                </div>
                {!predict.data.forecast && (
                  <p className="mt-3 text-xs text-text-muted">
                    Train models with ≥30 weekly snapshots to enable forecasting.
                  </p>
                )}
              </>
            ) : (
              <div className="text-sm text-text-muted">Loading…</div>
            )}
          </Card>

          <Card title="Burnout risk" subtitle="Team">
            <ul className="space-y-3">
              {(burnout.data ?? []).slice(0, 5).map((s) => (
                <li key={s.user_id} className="flex items-center gap-2">
                  <div className="w-28 truncate text-sm">{s.name}</div>
                  <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
                    <div
                      className={`h-full rounded-full ${
                        s.burnout_risk >= 0.6
                          ? "bg-danger"
                          : s.burnout_risk >= 0.3
                          ? "bg-warning"
                          : "bg-success"
                      }`}
                      style={{ width: `${Math.min(100, s.burnout_risk * 100)}%` }}
                    />
                  </div>
                  <div className="w-10 text-right font-mono text-[11px] text-text-muted">
                    {(s.burnout_risk * 100).toFixed(0)}%
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
