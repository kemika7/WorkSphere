"""Generate a weekly digest for a user or team — text + structured highlights."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.git_activity import GitActivity
from app.models.user import User
from app.services.ai_scoring import compute_user_score


async def heatmap(db: AsyncSession, user_id: str | None = None, days: int = 90) -> list[dict]:
    """Per-day GitHub activity (commits + PRs) for the last N days.

    Mirrors a GitHub contribution graph: only Git-sourced events count. Completed
    tasks were intentionally dropped — the heatmap is meant to reflect what the
    user sees on their GitHub profile, not internal task throughput.
    """
    since = datetime.now(timezone.utc) - timedelta(days=days)

    commits_q = select(
        func.date_trunc("day", GitActivity.occurred_at).label("d"),
        func.count(GitActivity.id),
    ).where(GitActivity.activity_type == "commit", GitActivity.occurred_at >= since)
    if user_id:
        commits_q = commits_q.where(GitActivity.user_id == user_id)
    commits_q = commits_q.group_by("d")

    prs_q = select(
        func.date_trunc("day", GitActivity.occurred_at).label("d"),
        func.count(GitActivity.id),
    ).where(GitActivity.activity_type == "pr", GitActivity.occurred_at >= since)
    if user_id:
        prs_q = prs_q.where(GitActivity.user_id == user_id)
    prs_q = prs_q.group_by("d")

    commits = {row[0]: int(row[1]) for row in (await db.execute(commits_q)).all()}
    prs = {row[0]: int(row[1]) for row in (await db.execute(prs_q)).all()}

    keys = sorted(set(commits) | set(prs))
    return [
        {
            "date": k.date().isoformat(),
            "commits": commits.get(k, 0),
            "prs": prs.get(k, 0),
            "total": commits.get(k, 0) + prs.get(k, 0),
        }
        for k in keys
    ]


async def weekly_summary(db: AsyncSession, user_id: str) -> dict:
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not user:
        return {"summary": "User not found.", "highlights": []}

    week = await compute_user_score(db, user_id, days=7)
    fortnight = await compute_user_score(db, user_id, days=14)
    delta = week["productivity"] - (fortnight["productivity"] - week["productivity"])

    highlights: list[str] = []
    m = week["metrics"]
    if m["completed"]:
        highlights.append(f"Completed {m['completed']} task(s) this week.")
    if m["commits"]:
        highlights.append(f"Pushed {m['commits']} commit(s).")
    if m["prs"]:
        highlights.append(f"Authored {m['prs']} pull request(s).")
    if m["overdue"]:
        highlights.append(
            f"⚠ {m['overdue']} overdue task(s) — consider rescoping or asking for help."
        )
    if week["burnout_risk"] >= 0.6:
        highlights.append("Burnout risk is elevated. Take a real break.")

    if delta > 5:
        narrative = f"{user.name.split()[0]}, you're trending up — productivity grew {delta:+.0f} pts week-over-week."
    elif delta < -5:
        narrative = f"{user.name.split()[0]}, productivity dipped {abs(delta):.0f} pts — likely fewer completions or more overdue items."
    else:
        narrative = f"{user.name.split()[0]}, you held a steady pace this week."

    return {
        "user_id": user_id,
        "summary": narrative,
        "highlights": highlights,
        "score": week,
        "delta_productivity": round(delta, 1),
    }
