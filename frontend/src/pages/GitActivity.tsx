import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";

import { GitActivityPanel } from "../components/git/GitActivityPanel";
import { RepoConnector } from "../components/git/RepoConnector";
import { Button } from "../components/ui/Button";
import { api, tokenStore } from "../lib/api";
import type { GitEvent, Project } from "../types";

const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

async function downloadCsv() {
  const res = await fetch(`${API_BASE}/exports/git_activity.csv`, {
    headers: { Authorization: `Bearer ${tokenStore.get()}` },
  });
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "git_activity.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export default function GitActivity() {
  const projects = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.get<Project[]>("/projects"),
  });
  const git = useQuery({
    queryKey: ["git", "activity"],
    queryFn: () => api.get<GitEvent[]>("/git/activity?limit=100"),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Git Activity</h1>
          <p className="text-sm text-text-muted">
            Commits, pull requests and branches synced from GitHub
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={downloadCsv}>
          <Download size={14} /> Export CSV
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <GitActivityPanel events={git.data ?? []} />
        </div>
        <RepoConnector project={projects.data?.[0]} />
      </div>
    </div>
  );
}
