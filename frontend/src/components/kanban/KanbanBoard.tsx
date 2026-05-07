import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";

import { useTaskMutations, useTasks } from "../../hooks/useTasks";
import type { Project, Task, TaskStatus } from "../../types";
import KanbanColumn from "./KanbanColumn";
import TaskCard from "./TaskCard";
import { TaskDrawer } from "./TaskDrawer";

const COLUMNS: { id: TaskStatus; title: string; accent: string }[] = [
  { id: "todo", title: "To Do", accent: "bg-text-muted" },
  { id: "in_progress", title: "In Progress", accent: "bg-primary" },
  { id: "done", title: "Done", accent: "bg-success" },
];

export default function KanbanBoard({ project }: { project?: Project }) {
  const { data = [], isLoading } = useTasks(project?.id);
  const { move } = useTaskMutations(project?.id);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const grouped = useMemo(() => {
    const buckets: Record<TaskStatus, Task[]> = { todo: [], in_progress: [], done: [] };
    for (const t of data) buckets[t.status]?.push(t);
    for (const k of Object.keys(buckets) as TaskStatus[]) {
      buckets[k].sort((a, b) => a.position - b.position);
    }
    return buckets;
  }, [data]);

  const activeTask = activeId ? data.find((t) => t.id === activeId) ?? null : null;

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
  }

  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const { active, over } = e;
    if (!over) return;

    const activeTask = data.find((t) => t.id === active.id);
    if (!activeTask) return;

    const overData = over.data.current as { type?: string; status?: TaskStatus } | undefined;
    const overTask = data.find((t) => t.id === over.id);

    let targetStatus: TaskStatus = activeTask.status;
    let targetIndex = grouped[activeTask.status].length;

    if (overData?.type === "column" && overData.status) {
      targetStatus = overData.status;
      targetIndex = grouped[targetStatus].length;
    } else if (overTask) {
      targetStatus = overTask.status;
      const list = grouped[targetStatus];
      targetIndex = list.findIndex((t) => t.id === overTask.id);
      if (targetIndex < 0) targetIndex = list.length;
    }

    if (targetStatus === activeTask.status && activeTask.position === targetIndex) return;

    move.mutate({ id: activeTask.id, status: targetStatus, position: targetIndex });
  }

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="glass min-h-[300px] animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {COLUMNS.map((c) => (
            <KanbanColumn
              key={c.id}
              status={c.id}
              title={c.title}
              accent={c.accent}
              tasks={grouped[c.id]}
              onOpen={(id) => setOpenTaskId(id)}
            />
          ))}
        </div>
        <DragOverlay>{activeTask && <TaskCard task={activeTask} overlay />}</DragOverlay>
      </DndContext>
      <TaskDrawer
        task={openTaskId ? data.find((t) => t.id === openTaskId) ?? null : null}
        onClose={() => setOpenTaskId(null)}
      />
    </>
  );
}
