import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "../lib/api";
import { ws } from "../lib/ws";

export interface Comment {
  id: string;
  task_id: string;
  user_id: string;
  user_name: string | null;
  content: string;
  created_at: string;
}

export function useComments(taskId: string | null) {
  return useQuery({
    queryKey: ["comments", taskId],
    queryFn: () => api.get<Comment[]>(`/tasks/${taskId}/comments`),
    enabled: !!taskId,
  });
}

export function useCommentMutations(taskId: string | null) {
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: (content: string) =>
      api.post<Comment>(`/tasks/${taskId}/comments`, { content }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["comments", taskId] }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/tasks/${taskId}/comments/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["comments", taskId] }),
  });
  return { create, remove };
}

export function useCommentsRealtime(taskId: string | null) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!taskId) return;
    const off = ws.on((evt) => {
      if (
        (evt.event === "comment.created" || evt.event === "comment.deleted") &&
        (evt.payload as { task_id?: string })?.task_id === taskId
      ) {
        qc.invalidateQueries({ queryKey: ["comments", taskId] });
      }
    });
    return () => {
      off();
    };
  }, [qc, taskId]);
}
