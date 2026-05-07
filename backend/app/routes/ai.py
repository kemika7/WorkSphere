from fastapi import APIRouter, HTTPException, status

from app.deps import CurrentUser, DbSession, MyTeamIds, team_member_ids
from app.services.ai_models import (
    predict_next_productivity,
    predict_trend,
    train_models,
)
from app.services.ai_scoring import compute_team_scores, compute_user_score
from app.services.ai_summary import heatmap, weekly_summary
from app.services.snapshots import user_score_history, write_weekly_snapshot

router = APIRouter(prefix="/ai", tags=["ai"])


@router.get("/score/me")
async def my_score(current: CurrentUser, db: DbSession) -> dict:
    return await compute_user_score(db, current.id)


@router.get("/scores/team")
async def team_scores(team_ids: MyTeamIds, db: DbSession) -> list[dict]:
    member_ids = await team_member_ids(db, team_ids)
    return await compute_team_scores(db, user_ids=member_ids)


@router.get("/insights")
async def insights(team_ids: MyTeamIds, db: DbSession) -> dict:
    member_ids = await team_member_ids(db, team_ids)
    rows = await compute_team_scores(db, user_ids=member_ids)
    if not rows:
        return {"summary": "No activity recorded yet.", "recommendations": []}

    top = max(rows, key=lambda r: r["productivity"])
    at_risk = [r for r in rows if r["burnout_risk"] >= 0.6]
    declining = [r for r in rows if r["trend"] == "declining"]

    recs: list[str] = []
    if at_risk:
        recs.append(
            f"{len(at_risk)} team member(s) showing elevated burnout risk — consider redistributing workload."
        )
    if declining:
        recs.append(
            f"Productivity declining for {', '.join(r['name'] for r in declining)}. Schedule a 1:1."
        )
    if not recs:
        recs.append("Team is stable. Keep the cadence steady this week.")

    return {
        "summary": f"{top['name']} leads on productivity ({top['productivity']:.0f}). Team trend stable.",
        "recommendations": recs,
    }


@router.get("/heatmap")
async def heatmap_endpoint(
    current: CurrentUser,
    team_ids: MyTeamIds,
    db: DbSession,
    scope: str = "me",
    days: int = 90,
) -> list[dict]:
    if scope not in {"me", "team"}:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "scope must be 'me' or 'team'")
    if scope == "me":
        return await heatmap(db, user_id=current.id, days=days)
    # team scope: aggregate over team members only
    member_ids = await team_member_ids(db, team_ids)
    if not member_ids:
        return []
    aggregate: dict[str, dict] = {}
    for uid in member_ids:
        for cell in await heatmap(db, user_id=uid, days=days):
            slot = aggregate.setdefault(
                cell["date"], {"date": cell["date"], "commits": 0, "tasks": 0, "total": 0}
            )
            slot["commits"] += cell["commits"]
            slot["tasks"] += cell["tasks"]
            slot["total"] += cell["total"]
    return sorted(aggregate.values(), key=lambda c: c["date"])


@router.get("/summary/weekly")
async def weekly(current: CurrentUser, db: DbSession) -> dict:
    return await weekly_summary(db, current.id)


@router.get("/burnout")
async def burnout_team(team_ids: MyTeamIds, db: DbSession) -> list[dict]:
    member_ids = await team_member_ids(db, team_ids)
    rows = await compute_team_scores(db, user_ids=member_ids)
    rows.sort(key=lambda r: r["burnout_risk"], reverse=True)
    return rows


@router.get("/history/me")
async def history_me(current: CurrentUser, db: DbSession, weeks: int = 12) -> list[dict]:
    return await user_score_history(db, current.id, weeks=weeks)


@router.post("/snapshot/run")
async def run_snapshot(current: CurrentUser, db: DbSession) -> dict:
    if current.role not in {"owner", "admin"}:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Owner or admin only")
    return await write_weekly_snapshot(db)


@router.post("/train")
async def train(current: CurrentUser, db: DbSession) -> dict:
    if current.role not in {"owner", "admin"}:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Owner or admin only")
    return await train_models(db)


@router.get("/predict/me")
async def predict_me(current: CurrentUser, db: DbSession) -> dict:
    week = await compute_user_score(db, current.id, days=7)
    fortnight = await compute_user_score(db, current.id, days=14)
    features = {
        "productivity": week["productivity"],
        "collaboration": week["collaboration"],
        "efficiency": week["efficiency"],
        "burnout_risk": week["burnout_risk"],
        "delta_productivity": week["productivity"]
        - (fortnight["productivity"] - week["productivity"]),
        "delta_collab": week["collaboration"]
        - (fortnight["collaboration"] - week["collaboration"]),
    }
    trend = predict_trend(features)
    forecast = predict_next_productivity(features)
    return {"features": features, **trend, "forecast": forecast}
