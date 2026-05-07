import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Plus } from "lucide-react";

import KanbanBoard from "../components/kanban/KanbanBoard";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { useTaskMutations } from "../hooks/useTasks";
import { api, tokenStore } from "../lib/api";
import type { Project } from "../types";

const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

async function downloadCsv(path: string, filename: string) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${tokenStore.get()}` },
  });
  if (!res.ok) throw new Error("Export failed");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Tasks() {
  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.get<Project[]>("/projects"),
  });

  const project = projects[0];
  const { create } = useTaskMutations(project?.id);
  const [title, setTitle] = useState("");

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!project || !title.trim()) return;
    await create.mutateAsync({ project_id: project.id, title: title.trim() });
    setTitle("");
  }

  if (isLoading) {
    return <div className="text-text-muted">Loading…</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold">Tasks</h1>
          <p className="text-sm text-text-muted">
            {project ? project.name : "No project yet"} — drag cards between columns
          </p>
        </div>

        {project && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                downloadCsv(`/exports/tasks.csv?project_id=${project.id}`, "tasks.csv")
              }
            >
              <Download size={14} /> Export CSV
            </Button>
            <form onSubmit={onCreate} className="flex items-center gap-2">
              <Input
                name="title"
                placeholder="Quick add a task…"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-72"
              />
              <Button type="submit" disabled={!title.trim() || create.isPending}>
                <Plus size={14} /> Add
              </Button>
            </form>
          </div>
        )}
      </div>

      <KanbanBoard project={project} />
    </div>
  );
}
