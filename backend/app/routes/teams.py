from datetime import datetime

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select

from app.deps import DbSession, MyTeamIds
from app.models.team import Team

router = APIRouter(prefix="/teams", tags=["teams"])


class TeamOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    slug: str
    owner_id: str
    created_at: datetime


@router.get("", response_model=list[TeamOut])
async def list_teams(team_ids: MyTeamIds, db: DbSession) -> list[TeamOut]:
    if not team_ids:
        return []
    rows = (
        await db.execute(
            select(Team).where(Team.id.in_(team_ids)).order_by(Team.name)
        )
    ).scalars().all()
    return [TeamOut.model_validate(t) for t in rows]
