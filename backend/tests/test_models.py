import pytest
from sqlalchemy import CheckConstraint, UniqueConstraint
from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import configure_mappers
from sqlalchemy.schema import CreateIndex, CreateTable

from app import models
from app.models import Base
from app.models.enums import RiskLevel
from app.models.types import GeographyPoint

EXPECTED_SCHEMAS = {
    "organisations": {
        "id": ("UUID", False),
        "name": ("TEXT", False),
        "org_type": ("TEXT", False),
        "registration_number": ("TEXT", True),
        "description": ("TEXT", True),
        "contact_email": ("TEXT", False),
        "contact_phone": ("TEXT", True),
        "address_line": ("TEXT", False),
        "city": ("TEXT", False),
        "area": ("TEXT", True),
        "location": ("geography(Point,4326)", True),
        "verification_status": ("org_verification_status", False),
        "verified_at": ("TIMESTAMP WITH TIME ZONE", True),
        "verified_by_user_id": ("UUID", True),
        "rejection_reason": ("TEXT", True),
        "deactivated_at": ("TIMESTAMP WITH TIME ZONE", True),
        "deactivated_by_user_id": ("UUID", True),
        "created_at": ("TIMESTAMP WITH TIME ZONE", False),
        "updated_at": ("TIMESTAMP WITH TIME ZONE", False),
    },
    "users": {
        "id": ("UUID", False),
        "full_name": ("TEXT", False),
        "phone": ("TEXT", True),
        "role": ("user_role", False),
        "account_status": ("account_status", False),
        "avatar_path": ("TEXT", True),
        "notify_email": ("BOOLEAN", False),
        "notify_in_app": ("BOOLEAN", False),
        "quiet_hours_start": ("TIME WITHOUT TIME ZONE", True),
        "quiet_hours_end": ("TIME WITHOUT TIME ZONE", True),
        "last_login_at": ("TIMESTAMP WITH TIME ZONE", True),
        "anonymised_at": ("TIMESTAMP WITH TIME ZONE", True),
        "created_at": ("TIMESTAMP WITH TIME ZONE", False),
        "updated_at": ("TIMESTAMP WITH TIME ZONE", False),
    },
    "organisation_members": {
        "id": ("UUID", False),
        "user_id": ("UUID", False),
        "organisation_id": ("UUID", False),
        "member_role": ("member_role", False),
        "status": ("membership_status", False),
        "requested_at": ("TIMESTAMP WITH TIME ZONE", False),
        "decided_by_user_id": ("UUID", True),
        "decided_at": ("TIMESTAMP WITH TIME ZONE", True),
        "joined_at": ("TIMESTAMP WITH TIME ZONE", True),
        "left_at": ("TIMESTAMP WITH TIME ZONE", True),
        "decision_note": ("TEXT", True),
        "created_at": ("TIMESTAMP WITH TIME ZONE", False),
        "updated_at": ("TIMESTAMP WITH TIME ZONE", False),
    },
    "organisation_documents": {
        "id": ("UUID", False),
        "organisation_id": ("UUID", False),
        "document_type": ("TEXT", False),
        "storage_path": ("TEXT", False),
        "file_name": ("TEXT", False),
        "mime_type": ("TEXT", True),
        "uploaded_by_user_id": ("UUID", False),
        "review_status": ("document_review_status", False),
        "reviewed_by_user_id": ("UUID", True),
        "reviewed_at": ("TIMESTAMP WITH TIME ZONE", True),
        "review_note": ("TEXT", True),
        "created_at": ("TIMESTAMP WITH TIME ZONE", False),
    },
    "listings": {
        "id": ("UUID", False),
        "donor_user_id": ("UUID", False),
        "organisation_id": ("UUID", True),
        "parent_listing_id": ("UUID", True),
        "title": ("TEXT", True),
        "description": ("TEXT", True),
        "category": ("TEXT", True),
        "quantity_total": ("NUMERIC(10, 2)", True),
        "quantity_unit": ("TEXT", True),
        "total_weight_kg": ("NUMERIC(10, 3)", True),
        "reserved_quantity": ("NUMERIC(10, 2)", False),
        "collected_quantity": ("NUMERIC(10, 2)", False),
        "available_quantity": ("NUMERIC(10, 2)", False),
        "storage_condition": ("TEXT", True),
        "temperature_c": ("NUMERIC(5, 2)", True),
        "temperature_checked_at": ("TIMESTAMP WITH TIME ZONE", True),
        "allergens": ("TEXT[]", False),
        "food_safety_declared": ("BOOLEAN", False),
        "prepared_at": ("TIMESTAMP WITH TIME ZONE", True),
        "rule_safe_until": ("TIMESTAMP WITH TIME ZONE", True),
        "safe_until": ("TIMESTAMP WITH TIME ZONE", True),
        "pickup_start": ("TIMESTAMP WITH TIME ZONE", True),
        "pickup_end": ("TIMESTAMP WITH TIME ZONE", True),
        "pickup_address": ("TEXT", True),
        "pickup_location": ("geography(Point,4326)", True),
        "pickup_instructions": ("TEXT", True),
        "transport_notes": ("TEXT", True),
        "status": ("listing_status", False),
        "review_status": ("review_status", False),
        "reviewed_by_user_id": ("UUID", True),
        "reviewed_at": ("TIMESTAMP WITH TIME ZONE", True),
        "rejection_reason": ("TEXT", True),
        "submitted_at": ("TIMESTAMP WITH TIME ZONE", True),
        "published_at": ("TIMESTAMP WITH TIME ZONE", True),
        "cancelled_at": ("TIMESTAMP WITH TIME ZONE", True),
        "cancellation_reason": ("TEXT", True),
        "created_at": ("TIMESTAMP WITH TIME ZONE", False),
        "updated_at": ("TIMESTAMP WITH TIME ZONE", False),
    },
    "listing_photos": {
        "id": ("UUID", False),
        "listing_id": ("UUID", False),
        "storage_path": ("TEXT", False),
        "caption": ("TEXT", True),
        "sort_order": ("SMALLINT", False),
        "uploaded_by_user_id": ("UUID", False),
        "created_at": ("TIMESTAMP WITH TIME ZONE", False),
    },
    "ai_assessments": {
        "id": ("UUID", False),
        "listing_id": ("UUID", False),
        "source": ("assessment_source", False),
        "risk_score": ("SMALLINT", False),
        "risk_level": ("risk_level", False),
        "confidence": ("NUMERIC(3, 2)", True),
        "reasons": ("JSONB", False),
        "model_name": ("TEXT", True),
        "model_version": ("TEXT", True),
        "estimated_safe_until": ("TIMESTAMP WITH TIME ZONE", True),
        "final_safe_until": ("TIMESTAMP WITH TIME ZONE", True),
        "is_current": ("BOOLEAN", False),
        "assessed_by_user_id": ("UUID", True),
        "created_at": ("TIMESTAMP WITH TIME ZONE", False),
    },
    "demands": {
        "id": ("UUID", False),
        "recipient_user_id": ("UUID", False),
        "organisation_id": ("UUID", True),
        "title": ("TEXT", False),
        "description": ("TEXT", True),
        "category": ("TEXT", True),
        "quantity_needed": ("NUMERIC(10, 2)", False),
        "quantity_unit": ("TEXT", False),
        "urgency": ("urgency_level", False),
        "dietary_needs": ("TEXT[]", False),
        "transport_notes": ("TEXT", True),
        "pickup_location": ("geography(Point,4326)", True),
        "address_text": ("TEXT", True),
        "needed_by": ("TIMESTAMP WITH TIME ZONE", True),
        "status": ("demand_status", False),
        "expires_at": ("TIMESTAMP WITH TIME ZONE", False),
        "created_at": ("TIMESTAMP WITH TIME ZONE", False),
        "updated_at": ("TIMESTAMP WITH TIME ZONE", False),
    },
    "matches": {
        "id": ("UUID", False),
        "listing_id": ("UUID", False),
        "demand_id": ("UUID", True),
        "recipient_user_id": ("UUID", False),
        "score": ("NUMERIC(5, 2)", False),
        "distance_km": ("NUMERIC(8, 2)", True),
        "eta_minutes": ("INTEGER", True),
        "score_breakdown": ("JSONB", False),
        "status": ("match_status", False),
        "decline_reason": ("TEXT", True),
        "expires_at": ("TIMESTAMP WITH TIME ZONE", False),
        "responded_at": ("TIMESTAMP WITH TIME ZONE", True),
        "created_at": ("TIMESTAMP WITH TIME ZONE", False),
    },
    "claims": {
        "id": ("UUID", False),
        "listing_id": ("UUID", False),
        "recipient_user_id": ("UUID", False),
        "recipient_organisation_id": ("UUID", True),
        "donor_organisation_id": ("UUID", True),
        "recipient_organisation_name": ("TEXT", True),
        "donor_organisation_name": ("TEXT", True),
        "match_id": ("UUID", True),
        "quantity_reserved": ("NUMERIC(10, 2)", False),
        "quantity_collected": ("NUMERIC(10, 2)", True),
        "collected_weight_kg": ("NUMERIC(10, 3)", True),
        "status": ("claim_status", False),
        "pickup_code_hash": ("TEXT", True),
        "pickup_code_issued_at": ("TIMESTAMP WITH TIME ZONE", True),
        "pickup_code_expires_at": ("TIMESTAMP WITH TIME ZONE", True),
        "pickup_code_used_at": ("TIMESTAMP WITH TIME ZONE", True),
        "pickup_code_attempts": ("SMALLINT", False),
        "pickup_code_last_attempt_at": ("TIMESTAMP WITH TIME ZONE", True),
        "reserved_at": ("TIMESTAMP WITH TIME ZONE", False),
        "expires_at": ("TIMESTAMP WITH TIME ZONE", False),
        "on_the_way_at": ("TIMESTAMP WITH TIME ZONE", True),
        "recipient_confirmed_at": ("TIMESTAMP WITH TIME ZONE", True),
        "donor_confirmed_at": ("TIMESTAMP WITH TIME ZONE", True),
        "collected_at": ("TIMESTAMP WITH TIME ZONE", True),
        "admin_override_by_user_id": ("UUID", True),
        "admin_override_at": ("TIMESTAMP WITH TIME ZONE", True),
        "admin_override_reason": ("TEXT", True),
        "cancelled_at": ("TIMESTAMP WITH TIME ZONE", True),
        "cancellation_reason": ("TEXT", True),
        "created_at": ("TIMESTAMP WITH TIME ZONE", False),
        "updated_at": ("TIMESTAMP WITH TIME ZONE", False),
    },
    "notifications": {
        "id": ("UUID", False),
        "user_id": ("UUID", False),
        "type": ("TEXT", False),
        "title": ("TEXT", False),
        "body": ("TEXT", False),
        "channel": ("notification_channel", False),
        "related_entity_type": ("TEXT", True),
        "related_entity_id": ("UUID", True),
        "is_read": ("BOOLEAN", False),
        "read_at": ("TIMESTAMP WITH TIME ZONE", True),
        "sent_at": ("TIMESTAMP WITH TIME ZONE", True),
        "created_at": ("TIMESTAMP WITH TIME ZONE", False),
    },
    "email_deliveries": {
        "id": ("UUID", False),
        "notification_id": ("UUID", False),
        "status": ("email_delivery_status", False),
        "provider": ("TEXT", True),
        "provider_message_id": ("TEXT", True),
        "attempts": ("SMALLINT", False),
        "last_error": ("TEXT", True),
        "queued_at": ("TIMESTAMP WITH TIME ZONE", False),
        "sent_at": ("TIMESTAMP WITH TIME ZONE", True),
        "next_retry_at": ("TIMESTAMP WITH TIME ZONE", True),
        "created_at": ("TIMESTAMP WITH TIME ZONE", False),
        "updated_at": ("TIMESTAMP WITH TIME ZONE", False),
    },
    "activity_logs": {
        "id": ("UUID", False),
        "actor_user_id": ("UUID", True),
        "actor_role": ("user_role", True),
        "action": ("TEXT", False),
        "entity_type": ("TEXT", False),
        "entity_id": ("UUID", True),
        "details": ("JSONB", False),
        "ip_address": ("INET", True),
        "created_at": ("TIMESTAMP WITH TIME ZONE", False),
    },
    "platform_settings": {
        "id": ("SMALLINT", False),
        "kg_per_meal": ("NUMERIC(6, 3)", False),
        "claim_hold_minutes": ("SMALLINT", False),
        "pickup_grace_minutes": ("SMALLINT", False),
        "max_photos_per_listing": ("SMALLINT", False),
        "draft_retention_hours": ("SMALLINT", False),
        "default_match_radius_km": ("NUMERIC(6, 2)", False),
        "match_min_score": ("NUMERIC(5, 2)", False),
        "match_expiry_minutes": ("SMALLINT", False),
        "max_active_claims": ("SMALLINT", False),
        "max_open_demands": ("SMALLINT", False),
        "demand_expiry_hours": ("SMALLINT", False),
        "notification_retention_days": ("SMALLINT", False),
        "email_max_retries": ("SMALLINT", False),
        "timezone": ("TEXT", False),
        "updated_by_user_id": ("UUID", True),
        "created_at": ("TIMESTAMP WITH TIME ZONE", False),
        "updated_at": ("TIMESTAMP WITH TIME ZONE", False),
    },
}

EXPECTED_FOREIGN_KEYS = {
    "users": {
        "id": ("auth.users.id", "RESTRICT"),
    },
    "organisations": {
        "verified_by_user_id": ("users.id", "RESTRICT"),
        "deactivated_by_user_id": ("users.id", "RESTRICT"),
    },
    "organisation_members": {
        "user_id": ("users.id", "RESTRICT"),
        "organisation_id": ("organisations.id", "RESTRICT"),
        "decided_by_user_id": ("users.id", "RESTRICT"),
    },
    "organisation_documents": {
        "organisation_id": ("organisations.id", "RESTRICT"),
        "uploaded_by_user_id": ("users.id", "RESTRICT"),
        "reviewed_by_user_id": ("users.id", "RESTRICT"),
    },
    "listings": {
        "donor_user_id": ("users.id", "RESTRICT"),
        "organisation_id": ("organisations.id", "RESTRICT"),
        "parent_listing_id": ("listings.id", "RESTRICT"),
        "reviewed_by_user_id": ("users.id", "RESTRICT"),
    },
    "listing_photos": {
        "listing_id": ("listings.id", "CASCADE"),
        "uploaded_by_user_id": ("users.id", "RESTRICT"),
    },
    "ai_assessments": {
        "listing_id": ("listings.id", "CASCADE"),
        "assessed_by_user_id": ("users.id", "RESTRICT"),
    },
    "demands": {
        "recipient_user_id": ("users.id", "RESTRICT"),
        "organisation_id": ("organisations.id", "RESTRICT"),
    },
    "matches": {
        "listing_id": ("listings.id", "RESTRICT"),
        "demand_id": ("demands.id", "SET NULL"),
        "recipient_user_id": ("users.id", "RESTRICT"),
    },
    "claims": {
        "listing_id": ("listings.id", "RESTRICT"),
        "recipient_user_id": ("users.id", "RESTRICT"),
        "recipient_organisation_id": ("organisations.id", "RESTRICT"),
        "donor_organisation_id": ("organisations.id", "RESTRICT"),
        "match_id": ("matches.id", "RESTRICT"),
        "admin_override_by_user_id": ("users.id", "RESTRICT"),
    },
    "notifications": {
        "user_id": ("users.id", "CASCADE"),
    },
    "email_deliveries": {
        "notification_id": ("notifications.id", "CASCADE"),
    },
    "activity_logs": {
        "actor_user_id": ("users.id", "SET NULL"),
    },
    "platform_settings": {
        "updated_by_user_id": ("users.id", "SET NULL"),
    },
}

EXPECTED_UNIQUE_CONSTRAINTS = {
    "organisation_members": {
        "uq_member": ("user_id", "organisation_id"),
    },
    "organisation_documents": {
        "uq_org_document_path": ("organisation_id", "storage_path"),
    },
    "listing_photos": {
        "uq_listing_photo_order": ("listing_id", "sort_order"),
        "uq_listing_photo_path": ("listing_id", "storage_path"),
    },
    "claims": {
        "uq_claim_match": ("match_id",),
    },
    "email_deliveries": {
        "uq_email_delivery_notification": ("notification_id",),
    },
}

EXPECTED_CHECK_CONSTRAINTS = {
    "users": {
        "ck_users_name_length",
        "ck_users_phone",
        "ck_users_quiet_hours",
    },
    "organisations": {
        "ck_org_name_length",
        "ck_org_type",
        "ck_org_description_length",
        "ck_org_phone",
        "ck_org_verified_fields",
        "ck_org_rejection_reason",
        "ck_org_verified_after_created",
        "ck_org_deactivation",
        "ck_org_email",
    },
    "organisation_members": {
        "ck_member_decision",
        "ck_member_active",
        "ck_member_left",
        "ck_member_order",
    },
    "organisation_documents": {
        "ck_doc_type",
        "ck_doc_mime_type",
        "ck_doc_review_fields",
        "ck_doc_rejection_note",
        "ck_doc_reviewed_after_created",
    },
    "listings": {
        "ck_listing_quantities",
        "ck_listing_draft_gate",
        "ck_listing_submitted_required",
        "ck_listing_title_length",
        "ck_listing_description_length",
        "ck_listing_category",
        "ck_listing_storage",
        "ck_listing_unit",
        "ck_listing_unit_kg",
        "ck_listing_weight",
        "ck_listing_safe_window",
        "ck_listing_pickup_window",
        "ck_listing_cold_chain",
        "ck_listing_temp_pair",
        "ck_listing_temp_range",
        "ck_listing_allergens",
        "ck_listing_publish",
        "ck_listing_review_pending",
        "ck_listing_rejected",
        "ck_listing_cancelled",
        "ck_listing_published_after_submitted",
        "ck_listing_review_fields",
        "ck_listing_parent",
    },
    "listing_photos": {
        "ck_listing_photo_order",
        "ck_listing_photo_caption",
    },
    "ai_assessments": {
        "ck_ai_risk_score",
        "ck_ai_confidence",
        "ck_ai_model_name",
        "ck_ai_admin_actor",
        "ck_ai_final_safe",
    },
    "demands": {
        "ck_demand_title_length",
        "ck_demand_description_length",
        "ck_demand_quantity",
        "ck_demand_quantity_unit",
        "ck_demand_category",
        "ck_demand_expiry",
        "ck_demand_needed_by",
    },
    "matches": {
        "ck_match_score",
        "ck_match_distance",
        "ck_match_eta",
        "ck_match_expiry",
        "ck_match_response",
        "ck_match_decline_reason",
    },
    "claims": {
        "ck_claim_quantity",
        "ck_claim_expiry",
        "ck_claim_completion",
        "ck_claim_cancelled",
        "ck_claim_pickup_code",
        "ck_claim_code_used",
        "ck_claim_attempts",
        "ck_claim_weight",
        "ck_claim_recipient_org",
        "ck_claim_donor_org",
        "ck_claim_override",
    },
    "notifications": {
        "ck_notification_type",
        "ck_notification_title_length",
        "ck_notification_body_length",
        "ck_notification_read",
        "ck_notification_related",
    },
    "email_deliveries": {
        "ck_email_delivery_attempts",
        "ck_email_delivery",
    },
    "activity_logs": {
        "ck_activity_action_length",
        "ck_activity_entity_type",
        "ck_activity_details_object",
    },
    "platform_settings": {
        "ck_settings_single_row",
        "ck_settings_kg_per_meal",
        "ck_settings_claim_hold",
        "ck_settings_pickup_grace",
        "ck_settings_max_photos",
        "ck_settings_draft_retention",
        "ck_settings_match_radius",
        "ck_settings_match_score",
        "ck_settings_match_expiry",
        "ck_settings_max_claims",
        "ck_settings_max_demands",
        "ck_settings_demand_expiry",
        "ck_settings_notification_retention",
        "ck_settings_email_retries",
    },
}

EXPECTED_INDEXES = {
    "users": {"ix_users_role_account_status", "ix_users_full_name_lower"},
    "organisations": {
        "ix_organisations_verification_status",
        "ix_organisations_org_type",
        "ix_organisations_location",
        "ix_organisations_city_lower",
        "ix_organisations_active",
    },
    "organisation_members": {
        "ix_member_organisation_status",
        "ix_member_user_status",
        "ix_member_status_requested",
    },
    "organisation_documents": {
        "ix_doc_organisation_review",
        "ix_doc_reviewed_by",
    },
    "listings": {
        "ix_listing_browse",
        "ix_listing_donor_created",
        "ix_listing_organisation_created",
        "ix_listing_category",
        "ix_listing_pickup_location",
        "ix_listing_review_queue",
        "ix_listing_drafts",
        "ix_listing_parent",
        "uq_listing_parent_remainder",
    },
    "listing_photos": set(),
    "ai_assessments": {"uq_ai_current", "ix_ai_listing_created"},
    "demands": {
        "ix_demand_status_expires",
        "ix_demand_recipient_created",
        "ix_demand_organisation",
        "ix_demand_pickup_location",
    },
    "matches": {
        "uq_match_suggested",
        "ix_match_recipient_status_created",
        "ix_match_listing_score",
        "ix_match_demand",
        "ix_match_status_expires",
    },
    "claims": {
        "uq_claim_pickup_code_hash",
        "uq_active_claim_listing",
        "ix_claim_listing_status",
        "ix_claim_recipient_created",
        "ix_claim_recipient_org_created",
        "ix_claim_donor_org_created",
        "ix_claim_status_expires",
        "ix_claim_completed_collected",
    },
    "notifications": {
        "ix_notification_user_read_created",
        "ix_notification_created",
    },
    "email_deliveries": {
        "ix_email_delivery_status_retry",
        "ix_email_delivery_queued",
    },
    "activity_logs": {
        "ix_activity_created",
        "ix_activity_actor_created",
        "ix_activity_entity_created",
    },
    "platform_settings": set(),
}

EXPECTED_RELATIONSHIPS = {
    models.User: {
        "memberships": "OrganisationMember",
        "decided_memberships": "OrganisationMember",
        "uploaded_documents": "OrganisationDocument",
        "reviewed_documents": "OrganisationDocument",
        "verified_organisations": "Organisation",
        "deactivated_organisations": "Organisation",
        "listings": "Listing",
        "reviewed_listings": "Listing",
        "uploaded_photos": "ListingPhoto",
        "ai_assessments": "AIAssessment",
        "demands": "Demand",
        "matches": "Match",
        "claims": "Claim",
        "admin_overrides": "Claim",
        "notifications": "Notification",
        "activity_logs": "ActivityLog",
        "platform_settings": "PlatformSettings",
    },
    models.Organisation: {
        "members": "OrganisationMember",
        "documents": "OrganisationDocument",
        "listings": "Listing",
        "demands": "Demand",
        "recipient_claims": "Claim",
        "donor_claims": "Claim",
        "verified_by": "User",
        "deactivated_by": "User",
    },
    models.OrganisationMember: {
        "user": "User",
        "organisation": "Organisation",
        "decided_by": "User",
    },
    models.OrganisationDocument: {
        "organisation": "Organisation",
        "uploaded_by": "User",
        "reviewed_by": "User",
    },
    models.Listing: {
        "donor": "User",
        "organisation": "Organisation",
        "reviewed_by": "User",
        "parent": "Listing",
        "remainder_child": "Listing",
        "photos": "ListingPhoto",
        "assessments": "AIAssessment",
        "matches": "Match",
        "claims": "Claim",
    },
    models.ListingPhoto: {"listing": "Listing", "uploaded_by": "User"},
    models.AIAssessment: {"listing": "Listing", "assessed_by": "User"},
    models.Demand: {
        "recipient": "User",
        "organisation": "Organisation",
        "matches": "Match",
    },
    models.Match: {
        "listing": "Listing",
        "demand": "Demand",
        "recipient": "User",
        "claim": "Claim",
    },
    models.Claim: {
        "listing": "Listing",
        "recipient": "User",
        "recipient_organisation": "Organisation",
        "donor_organisation": "Organisation",
        "match": "Match",
        "admin_override_by": "User",
    },
    models.Notification: {"user": "User", "email_delivery": "EmailDelivery"},
    models.EmailDelivery: {"notification": "Notification"},
    models.ActivityLog: {"actor": "User"},
    models.PlatformSettings: {"updated_by": "User"},
}

MODEL_CLASSES = [
    models.Organisation,
    models.User,
    models.OrganisationMember,
    models.OrganisationDocument,
    models.Listing,
    models.ListingPhoto,
    models.AIAssessment,
    models.Demand,
    models.Match,
    models.Claim,
    models.Notification,
    models.EmailDelivery,
    models.ActivityLog,
    models.PlatformSettings,
]


def check_sql(table_name: str, constraint_name: str) -> str:
    table = Base.metadata.tables[table_name]
    constraint = next(
        constraint
        for constraint in table.constraints
        if isinstance(constraint, CheckConstraint)
        and constraint.name == constraint_name
    )
    return str(constraint.sqltext)


def compiled_index(table_name: str, index_name: str) -> str:
    table = Base.metadata.tables[table_name]
    index = next(index for index in table.indexes if index.name == index_name)
    return str(CreateIndex(index).compile(dialect=postgresql.dialect()))


def test_all_approved_models_import_with_expected_table_names():
    assert {model.__tablename__ for model in MODEL_CLASSES} == set(EXPECTED_SCHEMAS)
    assert "impact_stats" not in Base.metadata.tables
    assert "auth.users" in Base.metadata.tables
    assert Base.metadata.tables["auth.users"].info == {"external": True}
    assert "email" not in models.User.__table__.columns
    assert "organisation_id" not in models.User.__table__.columns


@pytest.mark.parametrize("table_name", sorted(EXPECTED_SCHEMAS))
def test_columns_types_nullability_and_primary_key(table_name):
    table = Base.metadata.tables[table_name]
    expected_columns = EXPECTED_SCHEMAS[table_name]

    assert set(table.columns.keys()) == set(expected_columns)
    assert list(table.primary_key.columns.keys()) == ["id"]

    for column_name, (expected_type, expected_nullable) in expected_columns.items():
        column = table.columns[column_name]
        actual_type = column.type.compile(dialect=postgresql.dialect())
        assert actual_type == expected_type, f"{table_name}.{column_name} type"
        assert column.nullable is expected_nullable, (
            f"{table_name}.{column_name} nullability"
        )


@pytest.mark.parametrize("table_name", sorted(EXPECTED_SCHEMAS))
def test_foreign_keys_and_delete_actions(table_name):
    table = Base.metadata.tables[table_name]
    expected = EXPECTED_FOREIGN_KEYS.get(table_name, {})
    actual = {}

    for column in table.columns:
        if column.foreign_keys:
            assert len(column.foreign_keys) == 1
            foreign_key = next(iter(column.foreign_keys))
            actual[column.name] = (
                foreign_key.target_fullname,
                foreign_key.ondelete.upper(),
            )

    assert actual == expected


def test_unique_constraints():
    for table_name, table in Base.metadata.tables.items():
        if table.schema == "auth":
            continue

        actual = {
            constraint.name: tuple(constraint.columns.keys())
            for constraint in table.constraints
            if isinstance(constraint, UniqueConstraint)
        }
        assert actual == EXPECTED_UNIQUE_CONSTRAINTS.get(table_name, {})


@pytest.mark.parametrize("table_name", sorted(EXPECTED_SCHEMAS))
def test_check_constraint_names(table_name):
    table = Base.metadata.tables[table_name]
    actual = {
        constraint.name
        for constraint in table.constraints
        if isinstance(constraint, CheckConstraint)
    }
    assert actual == EXPECTED_CHECK_CONSTRAINTS[table_name]


@pytest.mark.parametrize("table_name", sorted(EXPECTED_SCHEMAS))
def test_index_names(table_name):
    table = Base.metadata.tables[table_name]
    assert {index.name for index in table.indexes} == EXPECTED_INDEXES[table_name]


@pytest.mark.parametrize("model_class", MODEL_CLASSES)
def test_relationship_targets(model_class):
    configure_mappers()
    actual = {
        name: relationship.mapper.class_.__name__
        for name, relationship in model_class.__mapper__.relationships.items()
    }
    assert actual == EXPECTED_RELATIONSHIPS[model_class]


def test_one_to_one_and_self_referencing_relationships():
    assert models.Listing.__mapper__.relationships.remainder_child.uselist is False
    assert models.Listing.__mapper__.relationships.parent.uselist is False
    assert models.Match.__mapper__.relationships.claim.uselist is False
    assert models.Notification.__mapper__.relationships.email_delivery.uselist is False
    assert models.User.__mapper__.relationships.platform_settings.uselist is False


def test_d1_uses_the_same_approved_quantity_unit_vocabulary():
    units = "('kg','g','litre','ml','pieces','packs','boxes','bags','trays')"

    assert "quantity_unit" in models.Demand.__table__.columns
    assert "unit" not in models.Demand.__table__.columns
    assert units in check_sql("demands", "ck_demand_quantity_unit")
    assert units in check_sql("listings", "ck_listing_unit")
    assert models.Demand.quantity_unit is not None


def test_d3_partial_unique_remainder_index_metadata():
    assert compiled_index("listings", "uq_listing_parent_remainder") == (
        "CREATE UNIQUE INDEX uq_listing_parent_remainder ON listings "
        "(parent_listing_id) WHERE parent_listing_id IS NOT NULL"
    )


def test_active_claim_match_and_assessment_partial_unique_indexes():
    assert compiled_index("claims", "uq_active_claim_listing") == (
        "CREATE UNIQUE INDEX uq_active_claim_listing ON claims (listing_id) "
        "WHERE status IN ('provisional','reserved','on_the_way',"
        "'awaiting_confirmation')"
    )
    assert compiled_index("claims", "uq_claim_pickup_code_hash") == (
        "CREATE UNIQUE INDEX uq_claim_pickup_code_hash ON claims "
        "(pickup_code_hash) WHERE pickup_code_hash IS NOT NULL"
    )
    assert compiled_index("matches", "uq_match_suggested") == (
        "CREATE UNIQUE INDEX uq_match_suggested ON matches (listing_id) "
        "WHERE status = 'suggested'"
    )
    assert compiled_index("ai_assessments", "uq_ai_current") == (
        "CREATE UNIQUE INDEX uq_ai_current ON ai_assessments (listing_id) "
        "WHERE is_current"
    )


@pytest.mark.parametrize(
    ("table_name", "index_name", "column_name"),
    [
        ("organisations", "ix_organisations_location", "location"),
        ("listings", "ix_listing_pickup_location", "pickup_location"),
        ("demands", "ix_demand_pickup_location", "pickup_location"),
    ],
)
def test_d4_geography_columns_and_gist_index_metadata(
    table_name,
    index_name,
    column_name,
):
    table = Base.metadata.tables[table_name]
    index = next(index for index in table.indexes if index.name == index_name)

    assert isinstance(table.columns[column_name].type, GeographyPoint)
    assert table.columns[column_name].nullable is True
    assert index.dialect_options["postgresql"]["using"] == "gist"
    assert index.columns.keys() == [column_name]


def test_d2_threshold_constraint_is_not_invented():
    risk_level_type = models.AIAssessment.__table__.columns.risk_level.type

    assert risk_level_type.enums == [level.value for level in RiskLevel]
    assert "ck_ai_risk_level" not in {
        constraint.name for constraint in models.AIAssessment.__table__.constraints
    }
    assert check_sql("ai_assessments", "ck_ai_risk_score") == (
        "risk_score BETWEEN 0 AND 100"
    )


def test_available_quantity_is_a_stored_generated_column():
    generated = models.Listing.__table__.columns.available_quantity.computed

    assert generated is not None
    assert generated.persisted is True
    assert "status <> 'published'" in str(generated.sqltext)
    assert "review_status <> 'approved'" in str(generated.sqltext)


def test_uuid_and_timestamp_server_defaults():
    for table_name in EXPECTED_SCHEMAS:
        table = Base.metadata.tables[table_name]
        if table_name not in {"users", "platform_settings"}:
            assert "gen_random_uuid()" in str(table.columns.id.server_default.arg)
        assert "now()" in str(table.columns.created_at.server_default.arg)
        if "updated_at" in table.columns:
            assert "now()" in str(table.columns.updated_at.server_default.arg)

    assert models.User.__table__.columns.id.server_default is None


def test_postgresql_ddl_compiles_without_connecting_or_creating_objects():
    dialect = postgresql.dialect()

    for table_name in EXPECTED_SCHEMAS:
        table = Base.metadata.tables[table_name]
        CreateTable(table).compile(dialect=dialect)
        for index in table.indexes:
            CreateIndex(index).compile(dialect=dialect)
