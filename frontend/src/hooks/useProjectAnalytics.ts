import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "../lib/api";
import { ws } from "../lib/ws";
import { useProjectStore } from "../store/project";
import type {
  GitEvent,
  ProjectAIScore,
  ProjectAnalytics,
  ProjectInsights,
  ProjectSummary,
  ProjectTrendPoint,
} from "../types";

const enabled = (projectId: string | null | undefined): projectId is string =>
  typeof projectId === "string" && projectId.length > 0;

function withDays(path: string, days: number): string {
  return `${path}?days=${days}`;
}

export function useProjectSummary(
  projectId: string | null,
  days: number,
) {
  return useQuery({
    queryKey: ["project", projectId, "summary", days],
    enabled: enabled(projectId),
    queryFn: () =>
      api.get<ProjectSummary>(withDays(`/projects/${projectId}/summary`, days)),
  });
}

export function useProjectAnalytics(projectId: string | null, days: number) {
  return useQuery({
    queryKey: ["project", projectId, "analytics", days],
    enabled: enabled(projectId),
    queryFn: () =>
      api.get<ProjectAnalytics>(withDays(`/projects/${projectId}/analytics`, days)),
  });
}

export function useProjectAIScore(projectId: string | null, days: number) {
  return useQuery({
    queryKey: ["project", projectId, "ai-score", days],
    enabled: enabled(projectId),
    queryFn: () =>
      api.get<ProjectAIScore>(withDays(`/projects/${projectId}/ai-score`, days)),
  });
}

export function useProjectInsights(projectId: string | null, days: number) {
  return useQuery({
    queryKey: ["project", projectId, "insights", days],
    enabled: enabled(projectId),
    queryFn: () =>
      api.get<ProjectInsights>(withDays(`/projects/${projectId}/insights`, days)),
  });
}

export function useProjectGitActivity(projectId: string | null, limit = 25) {
  return useQuery({
    queryKey: ["project", projectId, "git-activity", limit],
    enabled: enabled(projectId),
    queryFn: () =>
      api.get<GitEvent[]>(`/projects/${projectId}/git-activity?limit=${limit}`),
  });
}

export function useProjectTrend(projectId: string | null, days: number) {
  return useQuery({
    queryKey: ["project", projectId, "trend", days],
    enabled: enabled(projectId),
    queryFn: () =>
      api.get<ProjectTrendPoint[]>(withDays(`/projects/${projectId}/trend`, days)),
  });
}

/**
 * Subscribes to project-targeted WS events and invalidates queries for that
 * project. Mount once near the dashboard root.
 */
export function useProjectAnalyticsRealtime() {
  const qc = useQueryClient();
  const selectedId = useProjectStore((s) => s.selectedProjectId);

  useEffect(() => {
    const unsubscribe = ws.on((evt) => {
      const payload = evt.payload as { project_id?: string } | null;
      const projectId = payload?.project_id;
      const matches =
        evt.event === "analytics.updated" ||
        evt.event === "git.synced" ||
        evt.event === "ai.snapshot.created";
      if (!matches) return;
      if (projectId && projectId !== selectedId) return;
      qc.invalidateQueries({ queryKey: ["project", projectId ?? selectedId] });
    });
    return () => {
      unsubscribe();
    };
  }, [qc, selectedId]);
}
