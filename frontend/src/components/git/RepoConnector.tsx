import { type FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Github, KeyRound, RefreshCw, Unplug } from "lucide-react";

import { GitHubButton } from "../auth/GitHubButton";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ApiError, api } from "../../lib/api";
import type { GitHubConnection, GitHubRepo, Project, SyncResult } from "../../types";

interface Props {
  project?: Project;
}

export function RepoConnector({ project }: Props) {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<SyncResult | null>(null);

  const conn = useQuery({
    queryKey: ["git", "connection"],
    queryFn: () => api.get<GitHubConnection>("/git/me/connection"),
  });

  const repos = useQuery({
    queryKey: ["git", "repos"],
    queryFn: () => api.get<GitHubRepo[]>("/git/repos"),
    enabled: !!conn.data?.connected,
  });

  const setRepo = useMutation({
    mutationFn: ({ id, full_name }: { id: string; full_name: string }) =>
      api.post(`/git/projects/${id}/repo`, {
        repo_url: `https://github.com/${full_name}`,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["projects"] }),
  });

  const sync = useMutation({
    mutationFn: ({ full_name }: { full_name: string }) =>
      api.post<SyncResult>("/git/sync", {
        full_name,
        project_id: project?.id ?? null,
      }),
    onSuccess: (data) => {
      setLastResult(data);
      qc.invalidateQueries({ queryKey: ["git", "activity"] });
      qc.invalidateQueries({ queryKey: ["ai", "team"] });
      qc.invalidateQueries({ queryKey: ["ai", "me"] });
      if (project?.id) {
        qc.invalidateQueries({ queryKey: ["project", project.id] });
      }
    },
    onError: (e) => setError(e instanceof ApiError ? e.detail : "Sync failed"),
  });

  const disconnect = useMutation({
    mutationFn: () => api.del("/git/me/connection"),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["git", "connection"] });
      qc.invalidateQueries({ queryKey: ["git", "repos"] });
    },
  });

  if (!conn.data) return null;

  if (!conn.data.connected) {
    return (
      <Card title="GitHub" subtitle="Connect to sync commits, PRs and branches">
        <div className="space-y-4">
          <PatForm onSuccess={() => qc.invalidateQueries({ queryKey: ["git", "connection"] })} />
          {conn.data.oauth_configured && (
            <>
              <div className="flex items-center gap-3 py-1 text-[11px] uppercase tracking-wide text-text-muted">
                <span className="h-px flex-1 bg-white/10" />
                or
                <span className="h-px flex-1 bg-white/10" />
              </div>
              <GitHubButton link className="w-full" />
            </>
          )}
        </div>
      </Card>
    );
  }

  const repoUrl = project?.repo_url ?? null;
  const tracked = repoUrl ? repoUrl.replace(/^https?:\/\/github\.com\//, "") : null;
  const trackedRepo = tracked ?? "";

  return (
    <Card
      title="GitHub"
      subtitle={`Connected as @${conn.data.handle ?? "unknown"}`}
      action={
        <button
          onClick={() => disconnect.mutate()}
          className="flex items-center gap-1 text-xs text-text-muted hover:text-danger"
          title="Disconnect"
        >
          <Unplug size={12} /> disconnect
        </button>
      }
    >
      <div className="space-y-3">
        {project ? (
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-text-muted">
              Tracked repository
            </span>
            <select
              value={tracked ?? ""}
              onChange={(e) =>
                setRepo.mutate({ id: project.id, full_name: e.target.value })
              }
              className="w-full rounded-xl border border-white/5 bg-surface/70 px-3 py-2 text-sm focus:border-primary/60 focus:outline-none"
            >
              <option value="">Select a repository…</option>
              {(repos.data ?? []).map((r) => (
                <option key={r.id} value={r.full_name}>
                  {r.full_name}
                  {r.private ? " (private)" : ""}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="text-sm text-text-muted">Select a project to track a repo.</p>
        )}

        <div className="flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => trackedRepo && sync.mutate({ full_name: trackedRepo })}
            disabled={!trackedRepo || sync.isPending}
          >
            <RefreshCw size={14} className={sync.isPending ? "animate-spin" : ""} />
            {sync.isPending ? "Syncing…" : "Sync now"}
          </Button>
          {lastResult && (
            <div className="text-right text-xs text-text-muted">
              <div className="font-mono">
                +{lastResult.commits} commits · +{lastResult.prs} PRs
              </div>
              {lastResult.branches > 0 && (
                <div className="font-mono">+{lastResult.branches} branches</div>
              )}
            </div>
          )}
        </div>
        {error && <p className="text-xs text-danger">{error}</p>}
      </div>
    </Card>
  );
}

function PatForm({ onSuccess }: { onSuccess: () => void }) {
  const qc = useQueryClient();
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);

  const connect = useMutation({
    mutationFn: (t: string) =>
      api.post<{ connected: boolean; handle: string }>("/git/connect-pat", { token: t }),
    onSuccess: () => {
      setToken("");
      qc.invalidateQueries({ queryKey: ["git", "connection"] });
      qc.invalidateQueries({ queryKey: ["git", "repos"] });
      onSuccess();
    },
    onError: (e) => setError(e instanceof ApiError ? e.detail : "Could not connect"),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!token.trim()) return;
    connect.mutate(token.trim());
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <div className="flex items-start gap-2 text-xs text-text-muted">
        <KeyRound size={12} className="mt-0.5 shrink-0" />
        <span>
          <a
            href="https://github.com/settings/tokens/new?scopes=repo,read:user&description=WorkSphere"
            target="_blank"
            rel="noreferrer"
            className="text-primary hover:underline"
          >
            Generate a classic PAT
          </a>{" "}
          (recommended — scopes are pre-filled). Token starts with{" "}
          <span className="font-mono">ghp_</span>. Click <em>Generate token</em> and
          paste it here.
        </span>
      </div>
      <div className="flex gap-2">
        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="ghp_… or github_pat_…"
          className="h-10 flex-1 rounded-xl border border-white/5 bg-surface/70 px-3 font-mono text-xs placeholder:text-text-muted/60 focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/30"
          autoComplete="off"
          spellCheck={false}
        />
        <Button type="submit" disabled={!token.trim() || connect.isPending}>
          <Github size={14} />
          {connect.isPending ? "Connecting…" : "Connect"}
        </Button>
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </form>
  );
}
