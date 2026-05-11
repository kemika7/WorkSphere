from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.deps import CurrentUser, DbSession, MyTeamIds
from app.models.project import Project
from app.models.task import Task
from app.schemas.task import TaskCreate, TaskMove, TaskOut, TaskUpdate
from app.services.audit import audit
from app.services.realtime import emit_analytics_updated
from app.websocket.manager import manager

router = APIRouter(prefix="/tasks", tags=["tasks"])


async def _next_position(db: AsyncSession, project_id: str, status_value: str) -> int:
    result = await db.execute(
        select(func.coalesce(func.max(Task.position), -1)).where(
            Task.project_id == project_id, Task.status == status_value
        )
    )
    return int(result.scalar_one()) + 1


async def _ensure_project_in_teams(
    db: AsyncSession, project_id: str, team_ids: list[str]
) -> Project:
    if not team_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Project not found")
    project = (
        await db.execute(select(Project).where(Project.id == project_id))
    ).scalar_one_or_none()
    if not project or project.team_id not in team_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Project not found")
    return project


async def _load_task_in_teams(
    db: AsyncSession, task_id: str, team_ids: list[str]
) -> Task:
    if not team_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Task not found")
    row = (
        await db.execute(
            select(Task, Project.team_id)
            .join(Project, Project.id == Task.project_id)
            .where(Task.id == task_id)
        )
    ).first()
    if not row:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Task not found")
    task, team_id = row
    if team_id not in team_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Task not found")
    return task


@router.get("", response_model=list[TaskOut])
async def list_tasks(
    team_ids: MyTeamIds,
    db: DbSession,
    project_id: str | None = Query(default=None),
) -> list[TaskOut]:
    if not team_ids:
        return []
    stmt = (
        select(Task)
        .join(Project, Project.id == Task.project_id)
        .where(Project.team_id.in_(team_ids))
    )
    if project_id:
        stmt = stmt.where(Task.project_id == project_id)
    stmt = stmt.order_by(Task.status, Task.position, Task.created_at)
    rows = (await db.execute(stmt)).scalars().all()
    return [TaskOut.model_validate(t) for t in rows]


@router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
async def create_task(
    payload: TaskCreate, current: CurrentUser, team_ids: MyTeamIds, db: DbSession
) -> TaskOut:
    await _ensure_project_in_teams(db, payload.project_id, team_ids)
    position = await _next_position(db, payload.project_id, payload.status)
    task = Task(
        **payload.model_dump(),
        reporter_id=current.id,
        position=position,
    )
    db.add(task)
    await db.commit()
    await db.refresh(task)
    out = TaskOut.model_validate(task)
    await manager.broadcast("task.created", out.model_dump(mode="json"))
    await emit_analytics_updated(project_id=out.project_id, reason="task.created")
    return out


@router.patch("/{task_id}", response_model=TaskOut)
async def update_task(
    task_id: str, payload: TaskUpdate, team_ids: MyTeamIds, db: DbSession
) -> TaskOut:
    task = await _load_task_in_teams(db, task_id, team_ids)
    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(task, key, value)
    await db.commit()
    await db.refresh(task)
    out = TaskOut.model_validate(task)
    await manager.broadcast("task.updated", out.model_dump(mode="json"))
    await emit_analytics_updated(project_id=out.project_id, reason="task.updated")
    return out


@router.post("/{task_id}/move", response_model=TaskOut)
async def move_task(
    task_id: str, payload: TaskMove, team_ids: MyTeamIds, db: DbSession
) -> TaskOut:
    task = await _load_task_in_teams(db, task_id, team_ids)
    task.status = payload.status
    task.position = payload.position
    await db.commit()
    await db.refresh(task)
    out = TaskOut.model_validate(task)
    await manager.broadcast("task.moved", out.model_dump(mode="json"))
    await emit_analytics_updated(project_id=out.project_id, reason="task.moved")
    return out


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_task(
    task_id: str, current: CurrentUser, team_ids: MyTeamIds, db: DbSession
) -> None:
    task = await _load_task_in_teams(db, task_id, team_ids)
    title = task.title
    project_id = task.project_id
    await db.delete(task)
    await audit(
        db,
        actor_id=current.id,
        action="task.deleted",
        target_type="task",
        target_id=task_id,
        summary=title,
    )
    await db.commit()
    await manager.broadcast(
        "task.deleted", {"id": task_id, "project_id": project_id}
    )
    await emit_analytics_updated(project_id=project_id, reason="task.deleted")
