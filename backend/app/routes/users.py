from fastapi import APIRouter
from sqlalchemy import select

from app.deps import DbSession, MyTeamIds
from app.models.team import TeamMember
from app.models.user import User
from app.schemas.user import UserOut

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=list[UserOut])
async def list_users(team_ids: MyTeamIds, db: DbSession) -> list[UserOut]:
    if not team_ids:
        return []
    rows = (
        await db.execute(
            select(User)
            .join(TeamMember, TeamMember.user_id == User.id)
            .where(TeamMember.team_id.in_(team_ids))
            .order_by(User.name)
            .distinct()
        )
    ).scalars().all()
    return [UserOut.model_validate(u) for u in rows]
