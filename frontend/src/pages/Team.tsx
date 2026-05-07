import { useQuery } from "@tanstack/react-query";

import { TeamComparison } from "../components/analytics/TeamComparison";
import { TeamPanel } from "../components/team/TeamPanel";
import { Card } from "../components/ui/Card";
import { api } from "../lib/api";
import type { TeamScore } from "../types";

export default function Team() {
  const team = useQuery({
    queryKey: ["ai", "team"],
    queryFn: () => api.get<TeamScore[]>("/ai/scores/team"),
  });
  const scores = team.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Team</h1>
        <p className="text-sm text-text-muted">Live activity, productivity, and collaboration</p>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <TeamPanel scores={scores} />
        <div className="xl:col-span-2">
          <TeamComparison scores={scores} />
        </div>
      </div>

      <Card title="Roster" subtitle={`${scores.length} member(s)`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-text-muted">
              <tr>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Title</th>
                <th className="py-2 pr-4">Productivity</th>
                <th className="py-2 pr-4">Collab.</th>
                <th className="py-2 pr-4">Efficiency</th>
                <th className="py-2 pr-4">Trend</th>
                <th className="py-2 pr-4">Burnout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {scores.map((s) => (
                <tr key={s.user_id}>
                  <td className="py-2 pr-4 font-medium">{s.name}</td>
                  <td className="py-2 pr-4 text-text-muted">{s.title ?? "—"}</td>
                  <td className="py-2 pr-4 font-mono">{s.productivity.toFixed(0)}</td>
                  <td className="py-2 pr-4 font-mono">{s.collaboration.toFixed(0)}</td>
                  <td className="py-2 pr-4 font-mono">{s.efficiency.toFixed(0)}</td>
                  <td className="py-2 pr-4 capitalize">{s.trend}</td>
                  <td className="py-2 pr-4 font-mono">{(s.burnout_risk * 100).toFixed(0)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
