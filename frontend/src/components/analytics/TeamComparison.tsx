import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Card } from "../ui/Card";
import type { TeamScore } from "../../types";

export function TeamComparison({ scores }: { scores: TeamScore[] }) {
  const data = scores.map((s) => ({
    name: s.name.split(" ")[0],
    productivity: s.productivity,
    collaboration: s.collaboration,
  }));

  return (
    <Card title="Team comparison" subtitle="Productivity vs collaboration">
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid stroke="#1f2a44" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
            <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} width={28} />
            <Tooltip
              contentStyle={{
                background: "#111A2E",
                border: "1px solid rgba(255,255,255,0.06)",
                borderRadius: 12,
                fontSize: 12,
              }}
            />
            <Bar dataKey="productivity" fill="#4F7CFF" radius={[6, 6, 0, 0]} />
            <Bar dataKey="collaboration" fill="#22D3EE" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
