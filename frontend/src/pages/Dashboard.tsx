import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, GitCommit, Sparkles, Users } from "lucide-react";

import { AIAssistant } from "../components/ai/AIAssistant";
import { ProductivityChart } from "../components/analytics/ProductivityChart";
import { StatCard } from "../components/analytics/StatCard";
import { TeamComparison } from "../components/analytics/TeamComparison";
import { GitActivityPanel } from "../components/git/GitActivityPanel";
import { RepoConnector } from "../components/git/RepoConnector";
import KanbanBoard from "../components/kanban/KanbanBoard";
import { NotificationsPanel } from "../components/notifications/NotificationsPanel";
import { TeamPanel } from "../components/team/TeamPanel";
import { useTasks } from "../hooks/useTasks";
import { api } from "../lib/api";
import { useAuthStore } from "../store/auth";
import type {
  AIScore,
  GitEvent,
  NotificationItem,
  Project,
  TeamScore,
} from "../types";

export default function Dashboard() {
  const user = useAuthStore((s) => s.user);

  const projectsQ = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.get<Project[]>("/projects"),
  });
  const project: Project | undefined = projectsQ.data?.[0];

  const tasksQ = useTasks(project?.id);
  const gitQ = useQuery({
    queryKey: ["git", "activity"],
    queryFn: () => api.get<GitEvent[]>("/git/activity"),
  });
  const teamQ = useQuery({
    queryKey: ["ai", "team"],
    queryFn: () => api.get<TeamScore[]>("/ai/scores/team"),
  });
  const myScoreQ = useQuery({
    queryKey: ["ai", "me"],
    queryFn: () => api.get<AIScore>("/ai/score/me"),
  });
  const insightsQ = useQuery({
    queryKey: ["ai", "insights"],
    queryFn: () => api.get<{ summary: string; recommendations: string[] }>("/ai/insights"),
  });
  const notifsQ = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.get<NotificationItem[]>("/notifications"),
  });

  const tasks = tasksQ.data ?? [];
  const git = gitQ.data ?? [];
  const team = teamQ.data ?? [];

  const completed = tasks.filter((t) => t.status === "done").length;
  const inFlight = tasks.filter((t) => t.status === "in_progress").length;
  const commits14 = git.filter((g) => g.type === "commit").length;
  const productivity = myScoreQ.data?.productivity ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">
          Welcome back{user ? `, ${user.name.split(" ")[0]}` : ""}
        </h1>
        <p className="text-sm text-text-muted">
          {project ? project.name : "Your workspace"} — here's what's moving today
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Completed (14d)" value={completed} icon={CheckCircle2} accent="success" delta={12} />
        <StatCard label="In progress" value={inFlight} icon={Sparkles} accent="primary" delta={3} />
        <StatCard label="Commits (14d)" value={commits14} icon={GitCommit} accent="accent" delta={-4} />
        <StatCard
          label="My productivity"
          value={Math.round(productivity)}
          suffix="/100"
          icon={Users}
          accent="warning"
          delta={8}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ProductivityChart tasks={tasks} git={git} />
        </div>
        <div className="space-y-4">
          <RepoConnector project={project} />
          <AIAssistant insights={insightsQ.data} />
        </div>
      </div>

      <div>
        <h2 className="mb-3 font-display text-lg font-semibold">Board</h2>
        <KanbanBoard project={project} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <TeamPanel scores={team} />
        <GitActivityPanel events={git} />
        <NotificationsPanel items={notifsQ.data ?? []} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TeamComparison scores={team} />
        <BurnoutPanel scores={team} />
      </div>
    </div>
  );
}

function BurnoutPanel({ scores }: { scores: TeamScore[] }) {
  return (
    <div className="glass-card">
      <h3 className="font-display text-base font-semibold">Burnout risk</h3>
      <p className="text-xs text-text-muted">Workload + overdue + commit volume</p>
      <ul className="mt-4 space-y-3">
        {scores.slice(0, 5).map((s) => (
          <li key={s.user_id} className="flex items-center gap-3">
            <div className="w-32 truncate text-sm">{s.name}</div>
            <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-white/5">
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
            <div className="w-12 text-right font-mono text-xs text-text-muted">
              {(s.burnout_risk * 100).toFixed(0)}%
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
