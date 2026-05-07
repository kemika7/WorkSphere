import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Crown } from "lucide-react";
import clsx from "clsx";

import { api } from "../../lib/api";

interface Workspace {
  id: string;
  name: string;
  slug: string;
  role: string;
  is_owner: boolean;
}

const KEY = "ws.active_team";

export function TeamSwitcher() {
  const { data = [] } = useQuery({
    queryKey: ["workspaces", "me"],
    queryFn: () => api.get<Workspace[]>("/workspaces/me"),
  });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string | null>(() => localStorage.getItem(KEY));
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (data.length && !data.find((w) => w.id === active)) {
      const first = data[0].id;
      setActive(first);
      localStorage.setItem(KEY, first);
    }
  }, [data, active]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  if (data.length === 0) return null;
  const current = data.find((w) => w.id === active) ?? data[0];

  return (
    <div ref={ref} className="relative px-2 pb-3">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between rounded-xl border border-white/5 bg-surface/60 px-3 py-2 text-left text-sm hover:bg-white/5"
      >
        <div className="min-w-0">
          <div className="truncate font-medium">{current.name}</div>
          <div className="truncate text-[11px] text-text-muted">
            {current.is_owner ? "Owner" : current.role}
          </div>
        </div>
        <ChevronsUpDown size={14} className="shrink-0 text-text-muted" />
      </button>
      {open && (
        <ul className="glass absolute left-2 right-2 z-30 mt-1 overflow-hidden p-1">
          {data.map((w) => {
            const selected = w.id === current.id;
            return (
              <li key={w.id}>
                <button
                  onClick={() => {
                    setActive(w.id);
                    localStorage.setItem(KEY, w.id);
                    setOpen(false);
                  }}
                  className={clsx(
                    "flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-sm",
                    selected ? "bg-white/10 text-white" : "text-text-muted hover:bg-white/5",
                  )}
                >
                  <span className="flex items-center gap-2">
                    {w.is_owner && <Crown size={12} className="text-warning" />}
                    {w.name}
                  </span>
                  {selected && <Check size={14} className="text-primary" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
