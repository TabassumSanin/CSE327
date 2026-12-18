from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import CheckConstraint, ForeignKey, Index, Text, func, text
from sqlalchemy.dialects.postgresql import INET, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.enums import USER_ROLE, UserRole

if TYPE_CHECKING:
    from app.models.users import User


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
    )
    actor_role: Mapped[UserRole | None] = mapped_column(USER_ROLE)
    action: Mapped[str] = mapped_column(Text, nullable=False)
    entity_type: Mapped[str] = mapped_column(Text, nullable=False)
    entity_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    details: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'{}'::jsonb"),
    )
    ip_address: Mapped[str | None] = mapped_column(INET)
    created_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )

    actor: Mapped[User | None] = relationship(back_populates="activity_logs")

    __table_args__ = (
        CheckConstraint(
            "char_length(action) BETWEEN 3 AND 120",
            name="ck_activity_action_length",
        ),
        CheckConstraint(
            "entity_type IN "
            "('listing','claim','organisation','member','user','match','setting')",
            name="ck_activity_entity_type",
        ),
        CheckConstraint(
            "jsonb_typeof(details) = 'object'",
            name="ck_activity_details_object",
        ),
        Index("ix_activity_created", text("created_at DESC")),
        Index(
            "ix_activity_actor_created",
            "actor_user_id",
            text("created_at DESC"),
        ),
        Index(
            "ix_activity_entity_created",
            "entity_type",
            "entity_id",
            text("created_at DESC"),
        ),
    )
