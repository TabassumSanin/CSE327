from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Numeric,
    SmallInteger,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base

if TYPE_CHECKING:
    from app.models.users import User


class PlatformSettings(Base):
    __tablename__ = "platform_settings"

    id: Mapped[int] = mapped_column(
        SmallInteger,
        primary_key=True,
        server_default=text("1"),
    )
    kg_per_meal: Mapped[Decimal] = mapped_column(
        Numeric(6, 3),
        nullable=False,
        server_default=text("0.4"),
    )
    claim_hold_minutes: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
        server_default=text("15"),
    )
    pickup_grace_minutes: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
        server_default=text("15"),
    )
    max_photos_per_listing: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
        server_default=text("3"),
    )
    draft_retention_hours: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
        server_default=text("24"),
    )
    default_match_radius_km: Mapped[Decimal] = mapped_column(
        Numeric(6, 2),
        nullable=False,
        server_default=text("5"),
    )
    match_min_score: Mapped[Decimal] = mapped_column(
        Numeric(5, 2),
        nullable=False,
        server_default=text("50"),
    )
    match_expiry_minutes: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
        server_default=text("15"),
    )
    max_active_claims: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
        server_default=text("3"),
    )
    max_open_demands: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
        server_default=text("3"),
    )
    demand_expiry_hours: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
        server_default=text("24"),
    )
    notification_retention_days: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
        server_default=text("30"),
    )
    email_max_retries: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
        server_default=text("3"),
    )
    timezone: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        server_default="Asia/Dhaka",
    )
    updated_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
    )
    created_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )
    updated_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )

    updated_by: Mapped[User | None] = relationship(back_populates="platform_settings")

    __table_args__ = (
        CheckConstraint("id = 1", name="ck_settings_single_row"),
        CheckConstraint("kg_per_meal > 0", name="ck_settings_kg_per_meal"),
        CheckConstraint(
            "claim_hold_minutes BETWEEN 1 AND 60",
            name="ck_settings_claim_hold",
        ),
        CheckConstraint(
            "pickup_grace_minutes BETWEEN 0 AND 120",
            name="ck_settings_pickup_grace",
        ),
        CheckConstraint(
            "max_photos_per_listing BETWEEN 1 AND 3",
            name="ck_settings_max_photos",
        ),
        CheckConstraint(
            "draft_retention_hours > 0",
            name="ck_settings_draft_retention",
        ),
        CheckConstraint(
            "default_match_radius_km > 0",
            name="ck_settings_match_radius",
        ),
        CheckConstraint(
            "match_min_score BETWEEN 0 AND 100",
            name="ck_settings_match_score",
        ),
        CheckConstraint(
            "match_expiry_minutes BETWEEN 5 AND 60",
            name="ck_settings_match_expiry",
        ),
        CheckConstraint("max_active_claims > 0", name="ck_settings_max_claims"),
        CheckConstraint("max_open_demands > 0", name="ck_settings_max_demands"),
        CheckConstraint(
            "demand_expiry_hours > 0",
            name="ck_settings_demand_expiry",
        ),
        CheckConstraint(
            "notification_retention_days > 0",
            name="ck_settings_notification_retention",
        ),
        CheckConstraint("email_max_retries > 0", name="ck_settings_email_retries"),
    )
