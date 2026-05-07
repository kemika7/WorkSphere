import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Calendar, Flag } from "lucide-react";
import clsx from "clsx";

import type { Task } from "../../types";

const PRIORITY_STYLES: Record<Task["priority"], string> = {
  low: "text-text-muted",
  medium: "text-primary",
  high: "text-warning",
  urgent: "text-danger",
};

interface Props {
  task: Task;
  overlay?: boolean;
  onOpen?: (id: string) => void;
}

export default function TaskCard({ task, overlay = false, onOpen }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: "task", status: task.status },
    disabled: overlay,
  });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging && !overlay ? 0.4 : 1,
  };

  const due = task.due_date
    ? new Date(task.due_date).toLocaleDateString(undefined, { month: "short", day: "numeric" })
    : null;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => !isDragging && onOpen?.(task.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpen?.(task.id);
      }}
      className={clsx(
        "glass cursor-pointer select-none rounded-xl p-3 text-sm shadow-sm transition-shadow",
        overlay && "rotate-1 shadow-glow",
      )}
    >
      <div className="font-medium leading-snug">{task.title}</div>
      <div className="mt-2 flex items-center justify-between text-xs text-text-muted">
        <span className={clsx("flex items-center gap-1", PRIORITY_STYLES[task.priority])}>
          <Flag size={12} />
          {task.priority}
        </span>
        {due && (
          <span className="flex items-center gap-1">
            <Calendar size={12} />
            {due}
          </span>
        )}
      </div>
    </div>
  );
}
