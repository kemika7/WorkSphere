import { type FormEvent, useState } from "react";
import { Trash2 } from "lucide-react";

import {
  useComments,
  useCommentMutations,
  useCommentsRealtime,
} from "../../hooks/useComments";
import { Button } from "../ui/Button";
import { useAuthStore } from "../../store/auth";

export function CommentsThread({ taskId }: { taskId: string }) {
  const { data: comments = [] } = useComments(taskId);
  const { create, remove } = useCommentMutations(taskId);
  useCommentsRealtime(taskId);
  const me = useAuthStore((s) => s.user);
  const [draft, setDraft] = useState("");

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const v = draft.trim();
    if (!v) return;
    create.mutate(v);
    setDraft("");
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {comments.length === 0 && (
          <li className="text-sm text-text-muted">No comments yet — start the thread.</li>
        )}
        {comments.map((c) => (
          <li key={c.id} className="rounded-xl border border-white/5 bg-surface/60 p-3">
            <div className="mb-1 flex items-center justify-between text-xs text-text-muted">
              <span>{c.user_name ?? "Unknown"} · {new Date(c.created_at).toLocaleString()}</span>
              {(c.user_id === me?.id || me?.role === "owner" || me?.role === "admin") && (
                <button
                  onClick={() => remove.mutate(c.id)}
                  className="text-text-muted hover:text-danger"
                  aria-label="Delete"
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
            <div className="whitespace-pre-wrap text-sm">{c.content}</div>
          </li>
        ))}
      </ul>

      <form onSubmit={onSubmit} className="space-y-2">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={3}
          placeholder="Write a comment… use @name to mention"
          className="w-full rounded-xl border border-white/5 bg-surface/70 px-3 py-2 text-sm placeholder:text-text-muted/60 focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={!draft.trim() || create.isPending}>
            {create.isPending ? "Posting…" : "Post comment"}
          </Button>
        </div>
      </form>
    </div>
  );
}
