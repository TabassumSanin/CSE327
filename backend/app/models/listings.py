from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    ARRAY,
    Boolean,
    CheckConstraint,
    Computed,
    ForeignKey,
    Index,
    Numeric,
    SmallInteger,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.enums import (
    ASSESSMENT_SOURCE,
    LISTING_STATUS,
    REVIEW_STATUS,
    RISK_LEVEL,
    AssessmentSource,
    ListingStatus,
    ReviewStatus,
    RiskLevel,
)
from app.models.types import GeographyPoint

if TYPE_CHECKING:
    from app.models.claims import Claim
    from app.models.matches import Match
    from app.models.organisations import Organisation
    from app.models.users import User


class Listing(Base):
    __tablename__ = "listings"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )
    donor_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    organisation_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
    )
    parent_listing_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("listings.id", ondelete="RESTRICT"),
    )
    title: Mapped[str | None] = mapped_column(Text)
    description: Mapped[str | None] = mapped_column(Text)
    category: Mapped[str | None] = mapped_column(Text)
    quantity_total: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    quantity_unit: Mapped[str | None] = mapped_column(Text)
    total_weight_kg: Mapped[Decimal | None] = mapped_column(Numeric(10, 3))
    reserved_quantity: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=False,
        server_default=text("0"),
    )
    collected_quantity: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=False,
        server_default=text("0"),
    )
    available_quantity: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        Computed(
            "CASE WHEN status <> 'published' OR review_status <> 'approved' "
            "THEN 0 ELSE COALESCE(quantity_total, 0) "
            "- reserved_quantity - collected_quantity END",
            persisted=True,
        ),
        nullable=False,
    )
    storage_condition: Mapped[str | None] = mapped_column(Text)
    temperature_c: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    temperature_checked_at: Mapped[datetime | None]
    allergens: Mapped[list[str]] = mapped_column(
        ARRAY(Text),
        nullable=False,
        server_default=text("'{}'::text[]"),
    )
    food_safety_declared: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=text("false"),
    )
    prepared_at: Mapped[datetime | None]
    rule_safe_until: Mapped[datetime | None]
    safe_until: Mapped[datetime | None]
    pickup_start: Mapped[datetime | None]
    pickup_end: Mapped[datetime | None]
    pickup_address: Mapped[str | None] = mapped_column(Text)
    pickup_location: Mapped[object | None] = mapped_column(GeographyPoint)
    pickup_instructions: Mapped[str | None] = mapped_column(Text)
    transport_notes: Mapped[str | None] = mapped_column(Text)
    status: Mapped[ListingStatus] = mapped_column(
        LISTING_STATUS,
        nullable=False,
        server_default=ListingStatus.DRAFT.value,
    )
    review_status: Mapped[ReviewStatus] = mapped_column(
        REVIEW_STATUS,
        nullable=False,
        server_default=ReviewStatus.PENDING.value,
    )
    reviewed_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    reviewed_at: Mapped[datetime | None]
    rejection_reason: Mapped[str | None] = mapped_column(Text)
    submitted_at: Mapped[datetime | None]
    published_at: Mapped[datetime | None]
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

    donor: Mapped[User] = relationship(
        back_populates="listings",
        foreign_keys=[donor_user_id],
    )
    organisation: Mapped[Organisation | None] = relationship(back_populates="listings")
    reviewed_by: Mapped[User | None] = relationship(
        back_populates="reviewed_listings",
        foreign_keys=[reviewed_by_user_id],
    )
    parent: Mapped[Listing | None] = relationship(
        back_populates="remainder_child",
        remote_side=[id],
    )
    remainder_child: Mapped[Listing | None] = relationship(
        back_populates="parent",
        uselist=False,
    )
    photos: Mapped[list[ListingPhoto]] = relationship(back_populates="listing")
    assessments: Mapped[list[AIAssessment]] = relationship(back_populates="listing")
    matches: Mapped[list[Match]] = relationship(back_populates="listing")
    claims: Mapped[list[Claim]] = relationship(back_populates="listing")

    __table_args__ = (
        CheckConstraint(
            "(quantity_total IS NULL OR quantity_total > 0) "
            "AND reserved_quantity >= 0 AND collected_quantity >= 0 "
            "AND (quantity_total IS NOT NULL OR "
            "(reserved_quantity = 0 AND collected_quantity = 0)) "
            "AND (quantity_total IS NULL OR "
            "reserved_quantity + collected_quantity <= quantity_total)",
            name="ck_listing_quantities",
        ),
        CheckConstraint(
            "status <> 'draft' OR published_at IS NULL",
            name="ck_listing_draft_gate",
        ),
        CheckConstraint(
            "submitted_at IS NULL OR ("
            "title IS NOT NULL AND char_length(title) BETWEEN 2 AND 120 "
            "AND category IS NOT NULL AND quantity_total IS NOT NULL "
            "AND quantity_total > 0 AND quantity_unit IS NOT NULL "
            "AND storage_condition IS NOT NULL AND allergens IS NOT NULL "
            "AND cardinality(allergens) >= 1 AND food_safety_declared "
            "AND prepared_at IS NOT NULL AND rule_safe_until IS NOT NULL "
            "AND safe_until IS NOT NULL AND pickup_start IS NOT NULL "
            "AND pickup_end IS NOT NULL AND pickup_address IS NOT NULL)",
            name="ck_listing_submitted_required",
        ),
        CheckConstraint(
            "title IS NULL OR char_length(title) BETWEEN 2 AND 120",
            name="ck_listing_title_length",
        ),
        CheckConstraint(
            "description IS NULL OR char_length(description) <= 2000",
            name="ck_listing_description_length",
        ),
        CheckConstraint(
            "category IS NULL OR category IN "
            "('cooked_meals','bakery','packaged','raw_produce','beverages')",
            name="ck_listing_category",
        ),
        CheckConstraint(
            "storage_condition IS NULL OR storage_condition IN "
            "('ambient','hot_holding','refrigerated','frozen')",
            name="ck_listing_storage",
        ),
        CheckConstraint(
            "quantity_unit IS NULL OR quantity_unit IN "
            "('kg','g','litre','ml','pieces','packs','boxes','bags','trays')",
            name="ck_listing_unit",
        ),
        CheckConstraint(
            "quantity_unit <> 'kg' OR total_weight_kg IS NULL OR "
            "(quantity_total IS NOT NULL AND total_weight_kg = quantity_total)",
            name="ck_listing_unit_kg",
        ),
        CheckConstraint(
            "total_weight_kg IS NULL OR total_weight_kg > 0",
            name="ck_listing_weight",
        ),
        CheckConstraint(
            "(prepared_at IS NULL OR safe_until IS NULL OR prepared_at < safe_until) "
            "AND (prepared_at IS NULL OR rule_safe_until IS NULL OR "
            "rule_safe_until >= prepared_at) "
            "AND (safe_until IS NULL OR rule_safe_until IS NULL OR "
            "safe_until <= rule_safe_until)",
            name="ck_listing_safe_window",
        ),
        CheckConstraint(
            "(pickup_start IS NULL OR pickup_end IS NULL OR "
            "pickup_start < pickup_end) AND (pickup_end IS NULL OR "
            "safe_until IS NULL OR pickup_end <= safe_until)",
            name="ck_listing_pickup_window",
        ),
        CheckConstraint(
            "status <> 'published' OR storage_condition NOT IN "
            "('refrigerated','frozen') OR "
            "(temperature_c IS NOT NULL AND temperature_checked_at IS NOT NULL)",
            name="ck_listing_cold_chain",
        ),
        CheckConstraint(
            "(temperature_c IS NULL) = (temperature_checked_at IS NULL)",
            name="ck_listing_temp_pair",
        ),
        CheckConstraint(
            "temperature_c IS NULL OR temperature_c BETWEEN -40 AND 120",
            name="ck_listing_temp_range",
        ),
        CheckConstraint(
            "submitted_at IS NULL OR "
            "(allergens IS NOT NULL AND cardinality(allergens) >= 1)",
            name="ck_listing_allergens",
        ),
        CheckConstraint(
            "status <> 'published' OR (review_status = 'approved' "
            "AND submitted_at IS NOT NULL AND published_at IS NOT NULL "
            "AND food_safety_declared)",
            name="ck_listing_publish",
        ),
        CheckConstraint(
            "review_status <> 'pending' OR "
            "(submitted_at IS NOT NULL AND published_at IS NULL)",
            name="ck_listing_review_pending",
        ),
        CheckConstraint(
            "review_status <> 'rejected' OR "
            "(rejection_reason IS NOT NULL AND reviewed_by_user_id IS NOT NULL "
            "AND reviewed_at IS NOT NULL AND status = 'draft')",
            name="ck_listing_rejected",
        ),
        CheckConstraint(
            "status <> 'cancelled' OR "
            "(cancelled_at IS NOT NULL AND cancellation_reason IS NOT NULL)",
            name="ck_listing_cancelled",
        ),
        CheckConstraint(
            "published_at IS NULL OR "
            "(submitted_at IS NOT NULL AND published_at >= submitted_at)",
            name="ck_listing_published_after_submitted",
        ),
        CheckConstraint(
            "review_status NOT IN ('approved','rejected') OR "
            "(reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL)",
            name="ck_listing_review_fields",
        ),
        CheckConstraint(
            "parent_listing_id IS NULL OR parent_listing_id <> id",
            name="ck_listing_parent",
        ),
        Index("ix_listing_browse", "status", "review_status", "safe_until"),
        Index(
            "ix_listing_donor_created",
            "donor_user_id",
            text("created_at DESC"),
        ),
        Index(
            "ix_listing_organisation_created",
            "organisation_id",
            text("created_at DESC"),
        ),
        Index("ix_listing_category", "category"),
        Index(
            "ix_listing_pickup_location",
            "pickup_location",
            postgresql_using="gist",
        ),
        Index("ix_listing_review_queue", "review_status", "submitted_at"),
        Index(
            "ix_listing_drafts",
            "submitted_at",
            postgresql_where=text("submitted_at IS NULL"),
        ),
        Index("ix_listing_parent", "parent_listing_id"),
        Index(
            "uq_listing_parent_remainder",
            "parent_listing_id",
            unique=True,
            postgresql_where=text("parent_listing_id IS NOT NULL"),
        ),
    )


class ListingPhoto(Base):
    __tablename__ = "listing_photos"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )
    listing_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("listings.id", ondelete="CASCADE"),
        nullable=False,
    )
    storage_path: Mapped[str] = mapped_column(Text, nullable=False)
    caption: Mapped[str | None] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
        server_default=text("0"),
    )
    uploaded_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )

    listing: Mapped[Listing] = relationship(back_populates="photos")
    uploaded_by: Mapped[User] = relationship(back_populates="uploaded_photos")

    __table_args__ = (
        UniqueConstraint("listing_id", "sort_order", name="uq_listing_photo_order"),
        UniqueConstraint("listing_id", "storage_path", name="uq_listing_photo_path"),
        CheckConstraint(
            "sort_order BETWEEN 0 AND 2",
            name="ck_listing_photo_order",
        ),
        CheckConstraint(
            "caption IS NULL OR char_length(caption) <= 200",
            name="ck_listing_photo_caption",
        ),
    )


class AIAssessment(Base):
    __tablename__ = "ai_assessments"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )
    listing_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("listings.id", ondelete="CASCADE"),
        nullable=False,
    )
    source: Mapped[AssessmentSource] = mapped_column(
        ASSESSMENT_SOURCE,
        nullable=False,
    )
    risk_score: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    risk_level: Mapped[RiskLevel] = mapped_column(RISK_LEVEL, nullable=False)
    confidence: Mapped[Decimal | None] = mapped_column(Numeric(3, 2))
    reasons: Mapped[list[Any]] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'[]'::jsonb"),
    )
    model_name: Mapped[str | None] = mapped_column(Text)
    model_version: Mapped[str | None] = mapped_column(Text)
    estimated_safe_until: Mapped[datetime | None]
    final_safe_until: Mapped[datetime | None]
    is_current: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=text("true"),
    )
    assessed_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    created_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )

    listing: Mapped[Listing] = relationship(back_populates="assessments")
    assessed_by: Mapped[User | None] = relationship(back_populates="ai_assessments")

    __table_args__ = (
        CheckConstraint("risk_score BETWEEN 0 AND 100", name="ck_ai_risk_score"),
        CheckConstraint(
            "confidence IS NULL OR confidence BETWEEN 0 AND 1",
            name="ck_ai_confidence",
        ),
        CheckConstraint(
            "source <> 'ai' OR model_name IS NOT NULL",
            name="ck_ai_model_name",
        ),
        CheckConstraint(
            "source <> 'admin' OR assessed_by_user_id IS NOT NULL",
            name="ck_ai_admin_actor",
        ),
        CheckConstraint(
            "final_safe_until IS NULL OR estimated_safe_until IS NULL OR "
            "final_safe_until <= estimated_safe_until",
            name="ck_ai_final_safe",
        ),
        Index(
            "uq_ai_current",
            "listing_id",
            unique=True,
            postgresql_where=text("is_current"),
        ),
        Index(
            "ix_ai_listing_created",
            "listing_id",
            text("created_at DESC"),
        ),
    )
