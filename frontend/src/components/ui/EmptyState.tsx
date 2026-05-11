import clsx from "clsx";
import { type LucideIcon } from "lucide-react";
import { type ReactNode } from "react";

interface Props {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  size = "md",
}: Props) {
  return (
    <div
      className={clsx(
        "flex flex-col items-center justify-center text-center",
        size === "sm" ? "py-6" : size === "lg" ? "py-16" : "py-10",
        className,
      )}
    >
      {Icon && (
        <div className="grid h-10 w-10 place-items-center rounded-full border border-white/5 bg-white/[0.04] text-text-muted">
          <Icon size={18} />
        </div>
      )}
      <h3 className="mt-3 font-display text-sm font-semibold">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-xs text-text-muted">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
