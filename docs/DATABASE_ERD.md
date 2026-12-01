# Database ERD — Smart Food Waste Exchange Platform

**Phase:** 02 — Database design (design only)
**Status:** Proposed for team review. **Not approved.**
**Companion documents:** `DATABASE_DESIGN_DECISIONS.md`, `DATABASE_DATA_DICTIONARY.md`, `ERD_REVIEW_CHECKLIST.md`

---

## 1. How to read this diagram

- This is a **PostgreSQL / Supabase** logical model. It is not a migration.
- `PK` = primary key, `FK` = foreign key, `UK` = unique key.
- `uuid` keys default to `gen_random_uuid()`. All timestamps are `timestamptz` stored in UTC.
- Status columns use native PostgreSQL enums. Category, unit and storage use `text` + `CHECK`
  because they may be extended.
- `available_quantity` is a **generated column**, not a stored value that people edit.
- `impact_stats` is a **read-only view**, not a table. `auth_users` is **supabase-managed** and
  external to the public schema.
- Relationship cardinality follows Crow's Foot: `||` = exactly one, `|o` = zero or one,
  `}o` = zero or many, `}|` = one or many.

> **The diagram is intentionally normalised but not over-normalised.** Service classes from the
> UML (`NotificationService`, `MatchingService`, `DonationService`, `ReservationService`) are
> application code and do not appear as entities. Donor, Recipient and Administrator are
> `users.role` values, not separate tables.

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
        text contact_email
        text contact_phone
        text address_line "NOT NULL"
        text city "NOT NULL"
        text area
        geography location "Point 4326"
        org_verification_status verification_status "default pending"
        timestamptz verified_at
        uuid verified_by_user_id FK "admin user"
        text rejection_reason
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
        uuid organisation_id FK "nullable for individuals and admins"
        text avatar_path
        boolean notify_email "default true"
        boolean notify_in_app "default true"
        time quiet_hours_start
        time quiet_hours_end
        timestamptz last_login_at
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
        uuid organisation_id FK "nullable business or charity"
        text title "food name"
        text description
        text category "food type, not storage"
        numeric quantity_total "CHECK > 0"
        text unit "kg, portion, box, litre, item"
        numeric total_weight_kg "optional, for impact"
        numeric reserved_quantity "default 0"
        numeric collected_quantity "default 0"
        numeric available_quantity "GENERATED, never written"
        text storage_condition "ambient, hot_holding, refrigerated, frozen"
        numeric temperature_c
        timestamptz temperature_checked_at
        text_array allergens "at least one item, None allowed"
        boolean food_safety_declared "default false"
        timestamptz prepared_at
        timestamptz rule_safe_until "rule-based limit"
        timestamptz safe_until "min rule and AI, never later"
        timestamptz pickup_start
        timestamptz pickup_end
        text pickup_address
        geography pickup_location "Point 4326"
        text pickup_instructions
        text transport_notes
        listing_status status "default draft"
        review_status review_status "default not_required"
        uuid reviewed_by_user_id FK
        timestamptz reviewed_at
        text rejection_reason
        timestamptz published_at
        timestamptz created_at
        timestamptz updated_at
    }

    LISTING_PHOTOS {
        uuid id PK
        uuid listing_id FK
        text storage_path "private bucket path"
        text caption
        smallint sort_order "0 to 5"
        uuid uploaded_by_user_id FK
        timestamptz created_at
    }

    AI_ASSESSMENTS {
        uuid id PK
        uuid listing_id FK
        assessment_source source "rules, ai, admin"
        smallint risk_score "0 to 100"
        risk_level risk_level "low, medium, high, critical"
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
        timestamptz expires_at
        timestamptz responded_at
        timestamptz created_at
    }

    CLAIMS {
        uuid id PK
        uuid listing_id FK
        uuid recipient_user_id FK "accountable person"
        uuid organisation_id FK "snapshot at claim time"
        uuid match_id FK "nullable for direct claim"
        numeric quantity_reserved "CHECK > 0"
        numeric quantity_collected "nullable until handover"
        claim_status status "default provisional"
        text pickup_code "unique when set"
        timestamptz reserved_at
        timestamptz expires_at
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
        numeric default_match_radius_km "default 10"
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
        integer pickups
        numeric kg_rescued
        numeric meals_saved
        timestamptz computed_at
    }

    AUTH_USERS ||--|| USERS : "authenticates"
    ORGANISATIONS |o--o{ USERS : "employs or hosts"
    USERS |o--o{ ORGANISATIONS : "verifies as admin"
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
    ORGANISATIONS |o--o{ CLAIMS : "collects for"
    MATCHES |o--o| CLAIMS : "leads to"
    USERS ||--o{ NOTIFICATIONS : "receives"
    USERS |o--o{ ACTIVITY_LOGS : "performs"
    USERS |o--o| PLATFORM_SETTINGS : "updates"
    USERS |o--o{ IMPACT_STATS : "owns"
    ORGANISATIONS |o--o{ IMPACT_STATS : "owns"
```

---

## 3. Entities at a glance

| # | Entity | Type | Primary key | Main purpose |
| --- | --- | --- | --- | --- |
| 1 | `auth_users` | Supabase-managed external table | `id` | Credentials and sessions. Never duplicated in `public`. |
| 2 | `organisations` | table | `id` | Donor businesses and recipient NGOs/shelters, verification and location. |
| 3 | `users` | table | `id` (same as `auth.users.id`) | Profile, role, account status, organisation link, preferences. |
| 4 | `organisation_documents` | table | `id` | Private verification documents for admin review. |
| 5 | `listings` | table | `id` | Surplus food offer, safety evidence, pickup details, inventory counters. |
| 6 | `listing_photos` | table | `id` | 0–3 private photos per listing (at least 1 required to publish). |
| 7 | `ai_assessments` | table | `id` | Immutable history of rule/AI/admin risk assessments. |
| 8 | `demands` | table | `id` | Verified recipient food requests. |
| 9 | `matches` | table | `id` | Explainable donor–recipient suggestions with score and expiry. |
| 10 | `claims` | table | `id` | Reservation, pickup code and handover record. |
| 11 | `notifications` | table | `id` | Per-user in-app/email messages and read state. |
| 12 | `activity_logs` | table | `id` | Append-only audit trail. |
| 13 | `platform_settings` | table | `id` (always `1`) | Configurable safety, matching and impact parameters. |
| 14 | `impact_stats` | **view** | none (derived) | Aggregated completed-claim impact per owner and month. |

---

## 4. Relationship rules and why they exist

### 4.1 Identity: Auth ↔ users

`auth_users ||--|| users`

Supabase owns the password hash, email confirmation, sessions and refresh tokens. The public
`users` row is created after signup and uses the same UUID. No password, OTP or token column is
designed anywhere. Deleting an Auth user cascades to the profile (`ON DELETE CASCADE`).

### 4.2 Organisation membership

`organisations |o--o{ users`

- A user has zero or one organisation (`users.organisation_id`).
- An organisation has zero or many user accounts.
- Donors may be individuals; recipients are expected to belong to a verified organisation
  (assumption A6, needs approval).
- `organisations.verified_by_user_id` points to an admin. This makes a second, optional
  relationship `users |o--o{ organisations` and creates a circular FK. The migration must add
  one side with `ALTER TABLE` after both tables exist. This is normal and does not need a join
  table for v1 (assumption A1).

### 4.3 Listing ownership

`users ||--o{ listings` and `organisations |o--o{ listings`

- `donor_user_id` is **NOT NULL** because a person must always be accountable.
- `organisation_id` is **NULL** for individual donors and set for business/charity listings.
- The pair is not a replacement for an organisation membership table. It is a display and
  reporting attribute.

### 4.4 Photos

`listings ||--o{ listing_photos`

- The database allows zero photos while a listing is a draft.
- The publish service must reject a listing with fewer than one photo (UML BR-04).
- Files live in a private storage bucket; the table stores `storage_path`, not a permanent
  public URL.

### 4.5 Assessments

`listings ||--o{ ai_assessments`

- Rows are append-only. A new assessment is inserted; old rows are kept.
- A partial unique index allows only one `is_current = true` assessment per listing.
- The listing's `safe_until` is the **minimum** of `rule_safe_until` and the current AI
  estimate. AI can shorten but never extend the rule limit (BR-10).

### 4.6 Demand, match and claim

```text
demands |o--o{ matches
listings ||--o{ matches
users ||--o{ matches
matches |o--o| claims
listings ||--o{ claims
users ||--o{ claims
```

- A match pairs one listing with one optional demand and one recipient.
- A claim may be **direct** (`match_id` NULL) or come from a match (unique when present).
- One match leads to at most one claim (`UNIQUE (match_id)` on claims).
- Declined and expired matches stay for history.
- Partial claims are allowed by default (assumption A2 / decision U1). The listing remains
  `available` while `available_quantity > 0`; it becomes `reserved` only when the remainder
  reaches zero.

### 4.7 Notifications and audit

`users ||--o{ notifications`
`users |o--o{ activity_logs`

- A notification belongs to exactly one user. The mock's role-wide `audience` field is not
  carried over.
- `activity_logs.actor_user_id` is nullable so scheduled jobs can write system events.
- Logs are append-only; no update/delete policy for normal users.

### 4.8 Impact view

`users |o--o{ impact_stats` and `organisations |o--o{ impact_stats`

These are **not foreign keys**; the view computes owner columns from completed claims. The
relationship is shown to make reporting ownership visible. Because the view has no stored rows,
there is no referential integrity to enforce.

---

## 5. Key database constraints (summary)

The full column-level rules are in `DATABASE_DATA_DICTIONARY.md`. The critical ones are:

| Constraint | Table | Rule |
| --- | --- | --- |
| `ck_listing_quantities` | `listings` | `quantity_total > 0`, counters `>= 0`, `reserved + collected <= total` |
| `ck_listing_safe_window` | `listings` | `prepared_at < safe_until`, `rule_safe_until >= prepared_at`, `safe_until <= rule_safe_until` |
| `ck_listing_pickup_window` | `listings` | `pickup_start < pickup_end` and `pickup_end <= safe_until` |
| `ck_listing_cold_chain` | `listings` | `refrigerated`/`frozen` requires `temperature_c` and `temperature_checked_at` |
| `ck_listing_allergens` | `listings` | `cardinality(allergens) >= 1`; `{"None"}` is valid |
| `available_quantity` | `listings` | Generated: 0 for draft/pending review/rejected/expired/cancelled/picked up, else `total - reserved - collected` |
| `ck_claim_quantity` | `claims` | `quantity_reserved > 0` and `quantity_collected <= quantity_reserved` |
| `ck_claim_completion` | `claims` | `completed` requires `quantity_collected` and `completed_at` |
| `ck_match_score` | `matches` | `score BETWEEN 0 AND 100`; service recommends `>= 50` |
| `uq_current_assessment` | `ai_assessments` | One `is_current` row per listing |
| `uq_suggested_match` | `matches` | One `suggested` match per listing at a time |
| `uq_pickup_code` | `claims` | Pickup code unique when not null |
| `ck_notification_read` | `notifications` | `is_read = (read_at IS NOT NULL)` |
| `ck_settings_single_row` | `platform_settings` | `id = 1` |

### 5.1 Generated availability (design formula)

```text
available_quantity =
  CASE
    WHEN status IN ('draft', 'pending_review', 'expired', 'cancelled', 'picked_up')
      OR review_status = 'rejected'
      THEN 0
    ELSE quantity_total - reserved_quantity - collected_quantity
  END
```

This formula directly implements UML BR-05 (flagged food has zero available quantity) and
prevents negative or double-counted stock.

### 5.2 Reservation transaction (implementation rule, not a migration)

```text
BEGIN;
  SELECT id, quantity_total, reserved_quantity, collected_quantity,
         status, review_status, safe_until
    FROM listings
   WHERE id = :listing_id
     FOR UPDATE;

  -- service checks status = available, review approved, safe_until > now(),
  -- requested quantity <= available_quantity, recipient verified, active claims < 3

  UPDATE listings
     SET reserved_quantity = reserved_quantity + :qty,
         updated_at = now()
   WHERE id = :listing_id;

  INSERT INTO claims (listing_id, recipient_user_id, organisation_id,
                      match_id, quantity_reserved, status, pickup_code, expires_at)
  VALUES (:listing_id, :recipient_user_id, :organisation_id,
          :match_id, :qty, 'provisional', :code, now() + interval '15 minutes');
COMMIT;
```

The row lock is what stops two recipients from taking the same quantity. The service must
return HTTP 409 on a lost race, not a generic 500.

### 5.3 Impact view (conceptual definition)

```sql
CREATE VIEW impact_stats AS
SELECT
  c.recipient_user_id                         AS owner_user_id,
  c.organisation_id                           AS owner_organisation_id,
  'recipient'                                 AS owner_side,
  date_trunc('month', c.completed_at)::date   AS period_month,
  count(*)                                    AS pickups,
  sum(l.total_weight_kg * (c.quantity_collected / l.quantity_total)) AS kg_rescued,
  sum(l.total_weight_kg * (c.quantity_collected / l.quantity_total))
    / ps.kg_per_meal                          AS meals_saved,
  now()                                       AS computed_at
FROM claims c
JOIN listings l ON l.id = c.listing_id
CROSS JOIN platform_settings ps
WHERE c.status = 'completed'
  AND c.completed_at IS NOT NULL
  AND l.total_weight_kg IS NOT NULL
  AND l.quantity_total > 0
GROUP BY c.recipient_user_id, c.organisation_id,
         date_trunc('month', c.completed_at), ps.kg_per_meal;
```

A second `UNION ALL` branch mirrors the same calculation for donors
(`l.donor_user_id`, `l.organisation_id`, `'donor'`). **This SQL is illustrative only**; it is
not executed in Phase 02. See decision U4 and U5 for the approval status.

---

## 6. SRS coverage check

| SRS area | Covered by | Notes |
| --- | --- | --- |
| User registration, roles, profiles | `users`, `auth_users` | Three roles; no custom password storage |
| Organisation registration and verification | `organisations`, `organisation_documents` | Document review and rejection reason |
| Food listing and photos | `listings`, `listing_photos` | Private photo storage |
| Food safety and AI risk | `listings`, `ai_assessments` | Rule limit and AI history |
| Browse and search | `listings` + indexes | Status, category, safe window, location |
| Demand | `demands` | 24-hour default expiry |
| AI matching | `matches` | Score, breakdown, distance, ETA, expiry |
| Reservation and collection | `claims` | Pickup code, both confirmations, collected quantity |
| Notifications | `notifications` | Per-user, read/unread, email/in-app |
| Admin moderation and audit | `activity_logs`, review columns | Append-only history |
| Impact reporting | `impact_stats` view | Only completed claims count |
| Platform configuration | `platform_settings` | kg per meal, matching limits |
| Security and privacy | RLS + private storage + `auth_users` | No plaintext secrets in `public` |

---

## 7. UML business-rule traceability

| UML rule | Where it lives in the ERD |
| --- | --- |
| BR-01 safe-until after preparation | `listings.ck_listing_safe_window` |
| BR-02 temperature evidence for cold food | `listings.ck_listing_cold_chain` |
| BR-03 allergens explicitly declared | `listings.allergens` NOT NULL + cardinality check |
| BR-04 at least one photo and safety declaration | `listing_photos` + `food_safety_declared` + publish service |
| BR-05 flagged food has zero availability | generated `available_quantity` + `review_status` |
| BR-06 only verified available food is discoverable | browse query filter + generated availability |
| Atomic reservation hold | row lock transaction in §5.2 |
| Provisional hold then confirmation | `claims.status = provisional` → `reserved` |
| `collectedQty <= reservedQty` | `claims.ck_claim_quantity` |
| Completing a claim updates inventory and impact | claim update + generated column + `impact_stats` |
| Pending review queue and donor notification | `listings.review_status`, `notifications`, `activity_logs` |

---

## 8. Deliberate omissions

| Not modelled as a table | Why |
| --- | --- |
| `Donor`, `Recipient`, `Administrator` | They add no attributes beyond `users`; role column is enough |
| `NotificationService`, `MatchingService`, `DonationService`, `ReservationService` | Behaviour, not data; implemented in application code |
| Password, OTP, refresh token | Supabase Auth owns credentials and sessions |
| Food category lookup | Fixed list for v1; see U3. Add a lookup table if admins must extend it |
| Organisation membership roles | One organisation per user for v1; see A1/U7 |
| Stored impact totals | Derived view to avoid drift; see U4 |
| Chat/messages | Not in the SRS or UML scope |

---

## 9. Approval points visible in this diagram

The diagram depends on these team decisions (full list in `DATABASE_DESIGN_DECISIONS.md` §8):

1. **U1** partial claims vs one active claim per listing.
2. **U2** provisional claim state.
3. **U3** final food-category list (the UI mixes food type and storage).
4. **U4** impact as a view (deviates from the SRS "ImpactStat" table).
5. **U5** weight conversion for non-kg units.
6. **U6** organisation types.
7. **U7** one organisation per user for v1.
8. **U9** listing `picked_up` vs claim `completed` naming.

Until those are approved, this ERD is a **proposal**, not a frozen schema.

---

*End of DATABASE_ERD.md*
