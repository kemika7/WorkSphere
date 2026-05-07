import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "../lib/api";
import { ws } from "../lib/ws";

export interface ChatMessage {
  id: string;
  channel: string;
  user_id: string;
  user_name: string | null;
  content: string;
  created_at: string;
}

export function useChannels() {
  return useQuery({
    queryKey: ["chat", "channels"],
    queryFn: () => api.get<string[]>("/chat/channels"),
  });
}

export function useChatMessages(channel: string) {
  return useQuery({
    queryKey: ["chat", "messages", channel],
    queryFn: () => api.get<ChatMessage[]>(`/chat/${encodeURIComponent(channel)}`),
  });
}

export function useSendMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { channel: string; content: string }) =>
      api.post<ChatMessage>("/chat", input),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["chat", "messages", vars.channel] });
    },
  });
}

export function useChatRealtime(channel: string) {
  const qc = useQueryClient();
  useEffect(() => {
    const off = ws.on((evt) => {
      if (evt.event === "chat.message") {
        const msg = evt.payload as ChatMessage;
        if (msg.channel !== channel) return;
        qc.setQueryData<ChatMessage[]>(["chat", "messages", channel], (prev = []) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
      }
    });
    return () => {
      off();
    };
  }, [qc, channel]);
}
