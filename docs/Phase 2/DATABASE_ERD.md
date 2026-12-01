# Database ERD — Smart Food Waste Exchange Platform

**Phase:** 02.2 — Final database design after team approval (design only)
**Status:** U1–U20 and TQ1–TQ9 **formally approved by the team** (2 December 2026). Nothing implemented.
**Companion documents:** `DATABASE_DESIGN_DECISIONS.md`, `DATABASE_DATA_DICTIONARY.md`,
`ERD_REVIEW_CHECKLIST.md`

---

## 1. How to read this diagram

- This is a **PostgreSQL / Supabase logical model**. It is not a migration.
- `PK` = primary key, `FK` = foreign key, `UK` = unique key.
- `uuid` keys default to `gen_random_uuid()`. All timestamps are `timestamptz` in UTC.
- Status columns use native PostgreSQL enums. Category, unit and storage use `text` + `CHECK`
  because they may be extended.
- `available_quantity` is a **generated column**, never written by clients or services.
- `geography` columns assume the **PostGIS** extension (TQ5, approved): prefer PostGIS with
  spatial (GIST) indexes where appropriate; **verify extension availability in the actual
  Supabase project before implementation**; retain **Haversine** distance calculation as
  the documented fallback. The extension is **not** claimed verified or enabled without
  actual project evidence.
- `impact_stats` is a **read-only view**, not a table (U4/U19). `auth_users` is
  **Supabase-managed** and external to the `public` schema; it is also the **only** email
  store (U11).
- Relationship cardinality follows Crow's Foot: `||` exactly one, `|o` zero or one,
  `}o` zero or many, `}|` one or many.
- Listing lifecycle (`draft/published/expired/cancelled`) and review state
  (`pending/approved/rejected`) are **separate columns** (U10).
- Draft listings may have null business fields; `submitted_at` is the completeness gate and
  `published_at` the public-availability gate (U3).

> Service classes from the UML (`NotificationService`, `MatchingService`,
> `DonationService`, `ReservationService`) are application code and do not appear as
> entities. Donor, Recipient and Administrator are `users.role` values, not tables.
> `matches` (suggestions) and `claims` (quantity holds) remain separate entities (U8/U15).

---

## 2. Mermaid ER diagram

```mermaid
erDiagram
    AUTH_USERS {
        uuid id PK "managed by Supabase Auth"
        text email "login identifier - only email store (U11)"
    }

    ORGANISATIONS {
        uuid id PK "gen_random_uuid()"
        text name "NOT NULL"
        text org_type "ngo, shelter, community, business, other (U6)"
        text registration_number "optional"
        text description
        text contact_email "NOT NULL"
        text contact_phone
        text address_line "NOT NULL"
        text city "NOT NULL"
        text area
        geography location "Point 4326"
        org_verification_status verification_status "default pending"
        timestamptz verified_at
        uuid verified_by_user_id FK "admin user"
        text rejection_reason
        timestamptz deactivated_at "soft delete; NULL means active (U13)"
        uuid deactivated_by_user_id FK "admin user"
        timestamptz created_at
        timestamptz updated_at
    }

    USERS {
        uuid id PK "equals auth.users.id"
        text full_name "NOT NULL"
        text phone
        user_role role "donor, recipient, admin"
        account_status account_status "active, suspended, deactivated"
        text avatar_path
        boolean notify_email "default true (U12)"
        boolean notify_in_app "default true (U12)"
        time quiet_hours_start
        time quiet_hours_end
        timestamptz last_login_at
        timestamptz anonymised_at "set when PII is removed"
        timestamptz created_at
        timestamptz updated_at
    }

    ORGANISATION_MEMBERS {
        uuid id PK
        uuid user_id FK "member (U7)"
        uuid organisation_id FK "organisation (U7)"
        member_role member_role "owner, manager, staff (U7/TQ3 approved)"
        membership_status status "pending, active, rejected, suspended, left (U7)"
        timestamptz requested_at
        uuid decided_by_user_id FK "approver"
        timestamptz decided_at
        timestamptz joined_at "set when active"
        timestamptz left_at "set when left"
        text decision_note
        timestamptz created_at
        timestamptz updated_at
    }

    ORGANISATION_DOCUMENTS {
        uuid id PK
        uuid organisation_id FK
        text document_type "registration, tax, license, other"
        text storage_path "private bucket path"
        text file_name
        text mime_type
        uuid uploaded_by_user_id FK
        document_review_status review_status "default pending"
        uuid reviewed_by_user_id FK
        timestamptz reviewed_at
        text review_note
        timestamptz created_at
    }

    LISTINGS {
        uuid id PK
        uuid donor_user_id FK "accountable person"
        uuid organisation_id FK "nullable; individuals may donate (U6)"
        uuid parent_listing_id FK "remainder lineage (SRS UC-11 A1)"
        text title "nullable in draft"
        text description
        text category "food type, not storage (U3)"
        numeric quantity_total "nullable in draft; > 0 when submitted"
        text quantity_unit "kg, g, litre, ml, pieces, packs, boxes, bags, trays (U5)"
        numeric total_weight_kg "optional, for impact (U5)"
        numeric reserved_quantity "default 0; active claim hold cache"
        numeric collected_quantity "default 0; completed claims cache"
        numeric available_quantity "GENERATED, never written"
        text storage_condition "ambient, hot_holding, refrigerated, frozen (U3)"
        numeric temperature_c
        timestamptz temperature_checked_at
        text_array allergens "empty allowed in draft; declared on submit"
        boolean food_safety_declared "default false"
        timestamptz prepared_at "nullable in draft"
        timestamptz rule_safe_until "nullable in draft"
        timestamptz safe_until "nullable in draft; min of rule and AI"
        timestamptz pickup_start "nullable in draft"
        timestamptz pickup_end "nullable in draft"
        text pickup_address "nullable in draft; hidden before claim"
        geography pickup_location "Point 4326"
        text pickup_instructions
        text transport_notes
        listing_status status "draft, published, expired, cancelled (U10)"
        review_status review_status "pending, approved, rejected (U10)"
        uuid reviewed_by_user_id FK
        timestamptz reviewed_at
        text rejection_reason "required when rejected (U10)"
        timestamptz submitted_at "completeness gate; NULL while draft"
        timestamptz published_at "public availability gate"
        timestamptz cancelled_at
        text cancellation_reason
        timestamptz created_at
        timestamptz updated_at
    }

    LISTING_PHOTOS {
        uuid id PK
        uuid listing_id FK
        text storage_path "private bucket path"
        text caption
        smallint sort_order "0 to 2; max 3 photos (SRS)"
        uuid uploaded_by_user_id FK
        timestamptz created_at
    }

    AI_ASSESSMENTS {
        uuid id PK
        uuid listing_id FK
        assessment_source source "rules, ai, admin"
        smallint risk_score "0 to 100"
        risk_level risk_level "low, medium, high, critical"
        numeric confidence "0 to 1"
        jsonb reasons "explainability"
        text model_name
        text model_version
        timestamptz estimated_safe_until
        timestamptz final_safe_until "never extends the rule limit (U3)"
        boolean is_current "one current per listing"
        uuid assessed_by_user_id FK "admin override"
        timestamptz created_at
    }

    DEMANDS {
        uuid id PK
        uuid recipient_user_id FK "individual or member (U18)"
        uuid organisation_id FK "nullable for individuals (U18)"
        text title
        text description
        text category
        numeric quantity_needed "CHECK > 0"
        text unit
        urgency_level urgency "default normal"
        text_array dietary_needs "empty means no restriction"
        text transport_notes
        geography pickup_location "Point 4326"
        text address_text
        timestamptz needed_by
        demand_status status "default open"
        timestamptz expires_at "default now + 24 hours"
        timestamptz created_at
        timestamptz updated_at
    }

    MATCHES {
        uuid id PK
        uuid listing_id FK
        uuid demand_id FK "nullable for browse-only matching"
        uuid recipient_user_id FK
        numeric score "0 to 100"
        numeric distance_km
        integer eta_minutes
        jsonb score_breakdown "food, distance, urgency, capacity"
        match_status status "default suggested (U15)"
        text decline_reason
        timestamptz expires_at
        timestamptz responded_at
        timestamptz created_at
    }

    CLAIMS {
        uuid id PK
        uuid listing_id FK "history must survive"
        uuid recipient_user_id FK "accountable person"
        uuid recipient_organisation_id FK "nullable for individuals (U13/U18)"
        uuid donor_organisation_id FK "snapshot at claim time (U13)"
        text recipient_organisation_name "display snapshot (U13)"
        text donor_organisation_name "display snapshot (U13)"
        uuid match_id FK "nullable for direct claim (U8)"
        numeric quantity_reserved "CHECK > 0"
        numeric quantity_collected "actual collected (U9)"
        numeric collected_weight_kg "nullable actual weight (U14)"
        claim_status status "default provisional (U1/U2)"
        text pickup_code_hash UK "keyed hash, never plaintext (U16)"
        timestamptz pickup_code_issued_at
        timestamptz pickup_code_expires_at
        timestamptz pickup_code_used_at "NULL means unused (U16)"
        smallint pickup_code_attempts "default 0"
        timestamptz pickup_code_last_attempt_at
        timestamptz reserved_at
        timestamptz expires_at "15 min while provisional (U1)"
        timestamptz on_the_way_at
        timestamptz recipient_confirmed_at
        timestamptz donor_confirmed_at
        timestamptz collected_at "collection time (U9)"
        uuid admin_override_by_user_id FK "audited override (U17)"
        timestamptz admin_override_at
        text admin_override_reason "mandatory with override (U17)"
        timestamptz cancelled_at
        text cancellation_reason
        timestamptz created_at
        timestamptz updated_at
    }

    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK "NOT NULL, one user per row"
        text type "listing, claim, match, verification, system"
        text title
        text body
        notification_channel channel "in_app, email (U12)"
        text related_entity_type
        uuid related_entity_id
        boolean is_read "default false"
        timestamptz read_at
        timestamptz sent_at
        timestamptz created_at
    }

    EMAIL_DELIVERIES {
        uuid id PK
        uuid notification_id FK "email copy of a notification (U12)"
        email_delivery_status status "queued, sent, failed, superseded"
        text provider "Resend in V1; design stays provider-neutral (TQ9)"
        text provider_message_id
        smallint attempts "default 0"
        text last_error
        timestamptz queued_at
        timestamptz sent_at
        timestamptz next_retry_at
        timestamptz created_at
        timestamptz updated_at
    }

    ACTIVITY_LOGS {
        uuid id PK
        uuid actor_user_id FK "nullable for system jobs"
        user_role actor_role
        text action "e.g. listing.approved"
        text entity_type
        uuid entity_id
        jsonb details
        inet ip_address
        timestamptz created_at
    }

    PLATFORM_SETTINGS {
        smallint id PK "single row, CHECK id = 1"
        numeric kg_per_meal "default 0.4"
        smallint claim_hold_minutes "default 15 (U1)"
        smallint pickup_grace_minutes "default 15"
        smallint max_photos_per_listing "default 3 (SRS)"
        smallint draft_retention_hours "default 24"
        numeric default_match_radius_km "default 5"
        numeric match_min_score "default 50"
        smallint match_expiry_minutes "default 15"
        smallint max_active_claims "default 3"
        smallint max_open_demands "default 3"
        smallint demand_expiry_hours "default 24"
        smallint notification_retention_days "default 30"
        smallint email_max_retries "default 3 (U12)"
        text timezone "default Asia/Dhaka"
        uuid updated_by_user_id FK
        timestamptz created_at
        timestamptz updated_at
    }

    IMPACT_STATS {
        uuid owner_user_id "view column, no FK"
        uuid owner_organisation_id "view column, no FK"
        text owner_side "donor or recipient"
        date period_month
        bigint pickups "all completed claims (U4)"
        bigint pickups_with_known_weight
        bigint pickups_with_unknown_weight
        numeric kg_rescued "known weight only; nullable"
        numeric meals_saved "kg divided by kg_per_meal; nullable"
        timestamptz computed_at
    }

    AUTH_USERS ||--|| USERS : "authenticates"
    USERS ||--o{ ORGANISATION_MEMBERS : "joins"
    ORGANISATIONS ||--o{ ORGANISATION_MEMBERS : "has members"
    USERS |o--o{ ORGANISATION_MEMBERS : "approves membership"
    ORGANISATIONS ||--o{ ORGANISATION_DOCUMENTS : "submits"
    USERS ||--o{ ORGANISATION_DOCUMENTS : "uploads"
    USERS |o--o{ ORGANISATION_DOCUMENTS : "reviews"
    USERS ||--o{ LISTINGS : "donor creates"
    ORGANISATIONS |o--o{ LISTINGS : "hosts"
    USERS |o--o{ LISTINGS : "admin reviews"
    LISTINGS |o--o| LISTINGS : "remainder re-listed from"
    LISTINGS ||--o{ LISTING_PHOTOS : "has"
    USERS ||--o{ LISTING_PHOTOS : "uploads"
    LISTINGS ||--o{ AI_ASSESSMENTS : "is assessed by"
    USERS |o--o{ AI_ASSESSMENTS : "overrides"
    USERS ||--o{ DEMANDS : "recipient requests"
    ORGANISATIONS |o--o{ DEMANDS : "posts"
    LISTINGS ||--o{ MATCHES : "is offered in"
    DEMANDS |o--o{ MATCHES : "drives"
    USERS ||--o{ MATCHES : "receives"
    LISTINGS ||--o{ CLAIMS : "is claimed through"
    USERS ||--o{ CLAIMS : "recipient claims"
    ORGANISATIONS |o--o{ CLAIMS : "organisation attribution snapshot"
    MATCHES |o--o| CLAIMS : "leads to at most one"
    USERS |o--o{ CLAIMS : "admin overrides (U17)"
    USERS ||--o{ NOTIFICATIONS : "receives"
    NOTIFICATIONS ||--o| EMAIL_DELIVERIES : "tracks email delivery"
    USERS |o--o{ ACTIVITY_LOGS : "performs"
    USERS |o--o| PLATFORM_SETTINGS : "updates"
    USERS |o--o{ IMPACT_STATS : "owns informational"
    ORGANISATIONS |o--o{ IMPACT_STATS : "owns informational"
```

---

## 3. Entities at a glance

| # | Entity | Type | Primary key | Main purpose |
| --- | --- | --- | --- | --- |
| 1 | `auth_users` | Supabase-managed external table | `id` | Credentials, **email** and sessions. Never duplicated in `public` (U11) |
| 2 | `organisations` | table | `id` | Donor businesses and recipient NGOs/shelters; verification, location, soft deactivation |
| 3 | `users` | table | `id` (same as `auth.users.id`) | Profile, role, account status, preferences. **No email column** (U11) |
| 4 | `organisation_members` | table | `id` | Approved multi-organisation memberships with per-organisation roles (U7) |
| 5 | `organisation_documents` | table | `id` | Private verification documents for admin review |
| 6 | `listings` | table | `id` | Food offer, safety evidence, pickup details, inventory counters, draft/publish gates |
| 7 | `listing_photos` | table | `id` | 0–3 private photos per listing (at least 1 required to publish) |
| 8 | `ai_assessments` | table | `id` | Append-only rule/AI/admin risk assessment history |
| 9 | `demands` | table | `id` | Recipient food requests; organisation optional (U18) |
| 10 | `matches` | table | `id` | Explainable suggestions with score and expiry |
| 11 | `claims` | table | `id` | Reservation hold, pickup token, handover record, collected quantity and weight |
| 12 | `notifications` | table | `id` | Per-user in-app (primary) and email notifications (U12) |
| 13 | `email_deliveries` | table | `id` | Email delivery status and retries, separate from notification records (U12) |
| 14 | `activity_logs` | table | `id` | Append-only audit trail |
| 15 | `platform_settings` | table | `id` (always `1`) | Configurable safety, matching, notification and impact parameters |
| 16 | `impact_stats` | **view** | none (derived) | Aggregated completed-claim impact per owner and month (U4/U19) |

---

## 4. Listing lifecycle (U10) and draft/publish relationships

### 4.1 Two gates, two status columns

| Concept | Column | Values / meaning |
| --- | --- | --- |
| Completeness gate | `submitted_at` | Set when the donor submits; completeness checks apply from then |
| Public availability gate | `published_at` | Set when an approved listing becomes public |
| Listing lifecycle | `status` | `draft`, `published`, `expired`, `cancelled` |
| Admin review | `review_status` | `pending`, `approved`, `rejected` |

Lifecycle and review never mix. Review decisions are additionally preserved in
`activity_logs` (U10).

```text
draft ──submit──► review pending ──approve──► published ──safe time passes──► expired
  ▲                    │                                        │
  │                    │ reject (reason + reviewer + time)     │ donor/admin cancels
  └──── edit & resubmit ┘                                        ▼
                                                             cancelled
```

- `draft`: incomplete allowed, private to the donor (U3).
- submitted: still `draft` with `review_status = 'pending'`; completeness enforced.
- `published`: public; discoverable only while approved, safe and quantity is available.
- `expired`: terminal; set by the scheduler at `safe_until`; never reactivated.
- `cancelled`: terminal; cancels any active claim, releases its hold, notifies.

A published listing with an active claim keeps `status = 'published'`; the one-active-
reservation rule (U1) prevents a second claim. A fully collected published listing keeps
`available_quantity = 0` (undiscoverable) until expiry/cancellation — see §5.4 for the
SRS UC-11 A1 remainder rule.

### 4.2 Listing relationships

- `users ||--o{ listings` — one accountable donor user (a donor may be an individual, U6/U18).
- `organisations |o--o{ listings` — optional attribution for a business/charity.
- `listings |o--o| listings` — remainder lineage: a listing created from the uncollected
  remainder of a parent listing stores `parent_listing_id` (SRS UC-11 A1). Each listing has at
  most one parent and at most one remainder child.
- `listings ||--o{ listing_photos / ai_assessments / matches / claims` — child rows.

### 4.3 Invalid or unapproved listings cannot be public

1. Generated `available_quantity` is 0 unless `status = 'published'` **and**
   `review_status = 'approved'`.
2. Conditional database checks reject `published` without `submitted_at`, `published_at`,
   `review_status = 'approved'`, the safety declaration and cold-chain evidence (U3).
3. RLS and the API expose only published, approved, safe listings to recipients; drafts are
   owner/admin only (U20).

---

## 5. Key database constraints (summary)

Full column-level rules are in `DATABASE_DATA_DICTIONARY.md`.

| Constraint | Table | Rule |
| --- | --- | --- |
| `ck_listing_draft_gate` | `listings` | `status <> 'draft' OR (submitted_at IS NULL AND published_at IS NULL)` |
| `ck_listing_quantities` | `listings` | counters `>= 0`; `quantity_total IS NULL OR quantity_total > 0`; when total is null both counters are 0; `reserved + collected <= total` when total is present |
| `ck_listing_submitted_required` | `listings` | when `submitted_at IS NOT NULL`: title/category/quantity/unit/storage/safe window/pickup window/address present; allergens declared; safety declaration true |
| `ck_listing_safe_window` | `listings` | when present: `prepared_at < safe_until`; `rule_safe_until >= prepared_at`; `safe_until <= rule_safe_until` |
| `ck_listing_pickup_window` | `listings` | when present: `pickup_start < pickup_end`; `pickup_end <= safe_until` |
| `ck_listing_cold_chain` | `listings` | a listing cannot be `published` with `refrigerated`/`frozen` storage unless temperature and checked time are present (U3) |
| `ck_listing_temp_pair` | `listings` | temperature value and checked time are both null or both set |
| `ck_listing_allergens` | `listings` | `submitted_at IS NULL OR cardinality(allergens) >= 1`; `{"None"}` is valid |
| `ck_listing_publish` | `listings` | `status <> 'published' OR (review_status = 'approved' AND submitted_at IS NOT NULL AND published_at IS NOT NULL AND food_safety_declared)` (U10) |
| `ck_listing_review_pending` | `listings` | `review_status <> 'pending' OR (submitted_at IS NOT NULL AND published_at IS NULL)` |
| `ck_listing_rejected` | `listings` | `review_status <> 'rejected' OR (rejection_reason IS NOT NULL AND reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL AND status = 'draft')` (U10) |
| `ck_listing_cancelled` | `listings` | `status <> 'cancelled' OR (cancelled_at IS NOT NULL AND cancellation_reason IS NOT NULL)` |
| `ck_listing_parent` | `listings` | `parent_listing_id IS NULL OR parent_listing_id <> id` |
| `available_quantity` | `listings` | Generated: 0 unless `published` and review-approved, else `total - reserved - collected` |
| `ck_claim_quantity` | `claims` | `quantity_reserved > 0`; `quantity_collected` null or `0 < collected <= reserved` (U9) |
| `ck_claim_completion` | `claims` | `completed` requires `quantity_collected > 0`, `collected_at`, both confirmations (U9) |
| `ck_claim_cancelled` | `claims` | `cancelled` requires `cancelled_at` and reason |
| `ck_claim_pickup_code` | `claims` | keyed-hash length, issue/expiry ordering, used time not after expiry (U16) |
| `ck_claim_override` | `claims` | override columns are all null or all set, reason mandatory (U17) |
| `uq_claim_pickup_code_hash` | `claims` | pickup hash unique when not null |
| `uq_claim_match` | `claims` | one claim per match when `match_id` is present |
| `uq_active_claim_listing` | `claims` | **one active claim per listing** (U1) |
| `ck_match_score` | `matches` | `score BETWEEN 0 AND 100`; service suggests `>= 50` |
| `uq_current_assessment` | `ai_assessments` | one `is_current` row per listing |
| `uq_suggested_match` | `matches` | one `suggested` match per listing at a time (U15) |
| `uq_member` | `organisation_members` | one membership row per (user, organisation) |
| `ck_member_decision` | `organisation_members` | decided/active/left states require their decision timestamps and approver |
| `ck_email_delivery` | `email_deliveries` | status-specific timestamp rules (U12) |
| `ck_notification_read` | `notifications` | `is_read = (read_at IS NOT NULL)` |
| `ck_settings_single_row` | `platform_settings` | `id = 1` |

### 5.1 Generated availability (design formula)

```text
available_quantity =
  CASE
    WHEN status <> 'published' OR review_status <> 'approved'
      THEN 0
    ELSE COALESCE(quantity_total, 0) - reserved_quantity - collected_quantity
  END
```

The quantity checks guarantee this cannot go negative. It is a **generated column**: no
client, service or admin may write it.

### 5.2 Reservation creation (implementation rule, not a migration)

```text
BEGIN;
  SELECT * FROM listings WHERE id = :listing_id FOR UPDATE;

  -- service checks (U1/U8/U18):
  --   status = 'published', review approved, safe_until > now()
  --   requested quantity > 0 and <= available_quantity
  --   recipient eligible (individual or approved member context)
  --   NO active claim exists for this listing (one active reservation rule)
  --   match, if supplied, is suggested and owned by this recipient

  UPDATE listings
     SET reserved_quantity = reserved_quantity + :qty, updated_at = now()
   WHERE id = :listing_id;

  INSERT INTO claims (listing_id, recipient_user_id, recipient_organisation_id,
                      donor_organisation_id, recipient_organisation_name,
                      donor_organisation_name, match_id, quantity_reserved,
                      status, pickup_code_hash, pickup_code_issued_at,
                      pickup_code_expires_at, reserved_at, expires_at)
  VALUES (:listing_id, :recipient_user_id, :recipient_org_id,
          :donor_org_id, :recipient_org_name, :donor_org_name, :match_id, :qty,
          'provisional', :code_hash, now(), now() + :hold_interval,
          now(), now() + :hold_interval);

  UPDATE matches SET status = 'accepted', responded_at = now()
   WHERE id = :match_id AND status = 'suggested';
COMMIT;
```

The listing row lock serializes competing requests; the partial unique index
`uq_active_claim_listing` is the structural guarantee that **only one active reservation can
exist**. A losing concurrent request receives HTTP 409, never a partial hold (U1).

Confirmation (U2) is a guarded `provisional → reserved` transition that only extends
`expires_at` to `pickup_end + pickup_grace_minutes`; it creates no claim and changes no
counter.

### 5.3 Cancel/expire release — exactly once (U1)

```text
BEGIN;
  SELECT * FROM listings WHERE id = :listing_id FOR UPDATE;
  UPDATE claims
     SET status = :terminal_status,           -- cancelled or expired
         cancelled_at = ..., cancellation_reason = ...,
         pickup_code_expires_at = now()
   WHERE id = :claim_id
     AND status IN ('provisional','reserved','on_the_way','awaiting_confirmation')
  RETURNING quantity_reserved;

  -- ONLY if a row was returned:
  UPDATE listings
     SET reserved_quantity = reserved_quantity - :quantity_reserved, updated_at = now()
   WHERE id = :listing_id;
COMMIT;
```

A repeated cancel/expiry matches zero rows and changes nothing. Completed claims are never in
the allowed set. The expiry worker uses `FOR UPDATE SKIP LOCKED`.

### 5.4 Completion and the SRS UC-11 A1 remainder (U9, SRS-derived)

```text
BEGIN;
  SELECT * FROM listings WHERE id = :listing_id FOR UPDATE;
  SELECT * FROM claims WHERE id = :claim_id FOR UPDATE;

  -- require active claim, both confirmations, verified pickup token
  --   (or an audited admin override, U17), 0 < collected <= reserved
  UPDATE claims
     SET status = 'completed', collected_at = now(),
         quantity_collected = :collected,
         collected_weight_kg = :known_weight_or_null, ...
   WHERE id = :claim_id
     AND status IN ('provisional','reserved','on_the_way','awaiting_confirmation')
  RETURNING quantity_reserved;

  -- ONLY if a row was returned:
  UPDATE listings
     SET reserved_quantity = reserved_quantity - :quantity_reserved,
         collected_quantity = collected_quantity + :collected, ...
   WHERE id = :listing_id;

  -- remainder = quantity_reserved - quantity_collected
  -- IF remainder > 0 AND safe_until > now():
  --    create a NEW listing (SRS UC-11 A1): same food/safety/pickup data,
  --    quantity_total = remainder, parent_listing_id = original.
  --    TQ2 (approved): inherit the parent's approved review ONLY when the
  --    original was approved, the remaining food is still valid and safe,
  --    the required storage conditions have been maintained and no
  --    unresolved safety issue exists; then status = 'published'.
  --    Otherwise create it unpublished (draft, review pending) for the
  --    appropriate review.
  --    TQ1 (approved): close the original listing with status = 'cancelled'
  --    and a system-generated cancellation_reason ('remainder re-listed');
  --    claim history and lineage survive via parent_listing_id.
  -- ELSE: the original listing keeps available_quantity = 0 until expiry/cancellation.
COMMIT;
```

The remainder is released **exactly once** (U1). Creating a new listing is the SRS UC-11 A1
requirement; it is an SRS-derived requirement, **not** decision U13 (which covers
organisation history only). TQ1 and TQ2 are **approved (2 December 2026)**: the original
listing is closed as `cancelled` with a **system-generated** reason, preserving completed
claim history and the `parent_listing_id` lineage (TQ1); the remainder listing inherits the
parent's approved review **only conditionally** (TQ2) — original approved, remaining food
still valid and safe, required storage conditions maintained, no unresolved safety issue.
When any condition cannot be established, the remainder listing is created unpublished
(`draft`, `review_status = 'pending'`) and receives the appropriate review. The exact
conditions are stated identically in `DATABASE_DESIGN_DECISIONS.md` §10.3.

### 5.5 Impact view (conceptual definition, U4/U14/U19)

```sql
WITH completed AS (
  SELECT
    c.id,
    c.recipient_user_id,
    c.recipient_organisation_id,
    l.donor_user_id,
    c.donor_organisation_id,
    date_trunc('month', c.collected_at)::date AS period_month,
    c.collected_weight_kg,
    ps.kg_per_meal
  FROM claims c
  JOIN listings l ON l.id = c.listing_id
  CROSS JOIN platform_settings ps
  WHERE c.status = 'completed'
    AND c.collected_at IS NOT NULL
    AND ps.id = 1
),
owners AS (
  SELECT 'recipient' AS owner_side,
         recipient_user_id AS owner_user_id,
         recipient_organisation_id AS owner_organisation_id,
         period_month, collected_weight_kg, kg_per_meal
  FROM completed
  UNION ALL
  SELECT 'donor' AS owner_side,
         donor_user_id AS owner_user_id,
         donor_organisation_id AS owner_organisation_id,
         period_month, collected_weight_kg, kg_per_meal
  FROM completed
)
SELECT
  owner_side,
  owner_user_id,
  owner_organisation_id,
  period_month,
  count(*) AS pickups,
  count(collected_weight_kg) AS pickups_with_known_weight,
  count(*) FILTER (WHERE collected_weight_kg IS NULL) AS pickups_with_unknown_weight,
  sum(collected_weight_kg) AS kg_rescued,
  sum(collected_weight_kg) / max(kg_per_meal) AS meals_saved,
  now() AS computed_at
FROM owners
GROUP BY owner_side, owner_user_id, owner_organisation_id, period_month;
```

**Rules (U4/U14/U19):**

- Only `status = 'completed'` claims with `collected_at` count; cancelled and expired claims
  are excluded.
- `pickups` counts every completed claim, **including unknown weight**.
- `kg_rescued` sums only known `claims.collected_weight_kg`; the original listing weight is
  never a substitute for actual collected weight.
- `meals_saved` is null when the group has no known weight.
- Each claim appears once per owner side; platform totals query `claims` directly, never the
  sum of donor + recipient rows.
- No join to `matches` or `demands`, so no row multiplication.
- Materialized view / caching only if performance later requires it (U19).

This SQL is illustrative; it is not executed in this phase.

---

## 6. Matching and claim separation (U8/U15)

| Concept | Table | Meaning | Quantity effect |
| --- | --- | --- | --- |
| Suggestion | `matches` | The matching service recommends a listing, with score, route and expiry | None — **AI never reserves** |
| Commitment | `claims` | The recipient holds a quantity and receives a pickup token | Reserves quantity |

- One **active suggested** match per listing (U15), enforced by
  `UNIQUE (listing_id) WHERE status = 'suggested'`.
- Rejected/expired/invalid suggestions can be replaced; previous suggestions stay in history.
- A claim may be direct (`match_id NULL`) or from a match; one match leads to at most one
  claim (`claims.match_id` unique).
- Both paths use the same claim workflow and U1 concurrency rules; the backend rechecks
  availability before every reservation.

---

## 7. Organisation membership and history (U7/U13/U18)

### 7.1 Membership model

```text
users ||--o{ organisation_members }o--|| organisations
```

- One user may belong to **multiple** organisations; each membership row carries its own role
  and status (U7).
- Membership requires approval (`pending → active`, or `rejected`); approver and decision
  time are recorded; a member can be `suspended` or `left`.
- **Member roles (TQ3, approved 2 December 2026):** `owner`, `manager`, `staff`, per
  organisation. Every organisation retains **at least one active owner**; ownership transfer
  is explicit, controlled and recorded in `activity_logs`. Responsibilities and permissions
  are defined in `DATABASE_DESIGN_DECISIONS.md` §8.4.
- **Selected organisation context (TQ4, approved 2 December 2026):** application-level
  state only — **no** `users` column. The backend independently verifies the authenticated
  user's membership, organisation context, role and permissions on every relevant request;
  the frontend selection is never trusted alone.
- Organisation verification is separate from membership approval.
- Individuals can donate and receive **without any membership** (U18); `users` has no
  organisation column.

### 7.2 Historical attribution (U13 — organisation history only)

- `claims.recipient_organisation_id` / `claims.donor_organisation_id` are nullable FKs with
  `ON DELETE RESTRICT` (nullable for individual recipients, U18).
- `claims.recipient_organisation_name` / `claims.donor_organisation_name` are display
  snapshots taken at claim creation; they never change automatically after a rename.
- Organisations are soft-deactivated (`deactivated_at`), never hard-deleted with history.
- Organisation changes and deactivations are recorded in `activity_logs`.
- **U13 does not govern remaining-quantity re-listing**; that is SRS UC-11 A1 (§5.4).

### 7.3 Impact ownership

- Donor impact rows use `listings.donor_user_id` and the claim's donor organisation snapshot.
- Recipient impact rows use `claims.recipient_user_id` and
  `claims.recipient_organisation_id`.
- The view's relationships to `users` and `organisations` are informational, not foreign keys.

---

## 8. SRS coverage check

| SRS area | Covered by | Notes |
| --- | --- | --- |
| User registration, roles, profiles | `users`, `auth_users` | Three roles; email only in Auth (U11) |
| Organisation registration and verification | `organisations`, `organisation_documents` | Review, rejection reason, soft deactivation |
| Multi-organisation membership | `organisation_members` | Approved U7 |
| Individual recipients | `users`, `claims`, `demands` | No organisation required (U18) |
| Food listing and photos | `listings`, `listing_photos` | Draft/publish gates; private photos; max 3 |
| Food safety and AI risk | `listings`, `ai_assessments` | Rule limit; AI may only shorten (U3) |
| Browse and search | `listings` + indexes | Published + approved + safe + available |
| Demand | `demands` | 24-hour expiry; organisation optional |
| AI matching | `matches` | One active suggestion; history; never auto-reserves |
| Reservation and collection | `claims` | One active reservation; 15-min hold; pickup token; `collected_at` (U1/U2/U9/U16) |
| Remaining food re-listing | `listings.parent_listing_id` | SRS UC-11 A1 new-listing behaviour preserved |
| Notifications | `notifications`, `email_deliveries` | In-app primary; email tracked separately (U12); provider Resend with 30-day delivery retention (TQ9) |
| Admin moderation and audit | `activity_logs`, review and override columns | Append-only; overrides audited (U17) |
| Impact reporting | `impact_stats` view | All completed pickups counted (U4/U19) |
| Platform configuration | `platform_settings` | Safety, matching, hold, retry limits |
| Security and privacy | user-based RLS + private storage | JWT identity; no service-role user path (U20) |

---

## 9. UML business-rule traceability

| UML rule | Where it lives in the ERD |
| --- | --- |
| BR-01 safe-until after preparation | `ck_listing_safe_window`; submission gate |
| BR-02 temperature evidence for cold food | `ck_listing_cold_chain` on `published`; drafts may lack it |
| BR-03 allergens explicitly declared | `listings.allergens` + submission gate |
| BR-04 at least one photo and safety declaration | `listing_photos` + `food_safety_declared` + publish service |
| BR-05 flagged/unapproved food has zero availability | generated `available_quantity` + `review_status` |
| BR-06 only verified available food is discoverable | browse query + generated availability |
| Atomic reservation hold | row-lock transaction in §5.2 |
| Provisional hold then confirmation | `claims.status = provisional → reserved` (U2) |
| `collectedQty <= reservedQty` | `claims.ck_claim_quantity` (U9) |
| Completing a claim updates inventory and impact | §5.4 + `impact_stats` view |
| Pending review queue and donor notification | `listings.review_status`, `notifications`, `activity_logs` |

---

## 10. Deliberate omissions

| Not modelled | Why |
| --- | --- |
| `Donor`, `Recipient`, `Administrator` tables | Role values on `users`; no extra attributes |
| UML service classes | Behaviour, not data |
| Password, OTP, refresh token, **email** | Supabase Auth owns credentials, sessions and email (U11) |
| `users.organisation_id` | Superseded by `organisation_members` (U7) |
| Food category lookup table | Fixed approved vocabulary (U3); add a lookup table only if admins must extend it |
| Physical `impact_stats` table | Approved as a normal view (U4/U19) |
| Historical address snapshots | Future scope beyond approved U13 (names only in V1) |
| Chat/messages | Not in SRS/UML scope |
| Pickup code plaintext | Only a keyed hash is stored (U16) |

---

## 11. Superseded vocabulary (traceability)

These Phase 02.1 values are **superseded** by the approved U10/U9 vocabulary and appear only
for traceability:

| Superseded | Final |
| --- | --- |
| listing `pending_review` | `draft` + `review_status = 'pending'` |
| listing `available` | `published` (approved, safe, quantity available) |
| listing `reserved` | `published` while an active claim holds quantity |
| listing `picked_up` | `published` with `available_quantity = 0` |
| review `not_required` | superseded — every publication requires `approved` |
| claim `completed_at` | renamed `collected_at` (U9) |
| `users.email` | removed — Supabase Auth only (U11) |
| `users.organisation_id` | removed — `organisation_members` (U7) |

---

## 12. Approval state

All twenty decisions U1–U20 **and all nine technical questions TQ1–TQ9** are **formally
approved** (2 December 2026) and are reflected in this diagram. The TQ approvals are
recorded in `DATABASE_DESIGN_DECISIONS.md` §21: TQ1 — the original listing closes as
`cancelled` with a system-generated reason when its remainder is re-listed; TQ2 —
conditional review inheritance for remainder listings; TQ3 — member roles `owner`,
`manager`, `staff`; TQ4 — application-level selected-organisation context with backend
verification; TQ5 — PostGIS preferred with Haversine fallback, pending project
verification; TQ6 — server-side HMAC secret management with controlled rotation; TQ7 —
three-photo maximum enforced in the integration phase; TQ8 — verified SRS/UML PDFs
committed at `docs/references/`; TQ9 — Resend with 30-day `email_deliveries` retention.
Approving these questions is **not** implementation approval.

---

*End of DATABASE_ERD.md*
