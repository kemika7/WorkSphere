import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";

import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { ApiError, api } from "../../lib/api";
import { useProjectStore } from "../../store/project";
import type { Project } from "../../types";

interface Team {
  id: string;
  name: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function CreateProjectModal({ open, onClose }: Props) {
  const qc = useQueryClient();
  const setSelected = useProjectStore((s) => s.setSelectedProject);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [teamId, setTeamId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const teams = useQuery({
    queryKey: ["teams"],
    queryFn: () => api.get<Team[]>("/teams"),
    enabled: open,
  });

  useEffect(() => {
    if (open && teams.data && teams.data.length > 0 && !teamId) {
      setTeamId(teams.data[0].id);
    }
  }, [open, teams.data, teamId]);

  const create = useMutation({
    mutationFn: (input: { name: string; slug: string; description: string | null; team_id: string }) =>
      api.post<Project>("/projects", input),
    onSuccess: async (project) => {
      qc.invalidateQueries({ queryKey: ["projects"] });
      setSelected(project.id);
      setName("");
      setDescription("");
      onClose();
    },
    onError: (e) => setError(e instanceof ApiError ? e.detail : "Could not create project"),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !teamId) return;
    create.mutate({
      name: name.trim(),
      slug: slugify(name),
      description: description.trim() || null,
      team_id: teamId,
    });
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-bg/70 px-4 backdrop-blur-sm">
      <motion.form
        onSubmit={submit}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18 }}
        className="glass w-full max-w-md p-6"
      >
        <h2 className="font-display text-lg font-semibold">New project</h2>
        <p className="mt-1 text-xs text-text-muted">
          Projects scope tasks, commits, and analytics together.
        </p>

        <div className="mt-4 space-y-3">
          <Input
            label="Name"
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />
          <Input
            label="Description (optional)"
            name="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          {teams.data && teams.data.length > 1 && (
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-text-muted">Team</span>
              <select
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                className="w-full rounded-xl border border-white/5 bg-surface/70 px-3 py-2.5 text-sm focus:border-primary/60 focus:outline-none"
              >
                {teams.data.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {error && <p className="mt-3 text-xs text-danger">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending || !name.trim() || !teamId}>
            {create.isPending ? "Creating…" : "Create"}
          </Button>
        </div>
      </motion.form>
    </div>
  );
}
