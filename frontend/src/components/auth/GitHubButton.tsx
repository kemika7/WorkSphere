import { Github } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Button } from "../ui/Button";
import { ApiError, api, tokenStore } from "../../lib/api";
import type { IntegrationsStatus } from "../../types";

interface Props {
  /** When true, attaches GitHub to the *currently logged-in* user instead of signing in. */
  link?: boolean;
  label?: string;
  className?: string;
  /** Render as the primary call-to-action (filled, taller, GitHub-branded). */
  prominent?: boolean;
}

export function GitHubButton({ link = false, label, className, prominent = false }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ["integrations", "status"],
    queryFn: () => api.get<IntegrationsStatus>("/integrations/status", { auth: false }),
    staleTime: 5 * 60_000,
  });

  if (data && !data.github.configured) return null;

  async function start() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (link) {
        params.set("link", "true");
        const t = tokenStore.get();
        if (t) params.set("token", t);
      }
      const { url } = await api.get<{ url: string }>(
        `/auth/github/start?${params.toString()}`,
        { auth: !link ? false : true },
      );
      window.location.href = url;
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not start GitHub flow");
      setLoading(false);
    }
  }

  const prominentClasses =
    "w-full h-12 text-sm bg-[#24292f] hover:bg-[#1b1f24] text-white border border-white/10 shadow-glow";

  return (
    <div className={className}>
      <Button
        type="button"
        variant="ghost"
        onClick={start}
        disabled={loading}
        className={prominent ? prominentClasses : "w-full"}
      >
        <Github size={prominent ? 18 : 16} />
        {loading
          ? "Redirecting…"
          : label ?? (link ? "Connect GitHub" : prominent ? "Continue with GitHub" : "Continue with GitHub")}
      </Button>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </div>
  );
}
