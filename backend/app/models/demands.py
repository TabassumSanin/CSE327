from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
    ARRAY,
    CheckConstraint,
    ForeignKey,
    Index,
    Numeric,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.enums import (
    DEMAND_STATUS,
    URGENCY_LEVEL,
    DemandStatus,
    UrgencyLevel,
)
from app.models.types import GeographyPoint

if TYPE_CHECKING:
    from app.models.matches import Match
    from app.models.organisations import Organisation
    from app.models.users import User


class Demand(Base):
    __tablename__ = "demands"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )
    recipient_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    organisation_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
    )
    title: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    category: Mapped[str | None] = mapped_column(Text)
    quantity_needed: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    quantity_unit: Mapped[str] = mapped_column(Text, nullable=False)
    urgency: Mapped[UrgencyLevel] = mapped_column(
        URGENCY_LEVEL,
        nullable=False,
        server_default=UrgencyLevel.NORMAL.value,
    )
    dietary_needs: Mapped[list[str]] = mapped_column(
        ARRAY(Text),
        nullable=False,
        server_default=text("'{}'::text[]"),
    )
    transport_notes: Mapped[str | None] = mapped_column(Text)
    pickup_location: Mapped[object | None] = mapped_column(GeographyPoint)
    address_text: Mapped[str | None] = mapped_column(Text)
    needed_by: Mapped[datetime | None]
    status: Mapped[DemandStatus] = mapped_column(
        DEMAND_STATUS,
        nullable=False,
        server_default=DemandStatus.OPEN.value,
    )
    expires_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now() + interval '24 hours'"),
    )
    created_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )
    updated_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )

    recipient: Mapped[User] = relationship(back_populates="demands")
    organisation: Mapped[Organisation | None] = relationship(back_populates="demands")
    matches: Mapped[list[Match]] = relationship(back_populates="demand")

    __table_args__ = (
        CheckConstraint(
            "char_length(title) BETWEEN 2 AND 120",
            name="ck_demand_title_length",
        ),
        CheckConstraint(
            "description IS NULL OR char_length(description) <= 1000",
            name="ck_demand_description_length",
        ),
        CheckConstraint("quantity_needed > 0", name="ck_demand_quantity"),
        CheckConstraint(
            "quantity_unit IN "
            "('kg','g','litre','ml','pieces','packs','boxes','bags','trays')",
            name="ck_demand_quantity_unit",
        ),
        CheckConstraint(
            "category IS NULL OR category IN "
            "('cooked_meals','bakery','packaged','raw_produce','beverages')",
            name="ck_demand_category",
        ),
        CheckConstraint("expires_at > created_at", name="ck_demand_expiry"),
        CheckConstraint(
            "needed_by IS NULL OR needed_by > created_at",
            name="ck_demand_needed_by",
        ),
        Index("ix_demand_status_expires", "status", "expires_at"),
        Index(
            "ix_demand_recipient_created",
            "recipient_user_id",
            text("created_at DESC"),
        ),
        Index("ix_demand_organisation", "organisation_id"),
        Index(
            "ix_demand_pickup_location",
            "pickup_location",
            postgresql_using="gist",
        ),
    )
