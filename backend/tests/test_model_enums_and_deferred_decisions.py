"""Enum value coverage and deferred-decision guarantee tests.

These tests pin the 16 approved PostgreSQL enum types and their exact allowed
values, and assert that the decisions the project owner deliberately left
open (D2 risk thresholds, D3 locking, D7 individual eligibility, D8
organisation locking) are not silently implemented in the ORM layer.
"""

from enum import Enum

import pytest
from sqlalchemy import CheckConstraint
from sqlalchemy import Enum as SqlEnum

from app.models import Base
from app.models import enums as model_enums
from app.models.enums import (
    ACCOUNT_STATUS,
    ASSESSMENT_SOURCE,
    CLAIM_STATUS,
    DEMAND_STATUS,
    DOCUMENT_REVIEW_STATUS,
    EMAIL_DELIVERY_STATUS,
    LISTING_STATUS,
    MATCH_STATUS,
    MEMBER_ROLE,
    MEMBERSHIP_STATUS,
    NOTIFICATION_CHANNEL,
    ORG_VERIFICATION_STATUS,
    REVIEW_STATUS,
    RISK_LEVEL,
    URGENCY_LEVEL,
    USER_ROLE,
)

# Exact enum names and allowed values from DATABASE_DATA_DICTIONARY.md section 1.1.
EXPECTED_ENUMS = {
    "user_role": ["donor", "recipient", "admin"],
    "account_status": ["active", "suspended", "deactivated"],
    "org_verification_status": [
        "pending",
        "under_review",
        "verified",
        "rejected",
        "changes_requested",
    ],
    "document_review_status": ["pending", "approved", "rejected"],
    "member_role": ["owner", "manager", "staff"],
    "membership_status": [
        "pending",
        "active",
        "rejected",
        "suspended",
        "left",
    ],
    "listing_status": ["draft", "published", "expired", "cancelled"],
    "review_status": ["pending", "approved", "rejected"],
    "assessment_source": ["rules", "ai", "admin"],
    "risk_level": ["low", "medium", "high", "critical"],
    "demand_status": ["open", "matched", "fulfilled", "closed", "expired"],
    "urgency_level": ["low", "normal", "high", "urgent"],
    "match_status": ["suggested", "accepted", "declined", "expired"],
    "claim_status": [
        "provisional",
        "reserved",
        "on_the_way",
        "awaiting_confirmation",
        "completed",
        "cancelled",
        "expired",
    ],
    "notification_channel": ["in_app", "email"],
    "email_delivery_status": ["queued", "sent", "failed", "superseded"],
}

ENUM_TYPE_OBJECTS = {
    "user_role": USER_ROLE,
    "account_status": ACCOUNT_STATUS,
    "org_verification_status": ORG_VERIFICATION_STATUS,
    "document_review_status": DOCUMENT_REVIEW_STATUS,
    "member_role": MEMBER_ROLE,
    "membership_status": MEMBERSHIP_STATUS,
    "listing_status": LISTING_STATUS,
    "review_status": REVIEW_STATUS,
    "assessment_source": ASSESSMENT_SOURCE,
    "risk_level": RISK_LEVEL,
    "demand_status": DEMAND_STATUS,
    "urgency_level": URGENCY_LEVEL,
    "match_status": MATCH_STATUS,
    "claim_status": CLAIM_STATUS,
    "notification_channel": NOTIFICATION_CHANNEL,
    "email_delivery_status": EMAIL_DELIVERY_STATUS,
}


@pytest.mark.parametrize("enum_name", sorted(EXPECTED_ENUMS))
def test_enum_type_has_approved_name_and_values(enum_name):
    enum_type = ENUM_TYPE_OBJECTS[enum_name]

    assert isinstance(enum_type, SqlEnum)
    assert enum_type.name == enum_name
    assert enum_type.enums == EXPECTED_ENUMS[enum_name]


@pytest.mark.parametrize("enum_name", sorted(EXPECTED_ENUMS))
def test_enum_is_a_native_postgresql_type(enum_name):
    assert ENUM_TYPE_OBJECTS[enum_name].native_enum is True


def test_all_sixteen_approved_enum_types_are_covered():
    assert len(EXPECTED_ENUMS) == 16
    assert set(ENUM_TYPE_OBJECTS) == set(EXPECTED_ENUMS)


def test_python_enums_match_approved_values():
    """The Python enum members and the SQL enum values must not drift."""
    for enum_name, enum_type in ENUM_TYPE_OBJECTS.items():
        python_enum = enum_type.enum_class
        assert python_enum is not None
        assert [member.value for member in python_enum] == EXPECTED_ENUMS[enum_name]


def test_risk_level_keeps_critical_without_implementing_its_threshold():
    """D2 stays pending: the enum retains 'critical' but no band is enforced."""
    assert "critical" in RISK_LEVEL.enums

    ai_checks = {
        constraint.name
        for constraint in Base.metadata.tables["ai_assessments"].constraints
        if isinstance(constraint, CheckConstraint)
    }
    assert "ck_ai_risk_level" not in ai_checks


def test_d3_partial_unique_index_is_metadata_only_without_locking_mechanism():
    """D3 approves the index; the locking workflow stays out of the ORM."""
    index = next(
        index
        for index in Base.metadata.tables["listings"].indexes
        if index.name == "uq_listing_parent_remainder"
    )

    assert index.unique is True
    assert index.dialect_options["postgresql"]["where"] is not None

    listings_table = Base.metadata.tables["listings"]
    assert listings_table.columns.parent_listing_id.nullable is True


def test_d7_individual_eligibility_is_not_modelled():
    """D7 defers individual demand/claim creation; no eligibility fields exist."""
    for table_name in ("demands", "claims"):
        columns = Base.metadata.tables[table_name].columns
        assert "eligibility" not in columns
        assert "eligibility_status" not in columns

    organisation_columns = Base.metadata.tables["demands"].columns
    assert organisation_columns.organisation_id.nullable is True
    assert organisation_columns.recipient_user_id.nullable is False


def test_d5_organisation_scoped_model_keeps_nullable_organisation_ids():
    """D5 keeps organisation scoping without adding authorization or RLS."""
    listings = Base.metadata.tables["listings"].columns
    demands = Base.metadata.tables["demands"].columns
    claims = Base.metadata.tables["claims"].columns

    assert listings.organisation_id.nullable is True
    assert demands.organisation_id.nullable is True
    assert claims.recipient_organisation_id.nullable is True
    assert claims.donor_organisation_id.nullable is True

    # No row-level-security objects belong in ORM metadata.
    assert not hasattr(Base.metadata, "policies")
    for table in Base.metadata.tables.values():
        assert not getattr(table, "policies", None)


def test_d8_organisation_locking_is_not_implemented_in_the_orm():
    """D8 documents locking requirements; triggers are out of scope here."""
    members = Base.metadata.tables["organisation_members"].columns

    assert "lock_version" not in members
    assert "locked_at" not in members

    organisation = Base.metadata.tables["organisations"].columns
    assert "lock_version" not in organisation


def test_no_impact_statistics_view_is_modelled():
    """The impact statistics view is explicitly out of scope for this phase."""
    assert "impact_stats" not in Base.metadata.tables


def test_every_approved_enum_type_is_wired_into_a_real_column():
    """Each enum type must actually back a column, not merely be defined."""
    used_enum_names = set()
    for table in Base.metadata.tables.values():
        for column in table.columns:
            if isinstance(column.type, SqlEnum):
                used_enum_names.add(column.type.name)

    assert used_enum_names == set(EXPECTED_ENUMS)


def test_enum_module_exposes_only_approved_enum_definitions():
    """No stray helper may leak into the public enum module surface."""
    python_enum_classes = {
        name
        for name in dir(model_enums)
        if not name.startswith("_")
        and isinstance(getattr(model_enums, name), type)
        and issubclass(getattr(model_enums, name), Enum)
        and getattr(model_enums, name).__module__ == model_enums.__name__
    }

    assert python_enum_classes == {
        "UserRole",
        "AccountStatus",
        "OrgVerificationStatus",
        "DocumentReviewStatus",
        "MemberRole",
        "MembershipStatus",
        "ListingStatus",
        "ReviewStatus",
        "AssessmentSource",
        "RiskLevel",
        "DemandStatus",
        "UrgencyLevel",
        "MatchStatus",
        "ClaimStatus",
        "NotificationChannel",
        "EmailDeliveryStatus",
    }
