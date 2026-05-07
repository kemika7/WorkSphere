import { Sparkles } from "lucide-react";

import { Card } from "../ui/Card";

interface Insights {
  summary: string;
  recommendations: string[];
}

export function AIAssistant({ insights }: { insights?: Insights }) {
  return (
    <Card
      title="AI Assistant"
      subtitle="Heuristic insights · ML in Phase 3"
      action={
        <span className="pill bg-primary/15 text-primary">
          <Sparkles size={12} className="mr-1" /> v1
        </span>
      }
    >
      {insights ? (
        <>
          <p className="text-sm leading-relaxed text-text">{insights.summary}</p>
          <ul className="mt-3 space-y-2 text-sm text-text-muted">
            {insights.recommendations.map((r, i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                {r}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-sm text-text-muted">Crunching numbers…</p>
      )}
    </Card>
  );
}
