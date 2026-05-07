"""Workspace bootstrap: every user gets a Team they own + a starter Project.

Called from auth.register and from first-time GitHub sign-in inside
_resolve_or_create_user.
"""
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.project import Project
from app.models.team import Team, TeamMember
from app.models.user import User


async def create_personal_workspace(db: AsyncSession, user: User) -> Team:
    short = uuid.uuid4().hex[:10]
    team = Team(
        name=f"{user.name}'s Workspace",
        slug=f"ws-{short}",
        owner_id=user.id,
    )
    db.add(team)
    await db.flush()

    db.add(TeamMember(team_id=team.id, user_id=user.id, role="owner"))

    project = Project(
        team_id=team.id,
        name="My Project",
        slug=f"proj-{uuid.uuid4().hex[:8]}",
        description="Starter project — drag tasks here.",
    )
    db.add(project)
    await db.flush()
    return team
