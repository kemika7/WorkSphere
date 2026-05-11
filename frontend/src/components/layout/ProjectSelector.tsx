import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, FolderKanban, Plus } from "lucide-react";

import { api } from "../../lib/api";
import { useProjectStore } from "../../store/project";
import type { Project } from "../../types";

export function ProjectSelector() {
  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.get<Project[]>("/projects"),
  });

  const selectedId = useProjectStore((s) => s.selectedProjectId);
  const setSelected = useProjectStore((s) => s.setSelectedProject);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  // Auto-select first project the moment one is available.
  useEffect(() => {
    if (selectedId || projects.length === 0) return;
    setSelected(projects[0].id);
  }, [selectedId, projects, setSelected]);

  // If the selected project disappears (deleted / switched workspace), reset.
  useEffect(() => {
    if (!selectedId || projects.length === 0) return;
    if (!projects.some((p) => p.id === selectedId)) {
      setSelected(projects[0]?.id ?? null);
    }
  }, [projects, selectedId, setSelected]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const current = projects.find((p) => p.id === selectedId) ?? null;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 items-center gap-2 rounded-xl border border-white/5 bg-surface/60 px-3 text-sm hover:bg-surface/80"
        disabled={isLoading}
      >
        <FolderKanban size={14} className="text-text-muted" />
        <span className="max-w-[180px] truncate">
          {current?.name ?? (isLoading ? "Loading…" : "No project")}
        </span>
        <ChevronDown size={14} className="text-text-muted" />
      </button>

      {open && (
        <div className="absolute left-0 z-30 mt-2 w-72 overflow-hidden rounded-xl border border-white/5 bg-surface shadow-xl">
          <div className="max-h-72 overflow-y-auto py-1">
            {projects.length === 0 && (
              <p className="px-3 py-4 text-xs text-text-muted">
                No projects yet — create one to get started.
              </p>
            )}
            {projects.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSelected(p.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-white/5 ${
                  p.id === selectedId ? "text-primary" : "text-text"
                }`}
              >
                <span className="truncate">{p.name}</span>
                {p.id === selectedId && (
                  <span className="text-[10px] uppercase tracking-wide text-primary">
                    current
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="border-t border-white/5 px-3 py-2">
            <button
              type="button"
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-text-muted hover:bg-white/5"
              onClick={() => {
                setOpen(false);
                // Project creation lives on the dashboard's create modal in v1;
                // we just signal intent via a custom event so any host can listen.
                window.dispatchEvent(new CustomEvent("worksphere:create-project"));
              }}
            >
              <Plus size={12} /> Create project
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
