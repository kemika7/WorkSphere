from fastapi import APIRouter
from sqlalchemy import select

from app.deps import CurrentUser, DbSession
from app.models.team import Team, TeamMember

router = APIRouter(prefix="/workspaces", tags=["workspaces"])


@router.get("/me")
async def my_workspaces(current: CurrentUser, db: DbSession) -> list[dict]:
    rows = (
        await db.execute(
            select(Team, TeamMember.role)
            .join(TeamMember, TeamMember.team_id == Team.id)
            .where(TeamMember.user_id == current.id)
            .order_by(Team.name)
        )
    ).all()
    return [
        {
            "id": t.id,
            "name": t.name,
            "slug": t.slug,
            "role": role,
            "is_owner": t.owner_id == current.id,
        }
        for t, role in rows
    ]
