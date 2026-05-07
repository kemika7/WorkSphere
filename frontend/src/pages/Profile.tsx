import { useQuery } from "@tanstack/react-query";
import { Github, Mail, Shield } from "lucide-react";

import { GitHubButton } from "../components/auth/GitHubButton";
import { Card } from "../components/ui/Card";
import { api } from "../lib/api";
import { useAuthStore } from "../store/auth";
import type { GitHubConnection } from "../types";

export default function Profile() {
  const user = useAuthStore((s) => s.user);
  const conn = useQuery({
    queryKey: ["git", "connection"],
    queryFn: () => api.get<GitHubConnection>("/git/me/connection"),
  });

  if (!user) return null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-4">
        <div className="grid h-16 w-16 place-items-center rounded-2xl bg-primary-grad text-xl font-semibold text-white">
          {user.name
            .split(" ")
            .map((p) => p[0])
            .slice(0, 2)
            .join("")
            .toUpperCase()}
        </div>
        <div>
          <h1 className="font-display text-2xl font-semibold">{user.name}</h1>
          <p className="text-sm text-text-muted">{user.title ?? user.role}</p>
        </div>
      </div>

      <Card title="Account">
        <ul className="space-y-3 text-sm">
          <li className="flex items-center gap-3">
            <Mail size={14} className="text-text-muted" />
            <span className="font-mono text-text-muted">{user.email}</span>
          </li>
          <li className="flex items-center gap-3">
            <Shield size={14} className="text-text-muted" />
            <span>Role: <span className="font-medium">{user.role}</span></span>
          </li>
        </ul>
      </Card>

      <Card title="Connected accounts" subtitle="Used for OAuth sign-in and Git activity sync">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Github size={16} className="text-text-muted" />
            <div>
              <div className="text-sm font-medium">GitHub</div>
              <div className="text-xs text-text-muted">
                {conn.data?.connected
                  ? `Connected as @${conn.data.handle}`
                  : conn.data?.configured
                  ? "Not connected"
                  : "Not configured on this server"}
              </div>
            </div>
          </div>
          {conn.data?.configured && !conn.data.connected && (
            <GitHubButton link className="w-auto" label="Connect" />
          )}
        </div>
      </Card>
    </div>
  );
}
