from enum import Enum

from sqlalchemy import Enum as SqlEnum


class UserRole(str, Enum):
    DONOR = "donor"
    RECIPIENT = "recipient"
    ADMIN = "admin"


class AccountStatus(str, Enum):
    ACTIVE = "active"
    SUSPENDED = "suspended"
    DEACTIVATED = "deactivated"


class OrgVerificationStatus(str, Enum):
    PENDING = "pending"
    UNDER_REVIEW = "under_review"
    VERIFIED = "verified"
    REJECTED = "rejected"
    CHANGES_REQUESTED = "changes_requested"


class DocumentReviewStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class MemberRole(str, Enum):
    OWNER = "owner"
    MANAGER = "manager"
    STAFF = "staff"


class MembershipStatus(str, Enum):
    PENDING = "pending"
    ACTIVE = "active"
    REJECTED = "rejected"
    SUSPENDED = "suspended"
    LEFT = "left"


class ListingStatus(str, Enum):
    DRAFT = "draft"
    PUBLISHED = "published"
    EXPIRED = "expired"
    CANCELLED = "cancelled"


class ReviewStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class AssessmentSource(str, Enum):
    RULES = "rules"
    AI = "ai"
    ADMIN = "admin"


class RiskLevel(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class DemandStatus(str, Enum):
    OPEN = "open"
    MATCHED = "matched"
    FULFILLED = "fulfilled"
    CLOSED = "closed"
    EXPIRED = "expired"


class UrgencyLevel(str, Enum):
    LOW = "low"
    NORMAL = "normal"
    HIGH = "high"
    URGENT = "urgent"


class MatchStatus(str, Enum):
    SUGGESTED = "suggested"
    ACCEPTED = "accepted"
    DECLINED = "declined"
    EXPIRED = "expired"


class ClaimStatus(str, Enum):
    PROVISIONAL = "provisional"
    RESERVED = "reserved"
    ON_THE_WAY = "on_the_way"
    AWAITING_CONFIRMATION = "awaiting_confirmation"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    EXPIRED = "expired"


class NotificationChannel(str, Enum):
    IN_APP = "in_app"
    EMAIL = "email"


class EmailDeliveryStatus(str, Enum):
    QUEUED = "queued"
    SENT = "sent"
    FAILED = "failed"
    SUPERSEDED = "superseded"


def enum_values(enum_class: type[Enum]) -> list[str]:
    return [member.value for member in enum_class]


USER_ROLE = SqlEnum(
    UserRole,
    name="user_role",
    native_enum=True,
    values_callable=enum_values,
)
ACCOUNT_STATUS = SqlEnum(
    AccountStatus,
    name="account_status",
    native_enum=True,
    values_callable=enum_values,
)
ORG_VERIFICATION_STATUS = SqlEnum(
    OrgVerificationStatus,
    name="org_verification_status",
    native_enum=True,
    values_callable=enum_values,
)
DOCUMENT_REVIEW_STATUS = SqlEnum(
    DocumentReviewStatus,
    name="document_review_status",
    native_enum=True,
    values_callable=enum_values,
)
MEMBER_ROLE = SqlEnum(
    MemberRole,
    name="member_role",
    native_enum=True,
    values_callable=enum_values,
)
MEMBERSHIP_STATUS = SqlEnum(
    MembershipStatus,
    name="membership_status",
    native_enum=True,
    values_callable=enum_values,
)
LISTING_STATUS = SqlEnum(
    ListingStatus,
    name="listing_status",
    native_enum=True,
    values_callable=enum_values,
)
REVIEW_STATUS = SqlEnum(
    ReviewStatus,
    name="review_status",
    native_enum=True,
    values_callable=enum_values,
)
ASSESSMENT_SOURCE = SqlEnum(
    AssessmentSource,
    name="assessment_source",
    native_enum=True,
    values_callable=enum_values,
)
RISK_LEVEL = SqlEnum(
    RiskLevel,
    name="risk_level",
    native_enum=True,
    values_callable=enum_values,
)
DEMAND_STATUS = SqlEnum(
    DemandStatus,
    name="demand_status",
    native_enum=True,
    values_callable=enum_values,
)
URGENCY_LEVEL = SqlEnum(
    UrgencyLevel,
    name="urgency_level",
    native_enum=True,
    values_callable=enum_values,
)
MATCH_STATUS = SqlEnum(
    MatchStatus,
    name="match_status",
    native_enum=True,
    values_callable=enum_values,
)
CLAIM_STATUS = SqlEnum(
    ClaimStatus,
    name="claim_status",
    native_enum=True,
    values_callable=enum_values,
)
NOTIFICATION_CHANNEL = SqlEnum(
    NotificationChannel,
    name="notification_channel",
    native_enum=True,
    values_callable=enum_values,
)
EMAIL_DELIVERY_STATUS = SqlEnum(
    EmailDeliveryStatus,
    name="email_delivery_status",
    native_enum=True,
    values_callable=enum_values,
)
