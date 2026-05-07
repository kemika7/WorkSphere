import { GitCommit, GitMerge, GitPullRequest } from "lucide-react";

import { Card } from "../ui/Card";
import type { GitEvent } from "../../types";

function iconFor(type: string) {
  if (type === "pr") return GitPullRequest;
  if (type === "branch") return GitMerge;
  return GitCommit;
}

function relative(when: string): string {
  const ms = Date.now() - new Date(when).getTime();
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${Math.max(minutes, 1)}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function GitActivityPanel({ events }: { events: GitEvent[] }) {
  return (
    <Card title="Git activity" subtitle="Recent commits, PRs and branches">
      <ul className="space-y-3">
        {events.slice(0, 8).map((e) => {
          const Icon = iconFor(e.type);
          return (
            <li key={e.id} className="flex items-start gap-3">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-white/5 text-text-muted">
                <Icon size={14} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm">
                  {e.title ?? `${e.type} on ${e.branch ?? "main"}`}
                </div>
                <div className="text-xs text-text-muted">
                  <span className="font-mono">{e.repo}</span>
                  {" · "}
                  {relative(e.occurred_at)}
                </div>
              </div>
              {e.sha && (
                <span className="font-mono text-[11px] text-text-muted">{e.sha.slice(0, 7)}</span>
              )}
            </li>
          );
        })}
        {events.length === 0 && (
          <li className="py-6 text-center text-sm text-text-muted">
            No git activity yet — connect a repo in Phase 2.
          </li>
        )}
      </ul>
    </Card>
  );
}
