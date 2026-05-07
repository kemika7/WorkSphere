import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useDroppable } from "@dnd-kit/core";
import clsx from "clsx";

import type { Task, TaskStatus } from "../../types";
import TaskCard from "./TaskCard";

interface Props {
  status: TaskStatus;
  title: string;
  accent: string;
  tasks: Task[];
  onOpen?: (id: string) => void;
}

export default function KanbanColumn({ status, title, accent, tasks, onOpen }: Props) {
  const { setNodeRef, isOver } = useDroppable({
    id: status,
    data: { type: "column", status },
  });

  return (
    <div
      ref={setNodeRef}
      className={clsx(
        "glass flex h-full min-h-[400px] flex-col gap-3 p-3 transition-colors",
        isOver && "ring-2 ring-primary/40",
      )}
    >
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2 text-sm font-medium">
          <span className={clsx("h-2 w-2 rounded-full", accent)} />
          {title}
        </div>
        <span className="font-mono text-xs text-text-muted">{tasks.length}</span>
      </div>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto pr-1">
          {tasks.map((t) => (
            <TaskCard key={t.id} task={t} onOpen={onOpen} />
          ))}
          {tasks.length === 0 && (
            <div className="grid flex-1 place-items-center text-xs text-text-muted/70">
              Drop tasks here
            </div>
          )}
        </div>
      </SortableContext>
    </div>
  );
}
