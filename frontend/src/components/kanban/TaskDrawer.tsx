import { AnimatePresence, motion } from "framer-motion";
import { Calendar, Flag, Trash2, X } from "lucide-react";

import { CommentsThread } from "../comments/CommentsThread";
import { Button } from "../ui/Button";
import { useTaskMutations } from "../../hooks/useTasks";
import type { Task } from "../../types";

interface Props {
  task: Task | null;
  onClose: () => void;
}

export function TaskDrawer({ task, onClose }: Props) {
  const { remove } = useTaskMutations(task?.project_id);
  const open = !!task;

  return (
    <AnimatePresence>
      {open && task && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm"
          />
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 240 }}
            className="fixed right-0 top-0 z-40 flex h-full w-full max-w-md flex-col border-l border-white/5 bg-bg/95 backdrop-blur-xl"
          >
            <header className="flex items-start justify-between gap-3 border-b border-white/5 px-5 py-4">
              <div className="min-w-0">
                <div className="text-[11px] uppercase tracking-wide text-text-muted">
                  {task.status.replace("_", " ")}
                </div>
                <h2 className="font-display text-lg font-semibold leading-tight">
                  {task.title}
                </h2>
              </div>
              <button
                onClick={onClose}
                className="grid h-8 w-8 place-items-center rounded-lg text-text-muted hover:bg-white/5 hover:text-white"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </header>

            <div className="space-y-5 overflow-y-auto px-5 py-5">
              <div className="flex flex-wrap gap-3 text-xs text-text-muted">
                <span className="inline-flex items-center gap-1">
                  <Flag size={12} /> {task.priority}
                </span>
                {task.due_date && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar size={12} />
                    {new Date(task.due_date).toLocaleDateString()}
                  </span>
                )}
              </div>

              {task.description && (
                <p className="whitespace-pre-wrap text-sm text-text">{task.description}</p>
              )}

              <div>
                <h3 className="mb-3 text-xs font-medium uppercase tracking-wide text-text-muted">
                  Comments
                </h3>
                <CommentsThread taskId={task.id} />
              </div>
            </div>

            <footer className="flex items-center justify-end border-t border-white/5 px-5 py-3">
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  remove.mutate(task.id);
                  onClose();
                }}
              >
                <Trash2 size={14} /> Delete
              </Button>
            </footer>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
