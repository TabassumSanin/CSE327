from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.enums import MATCH_STATUS, MatchStatus

if TYPE_CHECKING:
    from app.models.claims import Claim
    from app.models.demands import Demand
    from app.models.listings import Listing
    from app.models.users import User


class Match(Base):
    __tablename__ = "matches"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )
    listing_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("listings.id", ondelete="RESTRICT"),
        nullable=False,
    )
    demand_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("demands.id", ondelete="SET NULL"),
    )
    recipient_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    score: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    distance_km: Mapped[Decimal | None] = mapped_column(Numeric(8, 2))
    eta_minutes: Mapped[int | None] = mapped_column(Integer)
    score_breakdown: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'{}'::jsonb"),
    )
    status: Mapped[MatchStatus] = mapped_column(
        MATCH_STATUS,
        nullable=False,
        server_default=MatchStatus.SUGGESTED.value,
    )
    decline_reason: Mapped[str | None] = mapped_column(Text)
    expires_at: Mapped[datetime] = mapped_column(nullable=False)
    responded_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )

    listing: Mapped[Listing] = relationship(back_populates="matches")
    demand: Mapped[Demand | None] = relationship(back_populates="matches")
    recipient: Mapped[User] = relationship(back_populates="matches")
    claim: Mapped[Claim | None] = relationship(back_populates="match", uselist=False)

    __table_args__ = (
        CheckConstraint("score BETWEEN 0 AND 100", name="ck_match_score"),
        CheckConstraint(
            "distance_km IS NULL OR distance_km >= 0",
            name="ck_match_distance",
        ),
        CheckConstraint(
            "eta_minutes IS NULL OR eta_minutes >= 0",
            name="ck_match_eta",
        ),
        CheckConstraint("expires_at > created_at", name="ck_match_expiry"),
        CheckConstraint(
            "status NOT IN ('accepted','declined') OR responded_at IS NOT NULL",
            name="ck_match_response",
        ),
        CheckConstraint(
            "status <> 'declined' OR decline_reason IS NOT NULL",
            name="ck_match_decline_reason",
        ),
        Index(
            "uq_match_suggested",
            "listing_id",
            unique=True,
            postgresql_where=text("status = 'suggested'"),
        ),
        Index(
            "ix_match_recipient_status_created",
            "recipient_user_id",
            "status",
            text("created_at DESC"),
        ),
        Index("ix_match_listing_score", "listing_id", text("score DESC")),
        Index("ix_match_demand", "demand_id"),
        Index("ix_match_status_expires", "status", "expires_at"),
    )
