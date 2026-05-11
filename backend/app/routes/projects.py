from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from app.deps import CurrentUser, DbSession, MyTeamIds
from app.models.project import Project
from app.schemas.project import ProjectCreate, ProjectOut
from app.services import project_analytics as pa
from app.services.audit import audit

router = APIRouter(prefix="/projects", tags=["projects"])


async def _load_project(
    db: DbSession, project_id: str, team_ids: list[str]
) -> Project:
    if not team_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Project not found")
    p = (
        await db.execute(select(Project).where(Project.id == project_id))
    ).scalar_one_or_none()
    if not p or p.team_id not in team_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Project not found")
    return p


def _validate_days(days: int) -> int:
    if days not in pa.VALID_TIMEFRAMES:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"days must be one of {sorted(pa.VALID_TIMEFRAMES)}",
        )
    return days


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
    p = await _load_project(db, project_id, team_ids)
    return ProjectOut.model_validate(p)


# ─── project-scoped analytics ────────────────────────────────────────────────


@router.get("/{project_id}/summary")
async def project_summary_route(
    project_id: str,
    team_ids: MyTeamIds,
    db: DbSession,
    days: int = Query(14, ge=1, le=365),
) -> dict:
    project = await _load_project(db, project_id, team_ids)
    return await pa.project_summary(db, project, days=_validate_days(days))


@router.get("/{project_id}/analytics")
async def project_analytics_route(
    project_id: str,
    team_ids: MyTeamIds,
    db: DbSession,
    days: int = Query(14, ge=1, le=365),
) -> dict:
    project = await _load_project(db, project_id, team_ids)
    d = _validate_days(days)
    return {
        "summary": await pa.project_summary(db, project, days=d),
        "trend": await pa.project_trend(db, project_id, days=d),
        "contributors": await pa.project_contributor_breakdown(db, project_id, days=d),
    }


@router.get("/{project_id}/ai-score")
async def project_ai_score_route(
    project_id: str,
    team_ids: MyTeamIds,
    db: DbSession,
    days: int = Query(14, ge=1, le=365),
) -> dict:
    project = await _load_project(db, project_id, team_ids)
    return await pa.project_ai_score(db, project, days=_validate_days(days))


@router.get("/{project_id}/insights")
async def project_insights_route(
    project_id: str,
    team_ids: MyTeamIds,
    db: DbSession,
    days: int = Query(14, ge=1, le=365),
) -> dict:
    project = await _load_project(db, project_id, team_ids)
    return await pa.project_insights(db, project, days=_validate_days(days))


@router.get("/{project_id}/git-activity")
async def project_git_activity_route(
    project_id: str,
    team_ids: MyTeamIds,
    db: DbSession,
    limit: int = Query(25, ge=1, le=200),
) -> list[dict]:
    await _load_project(db, project_id, team_ids)
    return await pa.project_git_activity(db, project_id, limit=limit)


@router.get("/{project_id}/trend")
async def project_trend_route(
    project_id: str,
    team_ids: MyTeamIds,
    db: DbSession,
    days: int = Query(14, ge=1, le=365),
) -> list[dict]:
    await _load_project(db, project_id, team_ids)
    return await pa.project_trend(db, project_id, days=_validate_days(days))
