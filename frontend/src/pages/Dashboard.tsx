import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  CheckCircle2,
  FolderKanban,
  GitCommit,
  Sparkles,
  Users,
} from "lucide-react";

import { AIAssistant } from "../components/ai/AIAssistant";
import { ProductivityChart } from "../components/analytics/ProductivityChart";
import { StatCard } from "../components/analytics/StatCard";
import { TimeframePicker } from "../components/analytics/TimeframePicker";
import { GitActivityPanel } from "../components/git/GitActivityPanel";
import { RepoConnector } from "../components/git/RepoConnector";
import KanbanBoard from "../components/kanban/KanbanBoard";
import { NotificationsPanel } from "../components/notifications/NotificationsPanel";
import { CreateProjectModal } from "../components/projects/CreateProjectModal";
import { TeamPanel } from "../components/team/TeamPanel";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import {
  useProjectAIScore,
  useProjectAnalytics,
  useProjectGitActivity,
  useProjectInsights,
} from "../hooks/useProjectAnalytics";
import { api } from "../lib/api";
import { useAuthStore } from "../store/auth";
import { useProjectStore } from "../store/project";
import type {
  NotificationItem,
  Project,
  ProjectContributor,
  TeamScore,
} from "../types";

export default function Dashboard() {
  const user = useAuthStore((s) => s.user);
  const selectedId = useProjectStore((s) => s.selectedProjectId);
  const days = useProjectStore((s) => s.timeframeDays);
  const [showCreate, setShowCreate] = useState(false);

  // Allow the project selector dropdown to ask us to open the create modal.
  useEffect(() => {
    function onOpen() {
      setShowCreate(true);
    }
    window.addEventListener("worksphere:create-project", onOpen);
    return () => window.removeEventListener("worksphere:create-project", onOpen);
  }, []);

  const projectsQ = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.get<Project[]>("/projects"),
  });
  const project = projectsQ.data?.find((p) => p.id === selectedId) ?? null;

  const analyticsQ = useProjectAnalytics(selectedId, days);
  const aiScoreQ = useProjectAIScore(selectedId, days);
  const insightsQ = useProjectInsights(selectedId, days);
  const gitQ = useProjectGitActivity(selectedId);
  const notifsQ = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.get<NotificationItem[]>("/notifications"),
  });
  // Team scores remain workspace-level; kept here as supplementary context.
  const teamQ = useQuery({
    queryKey: ["ai", "team"],
    queryFn: () => api.get<TeamScore[]>("/ai/scores/team"),
  });

  // ─── empty state: no projects at all ────────────────────────────────────
  if (!projectsQ.isLoading && (projectsQ.data?.length ?? 0) === 0) {
    return (
      <>
        <EmptyState
          icon={FolderKanban}
          title="No project selected"
          description="Create your first project to start tracking tasks, commits, and analytics."
          action={
            <Button onClick={() => setShowCreate(true)}>
              <FolderKanban size={14} /> Create your first project
            </Button>
          }
          size="lg"
        />
        <CreateProjectModal open={showCreate} onClose={() => setShowCreate(false)} />
      </>
    );
  }

  // ─── data accessors with safe fallbacks ────────────────────────────────
  const summary = analyticsQ.data?.summary;
  const trend = analyticsQ.data?.trend ?? [];
  const score = aiScoreQ.data;
  const dataAvailable = summary?.data_available ?? false;
  const contributors = analyticsQ.data?.contributors ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">
            Welcome back{user ? `, ${user.name.split(" ")[0]}` : ""}
          </h1>
          <p className="text-sm text-text-muted">
            {project ? project.name : "Select a project"} — last {days} days
          </p>
        </div>
        <TimeframePicker />
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label={`Completed (${days}d)`}
          value={summary?.tasks.completed}
          icon={CheckCircle2}
          accent="success"
          loading={analyticsQ.isLoading}
          emptyHint="No completed tasks"
        />
        <StatCard
          label="In progress"
          value={summary?.tasks.in_progress}
          icon={Sparkles}
          accent="primary"
          loading={analyticsQ.isLoading}
          emptyHint="No active tasks"
        />
        <StatCard
          label={`Commits (${days}d)`}
          value={summary?.git.commits}
          icon={GitCommit}
          accent="accent"
          loading={analyticsQ.isLoading}
          emptyHint={
            summary?.repo_connected
              ? "No commits in window"
              : "Connect a repo to track commits"
          }
        />
        <StatCard
          label="Productivity"
          value={score?.data_available ? Math.round(score.productivity ?? 0) : undefined}
          suffix={score?.data_available ? "/100" : undefined}
          icon={Activity}
          accent="warning"
          loading={aiScoreQ.isLoading}
          emptyHint="Insufficient data for AI analysis"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ProductivityChart
            trend={trend}
            days={days}
            loading={analyticsQ.isLoading}
            emptyHint={
              dataAvailable
                ? undefined
                : summary && !summary.repo_connected
                ? "Connect GitHub to track commits."
                : "Mark tasks done or sync commits to start charting velocity."
            }
          />
        </div>
        <div className="space-y-4">
          <RepoConnector project={project ?? undefined} />
          <AIAssistant
            insights={insightsQ.data ?? undefined}
            loading={insightsQ.isLoading}
          />
        </div>
      </div>

      <div>
        <h2 className="mb-3 font-display text-lg font-semibold">Board</h2>
        <KanbanBoard project={project ?? undefined} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <TeamPanel scores={teamQ.data ?? []} />
        <GitActivityPanel
          events={gitQ.data ?? []}
          loading={gitQ.isLoading}
          repoConnected={summary?.repo_connected}
        />
        <NotificationsPanel items={notifsQ.data ?? []} />
      </div>

      <ContributorPanel
        contributors={contributors}
        members={teamQ.data ?? []}
        dataAvailable={dataAvailable}
        days={days}
      />

      <CreateProjectModal open={showCreate} onClose={() => setShowCreate(false)} />
    </div>
  );
}

function ContributorPanel({
  contributors,
  members,
  dataAvailable,
  days,
}: {
  contributors: ProjectContributor[];
  members: TeamScore[];
  dataAvailable: boolean;
  days: number;
}) {
  const byId = new Map(members.map((m) => [m.user_id, m]));
  const rows = contributors
    .map((c) => ({
      ...c,
      name: byId.get(c.user_id)?.name ?? "Unknown",
      avatar_url: byId.get(c.user_id)?.avatar_url ?? null,
      score: c.completed * 2 + c.commits + c.prs * 3,
    }))
    .slice(0, 6);

  return (
    <div className="glass-card">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="font-display text-base font-semibold">Top contributors</h3>
          <p className="text-xs text-text-muted">
            Activity in this project · last {days} days
          </p>
        </div>
        <Users size={14} className="text-text-muted" />
      </div>
      {!dataAvailable || rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No contributors yet"
          description="Once team members complete tasks or push commits, they'll appear here."
          size="sm"
        />
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.user_id} className="flex items-center gap-3">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary-grad text-xs font-semibold">
                {r.name
                  .split(" ")
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase()}
              </div>
              <div className="flex-1 text-sm">
                <div className="font-medium">{r.name}</div>
                <div className="text-xs text-text-muted">
                  {r.completed} done · {r.commits} commits · {r.prs} PRs
                </div>
              </div>
              <div className="font-mono text-xs text-text-muted">{r.score}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
