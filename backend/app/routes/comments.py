from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.deps import CurrentUser, DbSession, MyTeamIds
from app.models.comment import Comment
from app.models.project import Project
from app.models.task import Task
from app.services.mentions import notify_mentions, resolve_mentions
from app.websocket.manager import manager

router = APIRouter(prefix="/tasks/{task_id}/comments", tags=["comments"])


class CommentIn(BaseModel):
    content: str = Field(min_length=1, max_length=5000)


class CommentOut(BaseModel):
    id: str
    task_id: str
    user_id: str
    user_name: str | None
    content: str
    created_at: str


async def _ensure_task_in_teams(db, task_id: str, team_ids: list[str]) -> Task:
    if not team_ids:
        from fastapi import HTTPException, status as st

        raise HTTPException(st.HTTP_404_NOT_FOUND, "Task not found")
    row = (
        await db.execute(
            select(Task, Project.team_id)
            .join(Project, Project.id == Task.project_id)
            .where(Task.id == task_id)
        )
    ).first()
    if not row or row[1] not in team_ids:
        from fastapi import HTTPException, status as st

        raise HTTPException(st.HTTP_404_NOT_FOUND, "Task not found")
    return row[0]


@router.get("", response_model=list[CommentOut])
async def list_comments(
    task_id: str, team_ids: MyTeamIds, db: DbSession
) -> list[CommentOut]:
    await _ensure_task_in_teams(db, task_id, team_ids)
    rows = (
        await db.execute(
            select(Comment).where(Comment.task_id == task_id).order_by(Comment.created_at)
        )
    ).scalars().all()
    if not rows:
        return []
    user_ids = list({r.user_id for r in rows})
    from app.models.user import User

    users = {
        u.id: u.name
        for u in (await db.execute(select(User).where(User.id.in_(user_ids)))).scalars().all()
    }
    return [
        CommentOut(
            id=c.id,
            task_id=c.task_id,
            user_id=c.user_id,
            user_name=users.get(c.user_id),
            content=c.content,
            created_at=c.created_at.isoformat(),
        )
        for c in rows
    ]


@router.post("", response_model=CommentOut, status_code=status.HTTP_201_CREATED)
async def create_comment(
    task_id: str,
    payload: CommentIn,
    current: CurrentUser,
    team_ids: MyTeamIds,
    db: DbSession,
) -> CommentOut:
    task = await _ensure_task_in_teams(db, task_id, team_ids)

    comment = Comment(task_id=task_id, user_id=current.id, content=payload.content)
    db.add(comment)
    await db.flush()

    mentioned = await resolve_mentions(db, payload.content)
    mentioned = [u for u in mentioned if u.id != current.id]
    await notify_mentions(
        db,
        actor_name=current.name,
        title=f"Mentioned on “{task.title[:60]}”",
        body=payload.content,
        link=f"/tasks?task={task.id}",
        mentioned=mentioned,
    )

    await db.commit()
    await db.refresh(comment)

    out = CommentOut(
        id=comment.id,
        task_id=task_id,
        user_id=current.id,
        user_name=current.name,
        content=comment.content,
        created_at=comment.created_at.isoformat(),
    )
    await manager.broadcast("comment.created", out.model_dump())
    return out


@router.delete("/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_comment(
    task_id: str,
    comment_id: str,
    current: CurrentUser,
    team_ids: MyTeamIds,
    db: DbSession,
) -> None:
    await _ensure_task_in_teams(db, task_id, team_ids)
    comment = (
        await db.execute(
            select(Comment).where(Comment.id == comment_id, Comment.task_id == task_id)
        )
    ).scalar_one_or_none()
    if not comment:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Comment not found")
    if comment.user_id != current.id and current.role not in {"owner", "admin"}:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not yours")
    await db.delete(comment)
    await db.commit()
    await manager.broadcast("comment.deleted", {"id": comment_id, "task_id": task_id})
