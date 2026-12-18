from __future__ import annotations

import uuid
from datetime import datetime, time
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    Column,
    ForeignKey,
    Index,
    Table,
    Text,
    Time,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.enums import ACCOUNT_STATUS, USER_ROLE, AccountStatus, UserRole

if TYPE_CHECKING:
    from app.models.activity_logs import ActivityLog
    from app.models.claims import Claim
    from app.models.demands import Demand
    from app.models.listings import AIAssessment, Listing, ListingPhoto
    from app.models.matches import Match
    from app.models.notifications import Notification
    from app.models.organisations import (
        Organisation,
        OrganisationDocument,
        OrganisationMember,
    )
    from app.models.settings import PlatformSettings


# Supabase owns this table. Only the referenced key is represented locally.
auth_users = Table(
    "users",
    Base.metadata,
    Column("id", UUID(as_uuid=True), primary_key=True),
    schema="auth",
    info={"external": True},
)


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("auth.users.id", ondelete="RESTRICT"),
        primary_key=True,
    )
    full_name: Mapped[str] = mapped_column(Text, nullable=False)
    phone: Mapped[str | None] = mapped_column(Text)
    role: Mapped[UserRole] = mapped_column(
        USER_ROLE,
        nullable=False,
        server_default=UserRole.RECIPIENT.value,
    )
    account_status: Mapped[AccountStatus] = mapped_column(
        ACCOUNT_STATUS,
        nullable=False,
        server_default=AccountStatus.ACTIVE.value,
    )
    avatar_path: Mapped[str | None] = mapped_column(Text)
    notify_email: Mapped[bool] = mapped_column(
        nullable=False,
        server_default=text("true"),
    )
    notify_in_app: Mapped[bool] = mapped_column(
        nullable=False,
        server_default=text("true"),
    )
    quiet_hours_start: Mapped[time | None] = mapped_column(Time)
    quiet_hours_end: Mapped[time | None] = mapped_column(Time)
    last_login_at: Mapped[datetime | None]
    anonymised_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )
    updated_at: Mapped[datetime] = mapped_column(
        nullable=False,
        server_default=text("now()"),
    )

    memberships: Mapped[list[OrganisationMember]] = relationship(
        back_populates="user",
        foreign_keys="OrganisationMember.user_id",
    )
    decided_memberships: Mapped[list[OrganisationMember]] = relationship(
        back_populates="decided_by",
        foreign_keys="OrganisationMember.decided_by_user_id",
    )
    uploaded_documents: Mapped[list[OrganisationDocument]] = relationship(
        back_populates="uploaded_by",
        foreign_keys="OrganisationDocument.uploaded_by_user_id",
    )
    reviewed_documents: Mapped[list[OrganisationDocument]] = relationship(
        back_populates="reviewed_by",
        foreign_keys="OrganisationDocument.reviewed_by_user_id",
    )
    verified_organisations: Mapped[list[Organisation]] = relationship(
        back_populates="verified_by",
        foreign_keys="Organisation.verified_by_user_id",
    )
    deactivated_organisations: Mapped[list[Organisation]] = relationship(
        back_populates="deactivated_by",
        foreign_keys="Organisation.deactivated_by_user_id",
    )
    listings: Mapped[list[Listing]] = relationship(
        back_populates="donor",
        foreign_keys="Listing.donor_user_id",
    )
    reviewed_listings: Mapped[list[Listing]] = relationship(
        back_populates="reviewed_by",
        foreign_keys="Listing.reviewed_by_user_id",
    )
    uploaded_photos: Mapped[list[ListingPhoto]] = relationship(
        back_populates="uploaded_by"
    )
    ai_assessments: Mapped[list[AIAssessment]] = relationship(
        back_populates="assessed_by"
    )
    demands: Mapped[list[Demand]] = relationship(back_populates="recipient")
    matches: Mapped[list[Match]] = relationship(back_populates="recipient")
    claims: Mapped[list[Claim]] = relationship(
        back_populates="recipient",
        foreign_keys="Claim.recipient_user_id",
    )
    admin_overrides: Mapped[list[Claim]] = relationship(
        back_populates="admin_override_by",
        foreign_keys="Claim.admin_override_by_user_id",
    )
    notifications: Mapped[list[Notification]] = relationship(back_populates="user")
    activity_logs: Mapped[list[ActivityLog]] = relationship(back_populates="actor")
    platform_settings: Mapped[PlatformSettings | None] = relationship(
        back_populates="updated_by",
        uselist=False,
    )

    __table_args__ = (
        CheckConstraint(
            "char_length(full_name) BETWEEN 1 AND 120",
            name="ck_users_name_length",
        ),
        CheckConstraint(
            "phone IS NULL OR char_length(phone) BETWEEN 6 AND 25",
            name="ck_users_phone",
        ),
        CheckConstraint(
            "(quiet_hours_start IS NULL) = (quiet_hours_end IS NULL)",
            name="ck_users_quiet_hours",
        ),
        Index("ix_users_role_account_status", "role", "account_status"),
        Index("ix_users_full_name_lower", text("lower(full_name)")),
    )
