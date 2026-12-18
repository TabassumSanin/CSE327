from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Index,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.enums import (
    DOCUMENT_REVIEW_STATUS,
    MEMBER_ROLE,
    MEMBERSHIP_STATUS,
    ORG_VERIFICATION_STATUS,
    DocumentReviewStatus,
    MemberRole,
    MembershipStatus,
    OrgVerificationStatus,
)
from app.models.types import GeographyPoint
from app.models.users import User

if TYPE_CHECKING:
    from app.models.claims import Claim
    from app.models.demands import Demand
    from app.models.listings import Listing


class Organisation(Base):
    __tablename__ = "organisations"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    org_type: Mapped[str] = mapped_column(Text, nullable=False)
    registration_number: Mapped[str | None] = mapped_column(Text)
    description: Mapped[str | None] = mapped_column(Text)
    contact_email: Mapped[str] = mapped_column(Text, nullable=False)
    contact_phone: Mapped[str | None] = mapped_column(Text)
    address_line: Mapped[str] = mapped_column(Text, nullable=False)
    city: Mapped[str] = mapped_column(Text, nullable=False)
    area: Mapped[str | None] = mapped_column(Text)
    location: Mapped[object | None] = mapped_column(GeographyPoint)
    verification_status: Mapped[OrgVerificationStatus] = mapped_column(
        ORG_VERIFICATION_STATUS,
        nullable=False,
        server_default=OrgVerificationStatus.PENDING.value,
    )
    verified_at: Mapped[datetime | None]
    verified_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    rejection_reason: Mapped[str | None] = mapped_column(Text)
    deactivated_at: Mapped[datetime | None]
    deactivated_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    created_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )
    updated_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )

    members: Mapped[list[OrganisationMember]] = relationship(
        back_populates="organisation"
    )
    documents: Mapped[list[OrganisationDocument]] = relationship(
        back_populates="organisation"
    )
    listings: Mapped[list[Listing]] = relationship(back_populates="organisation")
    demands: Mapped[list[Demand]] = relationship(back_populates="organisation")
    recipient_claims: Mapped[list[Claim]] = relationship(
        back_populates="recipient_organisation",
        foreign_keys="Claim.recipient_organisation_id",
    )
    donor_claims: Mapped[list[Claim]] = relationship(
        back_populates="donor_organisation",
        foreign_keys="Claim.donor_organisation_id",
    )
    verified_by: Mapped[User | None] = relationship(
        back_populates="verified_organisations",
        foreign_keys=[verified_by_user_id],
    )
    deactivated_by: Mapped[User | None] = relationship(
        back_populates="deactivated_organisations",
        foreign_keys=[deactivated_by_user_id],
    )

    __table_args__ = (
        CheckConstraint(
            "char_length(name) BETWEEN 2 AND 120",
            name="ck_org_name_length",
        ),
        CheckConstraint(
            "org_type IN ('ngo','shelter','community','business','other')",
            name="ck_org_type",
        ),
        CheckConstraint(
            "description IS NULL OR char_length(description) <= 1000",
            name="ck_org_description_length",
        ),
        CheckConstraint(
            "contact_phone IS NULL OR char_length(contact_phone) BETWEEN 6 AND 25",
            name="ck_org_phone",
        ),
        CheckConstraint(
            "verification_status <> 'verified' OR "
            "(verified_at IS NOT NULL AND verified_by_user_id IS NOT NULL)",
            name="ck_org_verified_fields",
        ),
        CheckConstraint(
            "verification_status NOT IN ('rejected','changes_requested') "
            "OR rejection_reason IS NOT NULL",
            name="ck_org_rejection_reason",
        ),
        CheckConstraint(
            "verified_at IS NULL OR verified_at >= created_at",
            name="ck_org_verified_after_created",
        ),
        CheckConstraint(
            "deactivated_at IS NULL OR deactivated_by_user_id IS NOT NULL",
            name="ck_org_deactivation",
        ),
        CheckConstraint(
            "position('@' in contact_email) > 1",
            name="ck_org_email",
        ),
        Index("ix_organisations_verification_status", "verification_status"),
        Index("ix_organisations_org_type", "org_type"),
        Index(
            "ix_organisations_location",
            "location",
            postgresql_using="gist",
        ),
        Index("ix_organisations_city_lower", text("lower(city)")),
        Index(
            "ix_organisations_active",
            "deactivated_at",
            postgresql_where=text("deactivated_at IS NULL"),
        ),
    )


class OrganisationMember(Base):
    __tablename__ = "organisation_members"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    organisation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
        nullable=False,
    )
    member_role: Mapped[MemberRole] = mapped_column(MEMBER_ROLE, nullable=False)
    status: Mapped[MembershipStatus] = mapped_column(
        MEMBERSHIP_STATUS,
        nullable=False,
        server_default=MembershipStatus.PENDING.value,
    )
    requested_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )
    decided_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    decided_at: Mapped[datetime | None]
    joined_at: Mapped[datetime | None]
    left_at: Mapped[datetime | None]
    decision_note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )
    updated_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )

    user: Mapped[User] = relationship(
        back_populates="memberships",
        foreign_keys=[user_id],
    )
    organisation: Mapped[Organisation] = relationship(
        back_populates="members",
        foreign_keys=[organisation_id],
    )
    decided_by: Mapped[User | None] = relationship(
        back_populates="decided_memberships",
        foreign_keys=[decided_by_user_id],
    )

    __table_args__ = (
        UniqueConstraint("user_id", "organisation_id", name="uq_member"),
        CheckConstraint(
            "status NOT IN ('active','rejected','suspended') OR "
            "(decided_by_user_id IS NOT NULL AND decided_at IS NOT NULL)",
            name="ck_member_decision",
        ),
        CheckConstraint(
            "status <> 'active' OR joined_at IS NOT NULL",
            name="ck_member_active",
        ),
        CheckConstraint(
            "status <> 'left' OR left_at IS NOT NULL",
            name="ck_member_left",
        ),
        CheckConstraint(
            "decided_at IS NULL OR decided_at >= requested_at",
            name="ck_member_order",
        ),
        Index("ix_member_organisation_status", "organisation_id", "status"),
        Index("ix_member_user_status", "user_id", "status"),
        Index("ix_member_status_requested", "status", "requested_at"),
    )


class OrganisationDocument(Base):
    __tablename__ = "organisation_documents"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )
    organisation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("organisations.id", ondelete="RESTRICT"),
        nullable=False,
    )
    document_type: Mapped[str] = mapped_column(Text, nullable=False)
    storage_path: Mapped[str] = mapped_column(Text, nullable=False)
    file_name: Mapped[str] = mapped_column(Text, nullable=False)
    mime_type: Mapped[str | None] = mapped_column(Text)
    uploaded_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    review_status: Mapped[DocumentReviewStatus] = mapped_column(
        DOCUMENT_REVIEW_STATUS,
        nullable=False,
        server_default=DocumentReviewStatus.PENDING.value,
    )
    reviewed_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    reviewed_at: Mapped[datetime | None]
    review_note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )

    organisation: Mapped[Organisation] = relationship(back_populates="documents")
    uploaded_by: Mapped[User] = relationship(
        back_populates="uploaded_documents",
        foreign_keys=[uploaded_by_user_id],
    )
    reviewed_by: Mapped[User | None] = relationship(
        back_populates="reviewed_documents",
        foreign_keys=[reviewed_by_user_id],
    )

    __table_args__ = (
        UniqueConstraint(
            "organisation_id",
            "storage_path",
            name="uq_org_document_path",
        ),
        CheckConstraint(
            "document_type IN ('registration','tax','license','other')",
            name="ck_doc_type",
        ),
        CheckConstraint(
            "mime_type IS NULL OR mime_type IN "
            "('application/pdf','image/jpeg','image/png')",
            name="ck_doc_mime_type",
        ),
        CheckConstraint(
            "review_status NOT IN ('approved','rejected') OR "
            "(reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL)",
            name="ck_doc_review_fields",
        ),
        CheckConstraint(
            "review_status <> 'rejected' OR review_note IS NOT NULL",
            name="ck_doc_rejection_note",
        ),
        CheckConstraint(
            "reviewed_at IS NULL OR reviewed_at >= created_at",
            name="ck_doc_reviewed_after_created",
        ),
        Index("ix_doc_organisation_review", "organisation_id", "review_status"),
        Index("ix_doc_reviewed_by", "reviewed_by_user_id"),
    )
