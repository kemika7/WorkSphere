import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Bell, CheckCheck, CheckCircle2, Info } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";

import {
  useNotificationActions,
  useNotifications,
  useUnreadCount,
} from "../../hooks/useNotifications";

const ICONS: Record<string, { Icon: typeof Info; cls: string }> = {
  info: { Icon: Info, cls: "text-accent" },
  success: { Icon: CheckCircle2, cls: "text-success" },
  warning: { Icon: AlertTriangle, cls: "text-warning" },
  error: { Icon: AlertTriangle, cls: "text-danger" },
  mention: { Icon: Bell, cls: "text-primary" },
};

export function NotificationDropdown() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { data: items = [] } = useNotifications();
  const { data: count } = useUnreadCount();
  const { markRead, readAll } = useNotificationActions();
  const unread = count?.unread ?? 0;

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative grid h-9 w-9 place-items-center rounded-xl border border-white/5 bg-surface/60 text-text-muted hover:text-white"
        aria-label="Notifications"
      >
        <Bell size={16} />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 font-mono text-[10px] text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.15 }}
            className="glass absolute right-0 top-12 z-30 w-80 overflow-hidden p-0"
          >
            <div className="flex items-center justify-between border-b border-white/5 px-4 py-3">
              <span className="text-sm font-medium">Notifications</span>
              <button
                className="flex items-center gap-1 text-xs text-text-muted hover:text-white disabled:opacity-50"
                onClick={() => readAll.mutate()}
                disabled={unread === 0 || readAll.isPending}
              >
                <CheckCheck size={12} /> Mark all read
              </button>
            </div>
            <ul className="max-h-96 overflow-y-auto">
              {items.length === 0 && (
                <li className="px-4 py-6 text-center text-sm text-text-muted">
                  Nothing new.
                </li>
              )}
              {items.map((n) => {
                const { Icon, cls } = ICONS[n.type] ?? ICONS.info;
                return (
                  <li
                    key={n.id}
                    className={clsx(
                      "flex items-start gap-3 border-b border-white/5 px-4 py-3 last:border-0",
                      !n.read && "bg-primary/[0.04]",
                    )}
                  >
                    <Icon size={14} className={clsx("mt-0.5 shrink-0", cls)} />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">{n.title}</div>
                      {n.body && (
                        <div className="line-clamp-2 text-xs text-text-muted">{n.body}</div>
                      )}
                    </div>
                    {!n.read && (
                      <button
                        onClick={() => markRead.mutate(n.id)}
                        className="text-[11px] text-text-muted hover:text-white"
                      >
                        mark
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
