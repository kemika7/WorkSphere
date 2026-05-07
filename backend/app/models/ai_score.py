from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, new_uuid


class AIScore(Base, TimestampMixin):
    __tablename__ = "ai_scores"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    period_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    period_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    productivity: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    collaboration: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    efficiency: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    burnout_risk: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    trend: Mapped[str] = mapped_column(String(16), default="stable", nullable=False)
