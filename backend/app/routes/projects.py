from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.deps import CurrentUser, DbSession, MyTeamIds
from app.models.project import Project
from app.schemas.project import ProjectCreate, ProjectOut
from app.services.audit import audit

router = APIRouter(prefix="/projects", tags=["projects"])


@router.get("", response_model=list[ProjectOut])
async def list_projects(team_ids: MyTeamIds, db: DbSession) -> list[ProjectOut]:
    if not team_ids:
        return []
    rows = (
        await db.execute(
            select(Project)
            .where(Project.team_id.in_(team_ids))
            .order_by(Project.created_at.desc())
        )
    ).scalars().all()
    return [ProjectOut.model_validate(p) for p in rows]


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
async def create_project(
    payload: ProjectCreate, current: CurrentUser, team_ids: MyTeamIds, db: DbSession
) -> ProjectOut:
    if payload.team_id not in team_ids:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not a member of that team")
    p = Project(**payload.model_dump())
    db.add(p)
    await db.flush()
    await audit(
        db,
        actor_id=current.id,
        action="project.created",
        target_type="project",
        target_id=p.id,
        summary=p.name,
    )
    await db.commit()
    await db.refresh(p)
    return ProjectOut.model_validate(p)


@router.get("/{project_id}", response_model=ProjectOut)
async def get_project(
    project_id: str, team_ids: MyTeamIds, db: DbSession
) -> ProjectOut:
    p = (
        await db.execute(select(Project).where(Project.id == project_id))
    ).scalar_one_or_none()
    if not p or p.team_id not in team_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Project not found")
    return ProjectOut.model_validate(p)
