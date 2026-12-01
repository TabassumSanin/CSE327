# Database Data Dictionary — Smart Food Waste Exchange Platform

**Phase:** 02 — Database design (design only)
**Status:** Proposed for team review. **Not approved.**
**Database:** PostgreSQL 15+ on Supabase
**Companion documents:** `DATABASE_DESIGN_DECISIONS.md`, `DATABASE_ERD.md`, `ERD_REVIEW_CHECKLIST.md`

---

## 1. Conventions

| Convention | Rule |
| --- | --- |
| Primary keys | `uuid` with `DEFAULT gen_random_uuid()` unless stated otherwise |
| Timestamps | `timestamptz`, stored in UTC; displayed in `platform_settings.timezone` |
| Money | Not used in this phase |
| Email/phone | `text`; email is lower-cased by the application before write |
| Status values | Native PostgreSQL enums for small, stable sets |
| Category/unit/storage | `text` + `CHECK` because they may grow |
| Deletion | `RESTRICT` for financial/history records, `CASCADE` for child rows, `SET NULL` for optional references |
| Audit columns | `created_at` defaults to `now()`; `updated_at` is maintained by a trigger |
| Passwords | **Never stored in the public schema.** Supabase Auth owns credentials |
| Validation | Database `CHECK`s enforce invariants; service layer enforces workflow transitions |

### 1.1 Enum definitions

```sql
CREATE TYPE user_role AS ENUM ('donor', 'recipient', 'admin');
CREATE TYPE account_status AS ENUM ('active', 'suspended', 'deactivated');
CREATE TYPE org_verification_status AS ENUM
  ('not_required', 'pending', 'under_review', 'verified', 'rejected', 'changes_requested');
CREATE TYPE document_review_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE listing_status AS ENUM
  ('draft', 'pending_review', 'available', 'reserved', 'picked_up', 'expired', 'cancelled');
CREATE TYPE review_status AS ENUM ('not_required', 'pending', 'approved', 'rejected');
CREATE TYPE assessment_source AS ENUM ('rules', 'ai', 'admin');
CREATE TYPE risk_level AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE demand_status AS ENUM ('open', 'matched', 'fulfilled', 'closed', 'expired');
CREATE TYPE urgency_level AS ENUM ('low', 'normal', 'high', 'urgent');
CREATE TYPE match_status AS ENUM ('suggested', 'accepted', 'declined', 'expired');
CREATE TYPE claim_status AS ENUM
  ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation',
   'completed', 'cancelled', 'expired');
CREATE TYPE notification_channel AS ENUM ('in_app', 'email');
```

> **Approval note:** the exact status sets are recommended in decision Q10. The `provisional`
> claim state and partial claims are decision U1/U2, and require team approval.

### 1.2 Shared updated-at trigger (conceptual)

```sql
CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

Attach to every table with an `updated_at` column. This is a design note, not a migration.

---

## 2. `organisations`

**Purpose:** Stores donor businesses and recipient NGOs/shelters. Holds the legal/contact
details, location for matching, and the verification decision made by an administrator.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | Primary identifier |
| `name` | `text` | — | NOT NULL | — | `char_length(name) BETWEEN 2 AND 120` |
| `org_type` | `text` | — | NOT NULL | — | `CHECK (org_type IN ('ngo','shelter','community','business','other'))`; final list U6 |
| `registration_number` | `text` | — | NULL | — | Optional legal registration; no global uniqueness assumed |
| `description` | `text` | — | NULL | — | `char_length(description) <= 1000` |
| `contact_email` | `text` | — | NOT NULL | — | Simple email pattern check; lower-cased by app |
| `contact_phone` | `text` | — | NULL | — | `char_length(contact_phone) BETWEEN 6 AND 25` |
| `address_line` | `text` | — | NOT NULL | — | Street/building |
| `city` | `text` | — | NOT NULL | — | City name |
| `area` | `text` | — | NULL | — | Neighbourhood/zone |
| `location` | `geography(Point,4326)` | — | NULL | — | PostGIS point for distance; required for good matching (A5) |
| `verification_status` | `org_verification_status` | — | NOT NULL | `'pending'` | Lifecycle below |
| `verified_at` | `timestamptz` | — | NULL | — | Set when status becomes `verified` |
| `verified_by_user_id` | `uuid` | FK → `users.id` | NULL | — | Admin who approved; `ON DELETE SET NULL` |
| `rejection_reason` | `text` | — | NULL | — | Required for `rejected` / `changes_requested` |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | — | NOT NULL | `now()` | Trigger-maintained |

**Constraints**

- `ck_org_name_length`: `char_length(name) BETWEEN 2 AND 120`.
- `ck_org_type`: allowed values above.
- `ck_org_verified_fields`: when `verification_status = 'verified'`, both `verified_at` and
  `verified_by_user_id` must be set.
- `ck_org_rejection_reason`: when `verification_status IN ('rejected','changes_requested')`,
  `rejection_reason` must be non-null.
- `ck_org_verified_after_created`: `verified_at IS NULL OR verified_at >= created_at`.

**Relationships**

- `users.organisation_id` → many users per organisation (optional on the user side).
- `organisation_documents.organisation_id` → documents.
- `listings.organisation_id`, `demands.organisation_id`, `claims.organisation_id` → optional
  attribution/snapshot.
- `users.verified_by_user_id` → the admin reviewer (reverse relationship).

**Indexes**

- `idx_org_verification_status (verification_status)` — admin queue.
- `idx_org_type (org_type)`.
- `idx_org_location` GIST on `location` — distance search.
- `idx_org_city (lower(city))` — browse/filter.

---

## 3. `users`

**Purpose:** Application profile for every Supabase Auth user. This is the only public identity
table. Passwords, refresh tokens and OTPs stay in Supabase Auth.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK, FK → `auth.users.id` | NOT NULL | — | Same UUID as the Auth user; `ON DELETE CASCADE` |
| `email` | `text` | UK | NOT NULL | — | Unique; kept in sync from Auth; lower-cased |
| `full_name` | `text` | — | NOT NULL | — | `char_length(full_name) BETWEEN 1 AND 120` |
| `phone` | `text` | — | NULL | — | `char_length(phone) BETWEEN 6 AND 25` |
| `role` | `user_role` | — | NOT NULL | `'recipient'` | `donor`, `recipient`, `admin` |
| `account_status` | `account_status` | — | NOT NULL | `'active'` | `active`, `suspended`, `deactivated` |
| `organisation_id` | `uuid` | FK → `organisations.id` | NULL | — | `ON DELETE SET NULL`; required for verified recipients (service rule) |
| `avatar_path` | `text` | — | NULL | — | Private storage path, not a public URL |
| `notify_email` | `boolean` | — | NOT NULL | `true` | Email notification preference |
| `notify_in_app` | `boolean` | — | NOT NULL | `true` | In-app notification preference |
| `quiet_hours_start` | `time` | — | NULL | — | Local time; pair with `quiet_hours_end` |
| `quiet_hours_end` | `time` | — | NULL | — | `CHECK` both null or both set |
| `last_login_at` | `timestamptz` | — | NULL | — | Updated by the auth hook |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | — | NOT NULL | `now()` | Trigger-maintained |

**Constraints**

- `uq_users_email`: `UNIQUE (email)`.
- `ck_users_quiet_hours`: `(quiet_hours_start IS NULL) = (quiet_hours_end IS NULL)`.
- `ck_users_admin_no_org`: `role <> 'admin' OR organisation_id IS NULL` (admins are platform
  staff; proposed and easy to relax).
- Role is **not** self-editable. Only an admin/service role may change `role` or
  `account_status`.

**Relationships**

- `users.id` ← `auth.users.id` (1:1).
- `users.organisation_id` → `organisations.id` (0..1 organisation per user).
- Owns `listings` (`donor_user_id`), `demands`, `matches`, `claims`, `notifications`.
- Reviews `listings`, `organisation_documents`, `organisations`.
- Acts in `activity_logs`.

**Indexes**

- `uq_users_email` unique.
- `idx_users_org (organisation_id)`.
- `idx_users_role_status (role, account_status)` — admin user list.
- `idx_users_name (lower(full_name))` — admin search.

---

## 4. `organisation_documents`

**Purpose:** Private verification evidence uploaded by an organisation and reviewed by an admin.
The actual file lives in a private Supabase Storage bucket; only its metadata is stored here.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `organisation_id` | `uuid` | FK → `organisations.id` | NOT NULL | — | `ON DELETE CASCADE` |
| `document_type` | `text` | — | NOT NULL | — | `CHECK IN ('registration','tax','license','other')` |
| `storage_path` | `text` | — | NOT NULL | — | Private bucket object path |
| `file_name` | `text` | — | NOT NULL | — | Original display name |
| `mime_type` | `text` | — | NULL | — | `CHECK IN ('application/pdf','image/jpeg','image/png')` |
| `uploaded_by_user_id` | `uuid` | FK → `users.id` | NOT NULL | — | `ON DELETE RESTRICT` |
| `review_status` | `document_review_status` | — | NOT NULL | `'pending'` | `pending`, `approved`, `rejected` |
| `reviewed_by_user_id` | `uuid` | FK → `users.id` | NULL | — | Admin reviewer; `ON DELETE SET NULL` |
| `reviewed_at` | `timestamptz` | — | NULL | — | — |
| `review_note` | `text` | — | NULL | — | Required when rejected |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |

**Constraints**

- `uq_org_document_path`: `UNIQUE (organisation_id, storage_path)`.
- `ck_doc_review_fields`: when `review_status IN ('approved','rejected')`, `reviewed_by_user_id`
  and `reviewed_at` must be set.
- `ck_doc_rejection_note`: when `review_status = 'rejected'`, `review_note` is required.
- `ck_doc_reviewed_after_created`: `reviewed_at IS NULL OR reviewed_at >= created_at`.

**Relationships**

- Many documents per organisation.
- Uploader and reviewer are users.

**Indexes**

- `idx_org_docs_org_status (organisation_id, review_status)` — admin queue.
- `idx_org_docs_reviewer (reviewed_by_user_id)`.

---

## 5. `listings`

**Purpose:** The core food-offer record (UML `Donation`, SRS `Listing`). It stores food identity,
inventory counters, safety evidence, pickup details and workflow status.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `donor_user_id` | `uuid` | FK → `users.id` | NOT NULL | — | Accountable donor; `ON DELETE RESTRICT` |
| `organisation_id` | `uuid` | FK → `organisations.id` | NULL | — | Optional business/charity; `ON DELETE SET NULL` |
| `title` | `text` | — | NOT NULL | — | `char_length(title) BETWEEN 2 AND 120` |
| `description` | `text` | — | NULL | — | `char_length(description) <= 2000` |
| `category` | `text` | — | NOT NULL | — | Provisional food-type list; see U3 |
| `quantity_total` | `numeric(10,2)` | — | NOT NULL | — | `CHECK (quantity_total > 0)` |
| `unit` | `text` | — | NOT NULL | — | `CHECK IN ('kg','portion','box','litre','item')` |
| `total_weight_kg` | `numeric(10,3)` | — | NULL | — | Optional total weight for impact; U5 |
| `reserved_quantity` | `numeric(10,2)` | — | NOT NULL | `0` | `CHECK >= 0` |
| `collected_quantity` | `numeric(10,2)` | — | NOT NULL | `0` | `CHECK >= 0` |
| `available_quantity` | `numeric(10,2)` | — | NOT NULL (generated) | — | `GENERATED ALWAYS AS (...) STORED`; never inserted/updated |
| `storage_condition` | `text` | — | NOT NULL | — | `CHECK IN ('ambient','hot_holding','refrigerated','frozen')` |
| `temperature_c` | `numeric(5,2)` | — | NULL | — | `CHECK BETWEEN -40 AND 120` |
| `temperature_checked_at` | `timestamptz` | — | NULL | — | When the temperature was measured |
| `allergens` | `text[]` | — | NOT NULL | `'{}'` | `CHECK (cardinality(allergens) >= 1)`; `{"None"}` is valid |
| `food_safety_declared` | `boolean` | — | NOT NULL | `false` | Donor accepted the safety declaration |
| `prepared_at` | `timestamptz` | — | NOT NULL | — | Cooking/production time |
| `rule_safe_until` | `timestamptz` | — | NOT NULL | — | Rule-based safety limit |
| `safe_until` | `timestamptz` | — | NOT NULL | — | Final limit: `min(rule_safe_until, AI estimate)` |
| `pickup_start` | `timestamptz` | — | NOT NULL | — | Window opens |
| `pickup_end` | `timestamptz` | — | NOT NULL | — | Window closes; must be `<= safe_until` |
| `pickup_address` | `text` | — | NOT NULL | — | Human-readable address |
| `pickup_location` | `geography(Point,4326)` | — | NULL | — | Coordinates for distance/matching |
| `pickup_instructions` | `text` | — | NULL | — | Gate, entrance, contact notes |
| `transport_notes` | `text` | — | NULL | — | Who transports and cold-chain notes |
| `status` | `listing_status` | — | NOT NULL | `'draft'` | Lifecycle below |
| `review_status` | `review_status` | — | NOT NULL | `'not_required'` | Admin review of flagged food |
| `reviewed_by_user_id` | `uuid` | FK → `users.id` | NULL | — | Admin; `ON DELETE SET NULL` |
| `reviewed_at` | `timestamptz` | — | NULL | — | — |
| `rejection_reason` | `text` | — | NULL | — | Required if review rejected |
| `published_at` | `timestamptz` | — | NULL | — | First time it became available |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | — | NOT NULL | `now()` | Trigger-maintained |

**Category check (provisional)**

```sql
CHECK (category IN ('prepared_food', 'packaged_food', 'produce', 'bakery', 'other'))
```

The current frontend uses "Prepared Food", "Packaged Food", "Produce", "Bakery",
"Refrigerated" and "Frozen". **Refrigerated and Frozen are storage conditions, not food types**,
so they map to `storage_condition`. The final category vocabulary is unresolved (U3).

**Generated availability**

```sql
available_quantity numeric(10,2)
  GENERATED ALWAYS AS (
    CASE
      WHEN status IN ('draft','pending_review','expired','cancelled','picked_up')
        OR review_status = 'rejected'
        THEN 0
      ELSE quantity_total - reserved_quantity - collected_quantity
    END
  ) STORED
```

**Constraints**

- `ck_listing_quantities`:
  `quantity_total > 0`, `reserved_quantity >= 0`, `collected_quantity >= 0`,
  `reserved_quantity + collected_quantity <= quantity_total`.
- `ck_listing_safe_window`:
  `prepared_at < safe_until`, `rule_safe_until >= prepared_at`,
  `safe_until <= rule_safe_until`.
- `ck_listing_pickup_window`:
  `pickup_start < pickup_end` and `pickup_end <= safe_until`.
- `ck_listing_cold_chain`:
  when `storage_condition IN ('refrigerated','frozen')`,
  `temperature_c IS NOT NULL AND temperature_checked_at IS NOT NULL`.
- `ck_listing_temp_pair`:
  `(temperature_c IS NULL) = (temperature_checked_at IS NULL)`.
- `ck_listing_allergens`: `cardinality(allergens) >= 1`.
- `ck_listing_weight`: `total_weight_kg IS NULL OR total_weight_kg > 0`.
- `ck_listing_publish`:
  `status <> 'available' OR (food_safety_declared AND published_at IS NOT NULL
   AND review_status IN ('approved','not_required'))`.
- `ck_listing_pending_review`:
  `status <> 'pending_review' OR review_status = 'pending'`.
- `ck_listing_rejected`:
  `review_status <> 'rejected' OR (rejection_reason IS NOT NULL AND status = 'cancelled')`.
- Workflow transitions (for example only `available` → `reserved`) are enforced by the service,
  not by a giant `CHECK`.

**Relationships**

- `donor_user_id` → one donor user; one donor has many listings.
- `organisation_id` → optional organisation.
- Child `listing_photos`, `ai_assessments`, `matches`, `claims`.
- Reviewed by an admin user.

**Indexes**

- `idx_listings_browse (status, safe_until, available_quantity)` — main browse query.
- `idx_listings_donor (donor_user_id, created_at DESC)` — donor dashboard.
- `idx_listings_org (organisation_id, created_at DESC)`.
- `idx_listings_category (category)`.
- `idx_listings_pickup_location` GIST on `pickup_location`.
- `idx_listings_review (review_status, created_at)` — admin moderation queue.
- `idx_listings_title_trgm` (optional) `gin (title gin_trgm_ops)` for search.

---

## 6. `listing_photos`

**Purpose:** Photos attached to a listing (UML `FoodPhoto`, SRS `ListingPhoto`). Files are in a
private bucket.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `listing_id` | `uuid` | FK → `listings.id` | NOT NULL | — | `ON DELETE CASCADE` |
| `storage_path` | `text` | — | NOT NULL | — | Private bucket object path |
| `caption` | `text` | — | NULL | — | `char_length(caption) <= 200` |
| `sort_order` | `smallint` | — | NOT NULL | `0` | `CHECK BETWEEN 0 AND 5` |
| `uploaded_by_user_id` | `uuid` | FK → `users.id` | NOT NULL | — | `ON DELETE RESTRICT` |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |

**Constraints**

- `uq_listing_photo_order`: `UNIQUE (listing_id, sort_order)`.
- `uq_listing_photo_path`: `UNIQUE (listing_id, storage_path)`.
- Maximum **3** photos per listing is an SRS rule enforced by the upload service; the UI
  currently allows 4 (audit finding).

**Indexes**

- `idx_listing_photos_listing (listing_id, sort_order)`.

---

## 7. `ai_assessments`

**Purpose:** Append-only record of rule-based, AI and admin risk assessments. Old rows are kept
so an admin can see why food was flagged and how the decision changed.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `listing_id` | `uuid` | FK → `listings.id` | NOT NULL | — | `ON DELETE CASCADE` |
| `source` | `assessment_source` | — | NOT NULL | — | `rules`, `ai`, `admin` |
| `risk_score` | `smallint` | — | NOT NULL | — | `CHECK BETWEEN 0 AND 100` |
| `risk_level` | `risk_level` | — | NOT NULL | — | Must agree with the score |
| `reasons` | `jsonb` | — | NOT NULL | `'[]'::jsonb` | `jsonb_typeof(reasons) = 'array'`; explainability |
| `model_name` | `text` | — | NULL | — | Required when `source = 'ai'` |
| `model_version` | `text` | — | NULL | — | Model/rule version |
| `estimated_safe_until` | `timestamptz` | — | NULL | — | AI estimate (may be earlier than rule) |
| `final_safe_until` | `timestamptz` | — | NULL | — | Final limit chosen by the service |
| `is_current` | `boolean` | — | NOT NULL | `true` | Only one current row per listing |
| `assessed_by_user_id` | `uuid` | FK → `users.id` | NULL | — | Required for admin override; `ON DELETE SET NULL` |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |

**Constraints**

- `ck_ai_risk_level`:
  `(risk_score < 34 AND risk_level = 'low') OR`
  `(risk_score BETWEEN 34 AND 66 AND risk_level = 'medium') OR`
  `(risk_score >= 67 AND risk_level IN ('high','critical'))`.
- `ck_ai_model_name`: `source <> 'ai' OR model_name IS NOT NULL`.
- `ck_ai_admin_actor`: `source <> 'admin' OR assessed_by_user_id IS NOT NULL`.
- `uq_ai_current`: partial unique index `UNIQUE (listing_id) WHERE is_current = true`.

**Indexes**

- `uq_ai_current` (partial unique).
- `idx_ai_listing_created (listing_id, created_at DESC)`.

**History rule:** inserting a new current assessment must first set the previous row's
`is_current = false` in the same transaction.

---

## 8. `demands`

**Purpose:** Food requests posted by verified recipients (SRS only; no UML class).

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `recipient_user_id` | `uuid` | FK → `users.id` | NOT NULL | — | `ON DELETE CASCADE` |
| `organisation_id` | `uuid` | FK → `organisations.id` | NULL | — | `ON DELETE SET NULL` |
| `title` | `text` | — | NOT NULL | — | `char_length(title) BETWEEN 2 AND 120` |
| `description` | `text` | — | NULL | — | `char_length(description) <= 1000` |
| `category` | `text` | — | NULL | — | Same provisional list as `listings.category`; `NULL` means any |
| `quantity_needed` | `numeric(10,2)` | — | NOT NULL | — | `CHECK (quantity_needed > 0)` |
| `unit` | `text` | — | NOT NULL | — | Same unit list as listings |
| `urgency` | `urgency_level` | — | NOT NULL | `'normal'` | `low`, `normal`, `high`, `urgent` |
| `pickup_location` | `geography(Point,4326)` | — | NULL | — | Where the recipient can collect |
| `address_text` | `text` | — | NULL | — | Human-readable area |
| `needed_by` | `timestamptz` | — | NULL | — | Requested deadline |
| `status` | `demand_status` | — | NOT NULL | `'open'` | `open`, `matched`, `fulfilled`, `closed`, `expired` |
| `expires_at` | `timestamptz` | — | NOT NULL | `now() + interval '24 hours'` | SRS UC-06 |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | — | NOT NULL | `now()` | Trigger-maintained |

**Constraints**

- `ck_demand_quantity`: `quantity_needed > 0`.
- `ck_demand_expiry`: `expires_at > created_at`.
- `ck_demand_needed_by`: `needed_by IS NULL OR needed_by > created_at`.
- Max 3 open demands per recipient is a **service** rule inside the claim/demand transaction
  (SRS UC-06), not a table `CHECK`, because the limit is configurable in `platform_settings`.

**Indexes**

- `idx_demands_open (status, expires_at)`.
- `idx_demands_recipient (recipient_user_id, created_at DESC)`.
- `idx_demands_org (organisation_id)`.
- `idx_demands_location` GIST on `pickup_location`.

---

## 9. `matches`

**Purpose:** Explainable donor–recipient suggestions produced by the matching service (SRS only;
the UML keeps matching transient). Each row records the score, distance, ETA, breakdown and
expiry so the decision can be audited.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `listing_id` | `uuid` | FK → `listings.id` | NOT NULL | — | `ON DELETE CASCADE` |
| `demand_id` | `uuid` | FK → `demands.id` | NULL | — | `ON DELETE SET NULL`; null for browse-only matching |
| `recipient_user_id` | `uuid` | FK → `users.id` | NOT NULL | — | `ON DELETE CASCADE` |
| `score` | `numeric(5,2)` | — | NOT NULL | — | `CHECK BETWEEN 0 AND 100`; service suggests `>= 50` |
| `distance_km` | `numeric(8,2)` | — | NULL | — | `CHECK >= 0`; PostGIS calculated |
| `eta_minutes` | `integer` | — | NULL | — | `CHECK >= 0` |
| `score_breakdown` | `jsonb` | — | NOT NULL | `'{}'::jsonb` | `jsonb_typeof = 'object'`; food/distance/urgency/capacity |
| `status` | `match_status` | — | NOT NULL | `'suggested'` | `suggested`, `accepted`, `declined`, `expired` |
| `expires_at` | `timestamptz` | — | NOT NULL | — | 10–15 minutes (SRS UC-08) |
| `responded_at` | `timestamptz` | — | NULL | — | Set on accept/decline |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |

**Constraints**

- `ck_match_score`: `score BETWEEN 0 AND 100`.
- `ck_match_expiry`: `expires_at > created_at`.
- `ck_match_response`: when `status IN ('accepted','declined')`, `responded_at` is not null;
  when `status = 'suggested'`, `responded_at` is null.
- `uq_match_suggested`: partial unique index `UNIQUE (listing_id) WHERE status = 'suggested'`.
  This keeps one live suggestion per listing (the SRS offers the next recipient after expiry).
- A match can lead to at most one claim through `claims.match_id UNIQUE`.

**Indexes**

- `uq_match_suggested` (partial unique).
- `idx_matches_recipient (recipient_user_id, status, created_at DESC)`.
- `idx_matches_listing_score (listing_id, score DESC)`.
- `idx_matches_demand (demand_id)`.
- `idx_matches_expiry (status, expires_at)` — scheduler.

---

## 10. `claims`

**Purpose:** Reservation/hold and handover record (UML `Reservation`, SRS `Claim`). A claim is a
promise of a quantity, not just a suggestion. It carries the pickup code, both confirmation
timestamps and the collected quantity.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `listing_id` | `uuid` | FK → `listings.id` | NOT NULL | — | `ON DELETE RESTRICT`; history must survive |
| `recipient_user_id` | `uuid` | FK → `users.id` | NOT NULL | — | `ON DELETE RESTRICT` |
| `organisation_id` | `uuid` | FK → `organisations.id` | NULL | — | Snapshot of recipient organisation; `ON DELETE SET NULL` |
| `match_id` | `uuid` | FK → `matches.id`, UK | NULL | — | `ON DELETE SET NULL`; null for direct claim |
| `quantity_reserved` | `numeric(10,2)` | — | NOT NULL | — | `CHECK > 0` |
| `quantity_collected` | `numeric(10,2)` | — | NULL | — | `CHECK >= 0`; `<= quantity_reserved` |
| `status` | `claim_status` | — | NOT NULL | `'provisional'` | Lifecycle below |
| `pickup_code` | `text` | UK (partial) | NULL | — | `CHECK ~ '^[A-Z0-9]{6,10}$'`; single-use |
| `reserved_at` | `timestamptz` | — | NOT NULL | `now()` | When the hold started |
| `expires_at` | `timestamptz` | — | NOT NULL | — | Provisional hold expiry (default 15 min) |
| `on_the_way_at` | `timestamptz` | — | NULL | — | Recipient started travel |
| `recipient_confirmed_at` | `timestamptz` | — | NULL | — | Recipient confirms handover |
| `donor_confirmed_at` | `timestamptz` | — | NULL | — | Donor confirms handover |
| `completed_at` | `timestamptz` | — | NULL | — | Set on completion |
| `cancelled_at` | `timestamptz` | — | NULL | — | Set on cancellation |
| `cancellation_reason` | `text` | — | NULL | — | Required when cancelled |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | — | NOT NULL | `now()` | Trigger-maintained |

**Constraints**

- `ck_claim_quantity`:
  `quantity_reserved > 0 AND (quantity_collected IS NULL OR quantity_collected >= 0)
   AND (quantity_collected IS NULL OR quantity_collected <= quantity_reserved)`.
- `ck_claim_expiry`: `expires_at > reserved_at`.
- `ck_claim_completion`:
  `status <> 'completed' OR (quantity_collected IS NOT NULL
   AND quantity_collected > 0
   AND completed_at IS NOT NULL
   AND recipient_confirmed_at IS NOT NULL
   AND donor_confirmed_at IS NOT NULL)`.
- `ck_claim_cancelled`: `status <> 'cancelled' OR (cancelled_at IS NOT NULL
  AND cancellation_reason IS NOT NULL)`.
- `ck_claim_pickup_code`: `pickup_code IS NULL OR pickup_code ~ '^[A-Z0-9]{6,10}$'`.
- `uq_claim_pickup_code`: partial unique index where `pickup_code IS NOT NULL`.
- `uq_claim_match`: `UNIQUE (match_id)` where not null (PostgreSQL allows multiple NULLs, so a
  plain `UNIQUE` is enough).
- Max 3 active claims per recipient is a service rule (configurable in `platform_settings`).
- `completed` and `cancelled` are terminal states.

**Status lifecycle (proposed)**

```text
provisional → reserved → on_the_way → awaiting_confirmation → completed
      │            │            │                │
      └────────────┴────────────┴────────────────┴──→ cancelled / expired
```

- `provisional`: quantity held, waiting for recipient/donor confirmation.
- `reserved`: hold confirmed.
- `on_the_way`: recipient is travelling.
- `awaiting_confirmation`: handover happened, waiting for the final confirmation.
- `completed`: collected, both sides confirmed; impact counts this row.
- `cancelled` / `expired`: hold released; listing availability is restored by the service.

**Indexes**

- `uq_claim_pickup_code` (partial unique).
- `uq_claim_match` (unique).
- `idx_claims_listing (listing_id, status)`.
- `idx_claims_recipient (recipient_user_id, created_at DESC)`.
- `idx_claims_org (organisation_id)`.
- `idx_claims_expiry (status, expires_at)` — release expired holds.

---

## 11. `notifications`

**Purpose:** One message for one user. Replaces the mock `audience` field, which broadcast to a
whole role and did not identify a real recipient.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `user_id` | `uuid` | FK → `users.id` | NOT NULL | — | `ON DELETE CASCADE`; one user per row |
| `type` | `text` | — | NOT NULL | — | `CHECK IN ('listing','claim','match','verification','system')` |
| `title` | `text` | — | NOT NULL | — | `char_length(title) BETWEEN 1 AND 120` |
| `body` | `text` | — | NOT NULL | — | `char_length(body) <= 2000` |
| `channel` | `notification_channel` | — | NOT NULL | `'in_app'` | `in_app`, `email` |
| `related_entity_type` | `text` | — | NULL | — | `listing`, `claim`, `match`, `demand`, `organisation`, `user` |
| `related_entity_id` | `uuid` | — | NULL | — | No FK because it is polymorphic; validated by service |
| `is_read` | `boolean` | — | NOT NULL | `false` | — |
| `read_at` | `timestamptz` | — | NULL | — | Set with `is_read` |
| `sent_at` | `timestamptz` | — | NULL | — | Email provider send time |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |

**Constraints**

- `ck_notification_read`: `is_read = (read_at IS NOT NULL)`.
- `ck_notification_related`: both related columns are null or both are set.
- Notification retention: delete rows older than `platform_settings.notification_retention_days`
  (default 30) with a scheduled job. This is a job rule, not a `CHECK`.

**Indexes**

- `idx_notifications_user (user_id, is_read, created_at DESC)` — inbox and unread count.
- `idx_notifications_created (created_at)` — retention cleanup.

---

## 12. `activity_logs`

**Purpose:** Append-only audit trail for admin and system actions (UML `ActivityLog`). Used to
answer "who approved, rejected or changed this?".

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `actor_user_id` | `uuid` | FK → `users.id` | NULL | — | Null for system/scheduler actions; `ON DELETE SET NULL` |
| `actor_role` | `user_role` | — | NULL | — | Snapshot of the role at action time |
| `action` | `text` | — | NOT NULL | — | e.g. `listing.approved`, `claim.completed`, `org.rejected` |
| `entity_type` | `text` | — | NOT NULL | — | `listing`, `claim`, `organisation`, `user`, `match`, `setting` |
| `entity_id` | `uuid` | — | NULL | — | No FK because it is polymorphic |
| `details` | `jsonb` | — | NOT NULL | `'{}'::jsonb` | `jsonb_typeof = 'object'`; before/after or reason |
| `ip_address` | `inet` | — | NULL | — | Optional request IP |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |

**Rules**

- Append-only: no `UPDATE`/`DELETE` policy for normal users. Only a service/admin role may
  insert.
- `action` uses `domain.entity.verb` naming so reports can group actions.
- `details` must never contain passwords, tokens, full document contents or unnecessary
  personal data.

**Indexes**

- `idx_activity_created (created_at DESC)`.
- `idx_activity_actor (actor_user_id, created_at DESC)`.
- `idx_activity_entity (entity_type, entity_id, created_at DESC)`.

---

## 13. `platform_settings`

**Purpose:** One row of configurable platform parameters. Prevents magic numbers (kg per meal,
matching thresholds, expiry times) from being hard-coded in several places.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `smallint` | PK | NOT NULL | `1` | `CHECK (id = 1)` — single row |
| `kg_per_meal` | `numeric(6,3)` | — | NOT NULL | `0.4` | `CHECK > 0`; SRS default |
| `default_match_radius_km` | `numeric(6,2)` | — | NOT NULL | `10` | `CHECK > 0` |
| `match_min_score` | `numeric(5,2)` | — | NOT NULL | `50` | `CHECK BETWEEN 0 AND 100`; SRS threshold |
| `match_expiry_minutes` | `smallint` | — | NOT NULL | `15` | `CHECK BETWEEN 5 AND 60`; SRS 10–15 |
| `max_active_claims` | `smallint` | — | NOT NULL | `3` | `CHECK > 0`; SRS UC-09 |
| `max_open_demands` | `smallint` | — | NOT NULL | `3` | `CHECK > 0`; SRS UC-06 |
| `demand_expiry_hours` | `smallint` | — | NOT NULL | `24` | `CHECK > 0`; SRS UC-06 |
| `notification_retention_days` | `smallint` | — | NOT NULL | `30` | `CHECK > 0`; SRS UC-12 |
| `timezone` | `text` | — | NOT NULL | `'Asia/Dhaka'` | IANA timezone name |
| `updated_by_user_id` | `uuid` | FK → `users.id` | NULL | — | Admin who last changed it; `ON DELETE SET NULL` |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | — | NOT NULL | `now()` | Trigger-maintained |

**Constraints**

- `ck_settings_single_row`: `id = 1`.
- `ck_settings_positive`: all numeric/smallint settings > 0.
- `ck_settings_min_score`: `match_min_score BETWEEN 0 AND 100`.
- No per-user settings in v1; notification preferences live on `users`.

**Indexes**

- Primary key is enough. The table is read frequently and has one row.

---

## 14. `impact_stats` (read-only view)

**Purpose:** Reporting object that satisfies the SRS `ImpactStat` concept without storing totals
that can drift. It is calculated from **completed** claims and the listing's weight.

| Column | Type | Null | Meaning |
| --- | --- | --- | --- |
| `owner_user_id` | `uuid` | NULL | Donor or recipient user (depending on `owner_side`) |
| `owner_organisation_id` | `uuid` | NULL | Organisation, when the claim/listing belongs to one |
| `owner_side` | `text` | NOT NULL | `'donor'` or `'recipient'` |
| `period_month` | `date` | NOT NULL | First day of the month |
| `pickups` | `bigint` | NOT NULL | Number of completed claims |
| `kg_rescued` | `numeric` | NULL | Sum of collected weight; null when weight is unknown |
| `meals_saved` | `numeric` | NULL | `kg_rescued / platform_settings.kg_per_meal` |
| `computed_at` | `timestamptz` | NOT NULL | When the view was queried |

**Rules**

- Only `claims.status = 'completed'` rows count.
- `kg_rescued` uses `listings.total_weight_kg * (quantity_collected / quantity_total)`.
- If `total_weight_kg` is null (for example a listing measured in boxes), kg and meals are null
  rather than guessed. Decision U5 must settle this.
- The view has no PK and no FK. Ownership columns are derived, so the ERD relationship is
  informational only.
- If reporting becomes slow, replace it with a **materialized view** and a scheduled refresh.
  Do not write totals by hand.

**Supporting indexes:** the browse/claim indexes on `claims(status, completed_at)` and
`listings(id)` are sufficient for v1. Add an index on `claims(completed_at)` if reports grow.

---

## 15. External `auth.users` (Supabase-managed)

| Column | Type | Key | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK | Referenced by `public.users.id` |
| `email` | `text` | — | Source of truth for login; mirrored to `public.users.email` |
| `encrypted_password` | `text` | — | **Managed only by Supabase Auth; never read or copied** |
| `email_confirmed_at` | `timestamptz` | — | Auth verification |
| `last_sign_in_at` | `timestamptz` | — | Mirrored to `public.users.last_login_at` if desired |
| `raw_user_meta_data` | `jsonb` | — | Optional signup metadata |

**Rules**

- Do not create a custom password, OTP, session or refresh-token table.
- Do not expose `auth.users` to the client.
- On signup, a trigger or backend hook creates the matching `public.users` row.
- On account deletion, `public.users` is removed by `ON DELETE CASCADE`; business history is
  retained with `ON DELETE RESTRICT` on listings/claims where required.

---

## 16. Index summary

| Table | Index | Purpose |
| --- | --- | --- |
| `organisations` | `(verification_status)`, `(org_type)`, `GIST(location)`, `lower(city)` | Admin queue, filters, distance, search |
| `users` | `UNIQUE(email)`, `(organisation_id)`, `(role, account_status)`, `lower(full_name)` | Login lookup, org members, admin list, search |
| `organisation_documents` | `(organisation_id, review_status)`, `(reviewed_by_user_id)` | Review queue |
| `listings` | `(status, safe_until, available_quantity)`, `(donor_user_id, created_at DESC)`, `(organisation_id, created_at DESC)`, `(category)`, `GIST(pickup_location)`, `(review_status, created_at)` | Browse, dashboards, distance, moderation |
| `listing_photos` | `(listing_id, sort_order)`, unique `(listing_id, storage_path)` | Gallery |
| `ai_assessments` | partial unique `(listing_id) WHERE is_current`, `(listing_id, created_at DESC)` | Current assessment, history |
| `demands` | `(status, expires_at)`, `(recipient_user_id, created_at DESC)`, `(organisation_id)`, `GIST(pickup_location)` | Open demands, my demands, matching |
| `matches` | partial unique `(listing_id) WHERE status='suggested'`, `(recipient_user_id, status, created_at DESC)`, `(listing_id, score DESC)`, `(demand_id)`, `(status, expires_at)` | Suggestions, history, expiry |
| `claims` | partial unique `(pickup_code)`, unique `(match_id)`, `(listing_id, status)`, `(recipient_user_id, created_at DESC)`, `(organisation_id)`, `(status, expires_at)` | Pickup, history, expiry |
| `notifications` | `(user_id, is_read, created_at DESC)`, `(created_at)` | Inbox, cleanup |
| `activity_logs` | `(created_at DESC)`, `(actor_user_id, created_at DESC)`, `(entity_type, entity_id, created_at DESC)` | Audit queries |
| `platform_settings` | PK only | Single row |

---

## 17. Constraint summary by table

| Table | Constraint | Purpose |
| --- | --- | --- |
| `organisations` | `ck_org_verified_fields`, `ck_org_rejection_reason` | Verification data is complete |
| `users` | `uq_users_email`, `ck_users_quiet_hours`, `ck_users_admin_no_org` | Identity and preference integrity |
| `organisation_documents` | `uq_org_document_path`, `ck_doc_review_fields` | No duplicate file, review completeness |
| `listings` | `ck_listing_quantities`, `ck_listing_safe_window`, `ck_listing_pickup_window`, `ck_listing_cold_chain`, `ck_listing_allergens`, `ck_listing_publish` | Food safety and inventory |
| `listing_photos` | `uq_listing_photo_order`, `uq_listing_photo_path` | Stable gallery order |
| `ai_assessments` | `ck_ai_risk_level`, `uq_ai_current` | Score consistency, one current result |
| `demands` | `ck_demand_quantity`, `ck_demand_expiry` | Valid request |
| `matches` | `ck_match_score`, `ck_match_expiry`, `uq_match_suggested` | Valid suggestion, one live per listing |
| `claims` | `ck_claim_quantity`, `ck_claim_expiry`, `ck_claim_completion`, `ck_claim_cancelled`, `uq_claim_pickup_code` | Safe reservation and handover |
| `notifications` | `ck_notification_read`, `ck_notification_related` | Read state and link integrity |
| `activity_logs` | Append-only policy | Audit integrity |
| `platform_settings` | `ck_settings_single_row` | Exactly one configuration row |

---

## 18. Security and privacy design (not implemented in Phase 02)

| Object | Read policy | Write policy |
| --- | --- | --- |
| `users` | Own row; admin all | Own limited fields; role/status admin only |
| `organisations` | Verified summary public; members own; admin all | Members update profile; verification admin only |
| `organisation_documents` | Organisation members and admin | Upload by members; review by admin |
| `listings` | Available/verified listings for authenticated users; donors own; admin all | Donor owns; status/counters via service |
| `listing_photos` | Anyone who can read the listing | Donor/uploader |
| `ai_assessments` | Admin all; donor sees own listing summary | Service role only |
| `demands` | Recipient own; matching service; admin all | Verified recipient |
| `matches` | Recipient own; admin all | Service role only |
| `claims` | Donor and recipient parties; admin all | Service role for state transitions |
| `notifications` | Own rows only | Service role; mark-read own |
| `activity_logs` | Admin only | Service role only |
| `platform_settings` | Public read of safe values | Admin only |
| `impact_stats` | Owner or admin; aggregated public view optional | Read-only |

**Additional rules**

- Private storage buckets for photos, avatars and organisation documents; serve short-lived
  signed URLs.
- Exact pickup address and donor phone are returned only after a claim is created
  (SRS BR-19).
- Clients must never update `reserved_quantity`, `collected_quantity`, `available_quantity`,
  `status`, `review_status` or `safe_until` directly. Use backend service-role functions.
- Enable RLS on every table. Do not disable RLS to "make it work".
- Log admin rejections and status changes in `activity_logs`.
- No secrets, service keys or `.env` values in the database or docs.

---

## 19. Assumptions and approvals attached to this dictionary

| Item | Status |
| --- | --- |
| One organisation per user (A1/U7) | **REQUIRES TEAM APPROVAL** |
| Partial claims (A2/U1) | **REQUIRES TEAM APPROVAL** |
| Provisional claim state (A3/U2) | **REQUIRES TEAM APPROVAL** |
| Food category vocabulary and storage split (U3) | **REQUIRES TEAM APPROVAL** |
| Impact as a view (U4) | **REQUIRES TEAM APPROVAL** |
| Weight conversion for non-kg units (U5) | **REQUIRES TEAM APPROVAL** |
| Organisation types (U6) | **REQUIRES TEAM APPROVAL** |
| `picked_up` vs `completed` naming (U9) | **REQUIRES TEAM APPROVAL** |
| PostGIS available on the Supabase plan (A5) | **ASSUMPTION** |
| Private storage buckets (A8) | **ASSUMPTION** |
| UTC storage / Asia-Dhaka display (A9) | **ASSUMPTION** |

Nothing in this data dictionary has been executed against a database.

---

*End of DATABASE_DATA_DICTIONARY.md*
