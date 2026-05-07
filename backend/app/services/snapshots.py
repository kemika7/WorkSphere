"""Persist weekly AI score snapshots into the ai_scores table.

Run via the /ai/snapshot/run endpoint (admin) or schedule it externally
(cron, GitHub Actions, k8s CronJob). Each call writes one row per user
covering the prior 7-day window, idempotent on (user_id, period_start, period_end).
"""
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.ai_score import AIScore
from app.models.user import User
from app.services.ai_scoring import compute_user_score


def _week_window(now: datetime | None = None) -> tuple[datetime, datetime]:
    end = (now or datetime.now(timezone.utc)).replace(microsecond=0)
    start = end - timedelta(days=7)
    return start, end


async def write_weekly_snapshot(db: AsyncSession) -> dict[str, int]:
    period_start, period_end = _week_window()
    users = (await db.execute(select(User))).scalars().all()
    inserted = 0
    skipped = 0

    for u in users:
        existing = (
            await db.execute(
                select(AIScore).where(
                    AIScore.user_id == u.id,
                    AIScore.period_start == period_start,
                    AIScore.period_end == period_end,
                )
            )
        ).scalar_one_or_none()
        if existing:
            skipped += 1
            continue

        score = await compute_user_score(db, u.id, days=7)
        db.add(
            AIScore(
                user_id=u.id,
                period_start=period_start,
                period_end=period_end,
                productivity=score["productivity"],
                collaboration=score["collaboration"],
                efficiency=score["efficiency"],
                burnout_risk=score["burnout_risk"],
                trend=score["trend"],
            )
        )
        inserted += 1

    await db.commit()
    return {"inserted": inserted, "skipped": skipped, "users": len(users)}


async def user_score_history(
    db: AsyncSession, user_id: str, weeks: int = 12
) -> list[dict]:
    rows = (
        await db.execute(
            select(AIScore)
            .where(AIScore.user_id == user_id)
            .order_by(AIScore.period_end.desc())
            .limit(weeks)
        )
    ).scalars().all()
    return [
        {
            "period_start": r.period_start.isoformat(),
            "period_end": r.period_end.isoformat(),
            "productivity": r.productivity,
            "collaboration": r.collaboration,
            "efficiency": r.efficiency,
            "burnout_risk": r.burnout_risk,
            "trend": r.trend,
        }
        for r in reversed(rows)
    ]
