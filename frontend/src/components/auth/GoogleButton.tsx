import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Button } from "../ui/Button";
import { ApiError, api, tokenStore } from "../../lib/api";
import type { IntegrationsStatus } from "../../types";

interface Props {
  /** When true, links Google to the *currently logged-in* user instead of signing in. */
  link?: boolean;
  label?: string;
  className?: string;
}

export function GoogleButton({ link = false, label, className }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ["integrations", "status"],
    queryFn: () => api.get<IntegrationsStatus>("/integrations/status", { auth: false }),
    staleTime: 5 * 60_000,
  });

  if (data && !data.google?.configured) return null;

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
        `/auth/google/start?${params.toString()}`,
        { auth: !link ? false : true },
      );
      window.location.href = url;
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setError("Google sign-in isn't configured on this server.");
      } else {
        setError(err instanceof ApiError ? err.detail : "Could not start Google flow");
      }
      setLoading(false);
    }
  }

  return (
    <div className={className}>
      <Button
        type="button"
        variant="ghost"
        onClick={start}
        disabled={loading}
        className="w-full"
      >
        <GoogleGlyph />
        {loading ? "Redirecting…" : label ?? (link ? "Connect Google" : "Continue with Google")}
      </Button>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </div>
  );
}

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 48 48" width="16" height="16" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.6 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.4 6.1 29.5 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.3-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16 19 13 24 13c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.4 7.1 29.5 5 24 5c-7.7 0-14.3 4.4-17.7 10.7z" />
      <path fill="#4CAF50" d="M24 43c5.3 0 10.2-2 13.8-5.4l-6.4-5.4C29.3 33.8 26.8 35 24 35c-5.2 0-9.6-3.3-11.2-7.9l-6.6 5.1C9.7 39 16.3 43 24 43z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4 5.5l6.4 5.4C41.4 35.5 44 30.2 44 24c0-1.2-.1-2.3-.4-3.5z" />
    </svg>
  );
}
