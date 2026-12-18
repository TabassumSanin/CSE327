from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Index,
    Numeric,
    SmallInteger,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.enums import CLAIM_STATUS, ClaimStatus

if TYPE_CHECKING:
    from app.models.listings import Listing
    from app.models.matches import Match
    from app.models.organisations import Organisation
    from app.models.users import User


class Claim(Base):
    __tablename__ = "claims"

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
    recipient_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    recipient_organisation_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
    )
    donor_organisation_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
    )
    recipient_organisation_name: Mapped[str | None] = mapped_column(Text)
    donor_organisation_name: Mapped[str | None] = mapped_column(Text)
    match_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("matches.id", ondelete="RESTRICT"),
    )
    quantity_reserved: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=False,
    )
    quantity_collected: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    collected_weight_kg: Mapped[Decimal | None] = mapped_column(Numeric(10, 3))
    status: Mapped[ClaimStatus] = mapped_column(
        CLAIM_STATUS,
        nullable=False,
        server_default=ClaimStatus.PROVISIONAL.value,
    )
    pickup_code_hash: Mapped[str | None] = mapped_column(Text)
    pickup_code_issued_at: Mapped[datetime | None]
    pickup_code_expires_at: Mapped[datetime | None]
    pickup_code_used_at: Mapped[datetime | None]
    pickup_code_attempts: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
        server_default=text("0"),
    )
    pickup_code_last_attempt_at: Mapped[datetime | None]
    reserved_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )
    expires_at: Mapped[datetime] = mapped_column(nullable=False)
    on_the_way_at: Mapped[datetime | None]
    recipient_confirmed_at: Mapped[datetime | None]
    donor_confirmed_at: Mapped[datetime | None]
    collected_at: Mapped[datetime | None]
    admin_override_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    admin_override_at: Mapped[datetime | None]
    admin_override_reason: Mapped[str | None] = mapped_column(Text)
    cancelled_at: Mapped[datetime | None]
    cancellation_reason: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )
    updated_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )

    listing: Mapped[Listing] = relationship(back_populates="claims")
    recipient: Mapped[User] = relationship(
        back_populates="claims",
        foreign_keys=[recipient_user_id],
    )
    recipient_organisation: Mapped[Organisation | None] = relationship(
        back_populates="recipient_claims",
        foreign_keys=[recipient_organisation_id],
    )
    donor_organisation: Mapped[Organisation | None] = relationship(
        back_populates="donor_claims",
        foreign_keys=[donor_organisation_id],
    )
    match: Mapped[Match | None] = relationship(back_populates="claim")
    admin_override_by: Mapped[User | None] = relationship(
        back_populates="admin_overrides",
        foreign_keys=[admin_override_by_user_id],
    )

    __table_args__ = (
        UniqueConstraint("match_id", name="uq_claim_match"),
        CheckConstraint(
            "quantity_reserved > 0 AND (quantity_collected IS NULL OR "
            "(quantity_collected > 0 AND quantity_collected <= quantity_reserved))",
            name="ck_claim_quantity",
        ),
        CheckConstraint("expires_at > reserved_at", name="ck_claim_expiry"),
        CheckConstraint(
            "status <> 'completed' OR "
            "(quantity_collected IS NOT NULL AND quantity_collected > 0 "
            "AND collected_at IS NOT NULL AND recipient_confirmed_at IS NOT NULL "
            "AND donor_confirmed_at IS NOT NULL)",
            name="ck_claim_completion",
        ),
        CheckConstraint(
            "status <> 'cancelled' OR "
            "(cancelled_at IS NOT NULL AND cancellation_reason IS NOT NULL)",
            name="ck_claim_cancelled",
        ),
        CheckConstraint(
            "pickup_code_hash IS NULL OR "
            "(char_length(pickup_code_hash) >= 32 "
            "AND pickup_code_issued_at IS NOT NULL "
            "AND pickup_code_expires_at IS NOT NULL "
            "AND pickup_code_expires_at > pickup_code_issued_at "
            "AND (pickup_code_used_at IS NULL OR "
            "pickup_code_used_at <= pickup_code_expires_at))",
            name="ck_claim_pickup_code",
        ),
        CheckConstraint(
            "pickup_code_used_at IS NULL OR pickup_code_hash IS NOT NULL",
            name="ck_claim_code_used",
        ),
        CheckConstraint("pickup_code_attempts >= 0", name="ck_claim_attempts"),
        CheckConstraint(
            "collected_weight_kg IS NULL OR collected_weight_kg > 0",
            name="ck_claim_weight",
        ),
        CheckConstraint(
            "(recipient_organisation_id IS NULL) = "
            "(recipient_organisation_name IS NULL)",
            name="ck_claim_recipient_org",
        ),
        CheckConstraint(
            "(donor_organisation_id IS NULL) = (donor_organisation_name IS NULL)",
            name="ck_claim_donor_org",
        ),
        CheckConstraint(
            "(admin_override_at IS NULL AND admin_override_by_user_id IS NULL "
            "AND admin_override_reason IS NULL) OR "
            "(admin_override_at IS NOT NULL AND admin_override_by_user_id IS NOT NULL "
            "AND admin_override_reason IS NOT NULL)",
            name="ck_claim_override",
        ),
        Index(
            "uq_claim_pickup_code_hash",
            "pickup_code_hash",
            unique=True,
            postgresql_where=text("pickup_code_hash IS NOT NULL"),
        ),
        Index(
            "uq_active_claim_listing",
            "listing_id",
            unique=True,
            postgresql_where=text(
                "status IN ('provisional','reserved','on_the_way',"
                "'awaiting_confirmation')"
            ),
        ),
        Index("ix_claim_listing_status", "listing_id", "status"),
        Index(
            "ix_claim_recipient_created",
            "recipient_user_id",
            text("created_at DESC"),
        ),
        Index(
            "ix_claim_recipient_org_created",
            "recipient_organisation_id",
            text("created_at DESC"),
        ),
        Index(
            "ix_claim_donor_org_created",
            "donor_organisation_id",
            text("created_at DESC"),
        ),
        Index("ix_claim_status_expires", "status", "expires_at"),
        Index(
            "ix_claim_completed_collected",
            "collected_at",
            postgresql_where=text("status = 'completed'"),
        ),
    )
