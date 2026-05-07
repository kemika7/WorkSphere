import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "../lib/api";
import { ws } from "../lib/ws";
import type { Task, TaskPriority, TaskStatus } from "../types";

const TASKS_KEY = ["tasks"] as const;

export function useTasks(projectId?: string) {
  return useQuery({
    queryKey: [...TASKS_KEY, projectId ?? "all"],
    queryFn: () =>
      api.get<Task[]>(
        projectId ? `/tasks?project_id=${encodeURIComponent(projectId)}` : "/tasks",
      ),
  });
}

export function useTaskMutations(projectId?: string) {
  const qc = useQueryClient();
  const key = [...TASKS_KEY, projectId ?? "all"];

  const create = useMutation({
    mutationFn: (input: {
      project_id: string;
      title: string;
      description?: string;
      status?: TaskStatus;
      priority?: TaskPriority;
    }) => api.post<Task>("/tasks", input),
    onSuccess: () => qc.invalidateQueries({ queryKey: TASKS_KEY }),
  });

  const move = useMutation({
    mutationFn: ({ id, status, position }: { id: string; status: TaskStatus; position: number }) =>
      api.post<Task>(`/tasks/${id}/move`, { status, position }),
    onMutate: async ({ id, status, position }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<Task[]>(key);
      qc.setQueryData<Task[]>(key, (old = []) =>
        old.map((t) => (t.id === id ? { ...t, status, position } : t)),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: TASKS_KEY }),
  });

  const update = useMutation({
    mutationFn: ({ id, ...rest }: { id: string } & Partial<Task>) =>
      api.patch<Task>(`/tasks/${id}`, rest),
    onSuccess: () => qc.invalidateQueries({ queryKey: TASKS_KEY }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.del<void>(`/tasks/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: TASKS_KEY }),
  });

  return { create, move, update, remove };
}

export function useTaskWebsocketSync() {
  const qc = useQueryClient();
  useEffect(() => {
    const unsubscribe = ws.on((evt) => {
      if (
        evt.event === "task.created" ||
        evt.event === "task.updated" ||
        evt.event === "task.moved" ||
        evt.event === "task.deleted"
      ) {
        qc.invalidateQueries({ queryKey: TASKS_KEY });
      }
    });
    return () => {
      unsubscribe();
    };
  }, [qc]);
}
