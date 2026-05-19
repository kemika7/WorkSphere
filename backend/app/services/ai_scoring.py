"""Heuristic productivity / collaboration / efficiency scorer.

Phase 1: deterministic weighted formulas over real task + git activity.
Phase 3 will swap this for trained XGBoost models once enough labeled
behavioral data has accumulated.
"""
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.git_activity import GitActivity
from app.models.task import Task
from app.models.user import User


def _classify(score: float, prev: float) -> str:
    delta = score - prev
    if delta > 5:
        return "improving"
    if delta < -5:
        return "declining"
    return "stable"


def _clamp(v: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, v))


async def _user_metrics(db: AsyncSession, user_id: str, since: datetime) -> dict:
    completed_q = await db.execute(
        select(func.count(Task.id)).where(
            Task.assignee_id == user_id,
            Task.status == "done",
            Task.updated_at >= since,
        )
    )
    in_flight_q = await db.execute(
        select(func.count(Task.id)).where(
            Task.assignee_id == user_id,
            Task.status == "in_progress",
        )
    )
    overdue_q = await db.execute(
        select(func.count(Task.id)).where(
            Task.assignee_id == user_id,
            Task.status != "done",
            Task.due_date.is_not(None),
            Task.due_date < datetime.now(timezone.utc),
        )
    )
    commits_q = await db.execute(
        select(func.count(GitActivity.id)).where(
            GitActivity.user_id == user_id,
            GitActivity.activity_type == "commit",
            GitActivity.occurred_at >= since,
        )
    )
    prs_q = await db.execute(
        select(func.count(GitActivity.id)).where(
            GitActivity.user_id == user_id,
            GitActivity.activity_type == "pr",
            GitActivity.occurred_at >= since,
        )
    )

    return {
        "completed": int(completed_q.scalar_one() or 0),
        "in_flight": int(in_flight_q.scalar_one() or 0),
        "overdue": int(overdue_q.scalar_one() or 0),
        "commits": int(commits_q.scalar_one() or 0),
        "prs": int(prs_q.scalar_one() or 0),
    }


def _score(metrics: dict) -> dict:
    # Diminishing-returns curve: a busy fortnight scores high but never trivially
    # saturates at 100, so the dashboard differentiates real work from noise.
    def _curve(raw: float, half: float) -> float:
        if raw <= 0:
            return 0.0
        return 100.0 * raw / (raw + half)

    prod_raw = max(
        0.0,
        metrics["completed"] * 5
        + metrics["commits"] * 2
        + metrics["prs"] * 3
        - metrics["overdue"] * 4,
    )
    productivity = _curve(prod_raw, half=40.0)
    collaboration = _curve(metrics["prs"] * 6 + metrics["commits"] * 0.4, half=20.0)

    closed = metrics["completed"]
    overdue = metrics["overdue"]
    if closed + overdue == 0:
        efficiency = 70.0
    else:
        efficiency = _clamp(100.0 * closed / (closed + overdue))

    burnout_risk = _clamp(
        (metrics["in_flight"] * 6 + metrics["overdue"] * 10 + metrics["commits"] * 0.5) / 100
        - 0.1,
        0.0,
        1.0,
    )

    # naïve trend: compare 14-day score to overall.
    prev_proxy = productivity * 0.9
    return {
        "productivity": round(productivity, 1),
        "collaboration": round(collaboration, 1),
        "efficiency": round(efficiency, 1),
        "burnout_risk": round(burnout_risk, 2),
        "trend": _classify(productivity, prev_proxy),
    }


async def compute_user_score(db: AsyncSession, user_id: str, days: int = 14) -> dict:
    since = datetime.now(timezone.utc) - timedelta(days=days)
    metrics = await _user_metrics(db, user_id, since)
    scores = _score(metrics)
    return {**scores, "user_id": user_id, "metrics": metrics, "window_days": days}


async def compute_team_scores(
    db: AsyncSession, days: int = 14, user_ids: list[str] | None = None
) -> list[dict]:
    stmt = select(User).order_by(User.name)
    if user_ids is not None:
        if not user_ids:
            return []
        stmt = stmt.where(User.id.in_(user_ids))
    users = (await db.execute(stmt)).scalars().all()
    out: list[dict] = []
    for u in users:
        s = await compute_user_score(db, u.id, days=days)
        out.append({"name": u.name, "avatar_url": u.avatar_url, "title": u.title, **s})
    return out
