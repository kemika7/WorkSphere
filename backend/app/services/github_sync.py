"""Pull recent activity from GitHub into the git_activity table.

Phase 2 v1: manual sync triggered by the user. Phase 2.5 will add webhook
delivery + background poll.
"""
from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.integrations.github import github
from app.models.git_activity import GitActivity
from app.models.social_account import SocialAccount
from app.models.user import User


async def get_github_account(db: AsyncSession, user_id: str) -> SocialAccount | None:
    return (
        await db.execute(
            select(SocialAccount).where(
                SocialAccount.user_id == user_id, SocialAccount.provider == "github"
            )
        )
    ).scalar_one_or_none()


async def list_user_repos(db: AsyncSession, user_id: str) -> list[dict[str, Any]]:
    account = await get_github_account(db, user_id)
    if not account or not account.access_token:
        return []
    repos = await github.list_repos(account.access_token)
    return [
        {
            "id": r["id"],
            "full_name": r["full_name"],
            "private": r.get("private", False),
            "default_branch": r.get("default_branch", "main"),
            "pushed_at": r.get("pushed_at"),
            "html_url": r.get("html_url"),
            "description": r.get("description"),
        }
        for r in repos
    ]


async def _author_user(db: AsyncSession, email: str | None) -> User | None:
    if not email:
        return None
    return (await db.execute(select(User).where(User.email == email))).scalar_one_or_none()


def _parse_iso(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


async def sync_repo(
    db: AsyncSession,
    *,
    user_id: str,
    full_name: str,
    project_id: str | None = None,
    commit_limit: int = 50,
    pr_limit: int = 25,
) -> dict[str, int]:
    """Fetch recent commits + PRs for a repo, upsert into git_activity.

    Returns counts of inserted rows. Existing rows (matched on sha+repo for
    commits, or activity_type+repo+sha for PRs) are skipped.
    """
    account = await get_github_account(db, user_id)
    if not account or not account.access_token:
        raise PermissionError("GitHub not connected for this user")

    inserted_commits = 0
    inserted_prs = 0
    inserted_branches = 0

    commits = await github.list_commits(account.access_token, full_name, per_page=commit_limit)
    seen_branches: set[str] = set()

    for c in commits:
        sha = c.get("sha")
        if not sha:
            continue
        existing = (
            await db.execute(
                select(GitActivity).where(
                    GitActivity.repo == full_name,
                    GitActivity.sha == sha,
                    GitActivity.activity_type == "commit",
                )
            )
        ).scalar_one_or_none()
        if existing:
            continue

        commit_payload = c.get("commit") or {}
        author_block = commit_payload.get("author") or {}
        author_email = author_block.get("email")
        message = commit_payload.get("message", "").splitlines()[0][:500] if commit_payload.get("message") else None
        occurred_at = _parse_iso(author_block.get("date"))
        author = await _author_user(db, author_email)
        attributed = author.id if author else user_id

        db.add(
            GitActivity(
                user_id=attributed,
                project_id=project_id,
                activity_type="commit",
                repo=full_name,
                branch=None,
                sha=sha,
                title=message,
                url=c.get("html_url"),
                occurred_at=occurred_at or datetime.utcnow(),
            )
        )
        inserted_commits += 1

    pulls = await github.list_pulls(account.access_token, full_name, per_page=pr_limit)
    for p in pulls:
        pr_id = str(p.get("id"))
        existing = (
            await db.execute(
                select(GitActivity).where(
                    GitActivity.repo == full_name,
                    GitActivity.sha == pr_id,
                    GitActivity.activity_type == "pr",
                )
            )
        ).scalar_one_or_none()
        if existing:
            continue

        user_block = p.get("user") or {}
        author_email = None  # PRs don't expose email; fall back to syncer
        author = await _author_user(db, author_email)
        attributed = author.id if author else user_id
        head = p.get("head") or {}
        head_ref = head.get("ref")
        if head_ref and head_ref not in seen_branches:
            seen_branches.add(head_ref)

        db.add(
            GitActivity(
                user_id=attributed,
                project_id=project_id,
                activity_type="pr",
                repo=full_name,
                branch=head_ref,
                sha=pr_id,
                title=f"#{p.get('number')} {p.get('title', '')}",
                body=user_block.get("login"),
                url=p.get("html_url"),
                occurred_at=_parse_iso(p.get("updated_at")) or datetime.utcnow(),
            )
        )
        inserted_prs += 1

    for branch in seen_branches:
        existing = (
            await db.execute(
                select(GitActivity).where(
                    GitActivity.repo == full_name,
                    GitActivity.branch == branch,
                    GitActivity.activity_type == "branch",
                )
            )
        ).scalar_one_or_none()
        if existing:
            continue
        db.add(
            GitActivity(
                user_id=user_id,
                project_id=project_id,
                activity_type="branch",
                repo=full_name,
                branch=branch,
                sha=None,
                title=f"branch {branch}",
                url=None,
                occurred_at=datetime.utcnow(),
            )
        )
        inserted_branches += 1

    await db.commit()
    return {
        "commits": inserted_commits,
        "prs": inserted_prs,
        "branches": inserted_branches,
    }
