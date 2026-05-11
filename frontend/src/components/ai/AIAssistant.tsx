import { Sparkles } from "lucide-react";

import { Card } from "../ui/Card";

interface InsightsLike {
  data_available?: boolean;
  summary: string;
  recommendations: string[];
}

interface Props {
  insights?: InsightsLike;
  loading?: boolean;
}

export function AIAssistant({ insights, loading }: Props) {
  return (
    <Card
      title="AI Assistant"
      subtitle="Project insights"
      action={
        <span className="pill bg-primary/15 text-primary">
          <Sparkles size={12} className="mr-1" /> v1
        </span>
      }
    >
      {loading ? (
        <div className="space-y-2">
          <div className="h-3 w-3/4 animate-pulse rounded-md bg-white/5" />
          <div className="h-3 w-2/3 animate-pulse rounded-md bg-white/5" />
          <div className="h-3 w-1/2 animate-pulse rounded-md bg-white/5" />
        </div>
      ) : !insights ? (
        <p className="text-sm text-text-muted">No insights available.</p>
      ) : (
        <>
          <p className="text-sm leading-relaxed text-text">{insights.summary}</p>
          {insights.recommendations.length > 0 && (
            <ul className="mt-3 space-y-2 text-sm text-text-muted">
              {insights.recommendations.map((r, i) => (
                <li key={i} className="flex gap-2">
                  <span
                    className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                      insights.data_available === false ? "bg-warning" : "bg-accent"
                    }`}
                  />
                  {r}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
