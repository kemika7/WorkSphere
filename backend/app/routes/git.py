from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, select

from app.deps import CurrentUser, DbSession, MyTeamIds, team_member_ids
from app.integrations.github import GitHubError, github
from app.models.git_activity import GitActivity
from app.models.project import Project
from app.models.social_account import SocialAccount
from app.models.user import User
from app.services.github_sync import get_github_account, list_user_repos, sync_repo
from app.services.realtime import emit_analytics_updated, emit_git_synced

router = APIRouter(prefix="/git", tags=["git"])


@router.get("/activity")
async def list_activity(
    team_ids: MyTeamIds, db: DbSession, limit: int = 25
) -> list[dict]:
    if not team_ids:
        return []
    member_ids = await team_member_ids(db, team_ids)
    rows = (
        await db.execute(
            select(GitActivity, User)
            .join(User, User.id == GitActivity.user_id)
            .where(GitActivity.user_id.in_(member_ids))
            .order_by(desc(GitActivity.occurred_at))
            .limit(limit)
        )
    ).all()
    return [
        {
            "id": r.id,
            "user_id": r.user_id,
            "author_name": u.name,
            "author_avatar": u.avatar_url,
            "type": r.activity_type,
            "repo": r.repo,
            "branch": r.branch,
            "sha": r.sha,
            "title": r.title,
            "url": r.url,
            "occurred_at": r.occurred_at.isoformat(),
        }
        for r, u in rows
    ]


@router.get("/me/connection")
async def my_connection(current: CurrentUser, db: DbSession) -> dict:
    account = await get_github_account(db, current.id)
    return {
        "oauth_configured": github.configured,
        "configured": github.configured,  # back-compat
        "connected": bool(account),
        "provider": "github",
        "handle": account.handle if account else None,
        "linked_at": account.created_at.isoformat() if account else None,
    }


@router.delete("/me/connection", status_code=status.HTTP_204_NO_CONTENT)
async def disconnect(current: CurrentUser, db: DbSession) -> None:
    account = await get_github_account(db, current.id)
    if account:
        await db.delete(account)
        await db.commit()


class ConnectPatIn(BaseModel):
    token: str = Field(min_length=10, max_length=255)


@router.post("/connect-pat")
async def connect_pat(payload: ConnectPatIn, current: CurrentUser, db: DbSession) -> dict:
    """Validate a GitHub Personal Access Token and store it as the user's connection.

    No OAuth app required. Token needs `repo` (or `public_repo`) and
    `read:user` scopes for the sync flows to work.
    """
    import httpx

    token = payload.token.strip()
    if not token:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Empty token")

    try:
        profile = await github.fetch_profile(token)
    except httpx.HTTPStatusError as e:
        if e.response.status_code == 401:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                "GitHub rejected the token (401). Check the token isn't expired "
                "and that it has the 'read:user' scope (classic PAT) or 'Profile "
                "(read)' permission (fine-grained PAT).",
            ) from e
        if e.response.status_code == 403:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                "Token authenticated but is missing required scopes. Add "
                "'read:user' and 'repo' (or 'public_repo') and try again.",
            ) from e
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"GitHub rejected the token: HTTP {e.response.status_code}",
        ) from e
    except httpx.HTTPError as e:
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY, f"Could not reach GitHub: {e}"
        ) from e

    provider_user_id = str(profile.get("id"))
    handle = profile.get("login")

    existing = (
        await db.execute(
            select(SocialAccount).where(
                SocialAccount.provider == "github",
                SocialAccount.user_id == current.id,
            )
        )
    ).scalar_one_or_none()

    if existing:
        existing.provider_user_id = provider_user_id
        existing.handle = handle
        existing.access_token = token
    else:
        # Make sure no other user has bound the same GitHub identity
        clash = (
            await db.execute(
                select(SocialAccount).where(
                    SocialAccount.provider == "github",
                    SocialAccount.provider_user_id == provider_user_id,
                )
            )
        ).scalar_one_or_none()
        if clash:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                f"This GitHub account (@{handle}) is already linked to another user.",
            )
        db.add(
            SocialAccount(
                user_id=current.id,
                provider="github",
                provider_user_id=provider_user_id,
                handle=handle,
                access_token=token,
            )
        )

    await db.commit()
    return {"connected": True, "handle": handle, "method": "pat"}


@router.get("/repos")
async def list_repos(current: CurrentUser, db: DbSession) -> list[dict]:
    try:
        return await list_user_repos(db, current.id)
    except GitHubError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"GitHub error: {e}") from e


class SetRepoIn(BaseModel):
    repo_url: str | None = Field(default=None, max_length=500)


@router.post("/projects/{project_id}/repo")
async def set_project_repo(
    project_id: str,
    payload: SetRepoIn,
    team_ids: MyTeamIds,
    db: DbSession,
) -> dict:
    p = (
        await db.execute(select(Project).where(Project.id == project_id))
    ).scalar_one_or_none()
    if not p or p.team_id not in team_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Project not found")
    p.repo_url = payload.repo_url
    await db.commit()
    return {"id": p.id, "repo_url": p.repo_url}


class SyncIn(BaseModel):
    full_name: str = Field(min_length=1, max_length=255)
    project_id: str | None = None


@router.post("/sync")
async def trigger_sync(payload: SyncIn, current: CurrentUser, db: DbSession) -> dict:
    try:
        result = await sync_repo(
            db,
            user_id=current.id,
            full_name=payload.full_name,
            project_id=payload.project_id,
        )
    except PermissionError as e:
        raise HTTPException(status.HTTP_403_FORBIDDEN, str(e)) from e
    except GitHubError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"GitHub error: {e}") from e
    await emit_git_synced(project_id=payload.project_id, repo=payload.full_name)
    await emit_analytics_updated(project_id=payload.project_id, reason="git.synced")
    return {"repo": payload.full_name, **result}
