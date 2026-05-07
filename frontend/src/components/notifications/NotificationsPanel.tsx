import clsx from "clsx";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";

import { Card } from "../ui/Card";
import type { NotificationItem } from "../../types";

const STYLES: Record<string, { Icon: typeof Info; className: string }> = {
  info: { Icon: Info, className: "text-accent" },
  success: { Icon: CheckCircle2, className: "text-success" },
  warning: { Icon: AlertTriangle, className: "text-warning" },
  error: { Icon: AlertTriangle, className: "text-danger" },
};

export function NotificationsPanel({ items }: { items: NotificationItem[] }) {
  return (
    <Card title="Notifications" subtitle={`${items.filter((n) => !n.read).length} unread`}>
      <ul className="space-y-3">
        {items.slice(0, 6).map((n) => {
          const { Icon, className } = STYLES[n.type] ?? STYLES.info;
          return (
            <li key={n.id} className="flex items-start gap-3">
              <Icon size={16} className={clsx("mt-0.5 shrink-0", className)} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{n.title}</div>
                {n.body && <div className="text-xs text-text-muted">{n.body}</div>}
              </div>
              {!n.read && <span className="h-2 w-2 rounded-full bg-primary" />}
            </li>
          );
        })}
        {items.length === 0 && (
          <li className="py-6 text-center text-sm text-text-muted">You're all caught up.</li>
        )}
      </ul>
    </Card>
  );
}
