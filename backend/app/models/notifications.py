from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Index,
    SmallInteger,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.enums import (
    EMAIL_DELIVERY_STATUS,
    NOTIFICATION_CHANNEL,
    EmailDeliveryStatus,
    NotificationChannel,
)

if TYPE_CHECKING:
    from app.models.users import User


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    type: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    channel: Mapped[NotificationChannel] = mapped_column(
        NOTIFICATION_CHANNEL,
        nullable=False,
        server_default=NotificationChannel.IN_APP.value,
    )
    related_entity_type: Mapped[str | None] = mapped_column(Text)
    related_entity_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    is_read: Mapped[bool] = mapped_column(
        nullable=False,
        server_default=text("false"),
    )
    read_at: Mapped[datetime | None]
    sent_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )

    user: Mapped[User] = relationship(back_populates="notifications")
    email_delivery: Mapped[EmailDelivery | None] = relationship(
        back_populates="notification",
        uselist=False,
    )

    __table_args__ = (
        CheckConstraint(
            "type IN ('listing','claim','match','verification','system')",
            name="ck_notification_type",
        ),
        CheckConstraint(
            "char_length(title) BETWEEN 1 AND 120",
            name="ck_notification_title_length",
        ),
        CheckConstraint(
            "char_length(body) <= 2000",
            name="ck_notification_body_length",
        ),
        CheckConstraint(
            "is_read = (read_at IS NOT NULL)",
            name="ck_notification_read",
        ),
        CheckConstraint(
            "(related_entity_type IS NULL) = (related_entity_id IS NULL)",
            name="ck_notification_related",
        ),
        Index(
            "ix_notification_user_read_created",
            "user_id",
            "is_read",
            text("created_at DESC"),
        ),
        Index("ix_notification_created", text("created_at DESC")),
    )


class EmailDelivery(Base):
    __tablename__ = "email_deliveries"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )
    notification_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("notifications.id", ondelete="CASCADE"),
        nullable=False,
    )
    status: Mapped[EmailDeliveryStatus] = mapped_column(
        EMAIL_DELIVERY_STATUS,
        nullable=False,
        server_default=EmailDeliveryStatus.QUEUED.value,
    )
    provider: Mapped[str | None] = mapped_column(Text)
    provider_message_id: Mapped[str | None] = mapped_column(Text)
    attempts: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
        server_default=text("0"),
    )
    last_error: Mapped[str | None] = mapped_column(Text)
    queued_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )
    sent_at: Mapped[datetime | None]
    next_retry_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )
    updated_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )

    notification: Mapped[Notification] = relationship(back_populates="email_delivery")

    __table_args__ = (
        UniqueConstraint("notification_id", name="uq_email_delivery_notification"),
        CheckConstraint("attempts >= 0", name="ck_email_delivery_attempts"),
        CheckConstraint(
            "(status <> 'sent' OR sent_at IS NOT NULL) "
            "AND (status <> 'failed' OR last_error IS NOT NULL) "
            "AND (status IN ('queued','failed') OR next_retry_at IS NULL)",
            name="ck_email_delivery",
        ),
        Index("ix_email_delivery_status_retry", "status", "next_retry_at"),
        Index("ix_email_delivery_queued", "queued_at"),
    )
