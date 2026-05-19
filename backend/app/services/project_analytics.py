"""Project-scoped analytics aggregation.

Every metric here is filtered by ``project_id``. The minimum-activity gates
(``MIN_ACTIVITY_FOR_AI``) prevent the frontend from showing fabricated
productivity scores for empty projects — instead the caller returns a
``data_available=False`` payload so the UI can render an empty state.
"""
from datetime import datetime, timedelta, timezone

from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.git_activity import GitActivity
from app.models.project import Project
from app.models.task import Task
from app.models.user import User

MIN_ACTIVITY_FOR_AI = 3  # at least N tasks+commits combined to compute scores
VALID_TIMEFRAMES = {7, 14, 30, 60, 90}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _since(days: int) -> datetime:
    return _now() - timedelta(days=max(1, days))


# ─── core counts ─────────────────────────────────────────────────────────────


async def _task_counts(
    db: AsyncSession, project_id: str, since: datetime
) -> dict[str, int]:
    completed = (
        await db.execute(
            select(func.count(Task.id)).where(
                Task.project_id == project_id,
                Task.status == "done",
                Task.updated_at >= since,
            )
        )
    ).scalar_one() or 0
    in_progress = (
        await db.execute(
            select(func.count(Task.id)).where(
                Task.project_id == project_id, Task.status == "in_progress"
            )
        )
    ).scalar_one() or 0
    todo = (
        await db.execute(
            select(func.count(Task.id)).where(
                Task.project_id == project_id, Task.status == "todo"
            )
        )
    ).scalar_one() or 0
    overdue = (
        await db.execute(
            select(func.count(Task.id)).where(
                Task.project_id == project_id,
                Task.status != "done",
                Task.due_date.is_not(None),
                Task.due_date < _now(),
            )
        )
    ).scalar_one() or 0
    total = (
        await db.execute(
            select(func.count(Task.id)).where(Task.project_id == project_id)
        )
    ).scalar_one() or 0
    return {
        "completed": int(completed),
        "in_progress": int(in_progress),
        "todo": int(todo),
        "overdue": int(overdue),
        "total": int(total),
    }


async def _git_counts(
    db: AsyncSession, project_id: str, since: datetime
) -> dict[str, int]:
    commits = (
        await db.execute(
            select(func.count(GitActivity.id)).where(
                GitActivity.project_id == project_id,
                GitActivity.activity_type == "commit",
                GitActivity.occurred_at >= since,
            )
        )
    ).scalar_one() or 0
    prs = (
        await db.execute(
            select(func.count(GitActivity.id)).where(
                GitActivity.project_id == project_id,
                GitActivity.activity_type == "pr",
                GitActivity.occurred_at >= since,
            )
        )
    ).scalar_one() or 0
    branches = (
        await db.execute(
            select(func.count(GitActivity.id)).where(
                GitActivity.project_id == project_id,
                GitActivity.activity_type == "branch",
                GitActivity.occurred_at >= since,
            )
        )
    ).scalar_one() or 0
    contributors = (
        await db.execute(
            select(func.count(func.distinct(GitActivity.user_id))).where(
                GitActivity.project_id == project_id,
                GitActivity.occurred_at >= since,
            )
        )
    ).scalar_one() or 0
    total = (
        await db.execute(
            select(func.count(GitActivity.id)).where(
                GitActivity.project_id == project_id
            )
        )
    ).scalar_one() or 0
    return {
        "commits": int(commits),
        "prs": int(prs),
        "branches": int(branches),
        "contributors": int(contributors),
        "total": int(total),
    }


# ─── public API ──────────────────────────────────────────────────────────────


async def project_summary(
    db: AsyncSession, project: Project, days: int = 14
) -> dict:
    """Headline numbers for the dashboard cards."""
    since = _since(days)
    tasks = await _task_counts(db, project.id, since)
    git = await _git_counts(db, project.id, since)
    has_any = tasks["total"] > 0 or git["total"] > 0
    return {
        "project_id": project.id,
        "window_days": days,
        "data_available": has_any,
        "tasks": tasks,
        "git": git,
        "repo_connected": bool(project.repo_url),
    }


async def project_trend(
    db: AsyncSession, project_id: str, days: int = 14
) -> list[dict]:
    """Per-day completed-tasks + commits time series."""
    since = _since(days)

    completed_rows = (
        await db.execute(
            select(
                func.date_trunc("day", Task.updated_at).label("d"),
                func.count(Task.id),
            )
            .where(
                Task.project_id == project_id,
                Task.status == "done",
                Task.updated_at >= since,
            )
            .group_by("d")
        )
    ).all()
    commit_rows = (
        await db.execute(
            select(
                func.date_trunc("day", GitActivity.occurred_at).label("d"),
                func.count(GitActivity.id),
            )
            .where(
                GitActivity.project_id == project_id,
                GitActivity.activity_type == "commit",
                GitActivity.occurred_at >= since,
            )
            .group_by("d")
        )
    ).all()

    by_day_completed = {row[0].date(): int(row[1]) for row in completed_rows}
    by_day_commits = {row[0].date(): int(row[1]) for row in commit_rows}

    out: list[dict] = []
    cursor = since.date()
    end = _now().date()
    while cursor <= end:
        out.append(
            {
                "date": cursor.isoformat(),
                "completed": by_day_completed.get(cursor, 0),
                "commits": by_day_commits.get(cursor, 0),
            }
        )
        cursor = cursor + timedelta(days=1)
    return out


async def project_ai_score(
    db: AsyncSession, project: Project, days: int = 14
) -> dict:
    """Composite score, only computed when there's enough signal."""
    since = _since(days)
    tasks = await _task_counts(db, project.id, since)
    git = await _git_counts(db, project.id, since)

    signal = tasks["completed"] + git["commits"] + git["prs"]
    if signal < MIN_ACTIVITY_FOR_AI:
        return {
            "project_id": project.id,
            "window_days": days,
            "data_available": False,
            "reason": "Insufficient data for AI analysis",
            "tasks": tasks,
            "git": git,
        }

    def _clamp(v: float, lo: float = 0.0, hi: float = 100.0) -> float:
        return max(lo, min(hi, v))

    # Diminishing-returns scoring so the dashboard doesn't pin to 100 the moment
    # a sprint ships. ``raw / (raw + K)`` is monotonic and asymptotic to 1; K sets
    # the "halfway point" for that signal type. Picked from real seed-data ranges:
    # K_prod ≈ a typical two-week sprint, K_collab ≈ a small team's PR volume.
    def _curve(raw: float, half: float) -> float:
        if raw <= 0:
            return 0.0
        return 100.0 * raw / (raw + half)

    prod_raw = max(
        0.0,
        tasks["completed"] * 5
        + git["commits"] * 2
        + git["prs"] * 3
        - tasks["overdue"] * 4,
    )
    productivity = _curve(prod_raw, half=60.0)

    collab_raw = git["prs"] * 6 + max(0, git["contributors"] - 1) * 5 + git["commits"] * 0.4
    collaboration = _curve(collab_raw, half=30.0)

    closed = tasks["completed"]
    overdue = tasks["overdue"]
    # On-time completion rate over closed + currently-late work. Falls back to a
    # neutral 70 when there is nothing finished yet but the window otherwise
    # produced signal (commits/PRs).
    if closed + overdue == 0:
        efficiency = 70.0
    else:
        efficiency = _clamp(100.0 * closed / (closed + overdue))
    burnout = _clamp(
        (tasks["in_progress"] * 6 + tasks["overdue"] * 10 + git["commits"] * 0.5)
        / 100,
        0.0,
        1.0,
    )

    # trend: compare first half of window against the second half.
    half = max(1, days // 2)
    recent_since = _now() - timedelta(days=half)
    recent_tasks = await _task_counts(db, project.id, recent_since)
    recent_git = await _git_counts(db, project.id, recent_since)
    recent_signal = recent_tasks["completed"] + recent_git["commits"]
    older_signal = signal - recent_signal
    if recent_signal > older_signal * 1.15:
        trend = "improving"
    elif recent_signal < older_signal * 0.85:
        trend = "declining"
    else:
        trend = "stable"

    return {
        "project_id": project.id,
        "window_days": days,
        "data_available": True,
        "productivity": round(productivity, 1),
        "collaboration": round(collaboration, 1),
        "efficiency": round(efficiency, 1),
        "burnout_risk": round(burnout, 2),
        "trend": trend,
        "tasks": tasks,
        "git": git,
    }


async def project_insights(
    db: AsyncSession, project: Project, days: int = 14
) -> dict:
    score = await project_ai_score(db, project, days=days)
    if not score.get("data_available"):
        return {
            "data_available": False,
            "summary": score.get("reason", "Not enough activity to generate insights yet."),
            "recommendations": [
                "Create tasks to start tracking velocity"
                if score["tasks"]["total"] == 0
                else "Mark tasks as done to record completions",
                "Connect a GitHub repo so commits feed analytics"
                if not project.repo_url
                else "Sync your repo from the Git page to pull recent commits",
            ],
        }

    recs: list[str] = []
    if score["burnout_risk"] >= 0.6:
        recs.append(
            "Burnout risk is elevated — consider redistributing in-flight work."
        )
    if score["tasks"]["overdue"] > 0:
        recs.append(
            f"{score['tasks']['overdue']} overdue task(s) — reschedule or escalate."
        )
    if score["trend"] == "declining":
        recs.append("Throughput is trending down vs. the prior half-window.")
    if not recs:
        recs.append("Project is stable. Keep cadence steady.")

    summary = (
        f"Productivity {score['productivity']:.0f}/100, "
        f"trend {score['trend']}. "
        f"{score['tasks']['completed']} completed and "
        f"{score['git']['commits']} commit(s) in the last {days}d."
    )
    return {
        "data_available": True,
        "summary": summary,
        "recommendations": recs,
        "score": score,
    }


async def project_git_activity(
    db: AsyncSession, project_id: str, limit: int = 25
) -> list[dict]:
    rows = (
        await db.execute(
            select(GitActivity, User)
            .join(User, User.id == GitActivity.user_id)
            .where(GitActivity.project_id == project_id)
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


async def project_contributor_breakdown(
    db: AsyncSession, project_id: str, days: int = 14
) -> list[dict]:
    """Per-user activity within the project: completed tasks + commits + PRs."""
    since = _since(days)

    completed_rows = (
        await db.execute(
            select(Task.assignee_id, func.count(Task.id))
            .where(
                Task.project_id == project_id,
                Task.status == "done",
                Task.updated_at >= since,
                Task.assignee_id.is_not(None),
            )
            .group_by(Task.assignee_id)
        )
    ).all()
    commit_rows = (
        await db.execute(
            select(GitActivity.user_id, func.count(GitActivity.id))
            .where(
                GitActivity.project_id == project_id,
                GitActivity.activity_type == "commit",
                GitActivity.occurred_at >= since,
            )
            .group_by(GitActivity.user_id)
        )
    ).all()
    pr_rows = (
        await db.execute(
            select(GitActivity.user_id, func.count(GitActivity.id))
            .where(
                GitActivity.project_id == project_id,
                GitActivity.activity_type == "pr",
                GitActivity.occurred_at >= since,
            )
            .group_by(GitActivity.user_id)
        )
    ).all()

    bucket: dict[str, dict] = {}

    def _slot(uid: str) -> dict:
        return bucket.setdefault(
            uid, {"user_id": uid, "completed": 0, "commits": 0, "prs": 0}
        )

    for uid, n in completed_rows:
        _slot(uid)["completed"] = int(n)
    for uid, n in commit_rows:
        _slot(uid)["commits"] = int(n)
    for uid, n in pr_rows:
        _slot(uid)["prs"] = int(n)

    return sorted(
        bucket.values(),
        key=lambda r: (r["commits"] + r["completed"] * 2 + r["prs"] * 3),
        reverse=True,
    )
