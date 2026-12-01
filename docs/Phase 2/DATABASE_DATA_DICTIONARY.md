# Database Data Dictionary — Smart Food Waste Exchange Platform

**Phase:** 02.2 — Final database design after team approval (design only)
**Status:** U1–U20 and TQ1–TQ9 **formally approved by the team** (2 December 2026). Nothing implemented.
**Database:** PostgreSQL 15+ on Supabase
**Companion documents:** `DATABASE_DESIGN_DECISIONS.md`, `DATABASE_ERD.md`,
`ERD_REVIEW_CHECKLIST.md`

> Every table and column in `DATABASE_ERD.md` appears here. Columns marked **draft-nullable**
> may be null only while `listings.submitted_at IS NULL`. This is a logical/physical design
> document, **not** a migration. Email is stored only in Supabase Auth (U11): `public.users`
> has no email column.

---

## 1. Conventions

| Convention | Rule |
| --- | --- |
| Primary keys | `uuid` with `DEFAULT gen_random_uuid()` unless stated otherwise |
| Timestamps | `timestamptz`, stored in UTC; displayed in `platform_settings.timezone` |
| Email | **Supabase Auth only** (U11); the backend retrieves it after an authorization check |
| Status values | Native PostgreSQL enums for small, stable sets |
| Category/unit/storage | `text` + `CHECK` because they may grow (fixed approved vocabulary in V1) |
| Deletion | `RESTRICT` for history and for any reviewer/actor column a `CHECK` requires; `CASCADE` for child evidence; `SET NULL` only for optional actor references with no completeness check |
| Audit columns | `created_at` defaults to `now()`; `updated_at` is trigger-maintained |
| Passwords | **Never stored in the public schema.** Supabase Auth owns credentials |
| Pickup tokens | Only a keyed hash is stored; no plaintext code (U16) |
| Validation | Database `CHECK`s enforce invariants; the service layer enforces workflow transitions |
| Draft support | Required business fields are nullable until `submitted_at` is set (U3) |

### 1.1 Enum definitions

```sql
CREATE TYPE user_role AS ENUM ('donor', 'recipient', 'admin');
CREATE TYPE account_status AS ENUM ('active', 'suspended', 'deactivated');
CREATE TYPE org_verification_status AS ENUM
  ('pending', 'under_review', 'verified', 'rejected', 'changes_requested');
CREATE TYPE document_review_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE member_role AS ENUM ('owner', 'manager', 'staff');        -- vocabulary approved (TQ3)
CREATE TYPE membership_status AS ENUM
  ('pending', 'active', 'rejected', 'suspended', 'left');             -- U7
CREATE TYPE listing_status AS ENUM
  ('draft', 'published', 'expired', 'cancelled');                     -- U10
CREATE TYPE review_status AS ENUM ('pending', 'approved', 'rejected'); -- U10
CREATE TYPE assessment_source AS ENUM ('rules', 'ai', 'admin');
CREATE TYPE risk_level AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE demand_status AS ENUM ('open', 'matched', 'fulfilled', 'closed', 'expired');
CREATE TYPE urgency_level AS ENUM ('low', 'normal', 'high', 'urgent');
CREATE TYPE match_status AS ENUM ('suggested', 'accepted', 'declined', 'expired');
CREATE TYPE claim_status AS ENUM
  ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation',
   'completed', 'cancelled', 'expired');                              -- U1/U2/U9
CREATE TYPE notification_channel AS ENUM ('in_app', 'email');         -- U12
CREATE TYPE email_delivery_status AS ENUM
  ('queued', 'sent', 'failed', 'superseded');                        -- U12
```

### 1.2 Shared updated-at trigger (conceptual)

```sql
CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

Attach to every table with an `updated_at` column. Design note, not a migration.

---

## 2. `organisations`

**Purpose:** Donor businesses and recipient NGOs/shelters. Legal/contact details, location for
matching, verification decision, soft-deactivation state (U6/U13).

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | Primary identifier |
| `name` | `text` | — | NOT NULL | — | `char_length(name) BETWEEN 2 AND 120` |
| `org_type` | `text` | — | NOT NULL | — | `CHECK IN ('ngo','shelter','community','business','other')` (U6); business covers restaurants/supermarkets/event hosts in V1 |
| `registration_number` | `text` | — | NULL | — | Optional legal registration |
| `description` | `text` | — | NULL | — | `<= 1000` characters |
| `contact_email` | `text` | — | NOT NULL | — | Organisation contact address; **not** the login email (U11) |
| `contact_phone` | `text` | — | NULL | — | `char_length BETWEEN 6 AND 25` |
| `address_line` | `text` | — | NOT NULL | — | Street/building |
| `city` | `text` | — | NOT NULL | — | City |
| `area` | `text` | — | NULL | — | Neighbourhood/zone |
| `location` | `geography(Point,4326)` | — | NULL | — | PostGIS point; required for good matching (TQ5 approved: prefer PostGIS, verify availability in the actual Supabase project before implementation, Haversine fallback) |
| `verification_status` | `org_verification_status` | — | NOT NULL | `'pending'` | Lifecycle below |
| `verified_at` | `timestamptz` | — | NULL | — | Set when verified |
| `verified_by_user_id` | `uuid` | FK → `users.id` | NULL | — | Admin; `ON DELETE RESTRICT` (`ck_org_verified_fields` requires it) |
| `rejection_reason` | `text` | — | NULL | — | Required for `rejected` / `changes_requested` |
| `deactivated_at` | `timestamptz` | — | NULL | — | Soft deletion (U13); `NULL` means active |
| `deactivated_by_user_id` | `uuid` | FK → `users.id` | NULL | — | Admin; `ON DELETE RESTRICT` (`ck_org_deactivation` requires it) |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | — | NOT NULL | `now()` | Trigger-maintained |

**Constraints**

- `ck_org_name_length`, `ck_org_type`: as above.
- `ck_org_verified_fields`: when `verification_status = 'verified'`, both `verified_at` and
  `verified_by_user_id` are set.
- `ck_org_rejection_reason`: when status is `rejected`/`changes_requested`, reason is set.
- `ck_org_verified_after_created`: `verified_at IS NULL OR verified_at >= created_at`.
- `ck_org_deactivation`: `deactivated_at IS NULL OR deactivated_by_user_id IS NOT NULL`.
- `ck_org_email`: simple `position('@' in contact_email) > 1`.

**Indexes:** `(verification_status)`, `(org_type)`, GIST `(location)`, `(lower(city))`,
`(deactivated_at) WHERE deactivated_at IS NULL`.

**RLS:** see decisions §17.4 — verified public summary to authenticated users; own organisation
full read for active members; admin all; direct policies deny anonymous.

---

## 3. `users`

**Purpose:** Application profile for every Supabase Auth user. **No email column** (U11); no
organisation column (U7 uses `organisation_members`).

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK, FK → `auth.users.id` | NOT NULL | — | Same UUID as Auth; `ON DELETE RESTRICT` — history may exist |
| `full_name` | `text` | — | NOT NULL | — | `char_length BETWEEN 1 AND 120` |
| `phone` | `text` | — | NULL | — | `char_length BETWEEN 6 AND 25` |
| `role` | `user_role` | — | NOT NULL | `'recipient'` | `donor`, `recipient`, `admin`; **never client-writable** |
| `account_status` | `account_status` | — | NOT NULL | `'active'` | `active`, `suspended`, `deactivated` |
| `avatar_path` | `text` | — | NULL | — | Private storage path |
| `notify_email` | `boolean` | — | NOT NULL | `true` | Optional email preference (U12) |
| `notify_in_app` | `boolean` | — | NOT NULL | `true` | In-app is primary (U12) |
| `quiet_hours_start` | `time` | — | NULL | — | Pair with `quiet_hours_end` |
| `quiet_hours_end` | `time` | — | NULL | — | Both null or both set |
| `last_login_at` | `timestamptz` | — | NULL | — | Updated by the auth hook |
| `anonymised_at` | `timestamptz` | — | NULL | — | Set when PII is replaced on account deletion |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | — | NOT NULL | `now()` | Trigger-maintained |

**Constraints**

- `ck_users_quiet_hours`: `(quiet_hours_start IS NULL) = (quiet_hours_end IS NULL)`.
- `ck_users_name_length`, `ck_users_phone`: as above.
- `role` and `account_status` are **not** self-editable; only a trusted admin/service process
  may change them (U20 rule 1).

**Email rule (U11):** login email lives only in `auth.users.email`. The backend retrieves it
from Supabase Auth when needed, after checking authorization. A separately shareable contact
email, if ever needed, must be its own consented field — it is not added in V1.

**Indexes:** `(role, account_status)`, `(lower(full_name))`.

**RLS:** own row read/update of safe profile fields; admin all; role/status service-only.

---

## 4. `organisation_members`

**Purpose:** Approved multi-organisation memberships with per-organisation roles (U7). One
user may belong to many organisations; a user's role can differ per organisation. Membership
requires approval before access.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `user_id` | `uuid` | FK → `users.id` | NOT NULL | — | `ON DELETE RESTRICT`; membership history |
| `organisation_id` | `uuid` | FK → `organisations.id` | NOT NULL | — | `ON DELETE RESTRICT` |
| `member_role` | `member_role` | — | NOT NULL | — | `owner`, `manager`, `staff`; approved vocabulary (TQ3) |
| `status` | `membership_status` | — | NOT NULL | `'pending'` | `pending`, `active`, `rejected`, `suspended`, `left` (U7) |
| `requested_at` | `timestamptz` | — | NOT NULL | `now()` | When the user requested/invited |
| `decided_by_user_id` | `uuid` | FK → `users.id` | NULL | — | Approver; `ON DELETE RESTRICT` (approval audit) |
| `decided_at` | `timestamptz` | — | NULL | — | Approval/rejection/suspension time |
| `joined_at` | `timestamptz` | — | NULL | — | Set when status becomes `active` |
| `left_at` | `timestamptz` | — | NULL | — | Set when the member left |
| `decision_note` | `text` | — | NULL | — | Optional note from the approver |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | — | NOT NULL | `now()` | Trigger-maintained |

**Constraints**

- `uq_member`: `UNIQUE (user_id, organisation_id)` — one membership row per pair; a member who
  left is re-approved on the same row (status moves back through `pending`).
- `ck_member_decision`: when `status IN ('active','rejected','suspended')`,
  `decided_by_user_id` and `decided_at` are set.
- `ck_member_active`: `status <> 'active' OR joined_at IS NOT NULL`.
- `ck_member_left`: `status <> 'left' OR left_at IS NOT NULL`.
- `ck_member_order`: `decided_at IS NULL OR decided_at >= requested_at`.

**Rules (U7)**

- Membership approval is separate from organisation verification.
- Access is granted only for `active` memberships; `pending`, `rejected` and `suspended`
  members have no organisation-scoped access.
- Users operate within a **selected organisation context** — an application-level choice of one
  of their active memberships (TQ4, approved: application-level state only, **no** `users`
  column). The backend independently verifies the authenticated user's membership,
  organisation context, role and permissions on **every relevant request**; the frontend
  selection is never trusted alone.
- Membership changes (approve, reject, suspend, leave) are written to `activity_logs`.

**Member roles (TQ3, approved 2 December 2026)**

| Role | Responsibilities and permissions |
| --- | --- |
| `owner` | Full organisation control: membership decisions, organisation profile, verification documents, organisation listings/demands/claims; controls ownership transfer |
| `manager` | Day-to-day management: membership approval (not of owners), profile edits, organisation listings, demands and claims |
| `staff` | Operational access: listings and demands on behalf of the organisation, claim participation |

- Every organisation retains **at least one active owner**; the last active owner cannot be
  removed, suspended or demoted.
- **Ownership transfer is controlled:** an explicit transfer by an active owner to an existing
  active member of that organisation, recorded in `activity_logs`; the organisation is never
  without an active owner during the transition.

**Indexes:** `(organisation_id, status)`, `(user_id, status)`, `(status, requested_at)` for the
approval queue.

**RLS:** own row readable; organisation roster readable by active members of that
organisation; create/update of decision fields restricted to owners/managers of that
organisation and admins, via the service; leaving is a member self-action.

---

## 5. `organisation_documents`

**Purpose:** Private verification evidence uploaded by an organisation and reviewed by an
admin. Files live in a private bucket; only metadata is stored here.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `organisation_id` | `uuid` | FK → `organisations.id` | NOT NULL | — | `ON DELETE RESTRICT`; evidence is historical |
| `document_type` | `text` | — | NOT NULL | — | `CHECK IN ('registration','tax','license','other')` |
| `storage_path` | `text` | — | NOT NULL | — | Private bucket object path |
| `file_name` | `text` | — | NOT NULL | — | Display name |
| `mime_type` | `text` | — | NULL | — | `CHECK IN ('application/pdf','image/jpeg','image/png')` |
| `uploaded_by_user_id` | `uuid` | FK → `users.id` | NOT NULL | — | `ON DELETE RESTRICT` |
| `review_status` | `document_review_status` | — | NOT NULL | `'pending'` | `pending`, `approved`, `rejected` |
| `reviewed_by_user_id` | `uuid` | FK → `users.id` | NULL | — | Admin reviewer; `ON DELETE RESTRICT` — a completed review must keep its reviewer |
| `reviewed_at` | `timestamptz` | — | NULL | — | — |
| `review_note` | `text` | — | NULL | — | Required when rejected |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |

**Constraints:** `uq_org_document_path (organisation_id, storage_path)`;
`ck_doc_review_fields` (approved/rejected require reviewer and time);
`ck_doc_rejection_note`; `ck_doc_reviewed_after_created`.

**Indexes:** `(organisation_id, review_status)`, `(reviewed_by_user_id)`.

**RLS:** owning organisation's active members and admins only; never public; signed URLs.

---

## 6. `listings`

**Purpose:** Core food-offer record (UML `Donation`, SRS `Listing`). Food identity, inventory
counters, safety evidence, pickup details, draft/publish gates, lifecycle status (U10) and
review status (U10).

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `donor_user_id` | `uuid` | FK → `users.id` | NOT NULL | — | Accountable donor (may be an individual, U6/U18); `ON DELETE RESTRICT` |
| `organisation_id` | `uuid` | FK → `organisations.id` | NULL | — | Optional business/charity; `ON DELETE RESTRICT` |
| `parent_listing_id` | `uuid` | FK → `listings.id` | NULL | — | Remainder lineage (SRS UC-11 A1); `ON DELETE RESTRICT` |
| `title` | `text` | — | NULL (draft-nullable) | — | Required on submit; 2–120 characters |
| `description` | `text` | — | NULL | — | `<= 2000` characters |
| `category` | `text` | — | NULL (draft-nullable) | — | Food type (U3): `cooked_meals, bakery, packaged, raw_produce, beverages` |
| `quantity_total` | `numeric(10,2)` | — | NULL (draft-nullable) | — | `> 0` when present; required on submit |
| `quantity_unit` | `text` | — | NULL (draft-nullable) | — | U5 list: `kg, g, litre, ml, pieces, packs, boxes, bags, trays` |
| `total_weight_kg` | `numeric(10,3)` | — | NULL | — | Optional (U5); see `ck_listing_unit_kg` |
| `reserved_quantity` | `numeric(10,2)` | — | NOT NULL | `0` | Cache: active claim hold; `>= 0` |
| `collected_quantity` | `numeric(10,2)` | — | NOT NULL | `0` | Cache: completed collected; `>= 0` |
| `available_quantity` | `numeric(10,2)` | — | NOT NULL (generated) | — | Generated; never written |
| `storage_condition` | `text` | — | NULL (draft-nullable) | — | U3: `ambient, hot_holding, refrigerated, frozen` |
| `temperature_c` | `numeric(5,2)` | — | NULL | — | `BETWEEN -40 AND 120` when present |
| `temperature_checked_at` | `timestamptz` | — | NULL | — | Paired with `temperature_c` |
| `allergens` | `text[]` | — | NOT NULL | `'{}'` | Empty in draft; declared on submit; `{"None"}` valid |
| `food_safety_declared` | `boolean` | — | NOT NULL | `false` | Must be true on submit |
| `prepared_at` | `timestamptz` | — | NULL (draft-nullable) | — | — |
| `rule_safe_until` | `timestamptz` | — | NULL (draft-nullable) | — | Rule-based safety limit |
| `safe_until` | `timestamptz` | — | NULL (draft-nullable) | — | `min(rule_safe_until, AI estimate)`; AI never extends (U3) |
| `pickup_start` | `timestamptz` | — | NULL (draft-nullable) | — | Window opens |
| `pickup_end` | `timestamptz` | — | NULL (draft-nullable) | — | Window closes; `<= safe_until` |
| `pickup_address` | `text` | — | NULL (draft-nullable) | — | Exact address; hidden before claim |
| `pickup_location` | `geography(Point,4326)` | — | NULL | — | Coordinates for matching |
| `pickup_instructions` | `text` | — | NULL | — | Gate/entrance notes |
| `transport_notes` | `text` | — | NULL | — | Transport and cold-chain notes |
| `status` | `listing_status` | — | NOT NULL | `'draft'` | `draft, published, expired, cancelled` (U10) |
| `review_status` | `review_status` | — | NOT NULL | `'pending'` | `pending, approved, rejected` (U10) |
| `reviewed_by_user_id` | `uuid` | FK → `users.id` | NULL | — | Admin; `ON DELETE RESTRICT` (`ck_listing_review_fields`) |
| `reviewed_at` | `timestamptz` | — | NULL | — | — |
| `rejection_reason` | `text` | — | NULL | — | Required when `rejected` (U10) |
| `submitted_at` | `timestamptz` | — | NULL | — | Completeness gate |
| `published_at` | `timestamptz` | — | NULL | — | Public availability gate |
| `cancelled_at` | `timestamptz` | — | NULL | — | — |
| `cancellation_reason` | `text` | — | NULL | — | Required when cancelled |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | — | NOT NULL | `now()` | Trigger-maintained |

**Generated availability**

```sql
available_quantity numeric(10,2)
  GENERATED ALWAYS AS (
    CASE
      WHEN status <> 'published' OR review_status <> 'approved'
        THEN 0
      ELSE COALESCE(quantity_total, 0) - reserved_quantity - collected_quantity
    END
  ) STORED
```

**Constraints**

- `ck_listing_quantities`:
  `(quantity_total IS NULL OR quantity_total > 0)`,
  `reserved_quantity >= 0`, `collected_quantity >= 0`,
  `(quantity_total IS NOT NULL OR (reserved_quantity = 0 AND collected_quantity = 0))`,
  `(quantity_total IS NULL OR reserved_quantity + collected_quantity <= quantity_total)`.
- `ck_listing_draft_gate`:
  `status <> 'draft' OR (submitted_at IS NULL AND published_at IS NULL)`.
- `ck_listing_submitted_required`:
  `submitted_at IS NULL OR (title IS NOT NULL AND char_length(title) BETWEEN 2 AND 120
   AND category IS NOT NULL AND quantity_total IS NOT NULL AND quantity_total > 0
   AND quantity_unit IS NOT NULL AND storage_condition IS NOT NULL
   AND allergens IS NOT NULL AND cardinality(allergens) >= 1
   AND food_safety_declared
   AND prepared_at IS NOT NULL AND rule_safe_until IS NOT NULL AND safe_until IS NOT NULL
   AND pickup_start IS NOT NULL AND pickup_end IS NOT NULL AND pickup_address IS NOT NULL)`.
- `ck_listing_unit`: `quantity_unit IS NULL OR quantity_unit IN
  ('kg','g','litre','ml','pieces','packs','boxes','bags','trays')` (U5).
- `ck_listing_unit_kg` (U5): `quantity_unit <> 'kg' OR total_weight_kg IS NULL
   OR (quantity_total IS NOT NULL AND total_weight_kg = quantity_total)` — avoids a second,
  conflicting weight value when the listing unit is already kg.
- `ck_listing_safe_window`, `ck_listing_pickup_window`: as in the ERD §5 summary.
- `ck_listing_cold_chain` (U3):
  `status <> 'published' OR storage_condition NOT IN ('refrigerated','frozen')
   OR (temperature_c IS NOT NULL AND temperature_checked_at IS NOT NULL)`.
  A cold-chain listing without temperature evidence can sit in `draft` with
  `review_status = 'pending'`, but can never be `published`.
- `ck_listing_temp_pair`, `ck_listing_temp_range`, `ck_listing_allergens`,
  `ck_listing_weight` (`total_weight_kg IS NULL OR total_weight_kg > 0`).
- `ck_listing_publish` (U10):
  `status <> 'published' OR (review_status = 'approved' AND submitted_at IS NOT NULL
   AND published_at IS NOT NULL AND food_safety_declared)`.
- `ck_listing_review_pending`:
  `review_status <> 'pending' OR (submitted_at IS NOT NULL AND published_at IS NULL)`.
- `ck_listing_rejected` (U10):
  `review_status <> 'rejected' OR (rejection_reason IS NOT NULL
   AND reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL AND status = 'draft')`.
- `ck_listing_cancelled`:
  `status <> 'cancelled' OR (cancelled_at IS NOT NULL AND cancellation_reason IS NOT NULL)`.
- `ck_listing_published_after_submitted`:
  `published_at IS NULL OR (submitted_at IS NOT NULL AND published_at >= submitted_at)`.
- `ck_listing_review_fields`:
  `review_status NOT IN ('approved','rejected')
   OR (reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL)` — a completed review
  must keep its reviewer, which is why that FK is `RESTRICT`.
- `ck_listing_parent`: `parent_listing_id IS NULL OR parent_listing_id <> id`.
- Photo count (0–3, at least 1 to publish) is service-enforced; a table `CHECK` cannot count
  child rows.

**Remainder listings (SRS UC-11 A1):** created by the completion service with
`parent_listing_id` set, `quantity_total = remainder` and inherited safety/pickup data. The
remainder inherits the parent's approved review **only conditionally** (TQ2, approved): the
original listing was approved, the remaining food is still valid and safe, the required
storage conditions have been maintained and no unresolved safety issue exists. When any
condition cannot be established, the remainder listing is created unpublished (`draft`,
`review_status = 'pending'`) and receives the appropriate review. The original listing is
then closed as `cancelled` with a **system-generated** reason (TQ1, approved); completed
claim history and the lineage survive through `parent_listing_id`.

**Indexes:** browse `(status, review_status, safe_until)`; donor `(donor_user_id, created_at DESC)`;
organisation `(organisation_id, created_at DESC)`; `(category)`; GIST `(pickup_location)`;
review queue `(review_status, submitted_at)`; drafts partial `(submitted_at) WHERE submitted_at IS NULL`;
`(parent_listing_id)`.

**RLS:** drafts owner/admin only; recipients browse published+approved+safe listings only;
counters/status/review fields service-written.

---

## 7. `listing_photos`

**Purpose:** Photos per listing (UML `FoodPhoto`, SRS `ListingPhoto`); private bucket.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `listing_id` | `uuid` | FK → `listings.id` | NOT NULL | — | `ON DELETE CASCADE` |
| `storage_path` | `text` | — | NOT NULL | — | Private bucket path |
| `caption` | `text` | — | NULL | — | `<= 200` characters |
| `sort_order` | `smallint` | — | NOT NULL | `0` | `BETWEEN 0 AND 2`; max 3 photos (SRS) |
| `uploaded_by_user_id` | `uuid` | FK → `users.id` | NOT NULL | — | `ON DELETE RESTRICT` |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |

**Constraints:** `uq_listing_photo_order (listing_id, sort_order)`;
`uq_listing_photo_path (listing_id, storage_path)`; `ck_listing_photo_order`.

**Rules:** maximum **3** photos per listing (SRS M-02/UC-03); a draft may have 0; publication
requires at least 1. TQ7 (approved) fixes the maximum at **3**, to be enforced consistently
by frontend and backend during the integration phase — a future integration task, not a
completed code change and not a database change.

**RLS:** readable exactly with the parent listing's visibility; upload/replace by the owner
before any claim.

---

## 8. `ai_assessments`

**Purpose:** Append-only rule/AI/admin risk assessments with explainability (SRS §4.4).

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `listing_id` | `uuid` | FK → `listings.id` | NOT NULL | — | `ON DELETE CASCADE` |
| `source` | `assessment_source` | — | NOT NULL | — | `rules`, `ai`, `admin` |
| `risk_score` | `smallint` | — | NOT NULL | — | `BETWEEN 0 AND 100` |
| `risk_level` | `risk_level` | — | NOT NULL | — | Must agree with the score |
| `confidence` | `numeric(3,2)` | — | NULL | — | `BETWEEN 0 AND 1` |
| `reasons` | `jsonb` | — | NOT NULL | `'[]'::jsonb` | Array; explainability |
| `model_name` | `text` | — | NULL | — | Required when `source = 'ai'` |
| `model_version` | `text` | — | NULL | — | Model/rule version |
| `estimated_safe_until` | `timestamptz` | — | NULL | — | AI estimate |
| `final_safe_until` | `timestamptz` | — | NULL | — | `<= estimated/rule limit` — AI never extends (U3) |
| `is_current` | `boolean` | — | NOT NULL | `true` | One current row per listing |
| `assessed_by_user_id` | `uuid` | FK → `users.id` | NULL | — | Admin override; `ON DELETE RESTRICT` (`ck_ai_admin_actor`) |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |

**Constraints:** `ck_ai_risk_level` (score/level agreement);
`ck_ai_confidence`; `ck_ai_model_name`; `ck_ai_admin_actor`;
`ck_ai_final_safe` (AI may only shorten, U3);
`uq_ai_current` partial unique `(listing_id) WHERE is_current`.

**Rules:** append-only; inserting a new current row clears the previous `is_current` in the
same transaction; risk 67–100 blocks publication (service); ordinary users never edit history.

**RLS:** admin all; donor sees own listing summaries; recipient sees the current risk summary
via the API only; service inserts.

---

## 9. `demands`

**Purpose:** Recipient food requests (SRS-only entity). Individuals may post demands without
an organisation (U18).

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `recipient_user_id` | `uuid` | FK → `users.id` | NOT NULL | — | `ON DELETE RESTRICT` |
| `organisation_id` | `uuid` | FK → `organisations.id` | NULL | — | `ON DELETE RESTRICT`; nullable for individuals (U18) |
| `title` | `text` | — | NOT NULL | — | `2–120` characters |
| `description` | `text` | — | NULL | — | `<= 1000` |
| `category` | `text` | — | NULL | — | Same U3 list; `NULL` means any |
| `quantity_needed` | `numeric(10,2)` | — | NOT NULL | — | `> 0` |
| `unit` | `text` | — | NOT NULL | — | Same U5 unit list |
| `urgency` | `urgency_level` | — | NOT NULL | `'normal'` | — |
| `dietary_needs` | `text[]` | — | NOT NULL | `'{}'` | Empty means no restriction |
| `transport_notes` | `text` | — | NULL | — | — |
| `pickup_location` | `geography(Point,4326)` | — | NULL | — | — |
| `address_text` | `text` | — | NULL | — | Area description |
| `needed_by` | `timestamptz` | — | NULL | — | `> created_at` |
| `status` | `demand_status` | — | NOT NULL | `'open'` | `open, matched, fulfilled, closed, expired` |
| `expires_at` | `timestamptz` | — | NOT NULL | `now() + interval '24 hours'` | SRS UC-06 |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | — | NOT NULL | `now()` | Trigger-maintained |

**Constraints:** `ck_demand_quantity`, `ck_demand_expiry`, `ck_demand_needed_by`,
`ck_demand_category`, `ck_demand_unit`. Max 3 open demands per recipient is a service rule
(configurable).

**RLS:** own recipient and admins; matching service reads; no donor table access.

---

## 10. `matches`

**Purpose:** Explainable donor–recipient suggestions (U8/U15). A match is a suggestion only —
**AI never reserves food automatically**.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `listing_id` | `uuid` | FK → `listings.id` | NOT NULL | — | `ON DELETE RESTRICT`; history |
| `demand_id` | `uuid` | FK → `demands.id` | NULL | — | `ON DELETE SET NULL`; browse-only matching |
| `recipient_user_id` | `uuid` | FK → `users.id` | NOT NULL | — | `ON DELETE RESTRICT` |
| `score` | `numeric(5,2)` | — | NOT NULL | — | `BETWEEN 0 AND 100`; service suggests `>= 50` |
| `distance_km` | `numeric(8,2)` | — | NULL | — | `>= 0` |
| `eta_minutes` | `integer` | — | NULL | — | `>= 0` |
| `score_breakdown` | `jsonb` | — | NOT NULL | `'{}'::jsonb` | Object: food/distance/urgency/capacity |
| `status` | `match_status` | — | NOT NULL | `'suggested'` | `suggested, accepted, declined, expired` |
| `decline_reason` | `text` | — | NULL | — | Required when declined |
| `expires_at` | `timestamptz` | — | NOT NULL | — | 10–15 minutes (SRS UC-08) |
| `responded_at` | `timestamptz` | — | NULL | — | Set on accept/decline |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |

**Constraints:** `ck_match_score`, `ck_match_distance`, `ck_match_eta`, `ck_match_expiry`,
`ck_match_response`, `ck_match_decline_reason`;
`uq_match_suggested` partial unique `(listing_id) WHERE status = 'suggested'` — **one active
suggestion per listing** (U15). Rejected/expired/invalid suggestions are replaced by a new row;
history is preserved.

**RLS:** recipient own; admin all; matching service creates/expires; no donor access.

---

## 11. `claims`

**Purpose:** Reservation hold and handover record (UML `Reservation`, SRS `Claim`). One active
reservation per listing (U1); provisional hold with 15-minute expiry (U2); completion records
actual collected quantity, weight and time (U9/U14); hashed single-use pickup token (U16);
audited admin override (U17).

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `listing_id` | `uuid` | FK → `listings.id` | NOT NULL | — | `ON DELETE RESTRICT` |
| `recipient_user_id` | `uuid` | FK → `users.id` | NOT NULL | — | `ON DELETE RESTRICT` |
| `recipient_organisation_id` | `uuid` | FK → `organisations.id` | NULL | — | `ON DELETE RESTRICT`; nullable for individuals (U18) |
| `donor_organisation_id` | `uuid` | FK → `organisations.id` | NULL | — | `ON DELETE RESTRICT`; snapshot at claim time (U13) |
| `recipient_organisation_name` | `text` | — | NULL | — | Display snapshot (U13) |
| `donor_organisation_name` | `text` | — | NULL | — | Display snapshot (U13) |
| `match_id` | `uuid` | FK → `matches.id`, UK | NULL | — | `ON DELETE RESTRICT`; null for direct claims (U8) |
| `quantity_reserved` | `numeric(10,2)` | — | NOT NULL | — | `> 0`; the hold |
| `quantity_collected` | `numeric(10,2)` | — | NULL | — | `0 < collected <= reserved` (U9) |
| `collected_weight_kg` | `numeric(10,3)` | — | NULL | — | Nullable actual weight (U14); never guessed |
| `status` | `claim_status` | — | NOT NULL | `'provisional'` | Lifecycle below |
| `pickup_code_hash` | `text` | UK (partial) | NULL | — | HMAC-SHA-256 keyed hash; no plaintext (U16) |
| `pickup_code_issued_at` | `timestamptz` | — | NULL | — | — |
| `pickup_code_expires_at` | `timestamptz` | — | NULL | — | — |
| `pickup_code_used_at` | `timestamptz` | — | NULL | — | **NULL means unused** (U16) |
| `pickup_code_attempts` | `smallint` | — | NOT NULL | `0` | Failed attempts; `>= 0` |
| `pickup_code_last_attempt_at` | `timestamptz` | — | NULL | — | — |
| `reserved_at` | `timestamptz` | — | NOT NULL | `now()` | Hold start |
| `expires_at` | `timestamptz` | — | NOT NULL | — | 15 minutes while `provisional` (U1); extended on confirmation |
| `on_the_way_at` | `timestamptz` | — | NULL | — | — |
| `recipient_confirmed_at` | `timestamptz` | — | NULL | — | Handover confirmation |
| `donor_confirmed_at` | `timestamptz` | — | NULL | — | Handover confirmation |
| `collected_at` | `timestamptz` | — | NULL | — | **Collection time** (U9) |
| `admin_override_by_user_id` | `uuid` | FK → `users.id` | NULL | — | `ON DELETE RESTRICT` (U17) |
| `admin_override_at` | `timestamptz` | — | NULL | — | — |
| `admin_override_reason` | `text` | — | NULL | — | **Mandatory with an override** (U17) |
| `cancelled_at` | `timestamptz` | — | NULL | — | — |
| `cancellation_reason` | `text` | — | NULL | — | Required when cancelled |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | — | NOT NULL | `now()` | Trigger-maintained |

**Constraints**

- `ck_claim_quantity`:
  `quantity_reserved > 0` and `(quantity_collected IS NULL OR
   (quantity_collected > 0 AND quantity_collected <= quantity_reserved))`.
- `ck_claim_expiry`: `expires_at > reserved_at`.
- `ck_claim_completion` (U9): `status <> 'completed' OR (quantity_collected IS NOT NULL
   AND quantity_collected > 0 AND collected_at IS NOT NULL
   AND recipient_confirmed_at IS NOT NULL AND donor_confirmed_at IS NOT NULL)`.
- `ck_claim_cancelled`: `status <> 'cancelled' OR (cancelled_at IS NOT NULL
   AND cancellation_reason IS NOT NULL)`.
- `ck_claim_pickup_code` (U16): `pickup_code_hash IS NULL OR (char_length >= 32
   AND pickup_code_issued_at IS NOT NULL AND pickup_code_expires_at IS NOT NULL
   AND pickup_code_expires_at > pickup_code_issued_at
   AND (pickup_code_used_at IS NULL OR pickup_code_used_at <= pickup_code_expires_at))`.
- `ck_claim_code_used`, `ck_claim_attempts`, `ck_claim_weight` (`> 0` when present).
- `ck_claim_recipient_org` / `ck_claim_donor_org`: organisation id and name snapshot are both
  null or both set.
- `ck_claim_override` (U17): `(admin_override_at IS NULL) = (admin_override_by_user_id IS NULL)`
  and `admin_override_at IS NULL OR admin_override_reason IS NOT NULL`.
- `uq_claim_pickup_code_hash` partial unique where hash is not null.
- `uq_claim_match`: `UNIQUE (match_id)` — one claim per match (U8).
- `uq_active_claim_listing` partial unique
  `(listing_id) WHERE status IN ('provisional','reserved','on_the_way','awaiting_confirmation')`
  — **only one active reservation per listing** (U1).
- Max 3 active claims per recipient is a service rule (configurable).
- `completed`, `cancelled`, `expired` are terminal.

**Status lifecycle (U1/U2/U9)**

```text
provisional → reserved → on_the_way → awaiting_confirmation → completed
      │           │            │               │
      └───────────┴────────────┴───────────────┴──→ cancelled / expired
```

- `provisional`: quantity held immediately; expires after `claim_hold_minutes` (15); the timer
  applies only in this state.
- `reserved`: confirmed in time; expiry extends to `pickup_end + pickup_grace_minutes`;
  no quantity change, no second claim (U2).
- `on_the_way` / `awaiting_confirmation`: collection progress; no quantity change.
- `completed`: `collected_at` set, actual collected quantity/weight recorded; terminal; counts
  toward impact (U4).
- `cancelled` / `expired`: terminal; the hold is released exactly once.

**Hashing note (U16):** a plain unsalted SHA-256 is insufficient for a short code. The design
stores `HMAC-SHA256(token, server_secret)`; the secret lives in server environment/secret
management outside the database and repository; verification is constant-time and scoped to
the claim; the hash is never returned by an API.

**Secret management (TQ6, approved 2 December 2026):** local development keeps the secret in
`.env` (excluded from Git); production uses managed secret storage. The secret is
**server-side only** — never stored in the database, never in the frontend, never committed;
secrets and pickup codes are never logged. Rotation is controlled and audited
(`activity_logs`): rotating the secret invalidates existing unverified pickup-code hashes, so
affected claims must rotate their codes; rotation is scheduled and announced, never silent.

**Indexes:** partial unique hash; unique match; **partial unique active claim**;
`(listing_id, status)`; `(recipient_user_id, created_at DESC)`;
`(recipient_organisation_id, created_at DESC)`; `(donor_organisation_id, created_at DESC)`;
`(status, expires_at)`; partial `(collected_at) WHERE status = 'completed'` for impact.

**RLS:** recipient own; donor claims on own listings; organisation members scoped by active
membership (U7); admin all; transitions and counters service-only.

---

## 12. `notifications`

**Purpose:** One message per user per event. In-app is the primary channel; email is secondary
(U12). Email delivery tracking lives in `email_deliveries`, not here.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `user_id` | `uuid` | FK → `users.id` | NOT NULL | — | `ON DELETE CASCADE` |
| `type` | `text` | — | NOT NULL | — | `CHECK IN ('listing','claim','match','verification','system')` |
| `title` | `text` | — | NOT NULL | — | `1–120` characters |
| `body` | `text` | — | NOT NULL | — | `<= 2000` |
| `channel` | `notification_channel` | — | NOT NULL | `'in_app'` | `in_app`, `email` (U12) |
| `related_entity_type` | `text` | — | NULL | — | Polymorphic, validated by the service |
| `related_entity_id` | `uuid` | — | NULL | — | Both related columns null or both set |
| `is_read` | `boolean` | — | NOT NULL | `false` | — |
| `read_at` | `timestamptz` | — | NULL | — | Set with `is_read` |
| `sent_at` | `timestamptz` | — | NULL | — | — |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |

**Constraints:** `ck_notification_read`; `ck_notification_related`; title/body length.
Retention: delete rows older than `notification_retention_days` (30) with a scheduled job.

**Rules (U12):** the in-app record always exists; failed email delivery never removes it;
retries never create duplicate notifications; important in-app notifications remain
available regardless of the user's email preference.

**Indexes:** `(user_id, is_read, created_at DESC)`, `(created_at)`.

**RLS:** own rows only; service creates; own mark-read only.

---

## 13. `email_deliveries`

**Purpose:** Email delivery status and safe retries for the email copy of a notification,
tracked **separately** from notification records (U12). This table is the technical-design
consequence of approved U12, not a new team decision.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `notification_id` | `uuid` | FK → `notifications.id` | NOT NULL | — | `ON DELETE CASCADE`; one email delivery per notification |
| `status` | `email_delivery_status` | — | NOT NULL | `'queued'` | `queued, sent, failed, superseded` |
| `provider` | `text` | — | NULL | — | Email provider identifier; **Resend** in V1 (TQ9 approved); the schema stays **provider-neutral** |
| `provider_message_id` | `text` | — | NULL | — | Provider's message id for tracing |
| `attempts` | `smallint` | — | NOT NULL | `0` | `>= 0`; bounded by `platform_settings.email_max_retries` |
| `last_error` | `text` | — | NULL | — | Required when `failed` |
| `queued_at` | `timestamptz` | — | NOT NULL | `now()` | — |
| `sent_at` | `timestamptz` | — | NULL | — | Set when `sent` |
| `next_retry_at` | `timestamptz` | — | NULL | — | Backoff time while retrying |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | — | NOT NULL | `now()` | Trigger-maintained |

**Constraints**

- `uq_email_delivery_notification`: `UNIQUE (notification_id)` — one delivery row per
  notification; **retries update this row and never create a duplicate notification** (U12).
- `ck_email_delivery`: `status <> 'sent' OR sent_at IS NOT NULL`;
  `status <> 'failed' OR last_error IS NOT NULL`;
  `status = 'queued' OR status = 'failed' OR next_retry_at IS NULL`.

**Rules:** `superseded` marks a delivery abandoned (e.g., the notification was superseded or
the user disabled email); the in-app record is unaffected.

**Retention and provider (TQ9, approved 2 December 2026):** delivery rows are deleted after
**30 days** by a scheduled job, aligned with `notification_retention_days`; in-app
notifications are preserved **regardless of email delivery failure**; the provider is
**Resend** in V1 while the design remains provider-neutral — safe retries update the same
row and never create duplicate notifications (U12).

**Indexes:** `(status, next_retry_at)` for the retry worker; `(queued_at)`.

**RLS:** user sees own deliveries only via the API; the delivery worker (trusted service)
updates status; admins read for support.

---

## 14. `activity_logs`

**Purpose:** Append-only audit trail (UML `ActivityLog`). Answers "who approved, rejected,
overrode or changed this?" — including admin overrides (U17) and membership decisions (U7).

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | PK | NOT NULL | `gen_random_uuid()` | — |
| `actor_user_id` | `uuid` | FK → `users.id` | NULL | — | Null for system jobs; `ON DELETE SET NULL` |
| `actor_role` | `user_role` | — | NULL | — | Role snapshot at action time |
| `action` | `text` | — | NOT NULL | — | `domain.entity.verb`, e.g. `claim.admin_override` |
| `entity_type` | `text` | — | NOT NULL | — | `listing, claim, organisation, member, user, match, setting` |
| `entity_id` | `uuid` | — | NULL | — | Polymorphic |
| `details` | `jsonb` | — | NOT NULL | `'{}'::jsonb` | Object; reason/before-after; never secrets or tokens |
| `ip_address` | `inet` | — | NULL | — | Optional |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |

**Rules:** append-only; no `UPDATE`/`DELETE` for ordinary users; service/admin insert only;
`action` 3–120 characters; `details` must be a JSON object.

**Indexes:** `(created_at DESC)`, `(actor_user_id, created_at DESC)`,
`(entity_type, entity_id, created_at DESC)`.

**RLS:** admin read; service insert; no user update/delete.

---

## 15. `platform_settings`

**Purpose:** One row of configurable parameters; prevents magic numbers.

| Column | Type | Key | Null | Default | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `smallint` | PK | NOT NULL | `1` | `CHECK (id = 1)` |
| `kg_per_meal` | `numeric(6,3)` | — | NOT NULL | `0.4` | `> 0`; documented conversion (U4) |
| `claim_hold_minutes` | `smallint` | — | NOT NULL | `15` | `1–60`; provisional timer (U1) |
| `pickup_grace_minutes` | `smallint` | — | NOT NULL | `15` | `0–120` |
| `max_photos_per_listing` | `smallint` | — | NOT NULL | `3` | `1–3` (SRS) |
| `draft_retention_hours` | `smallint` | — | NOT NULL | `24` | `> 0` |
| `default_match_radius_km` | `numeric(6,2)` | — | NOT NULL | `5` | `> 0` |
| `match_min_score` | `numeric(5,2)` | — | NOT NULL | `50` | `0–100` |
| `match_expiry_minutes` | `smallint` | — | NOT NULL | `15` | `5–60` |
| `max_active_claims` | `smallint` | — | NOT NULL | `3` | `> 0` |
| `max_open_demands` | `smallint` | — | NOT NULL | `3` | `> 0` |
| `demand_expiry_hours` | `smallint` | — | NOT NULL | `24` | `> 0` |
| `notification_retention_days` | `smallint` | — | NOT NULL | `30` | `> 0` |
| `email_max_retries` | `smallint` | — | NOT NULL | `3` | `> 0`; U12 safe retries |
| `timezone` | `text` | — | NOT NULL | `'Asia/Dhaka'` | IANA name |
| `updated_by_user_id` | `uuid` | FK → `users.id` | NULL | — | `ON DELETE SET NULL` |
| `created_at` | `timestamptz` | — | NOT NULL | `now()` | — |
| `updated_at` | `timestamptz` | — | NOT NULL | `now()` | Trigger-maintained |

**Constraints:** `ck_settings_single_row`; positive-value checks; range checks as above.

**RLS:** admin update; authenticated users read a safe subset via the API; anonymous none.

---

## 16. `impact_stats` (read-only view, U4/U19)

**Purpose:** Impact reporting derived from **completed** claims. A normal view for V1; no
physical table (U19). Caching/materialization only if performance requires it later.

| Column | Type | Null | Meaning |
| --- | --- | --- | --- |
| `owner_user_id` | `uuid` | NULL | Donor or recipient user (by `owner_side`) |
| `owner_organisation_id` | `uuid` | NULL | Organisation snapshot for that side (U13) |
| `owner_side` | `text` | NOT NULL | `'donor'` or `'recipient'` |
| `period_month` | `date` | NOT NULL | First day of the month of `collected_at` |
| `pickups` | `bigint` | NOT NULL | **All** completed claims, including unknown weight (U4) |
| `pickups_with_known_weight` | `bigint` | NOT NULL | Completed claims with non-null `collected_weight_kg` |
| `pickups_with_unknown_weight` | `bigint` | NOT NULL | Completed claims with null `collected_weight_kg` |
| `kg_rescued` | `numeric` | NULL | Sum of **known actual collected** weights only (U14); null if all unknown |
| `meals_saved` | `numeric` | NULL | `kg_rescued / platform_settings.kg_per_meal`; null without valid kg |
| `computed_at` | `timestamptz` | NOT NULL | Query time |

**Rules (U4/U14/U19)**

- Only `claims.status = 'completed'` with `collected_at IS NOT NULL` count; cancelled and
  expired claims are excluded.
- `pickups = count(*)` — never filtered by weight.
- `kg_rescued = sum(collected_weight_kg)` — the original listing weight is never a substitute.
- Unknown weight is distinct from zero weight; a known zero is invalid for a completed pickup.
- One claim contributes one pickup per owner side; platform totals query `claims` directly,
  never the sum of donor + recipient rows.
- No join to `matches` or `demands`, so no row multiplication.
- The view has no PK and no FK; ownership columns are derived.

**Supporting indexes:** `claims(status, collected_at)`; partial
`claims(collected_at) WHERE status = 'completed'`.

**RLS:** owner or admin; read-only; backend-served in V1.

---

## 17. External `auth.users` (Supabase-managed)

| Column | Type | Key | Notes |
| --- | --- | --- | --- |
| `id` | `uuid` | PK | Referenced 1:1 by `public.users.id` |
| `email` | `text` | — | **The only email store (U11)**; login identifier |
| `encrypted_password` | `text` | — | Managed only by Supabase Auth; never read or copied |
| `email_confirmed_at` | `timestamptz` | — | Auth verification |
| `last_sign_in_at` | `timestamptz` | — | Mirrored to `users.last_login_at` if desired |
| `raw_user_meta_data` | `jsonb` | — | Optional signup metadata |

**Rules (U11):** do not duplicate the login email in `public.users`; the backend retrieves
email from Auth only after an authorization check; Supabase Auth owns verification and email
changes; no custom password/OTP/session tables; accounts with history are
deactivated/anonymised, and `public.users.id` uses `ON DELETE RESTRICT` to protect history.

---

## 18. Index summary

| Table | Indexes |
| --- | --- |
| `organisations` | `(verification_status)`, `(org_type)`, GIST `(location)`, `(lower(city))`, partial `(deactivated_at) WHERE deactivated_at IS NULL` |
| `users` | `(role, account_status)`, `(lower(full_name))` |
| `organisation_members` | `UNIQUE(user_id, organisation_id)`, `(organisation_id, status)`, `(user_id, status)`, `(status, requested_at)` |
| `organisation_documents` | `UNIQUE(organisation_id, storage_path)`, `(organisation_id, review_status)`, `(reviewed_by_user_id)` |
| `listings` | browse `(status, review_status, safe_until)`, `(donor_user_id, created_at DESC)`, `(organisation_id, created_at DESC)`, `(category)`, GIST `(pickup_location)`, review queue `(review_status, submitted_at)`, partial drafts `(submitted_at) WHERE submitted_at IS NULL`, `(parent_listing_id)` |
| `listing_photos` | `UNIQUE(listing_id, sort_order)`, `UNIQUE(listing_id, storage_path)` |
| `ai_assessments` | partial unique `(listing_id) WHERE is_current`, `(listing_id, created_at DESC)` |
| `demands` | `(status, expires_at)`, `(recipient_user_id, created_at DESC)`, `(organisation_id)`, GIST `(pickup_location)` |
| `matches` | partial unique `(listing_id) WHERE status='suggested'`, `(recipient_user_id, status, created_at DESC)`, `(listing_id, score DESC)`, `(demand_id)`, `(status, expires_at)` |
| `claims` | partial unique `(pickup_code_hash)`, `UNIQUE(match_id)`, **partial unique `(listing_id) WHERE status IN (active set)`**, `(listing_id, status)`, `(recipient_user_id, created_at DESC)`, org snapshots, `(status, expires_at)`, partial `(collected_at) WHERE status='completed'` |
| `notifications` | `(user_id, is_read, created_at DESC)`, `(created_at)` |
| `email_deliveries` | `UNIQUE(notification_id)`, `(status, next_retry_at)`, `(queued_at)` |
| `activity_logs` | `(created_at DESC)`, `(actor_user_id, created_at DESC)`, `(entity_type, entity_id, created_at DESC)` |
| `platform_settings` | PK only |

---

## 19. Constraint summary by table

| Table | Key constraints |
| --- | --- |
| `organisations` | `ck_org_verified_fields`, `ck_org_rejection_reason`, `ck_org_deactivation` |
| `users` | `ck_users_quiet_hours`, name/phone checks; role/status service-only |
| `organisation_members` | `uq_member`, `ck_member_decision`, `ck_member_active`, `ck_member_left`, `ck_member_order` |
| `organisation_documents` | `uq_org_document_path`, `ck_doc_review_fields`, `ck_doc_rejection_note` |
| `listings` | `ck_listing_quantities`, `ck_listing_draft_gate`, `ck_listing_submitted_required`, `ck_listing_unit`, `ck_listing_unit_kg`, `ck_listing_safe_window`, `ck_listing_pickup_window`, `ck_listing_cold_chain`, `ck_listing_allergens`, `ck_listing_publish`, `ck_listing_review_pending`, `ck_listing_rejected`, `ck_listing_parent` |
| `listing_photos` | `uq_listing_photo_order`, `uq_listing_photo_path`, `ck_listing_photo_order` |
| `ai_assessments` | `ck_ai_risk_level`, `ck_ai_confidence`, `ck_ai_final_safe`, `uq_ai_current` |
| `demands` | `ck_demand_quantity`, `ck_demand_expiry`, `ck_demand_needed_by`, `ck_demand_category`, `ck_demand_unit` |
| `matches` | `ck_match_score`, `ck_match_expiry`, `ck_match_response`, `uq_match_suggested` |
| `claims` | `ck_claim_quantity`, `ck_claim_expiry`, `ck_claim_completion`, `ck_claim_cancelled`, `ck_claim_pickup_code`, `ck_claim_override`, `uq_claim_pickup_code_hash`, `uq_claim_match`, `uq_active_claim_listing` |
| `notifications` | `ck_notification_read`, `ck_notification_related` |
| `email_deliveries` | `uq_email_delivery_notification`, `ck_email_delivery` |
| `activity_logs` | Append-only policy; JSON object `details` |
| `platform_settings` | `ck_settings_single_row`, positive/range checks |

---

## 20. RLS access rules (U20 — user-based)

Full matrix, role vocabulary and JWT propagation are in `DATABASE_DESIGN_DECISIONS.md` §17.
Dictionary-level summary:

| Table / view | Effective access (policy concepts) | Anonymous |
| --- | --- | --- |
| `users` | Own row; admins all; co-member basic profile via API only; role/status service-only | Deny |
| `organisations` | Verified public summary to authenticated; own organisation for active members; admin all | Deny |
| `organisation_documents` | Owning organisation's active members; admin | Deny |
| `organisation_members` | Own row; organisation roster for active members of that organisation; decisions by owners/managers/admins | Deny |
| `listings` | Donors own; recipients browse published+approved+safe; members org-scoped; admin all; drafts owner/admin only | Deny |
| `listing_photos` | Exactly with parent listing visibility | Deny |
| `ai_assessments` | Admin all; donor own summaries; recipient current summary via API; append-only | Deny |
| `demands` | Own; admin; matching service | Deny |
| `matches` | Recipient own; admin; service creates/expires | Deny |
| `claims` | Recipient own; donor on own listings; members org-scoped; admin all; transitions service-only | Deny |
| `notifications` | Own only | Deny |
| `email_deliveries` | Own via API; delivery worker updates; admin read | Deny |
| `activity_logs` | Admin read; service insert; no update/delete | Deny |
| `platform_settings` | Safe subset via API; admin update | Deny |
| `impact_stats` (view) | Own rows; admin all + platform totals | Deny |
| `auth.users` | Supabase Auth session only; never via PostgREST for clients | n/a |

**JWT propagation (U20):** ordinary user requests reach PostgreSQL with the **user's** JWT
context (`authenticated` role, `auth.uid()` available to policies) — via Supabase's data API
with the user's access token or a pooled connection that sets the request JWT claims per
transaction. The ordinary user-request path **never** switches to the service role. The
service role is reserved for tightly controlled trusted operations (expiry scheduler, email
dispatch, audited admin functions) with secrets kept server-side and every use written to
`activity_logs`.

**Mandatory rules**

1. Users cannot change their own role or account status; admin assignment is a trusted,
   audited process.
2. Ordinary users cannot write counters, statuses, `safe_until`, review or pickup-token fields.
3. Draft listings are private to owners and authorized admins.
4. Exact pickup address/phone only after an authorized claim.
5. Organisation documents stay private to the organisation and admins.
6. Users access only their own notifications.
7. Activity logs and AI assessment history are append-only for ordinary users.
8. Claim access follows donor/recipient ownership and approved membership context.
9. The service-role key never reaches the frontend.
10. Every admin override (U17) is recorded with actor, reason and timestamp.

---

## 21. Assumptions and technical questions

| Item | Status |
| --- | --- |
| U1–U20 | **Formally approved by the team (2 December 2026)** — reflected throughout |
| `email_deliveries` table | TECHNICAL DESIGN consequence of approved U12 |
| Member-role vocabulary (`owner/manager/staff`) | **Approved (TQ3, 2 December 2026)** — responsibilities, at-least-one-active-owner and controlled ownership transfer in §4 |
| Selected organisation context | **Approved (TQ4)** — application-level state only; backend verifies membership, context, role and permissions on every relevant request (§4) |
| Remainder-listing close state and inherited review | **Approved (TQ1/TQ2)** — `cancelled` with a system-generated reason; **conditional** review inheritance — see §6 |
| PostGIS availability | **Approved (TQ5)** — prefer PostGIS; verify availability in the actual Supabase project **before implementation**; spatial indexes where appropriate; Haversine fallback; not claimed enabled without project evidence |
| Pickup-code HMAC secret management | **Approved (TQ6)** — `.env` (local, Git-excluded) / managed secret storage (production); server-side only; controlled rotation (§11) |
| Frontend 4-photo limit | **Approved (TQ7)** — integration-phase correction to a 3-photo maximum, enforced by frontend and backend; database stays at 3 |
| SRS/UML PDF references | **Approved (TQ8)** — verified approved originals committed at `docs/references/` |
| Email provider and delivery retention | **Approved (TQ9)** — Resend; 30-day `email_deliveries` retention; provider-neutral schema (§13) |

Nothing in this data dictionary has been executed against a database.

---

*End of DATABASE_DATA_DICTIONARY.md*
