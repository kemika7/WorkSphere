import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Hash, Send } from "lucide-react";
import clsx from "clsx";

import {
  useChannels,
  useChatMessages,
  useChatRealtime,
  useSendMessage,
} from "../hooks/useChat";
import { Button } from "../components/ui/Button";
import { useAuthStore } from "../store/auth";

export default function Chat() {
  const channels = useChannels();
  const [active, setActive] = useState<string>("general");
  const messages = useChatMessages(active);
  useChatRealtime(active);
  const send = useSendMessage();
  const me = useAuthStore((s) => s.user);
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages.data?.length, active]);

  const grouped = useMemo(() => {
    const list = messages.data ?? [];
    const out: { date: string; items: typeof list }[] = [];
    for (const m of list) {
      const d = new Date(m.created_at).toLocaleDateString();
      const last = out[out.length - 1];
      if (last?.date === d) last.items.push(m);
      else out.push({ date: d, items: [m] });
    }
    return out;
  }, [messages.data]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    send.mutate({ channel: active, content: draft.trim() });
    setDraft("");
  }

  return (
    <div className="flex h-[calc(100vh-9rem)] gap-4">
      <aside className="glass hidden w-56 shrink-0 flex-col p-3 md:flex">
        <div className="px-2 pb-2 text-xs uppercase tracking-wide text-text-muted">
          Channels
        </div>
        <ul className="flex-1 space-y-0.5">
          {(channels.data ?? []).map((c) => (
            <li key={c}>
              <button
                onClick={() => setActive(c)}
                className={clsx(
                  "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm",
                  c === active
                    ? "bg-white/5 text-white"
                    : "text-text-muted hover:bg-white/5 hover:text-white",
                )}
              >
                <Hash size={14} className="opacity-70" />
                {c}
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="glass flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b border-white/5 px-4 py-3">
          <Hash size={14} className="text-text-muted" />
          <h2 className="font-display text-sm font-semibold">{active}</h2>
        </header>

        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {grouped.length === 0 && (
            <div className="grid h-full place-items-center text-sm text-text-muted">
              No messages yet — say hi.
            </div>
          )}
          {grouped.map((g) => (
            <div key={g.date}>
              <div className="mb-2 flex items-center gap-2 text-[11px] text-text-muted">
                <span className="h-px flex-1 bg-white/5" />
                {g.date}
                <span className="h-px flex-1 bg-white/5" />
              </div>
              <ul className="space-y-2">
                {g.items.map((m) => {
                  const mine = me?.id === m.user_id;
                  return (
                    <li
                      key={m.id}
                      className={clsx("flex flex-col", mine ? "items-end" : "items-start")}
                    >
                      <div className="text-[11px] text-text-muted">
                        {m.user_name ?? "Unknown"} ·{" "}
                        {new Date(m.created_at).toLocaleTimeString(undefined, {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                      <div
                        className={clsx(
                          "mt-1 max-w-[70%] rounded-2xl px-3 py-2 text-sm",
                          mine
                            ? "bg-primary-grad text-white"
                            : "border border-white/5 bg-surface/60",
                        )}
                      >
                        {m.content}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <form onSubmit={onSubmit} className="flex items-center gap-2 border-t border-white/5 p-3">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message #${active}…  (use @name to mention)`}
            className="h-10 flex-1 rounded-xl border border-white/5 bg-surface/60 px-3 text-sm placeholder:text-text-muted/60 focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <Button type="submit" disabled={!draft.trim() || send.isPending}>
            <Send size={14} /> Send
          </Button>
        </form>
      </section>
    </div>
  );
}
