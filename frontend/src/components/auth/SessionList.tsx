import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, Monitor, Smartphone } from "lucide-react";

import { Button } from "../ui/Button";
import { api } from "../../lib/api";
import type { SessionInfo } from "../../types";

function deviceIcon(ua: string | null) {
  if (!ua) return Monitor;
  return /Mobile|Android|iPhone|iPad/i.test(ua) ? Smartphone : Monitor;
}

function describe(ua: string | null): string {
  if (!ua) return "Unknown device";
  const m = ua.match(/(Chrome|Firefox|Safari|Edge|Opera)\/[\d.]+/);
  const platform = /(Windows|Mac OS X|Linux|Android|iPhone|iPad)/.exec(ua);
  return [m?.[1], platform?.[1]].filter(Boolean).join(" • ") || ua.slice(0, 40);
}

export function SessionList() {
  const qc = useQueryClient();
  const sessions = useQuery({
    queryKey: ["auth", "sessions"],
    queryFn: () => api.get<SessionInfo[]>("/auth/sessions"),
  });

  const revoke = useMutation({
    mutationFn: (id: string) => api.del(`/auth/sessions/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["auth", "sessions"] }),
  });

  const revokeAll = useMutation({
    mutationFn: () => api.post("/auth/logout", { all_devices: true }),
    onSuccess: () => {
      window.location.href = "/login";
    },
  });

  if (sessions.isLoading) {
    return <p className="text-xs text-text-muted">Loading sessions…</p>;
  }
  if (!sessions.data || sessions.data.length === 0) {
    return <p className="text-xs text-text-muted">No active sessions.</p>;
  }

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {sessions.data.map((s) => {
          const Icon = deviceIcon(s.user_agent);
          return (
            <li
              key={s.session_id}
              className="flex items-center gap-3 rounded-xl border border-white/5 bg-surface/50 p-3"
            >
              <Icon size={16} className="text-text-muted" />
              <div className="flex-1 text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{describe(s.user_agent)}</span>
                  {s.current && (
                    <span className="rounded-full bg-primary/20 px-2 py-0.5 text-[10px] uppercase tracking-wide text-primary">
                      this device
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-text-muted">
                  {s.ip ?? "unknown ip"} · expires {new Date(s.expires_at).toLocaleDateString()}
                </div>
              </div>
              {!s.current && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => revoke.mutate(s.session_id)}
                  disabled={revoke.isPending}
                >
                  Sign out
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <Button
        size="sm"
        variant="danger"
        onClick={() => revokeAll.mutate()}
        disabled={revokeAll.isPending}
      >
        <LogOut size={14} /> Sign out everywhere
      </Button>
    </div>
  );
}
