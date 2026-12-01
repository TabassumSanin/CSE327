# Database ERD — Smart Food Waste Exchange Platform

**Phase:** 02.1 — Database design correction (design only)
**Status:** Proposed for team review. **Not approved.**
**Companion documents:** `DATABASE_DESIGN_DECISIONS.md`, `DATABASE_DATA_DICTIONARY.md`,
`ERD_REVIEW_CHECKLIST.md`

---

## 1. How to read this diagram

- This is a **PostgreSQL / Supabase logical model**. It is not a migration.
- `PK` = primary key, `FK` = foreign key, `UK` = unique key.
- `uuid` keys default to `gen_random_uuid()`. All timestamps are `timestamptz` stored in UTC.
- Status columns use native PostgreSQL enums. Category, unit and storage use `text` + `CHECK`
  because they may be extended.
- `available_quantity` is a **generated column**, not a stored value that people edit.
- `impact_stats` is a **read-only view**, not a table. `auth_users` is **Supabase-managed** and
  external to the `public` schema.
- Relationship cardinality follows Crow's Foot: `||` = exactly one, `|o` = zero or one,
  `}o` = zero or many, `}|` = one or many.
- Draft listings may have null business fields. `submitted_at` is the completeness gate and
  `published_at` is the public-availability gate. See §4.

> **The diagram is intentionally normalised but not over-normalised.** Service classes from the
> UML (`NotificationService`, `MatchingService`, `DonationService`, `ReservationService`) are
> application code and do not appear as entities. Donor, Recipient and Administrator are
> `users.role` values, not separate tables. `matches` and `claims` remain separate entities.

---

## 2. Mermaid ER diagram

```mermaid
erDiagram
    AUTH_USERS {
        uuid id PK "managed by Supabase Auth"
        text email "login identifier"
    }

    ORGANISATIONS {
        uuid id PK "gen_random_uuid()"
        text name "NOT NULL"
        text org_type "ngo, shelter, community, business, other"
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
        timestamptz deactivated_at "soft delete; NULL means active"
        uuid deactivated_by_user_id FK "admin user"
        timestamptz created_at
        timestamptz updated_at
    }

    USERS {
        uuid id PK "equals auth.users.id"
        text email UK "synced from Auth"
        text full_name "NOT NULL"
        text phone
        user_role role "donor, recipient, admin"
        account_status account_status "active, suspended, deactivated"
        uuid organisation_id FK "nullable; one org per user in v1"
        text avatar_path
        boolean notify_email "default true"
        boolean notify_in_app "default true"
        time quiet_hours_start
        time quiet_hours_end
        timestamptz last_login_at
        timestamptz anonymised_at "set when PII is removed"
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
        uuid organisation_id FK "nullable donor business or charity"
        text title "nullable in draft"
        text description
        text category "food type, not storage"
        numeric quantity_total "nullable in draft; > 0 when submitted"
        text unit "kg, portion, box, litre, item"
        numeric total_weight_kg "optional, for impact"
        numeric reserved_quantity "default 0; active claim holds"
        numeric collected_quantity "default 0; completed claims"
        numeric available_quantity "GENERATED, never written"
        text storage_condition "ambient, hot_holding, refrigerated, frozen"
        numeric temperature_c
        timestamptz temperature_checked_at
        text_array allergens "empty allowed in draft; declared on submit"
        boolean food_safety_declared "default false"
        timestamptz prepared_at "nullable in draft"
        timestamptz rule_safe_until "nullable in draft"
        timestamptz safe_until "nullable in draft; min rule and AI"
        timestamptz pickup_start "nullable in draft"
        timestamptz pickup_end "nullable in draft"
        text pickup_address "nullable in draft"
        geography pickup_location "Point 4326"
        text pickup_instructions
        text transport_notes
        listing_status status "default draft"
        review_status review_status "default not_required"
        uuid reviewed_by_user_id FK
        timestamptz reviewed_at
        text rejection_reason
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
        smallint sort_order "0 to 2; max 3 photos"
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
        timestamptz final_safe_until
        boolean is_current "one current per listing"
        uuid assessed_by_user_id FK "admin override"
        timestamptz created_at
    }

    DEMANDS {
        uuid id PK
        uuid recipient_user_id FK
        uuid organisation_id FK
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
        match_status status "default suggested"
        text decline_reason
        timestamptz expires_at
        timestamptz responded_at
        timestamptz created_at
    }

    CLAIMS {
        uuid id PK
        uuid listing_id FK "history must survive"
        uuid recipient_user_id FK "accountable person"
        uuid recipient_organisation_id FK "snapshot at claim time"
        uuid donor_organisation_id FK "snapshot at claim time"
        text recipient_organisation_name "display snapshot"
        text donor_organisation_name "display snapshot"
        uuid match_id FK "nullable for direct claim"
        numeric quantity_reserved "CHECK > 0"
        numeric quantity_collected "nullable until completion"
        numeric collected_weight_kg "nullable impact snapshot"
        claim_status status "default provisional"
        text pickup_code_hash UK "hashed one-time token"
        timestamptz pickup_code_issued_at
        timestamptz pickup_code_expires_at
        timestamptz pickup_code_used_at "NULL means unused"
        smallint pickup_code_attempts "default 0"
        timestamptz pickup_code_last_attempt_at
        timestamptz reserved_at
        timestamptz expires_at "current hold or pickup deadline"
        timestamptz on_the_way_at
        timestamptz recipient_confirmed_at
        timestamptz donor_confirmed_at
        timestamptz completed_at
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
        notification_channel channel "in_app, email"
        text related_entity_type
        uuid related_entity_id
        boolean is_read "default false"
        timestamptz read_at
        timestamptz sent_at
        timestamptz created_at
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
        smallint claim_hold_minutes "default 15"
        smallint pickup_grace_minutes "default 15"
        smallint max_photos_per_listing "default 3"
        smallint draft_retention_hours "default 24"
        numeric default_match_radius_km "default 5"
        numeric match_min_score "default 50"
        smallint match_expiry_minutes "default 15"
        smallint max_active_claims "default 3"
        smallint max_open_demands "default 3"
        smallint demand_expiry_hours "default 24"
        smallint notification_retention_days "default 30"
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
        bigint pickups "all completed claims"
        bigint pickups_with_known_weight
        bigint pickups_with_unknown_weight
        numeric kg_rescued "known weight only; nullable"
        numeric meals_saved "kg divided by kg_per_meal; nullable"
        timestamptz computed_at
    }

    AUTH_USERS ||--|| USERS : "authenticates"
    ORGANISATIONS |o--o{ USERS : "employs or hosts"
    USERS |o--o{ ORGANISATIONS : "verifies as admin"
    USERS |o--o{ ORGANISATIONS : "deactivates as admin"
    ORGANISATIONS ||--o{ ORGANISATION_DOCUMENTS : "submits"
    USERS ||--o{ ORGANISATION_DOCUMENTS : "uploads"
    USERS |o--o{ ORGANISATION_DOCUMENTS : "reviews"
    USERS ||--o{ LISTINGS : "donor creates"
    ORGANISATIONS |o--o{ LISTINGS : "hosts"
    USERS |o--o{ LISTINGS : "admin reviews"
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
    USERS ||--o{ NOTIFICATIONS : "receives"
    USERS |o--o{ ACTIVITY_LOGS : "performs"
    USERS |o--o| PLATFORM_SETTINGS : "updates"
    USERS |o--o{ IMPACT_STATS : "owns informational"
    ORGANISATIONS |o--o{ IMPACT_STATS : "owns informational"
```

---

## 3. Entities at a glance

| # | Entity | Type | Primary key | Main purpose |
| --- | --- | --- | --- | --- |
| 1 | `auth_users` | Supabase-managed external table | `id` | Credentials and sessions. Never duplicated in `public`. |
| 2 | `organisations` | table | `id` | Donor businesses and recipient NGOs/shelters, verification, location, soft deactivation. |
| 3 | `users` | table | `id` (same as `auth.users.id`) | Profile, role, account status, organisation link, preferences. |
| 4 | `organisation_documents` | table | `id` | Private verification documents for admin review. |
| 5 | `listings` | table | `id` | Surplus food offer, safety evidence, pickup details, inventory counters, draft/publish gates. |
| 6 | `listing_photos` | table | `id` | 0–3 private photos per listing (at least 1 required to publish). |
| 7 | `ai_assessments` | table | `id` | Append-only history of rule/AI/admin risk assessments. |
| 8 | `demands` | table | `id` | Verified recipient food requests. |
| 9 | `matches` | table | `id` | Explainable donor–recipient suggestions with score and expiry. |
| 10 | `claims` | table | `id` | Reservation hold, pickup token and handover record. |
| 11 | `notifications` | table | `id` | Per-user in-app/email messages and read state. |
| 12 | `activity_logs` | table | `id` | Append-only audit trail. |
| 13 | `platform_settings` | table | `id` (always `1`) | Configurable safety, matching and impact parameters. |
| 14 | `impact_stats` | **view** | none (derived) | Aggregated completed-claim impact per owner and month. |

---

## 4. Listing lifecycle and draft/publish relationships

### 4.1 Two gates

| Gate | Column | Meaning |
| --- | --- | --- |
| Completeness | `submitted_at` | Set when the donor submits. From here, completeness and safety-field checks apply. |
| Public availability | `published_at` | Set when the listing becomes discoverable. `NULL` for drafts and pending review. |

A **draft** has `status = 'draft'`, `submitted_at NULL`, `published_at NULL`, and may have null
title/category/quantity/allergens/safety fields. A **pending-review** listing has
`submitted_at` set, `published_at NULL`, and availability 0. An **available** listing has both
gates passed and all publication checks satisfied.

### 4.2 Listing status (proposed enum)

```text
draft → pending_review → available → reserved → picked_up
  │           │              │           │
  │           └──────────────┴───────────┴──→ cancelled / expired
```

- `draft`: incomplete, private to donor.
- `pending_review`: submitted but not public; availability 0; admin decision required.
- `available`: discoverable; has available quantity. A listing with a partial claim can remain
  `available` while quantity remains.
- `reserved`: no available quantity because active claims hold the remainder.
- `picked_up`: all quantity has been collected or written off; terminal.
- `expired`: safe time passed; terminal; never reactivated.
- `cancelled`: donor/admin cancelled; terminal.

### 4.3 Listing relationships

- `users ||--o{ listings`: one accountable donor user; a donor has many listings.
- `organisations |o--o{ listings`: optional attribution for a business/charity.
- `listings ||--o{ listing_photos`: photos are child rows; a draft can have none.
- `listings ||--o{ ai_assessments`: assessment history.
- `listings ||--o{ matches`: suggestions for this listing.
- `listings ||--o{ claims`: quantity holds and handovers.

### 4.4 Invalid listings cannot be public

Three protections:

1. Generated `available_quantity` is 0 for draft, pending review, rejected, expired, cancelled
   and picked-up listings.
2. Conditional database checks reject `status = 'available'` without the publication gates,
   safety declaration, review state and cold-chain evidence.
3. The browse query and RLS only expose `status = 'available'` with available quantity and a
   future `safe_until`.

---

## 5. Key database constraints (summary)

The full column-level rules are in `DATABASE_DATA_DICTIONARY.md`. The critical ones are:

| Constraint | Table | Rule |
| --- | --- | --- |
| `ck_listing_draft_gate` | `listings` | `status <> 'draft' OR (submitted_at IS NULL AND published_at IS NULL)` |
| `ck_listing_quantities` | `listings` | counters `>= 0`; `quantity_total IS NULL OR quantity_total > 0`; when `quantity_total IS NULL` both counters must be 0; `reserved + collected <= total` when total is present |
| `ck_listing_submitted_required` | `listings` | when `submitted_at IS NOT NULL`: title/category/quantity/unit/storage/safe window/pickup window/address present; allergens declared; safety declaration true |
| `ck_listing_safe_window` | `listings` | when both are present: `prepared_at < safe_until`; `rule_safe_until >= prepared_at`; `safe_until <= rule_safe_until` |
| `ck_listing_pickup_window` | `listings` | when both are present: `pickup_start < pickup_end`; `pickup_end <= safe_until` when safe time is present |
| `ck_listing_cold_chain` | `listings` | a listing cannot be `available`, `reserved` or `picked_up` with `refrigerated`/`frozen` storage unless temperature and checked time are present |
| `ck_listing_temp_pair` | `listings` | temperature value and checked time are both null or both set |
| `ck_listing_allergens` | `listings` | `submitted_at IS NULL OR cardinality(allergens) >= 1`; `{"None"}` is valid |
| `ck_listing_publish` | `listings` | `status <> 'available' OR (submitted_at IS NOT NULL AND published_at IS NOT NULL AND review_status IN ('approved','not_required') AND food_safety_declared)` |
| `ck_listing_pending_review` | `listings` | `status <> 'pending_review' OR (review_status = 'pending' AND submitted_at IS NOT NULL)` |
| `ck_listing_rejected` | `listings` | `review_status <> 'rejected' OR (rejection_reason IS NOT NULL AND status = 'cancelled')` |
| `ck_listing_cancelled` | `listings` | `status <> 'cancelled' OR (cancelled_at IS NOT NULL AND cancellation_reason IS NOT NULL)` |
| `available_quantity` | `listings` | Generated: 0 for draft/pending/rejected/expired/cancelled/picked up, else `total - reserved - collected` |
| `ck_claim_quantity` | `claims` | `quantity_reserved > 0`; `quantity_collected` null or `0 < collected <= reserved` |
| `ck_claim_completion` | `claims` | `completed` requires `quantity_collected > 0`, `completed_at`, both confirmations |
| `ck_claim_cancelled` | `claims` | `cancelled` requires `cancelled_at` and reason |
| `ck_claim_pickup_code` | `claims` | hash length, issue/expiry ordering, used time not after expiry when both exist |
| `uq_claim_pickup_code_hash` | `claims` | pickup hash unique when not null |
| `uq_claim_match` | `claims` | one claim per match when `match_id` is present |
| `ck_match_score` | `matches` | `score BETWEEN 0 AND 100`; service recommends `>= 50` |
| `uq_current_assessment` | `ai_assessments` | one `is_current` row per listing |
| `uq_suggested_match` | `matches` | one `suggested` match per listing at a time |
| `ck_notification_read` | `notifications` | `is_read = (read_at IS NOT NULL)` |
| `ck_settings_single_row` | `platform_settings` | `id = 1` |

### 5.1 Generated availability (design formula)

```text
available_quantity =
  CASE
    WHEN status IN ('draft', 'pending_review', 'expired', 'cancelled', 'picked_up')
      OR review_status = 'rejected'
      THEN 0
    ELSE COALESCE(quantity_total, 0) - reserved_quantity - collected_quantity
  END
```

This formula implements UML BR-05 and prevents negative or double-counted stock. It is a
**generated column**: no client, service or admin may write it.

### 5.2 Reservation transaction (implementation rule, not a migration)

```text
BEGIN;
  SELECT id, quantity_total, reserved_quantity, collected_quantity,
         status, review_status, safe_until, pickup_end
    FROM listings
   WHERE id = :listing_id
     FOR UPDATE;

  -- service checks:
  --   status = 'available', review not rejected, safe_until > now()
  --   requested quantity > 0 and <= available_quantity
  --   recipient verified and active
  --   active claims for recipient < max_active_claims
  --   match, if supplied, is suggested and owned by this recipient

  UPDATE listings
     SET reserved_quantity = reserved_quantity + :qty,
         updated_at = now()
   WHERE id = :listing_id;

  INSERT INTO claims (listing_id, recipient_user_id, recipient_organisation_id,
                      donor_organisation_id, recipient_organisation_name,
                      donor_organisation_name, match_id, quantity_reserved,
                      status, pickup_code_hash, pickup_code_issued_at,
                      pickup_code_expires_at, expires_at)
  VALUES (:listing_id, :recipient_user_id, :recipient_org_id,
          :donor_org_id, :recipient_org_name, :donor_org_name, :match_id, :qty,
          'provisional', :code_hash, now(), now() + :hold_interval,
          now() + :hold_interval);

  UPDATE matches SET status = 'accepted', responded_at = now()
   WHERE id = :match_id AND status = 'suggested';
COMMIT;
```

The row lock is what stops two recipients from taking the same quantity. The service returns
HTTP 409 on a lost race, not a generic 500. `CHECK` constraints are the backstop.

### 5.3 Cancel/expire release rule

```text
BEGIN;
  SELECT * FROM listings WHERE id = :listing_id FOR UPDATE;

  UPDATE claims
     SET status = :terminal_status,          -- cancelled or expired
         cancelled_at = CASE WHEN :terminal_status = 'cancelled' THEN now() ELSE cancelled_at END,
         cancellation_reason = :reason,
         pickup_code_expires_at = now()
   WHERE id = :claim_id
     AND status IN ('provisional','reserved','on_the_way','awaiting_confirmation')
  RETURNING quantity_reserved;

  -- ONLY if the guarded UPDATE returned a row:
  UPDATE listings
     SET reserved_quantity = reserved_quantity - :quantity_reserved,
         updated_at = now()
   WHERE id = :listing_id;
COMMIT;
```

A repeated cancel/expiry matches zero rows and changes nothing. A completed claim is never in
the allowed status set. This is the exactly-once release rule.

### 5.4 Completion rule

```text
BEGIN;
  SELECT * FROM listings WHERE id = :listing_id FOR UPDATE;
  SELECT * FROM claims WHERE id = :claim_id FOR UPDATE;

  -- require active claim, both confirmations, valid used pickup token,
  -- 0 < collected <= reserved

  UPDATE claims
     SET status = 'completed',
         completed_at = now(),
         quantity_collected = :collected,
         collected_weight_kg = :known_weight_or_null,
         pickup_code_used_at = COALESCE(pickup_code_used_at, now())
   WHERE id = :claim_id
     AND status IN ('provisional','reserved','on_the_way','awaiting_confirmation')
  RETURNING quantity_reserved;

  -- ONLY if the guarded UPDATE returned a row:
  UPDATE listings
     SET reserved_quantity = reserved_quantity - :quantity_reserved,
         collected_quantity = collected_quantity + :collected,
         updated_at = now()
   WHERE id = :listing_id;

  -- if no active claim remains and availability is 0: status = 'picked_up'
  -- if remainder is safe: status = 'available'
  -- if remainder is no longer safe: status = 'expired'
COMMIT;
```

The remainder (`quantity_reserved - quantity_collected`) returns to availability automatically.
SRS UC-11 A1 literally says the rest becomes a **new** Available listing; using the same
listing is a proposed simplification (U13). Either way, the quantity must not be lost.

### 5.5 Impact view (conceptual definition)

The view uses a nullable `claims.collected_weight_kg` snapshot so later listing edits cannot
rewrite history. It counts every completed claim and only uses known weights for kilograms and
meals.

```sql
WITH completed AS (
  SELECT
    c.id,
    c.recipient_user_id,
    c.recipient_organisation_id,
    l.donor_user_id,
    l.organisation_id AS donor_organisation_id,
    date_trunc('month', c.completed_at)::date AS period_month,
    c.collected_weight_kg,
    ps.kg_per_meal
  FROM claims c
  JOIN listings l ON l.id = c.listing_id
  CROSS JOIN platform_settings ps
  WHERE c.status = 'completed'
    AND c.completed_at IS NOT NULL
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

**Rules:**

- `pickups` counts every completed claim, including unknown weight.
- `kg_rescued` sums only non-null weights; it is null when all weights in the group are unknown.
- `meals_saved` is null when there is no valid kg value.
- Each claim appears once per owner side. Platform totals must query `claims` directly, not sum
  donor and recipient rows.
- No join to `matches` or `demands`, so no row multiplication.
- A materialized view may replace this later; it must refresh from the same definition.

This SQL is illustrative only; it is not executed in Phase 02.1. See decisions U4 and U14.

---

## 6. Matching and claim separation

| Concept | Table | Meaning | Quantity effect |
| --- | --- | --- | --- |
| Suggestion | `matches` | The matching service recommends a listing to a recipient, with score, route and expiry | None |
| Commitment | `claims` | The recipient holds a quantity and receives a pickup token | Reserves quantity |

- A listing has at most one **active suggested** match at a time (SRS UC-08), enforced by a
  partial unique index on `matches(listing_id) WHERE status = 'suggested'`.
- A listing can have many historical matches (declined/expired/accepted) over time.
- A recipient can receive many suggestions across listings.
- A claim may be direct (`match_id NULL`) or from a match. `claims.match_id` is unique when
  present, so one match leads to at most one claim.
- A match expires; a new match may replace it only after the old one leaves `suggested`.
- `matches` and `claims` are not merged. A suggestion must never reserve stock, and a claim must
  not be used as an audit log of declined suggestions.

---

## 7. Organisation membership and history

### 7.1 Proposed v1 model (Option A)

```text
organisations |o--o{ users
```

- A user has **at most one** organisation (`users.organisation_id`, nullable).
- An organisation has **many** users (staff/volunteers).
- Donors may be individuals; recipients need a verified organisation for claim/demand actions.
- This is a proposed extension of the SRS's singular `Organisation.user id` and needs approval
  (U7). Option B would add `organisation_members` and remove `users.organisation_id`.

### 7.2 Historical attribution

- `claims.recipient_organisation_id` and `claims.donor_organisation_id` are nullable FKs with
  `ON DELETE RESTRICT`.
- `claims.recipient_organisation_name` and `claims.donor_organisation_name` are display
  snapshots taken when the claim is created. They preserve attribution if an organisation is
  renamed or deactivated.
- `organisations.deactivated_at` marks soft deletion. Deactivated organisations remain readable
  for history but cannot be used for new listings/demands/claims.
- No organisation with claims, listings, demands, users or documents is hard-deleted.
- `claims.listing_id`, `claims.recipient_user_id` and `claims.match_id` are `RESTRICT`; completed
  history cannot disappear.
- Users are deactivated/anonymised rather than hard-deleted when they have history.

### 7.3 Impact ownership

- Donor impact rows use `listings.donor_user_id` and `listings.organisation_id`.
- Recipient impact rows use `claims.recipient_user_id` and
  `claims.recipient_organisation_id`.
- The view's relationships to `users` and `organisations` are informational, not foreign keys.

---

## 8. SRS coverage check

| SRS area | Covered by | Notes |
| --- | --- | --- |
| User registration, roles, profiles | `users`, `auth_users` | Three roles; no custom password storage |
| Organisation registration and verification | `organisations`, `organisation_documents` | Document review, rejection reason, soft deactivation |
| Food listing and photos | `listings`, `listing_photos` | Draft/publish gates; private photo storage; max 3 |
| Food safety and AI risk | `listings`, `ai_assessments` | Rule limit, AI history, confidence |
| Browse and search | `listings` + indexes | Status, category, safe window, location |
| Demand | `demands` | 24-hour default expiry; dietary needs/transport |
| AI matching | `matches` | Score, breakdown, distance, ETA, expiry, decline reason |
| Reservation and collection | `claims` | Pickup token, both confirmations, collected quantity, weight snapshot |
| Notifications | `notifications` | Per-user, read/unread, email/in-app |
| Admin moderation and audit | `activity_logs`, review columns | Append-only history |
| Impact reporting | `impact_stats` view | All completed claims counted; unknown weight reported |
| Platform configuration | `platform_settings` | kg per meal, matching limits, hold/grace/photo limits |
| Security and privacy | RLS + private storage + `auth_users` | No plaintext secrets in `public` |

---

## 9. UML business-rule traceability

| UML rule | Where it lives in the ERD |
| --- | --- |
| BR-01 safe-until after preparation | `listings.ck_listing_safe_window`; submission gate |
| BR-02 temperature evidence for cold food | `listings.ck_listing_cold_chain`; pending-review path |
| BR-03 allergens explicitly declared | `listings.allergens` + submission gate |
| BR-04 at least one photo and safety declaration | `listing_photos` + `food_safety_declared` + publish service |
| BR-05 flagged food has zero availability | generated `available_quantity` + `review_status` |
| BR-06 only verified available food is discoverable | browse query + generated availability |
| Atomic reservation hold | row lock transaction in §5.2 |
| Provisional hold then confirmation | `claims.status = provisional` → `reserved` |
| `collectedQty <= reservedQty` | `claims.ck_claim_quantity` |
| Completing a claim updates inventory and impact | §5.4 + `impact_stats` view |
| Pending review queue and donor notification | `listings.review_status`, `notifications`, `activity_logs` |

---

## 10. Deliberate omissions

| Not modelled as a table | Why |
| --- | --- |
| `Donor`, `Recipient`, `Administrator` | They add no attributes beyond `users`; role column is enough |
| `NotificationService`, `MatchingService`, `DonationService`, `ReservationService` | Behaviour, not data; implemented in application code |
| Password, OTP, refresh token | Supabase Auth owns credentials and sessions |
| Food category lookup | Fixed list for v1; see U3. Add a lookup table if admins must extend it |
| Organisation membership roles | One organisation per user for v1; see U7. Option B would add a table |
| Stored impact totals | Derived view to avoid drift; see U4 |
| Chat/messages | Not in the SRS or UML scope |
| Pickup code plaintext | Only a hash is stored; see §5 of the decisions document |

---

## 11. Approval points visible in this diagram

The diagram depends on these team decisions (full list in `DATABASE_DESIGN_DECISIONS.md` §13):

1. **U1** partial claims vs one active claim per listing.
2. **U2** provisional claim state.
3. **U3** final food-category list (the UI mixes food type and storage).
4. **U4** impact as a view (deviates from the SRS "ImpactStat" table).
5. **U5** weight conversion for non-kg units.
6. **U6** organisation types.
7. **U7** one organisation per user for v1.
8. **U9** listing `picked_up` vs claim `completed` naming.
9. **U13** organisation name snapshots and same-listing remainder.
10. **U14** `collected_weight_kg` snapshot.
11. **U16** hashed pickup token.
12. **U18** recipient organisation requirement.

Until those are approved, this ERD is a **proposal**, not a frozen schema.

---

*End of DATABASE_ERD.md*
