import csv
import io
from datetime import datetime

from fastapi import APIRouter, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select

from app.deps import DbSession, MyTeamIds, team_member_ids
from app.models.git_activity import GitActivity
from app.models.project import Project
from app.models.task import Task

router = APIRouter(prefix="/exports", tags=["exports"])


_TASK_HEADER = [
    "id",
    "project_id",
    "title",
    "status",
    "priority",
    "assignee_id",
    "due_date",
    "created_at",
    "updated_at",
]
_GIT_HEADER = ["id", "user_id", "type", "repo", "branch", "sha", "title", "occurred_at"]


def _csv_response(filename: str, rows: list[list[str]], header: list[str]) -> StreamingResponse:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(header)
    writer.writerows(rows)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _iso(value: datetime | None) -> str:
    return value.isoformat() if value else ""


@router.get("/tasks.csv")
async def export_tasks(
    team_ids: MyTeamIds,
    db: DbSession,
    project_id: str | None = Query(default=None),
) -> StreamingResponse:
    if not team_ids:
        return _csv_response("tasks.csv", [], _TASK_HEADER)

    if project_id:
        project = (
            await db.execute(select(Project).where(Project.id == project_id))
        ).scalar_one_or_none()
        if not project or project.team_id not in team_ids:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Project not found")
        stmt = select(Task).where(Task.project_id == project_id)
    else:
        stmt = (
            select(Task)
            .join(Project, Project.id == Task.project_id)
            .where(Project.team_id.in_(team_ids))
        )

    rows = (await db.execute(stmt.order_by(Task.created_at))).scalars().all()
    csv_rows = [
        [
            t.id,
            t.project_id,
            t.title,
            t.status,
            t.priority,
            t.assignee_id or "",
            _iso(t.due_date),
            _iso(t.created_at),
            _iso(t.updated_at),
        ]
        for t in rows
    ]
    return _csv_response("tasks.csv", csv_rows, _TASK_HEADER)


@router.get("/git_activity.csv")
async def export_git(team_ids: MyTeamIds, db: DbSession) -> StreamingResponse:
    if not team_ids:
        return _csv_response("git_activity.csv", [], _GIT_HEADER)
    member_ids = await team_member_ids(db, team_ids)
    rows = (
        await db.execute(
            select(GitActivity)
            .where(GitActivity.user_id.in_(member_ids))
            .order_by(GitActivity.occurred_at)
        )
    ).scalars().all()
    csv_rows = [
        [
            r.id,
            r.user_id,
            r.activity_type,
            r.repo,
            r.branch or "",
            r.sha or "",
            (r.title or "").replace("\n", " "),
            _iso(r.occurred_at),
        ]
        for r in rows
    ]
    return _csv_response("git_activity.csv", csv_rows, _GIT_HEADER)
