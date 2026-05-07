import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "../lib/api";
import { ws } from "../lib/ws";
import type { NotificationItem } from "../types";

const KEY = ["notifications"] as const;

export function useNotifications() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => api.get<NotificationItem[]>("/notifications"),
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: () => api.get<{ unread: number }>("/notifications/unread-count"),
    refetchInterval: 60_000,
  });
}

export function useNotificationActions() {
  const qc = useQueryClient();
  const markRead = useMutation({
    mutationFn: (id: string) => api.post(`/notifications/${id}/read`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ["notifications", "unread-count"] });
    },
  });
  const readAll = useMutation({
    mutationFn: () => api.post("/notifications/read-all"),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ["notifications", "unread-count"] });
    },
  });
  return { markRead, readAll };
}

export function useNotificationsRealtime() {
  const qc = useQueryClient();
  useEffect(() => {
    const off = ws.on((evt) => {
      if (
        evt.event === "notification.created" ||
        evt.event === "notification.read" ||
        evt.event === "notification.read_all"
      ) {
        qc.invalidateQueries({ queryKey: KEY });
        qc.invalidateQueries({ queryKey: ["notifications", "unread-count"] });
      }
    });
    return () => {
      off();
    };
  }, [qc]);
}
