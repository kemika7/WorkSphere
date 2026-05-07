"""ML inference / training over weekly AI snapshots.

Phase 3 ships the *pipeline* and a heuristic fallback; XGBoost is an
optional extra (`pip install -e .[ml]`). Once the ai_scores table has
≥ MIN_TRAINING_ROWS rows, `predict_trend()` switches from heuristic to
the trained model automatically.

Features per user/week:
  - productivity, collaboration, efficiency (current week)
  - delta vs prior week
  - burnout_risk
  - completed/in_flight/overdue/commits/prs counts (from compute_user_score)

Targets:
  - trend (improving / stable / declining)  classification
  - next-week productivity                  regression
"""
from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.ai_score import AIScore
from app.models.user import User

MIN_TRAINING_ROWS = 30
MODEL_DIR = Path(os.environ.get("WS_MODEL_DIR", "/tmp/worksphere-models"))
MODEL_DIR.mkdir(parents=True, exist_ok=True)


def _has_xgboost() -> bool:
    try:
        import xgboost  # noqa: F401
        import sklearn  # noqa: F401

        return True
    except ImportError:
        return False


async def _build_dataset(db: AsyncSession) -> list[dict[str, Any]]:
    """Materialize one row per (user, week) with features + targets."""
    rows = (
        await db.execute(select(AIScore).order_by(AIScore.user_id, AIScore.period_end))
    ).scalars().all()

    by_user: dict[str, list[AIScore]] = {}
    for r in rows:
        by_user.setdefault(r.user_id, []).append(r)

    dataset: list[dict[str, Any]] = []
    for user_id, scores in by_user.items():
        for i in range(1, len(scores)):
            prev, curr = scores[i - 1], scores[i]
            nxt = scores[i + 1] if i + 1 < len(scores) else None
            dataset.append(
                {
                    "user_id": user_id,
                    "productivity": curr.productivity,
                    "collaboration": curr.collaboration,
                    "efficiency": curr.efficiency,
                    "burnout_risk": curr.burnout_risk,
                    "delta_productivity": curr.productivity - prev.productivity,
                    "delta_collab": curr.collaboration - prev.collaboration,
                    "trend": curr.trend,
                    "next_productivity": nxt.productivity if nxt else None,
                }
            )
    return dataset


async def train_models(db: AsyncSession) -> dict[str, Any]:
    if not _has_xgboost():
        return {"trained": False, "reason": "ml extras not installed"}

    dataset = await _build_dataset(db)
    if len(dataset) < MIN_TRAINING_ROWS:
        return {
            "trained": False,
            "reason": f"need {MIN_TRAINING_ROWS} rows, have {len(dataset)}",
            "dataset_rows": len(dataset),
        }

    import numpy as np
    import xgboost as xgb
    from sklearn.metrics import accuracy_score, mean_absolute_error
    from sklearn.model_selection import train_test_split
    from sklearn.preprocessing import LabelEncoder

    feat_keys = [
        "productivity",
        "collaboration",
        "efficiency",
        "burnout_risk",
        "delta_productivity",
        "delta_collab",
    ]
    X = np.array([[row[k] for k in feat_keys] for row in dataset], dtype=float)

    le = LabelEncoder()
    y_cls = le.fit_transform([row["trend"] for row in dataset])
    cls = xgb.XGBClassifier(
        n_estimators=120, max_depth=4, learning_rate=0.1, eval_metric="mlogloss"
    )
    Xtr, Xte, ytr, yte = train_test_split(X, y_cls, test_size=0.25, random_state=42)
    cls.fit(Xtr, ytr)
    cls_acc = accuracy_score(yte, cls.predict(Xte))

    reg_rows = [r for r in dataset if r["next_productivity"] is not None]
    reg_metrics: dict[str, float] = {}
    if len(reg_rows) >= MIN_TRAINING_ROWS:
        Xr = np.array([[row[k] for k in feat_keys] for row in reg_rows], dtype=float)
        yr = np.array([row["next_productivity"] for row in reg_rows], dtype=float)
        reg = xgb.XGBRegressor(n_estimators=180, max_depth=4, learning_rate=0.1)
        Xrt, Xrv, yrt, yrv = train_test_split(Xr, yr, test_size=0.25, random_state=42)
        reg.fit(Xrt, yrt)
        reg.save_model(str(MODEL_DIR / "productivity_reg.json"))
        reg_metrics = {"mae": float(mean_absolute_error(yrv, reg.predict(Xrv)))}

    cls.save_model(str(MODEL_DIR / "trend_cls.json"))
    (MODEL_DIR / "labels.json").write_text(json.dumps(list(le.classes_)))

    return {
        "trained": True,
        "dataset_rows": len(dataset),
        "regression_rows": len(reg_rows),
        "trend_accuracy": float(cls_acc),
        **({"productivity_mae": reg_metrics["mae"]} if reg_metrics else {}),
    }


def _heuristic_trend(features: dict[str, float]) -> str:
    delta = features.get("delta_productivity", 0.0)
    if delta > 5:
        return "improving"
    if delta < -5:
        return "declining"
    return "stable"


def predict_trend(features: dict[str, float]) -> dict[str, Any]:
    """Predict trend; uses XGBoost when a model is on disk, else heuristic."""
    cls_path = MODEL_DIR / "trend_cls.json"
    labels_path = MODEL_DIR / "labels.json"
    if not (_has_xgboost() and cls_path.exists() and labels_path.exists()):
        return {"trend": _heuristic_trend(features), "source": "heuristic"}

    import numpy as np
    import xgboost as xgb

    cls = xgb.XGBClassifier()
    cls.load_model(str(cls_path))
    labels = json.loads(labels_path.read_text())
    feat_keys = [
        "productivity",
        "collaboration",
        "efficiency",
        "burnout_risk",
        "delta_productivity",
        "delta_collab",
    ]
    X = np.array([[features.get(k, 0.0) for k in feat_keys]], dtype=float)
    pred = int(cls.predict(X)[0])
    return {"trend": labels[pred], "source": "xgboost"}


def predict_next_productivity(features: dict[str, float]) -> dict[str, Any] | None:
    reg_path = MODEL_DIR / "productivity_reg.json"
    if not (_has_xgboost() and reg_path.exists()):
        return None

    import numpy as np
    import xgboost as xgb

    reg = xgb.XGBRegressor()
    reg.load_model(str(reg_path))
    feat_keys = [
        "productivity",
        "collaboration",
        "efficiency",
        "burnout_risk",
        "delta_productivity",
        "delta_collab",
    ]
    X = np.array([[features.get(k, 0.0) for k in feat_keys]], dtype=float)
    return {
        "predicted_productivity": float(reg.predict(X)[0]),
        "source": "xgboost",
    }
