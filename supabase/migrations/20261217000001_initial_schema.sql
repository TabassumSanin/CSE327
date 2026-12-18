-- =============================================================================
-- CSE327 Smart Food Waste Exchange — 0001 initial schema
-- =============================================================================
-- Source of truth: backend/app/models/*.py (14 models, 15 metadata tables
-- including the external auth.users reference).
--
-- THIS FILE HAS NOT BEEN EXECUTED. Writing it authorizes nothing. Apply it
-- only through scripts/db_setup.sh against a database you are authorised to
-- change. Stage 4B.1 remains NOT CLOSED and A5/A6/A7 remain OPEN.
--
-- Deviations from the approved ORM, all deliberate and all recorded here:
--
--   1. ck_listing_draft_gate uses the RELAXED expression
--        status <> 'draft' OR published_at IS NULL
--      instead of the approved
--        status <> 'draft' OR (submitted_at IS NULL AND published_at IS NULL)
--      Approved by the Project Lead 2026-12-17. See
--      docs/database/DATABASE_DATA_DICTIONARY.md §23.1. The approved pair made
--      the documented draft lifecycle unsatisfiable: 'draft' + 'pending' was
--      unreachable. No other constraint was touched.
--
--   2. The ORM declares geography columns as the unqualified
--      'geography(Point,4326)'. This file writes the same unqualified type and
--      puts `extensions` on the search_path so it resolves to the PostGIS
--      installation verified under Stage 4B.1 D4 (3.3.7, schema `extensions`).
--      No schema qualification is baked into the column type.
--
--   3. auth.users is created with IF NOT EXISTS. On a Supabase project this is
--      a no-op and the table stays Supabase-managed. On a local PostgreSQL it
--      creates a minimal identity stub so the schema is runnable standalone.
--      See the U11 note below — this is a real divergence, not a silent one.
--
--   4. The auth.users stub is wrapped in a DO block that runs only when
--      auth.users does not exist. Added 2026-12-18 under TEST-ENV-03 session 2,
--      before this file was first applied.
--
--      The original CREATE TABLE IF NOT EXISTS auth.users needs CREATE on
--      schema auth before it can see that the table exists. On the Supabase
--      test project postgres holds only USAGE on auth, so the original would
--      fail.
--
--      The stub also gains nullable Auth columns so the Auth-compatible seed
--      runs locally. Behaviour on a local database is otherwise unchanged.
--
-- NOT INCLUDED, deliberately:
--   * No roles, no GRANT/REVOKE, no ALTER DEFAULT PRIVILEGES (A6/A6-D1/D-2).
--   * No RLS policies, no ENABLE ROW LEVEL SECURITY (A5/A7/A7-D1/D-3, DEC-1).
--     Every table created here is therefore UNPROTECTED until A5/A6/A7 land.
--   * No ck_ai_risk_level (D2 thresholds are provisional policy only).
--   * No app_admin_entitlements table (DEC-1 unresolved).
-- =============================================================================

BEGIN;

SET LOCAL search_path = public, extensions;

-- -----------------------------------------------------------------------------
-- Extensions
-- -----------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- -----------------------------------------------------------------------------
-- Enum types (16)
-- -----------------------------------------------------------------------------
CREATE TYPE user_role AS ENUM ('donor', 'recipient', 'admin');
CREATE TYPE account_status AS ENUM ('active', 'suspended', 'deactivated');
CREATE TYPE org_verification_status AS ENUM (
  'pending', 'under_review', 'verified', 'rejected', 'changes_requested'
);
CREATE TYPE document_review_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE member_role AS ENUM ('owner', 'manager', 'staff');
CREATE TYPE membership_status AS ENUM (
  'pending', 'active', 'rejected', 'suspended', 'left'
);
CREATE TYPE listing_status AS ENUM ('draft', 'published', 'expired', 'cancelled');
CREATE TYPE review_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE assessment_source AS ENUM ('rules', 'ai', 'admin');
CREATE TYPE risk_level AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE demand_status AS ENUM ('open', 'matched', 'fulfilled', 'closed', 'expired');
CREATE TYPE urgency_level AS ENUM ('low', 'normal', 'high', 'urgent');
CREATE TYPE match_status AS ENUM ('suggested', 'accepted', 'declined', 'expired');
CREATE TYPE claim_status AS ENUM (
  'provisional', 'reserved', 'on_the_way', 'awaiting_confirmation',
  'completed', 'cancelled', 'expired'
);
CREATE TYPE notification_channel AS ENUM ('in_app', 'email');
CREATE TYPE email_delivery_status AS ENUM ('queued', 'sent', 'failed', 'superseded');

-- -----------------------------------------------------------------------------
-- External auth.users
-- -----------------------------------------------------------------------------
-- U11 divergence, stated plainly: the approved design treats auth.users as
-- Supabase-managed and makes it the ONLY email store, with public.users
-- carrying no email column. Choosing custom Google OAuth instead of Supabase
-- Auth means no Supabase identity service exists, so on a local database this
-- stub becomes the identity store the sign-in path writes to.
--
-- On Supabase the IF NOT EXISTS makes this a no-op and the real auth.users is
-- left untouched. Do not treat the local stub as a production identity design.
--
-- Guarded (deviation 4): the schema and table are created only when
-- auth.users does not exist. On Supabase it exists, so nothing below runs and
-- no privilege on schema auth is needed.
--
-- The columns after created_at mirror nullable Supabase Auth columns that the
-- synthetic seed writes, so the same seed runs against this stub. They carry no
-- meaning locally.
DO $$
BEGIN
  IF to_regclass('auth.users') IS NULL THEN
    CREATE SCHEMA IF NOT EXISTS auth;

    CREATE TABLE auth.users (
      id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email                   text UNIQUE,
      email_confirmed_at      timestamptz,
      last_sign_in_at         timestamptz,
      created_at              timestamptz NOT NULL DEFAULT now(),
      instance_id             uuid,
      aud                     varchar(255),
      role                    varchar(255),
      encrypted_password      varchar(255),
      confirmation_token      varchar(255),
      recovery_token          varchar(255),
      email_change_token_new  varchar(255),
      email_change            varchar(255),
      raw_app_meta_data       jsonb,
      raw_user_meta_data      jsonb,
      is_super_admin          boolean,
      updated_at              timestamptz
    );
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- users
-- -----------------------------------------------------------------------------
CREATE TABLE users (
  id                 uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  full_name          text NOT NULL,
  phone              text,
  role               user_role NOT NULL DEFAULT 'recipient',
  account_status     account_status NOT NULL DEFAULT 'active',
  avatar_path        text,
  notify_email       boolean NOT NULL DEFAULT true,
  notify_in_app      boolean NOT NULL DEFAULT true,
  quiet_hours_start  time,
  quiet_hours_end    time,
  last_login_at      timestamptz,
  anonymised_at      timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT ck_users_name_length CHECK (char_length(full_name) BETWEEN 1 AND 120),
  CONSTRAINT ck_users_phone CHECK (phone IS NULL OR char_length(phone) BETWEEN 6 AND 25),
  CONSTRAINT ck_users_quiet_hours CHECK (
    (quiet_hours_start IS NULL) = (quiet_hours_end IS NULL)
  )
);

CREATE INDEX ix_users_role_account_status ON users (role, account_status);
CREATE INDEX ix_users_full_name_lower ON users (lower(full_name));

-- -----------------------------------------------------------------------------
-- organisations
-- -----------------------------------------------------------------------------
CREATE TABLE organisations (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                   text NOT NULL,
  org_type               text NOT NULL,
  registration_number    text,
  description            text,
  contact_email          text NOT NULL,
  contact_phone          text,
  address_line           text NOT NULL,
  city                   text NOT NULL,
  area                   text,
  location               geography(Point,4326),
  verification_status    org_verification_status NOT NULL DEFAULT 'pending',
  verified_at            timestamptz,
  verified_by_user_id    uuid REFERENCES users(id) ON DELETE RESTRICT,
  rejection_reason       text,
  deactivated_at         timestamptz,
  deactivated_by_user_id uuid REFERENCES users(id) ON DELETE RESTRICT,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT ck_org_name_length CHECK (char_length(name) BETWEEN 2 AND 120),
  CONSTRAINT ck_org_type CHECK (
    org_type IN ('ngo', 'shelter', 'community', 'business', 'other')
  ),
  CONSTRAINT ck_org_description_length CHECK (
    description IS NULL OR char_length(description) <= 1000
  ),
  CONSTRAINT ck_org_phone CHECK (
    contact_phone IS NULL OR char_length(contact_phone) BETWEEN 6 AND 25
  ),
  CONSTRAINT ck_org_verified_fields CHECK (
    verification_status <> 'verified'
    OR (verified_at IS NOT NULL AND verified_by_user_id IS NOT NULL)
  ),
  CONSTRAINT ck_org_rejection_reason CHECK (
    verification_status NOT IN ('rejected', 'changes_requested')
    OR rejection_reason IS NOT NULL
  ),
  CONSTRAINT ck_org_verified_after_created CHECK (
    verified_at IS NULL OR verified_at >= created_at
  ),
  CONSTRAINT ck_org_deactivation CHECK (
    deactivated_at IS NULL OR deactivated_by_user_id IS NOT NULL
  ),
  CONSTRAINT ck_org_email CHECK (position('@' in contact_email) > 1)
);

CREATE INDEX ix_organisations_verification_status ON organisations (verification_status);
CREATE INDEX ix_organisations_org_type ON organisations (org_type);
CREATE INDEX ix_organisations_location ON organisations USING gist (location);
CREATE INDEX ix_organisations_city_lower ON organisations (lower(city));
CREATE INDEX ix_organisations_active ON organisations (deactivated_at)
  WHERE deactivated_at IS NULL;

-- -----------------------------------------------------------------------------
-- organisation_members
-- -----------------------------------------------------------------------------
CREATE TABLE organisation_members (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  organisation_id     uuid NOT NULL REFERENCES organisations(id) ON DELETE RESTRICT,
  member_role         member_role NOT NULL,
  status              membership_status NOT NULL DEFAULT 'pending',
  requested_at        timestamptz NOT NULL DEFAULT now(),
  decided_by_user_id  uuid REFERENCES users(id) ON DELETE RESTRICT,
  decided_at          timestamptz,
  joined_at           timestamptz,
  left_at             timestamptz,
  decision_note       text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_member UNIQUE (user_id, organisation_id),
  CONSTRAINT ck_member_decision CHECK (
    status NOT IN ('active', 'rejected', 'suspended')
    OR (decided_by_user_id IS NOT NULL AND decided_at IS NOT NULL)
  ),
  CONSTRAINT ck_member_active CHECK (status <> 'active' OR joined_at IS NOT NULL),
  CONSTRAINT ck_member_left CHECK (status <> 'left' OR left_at IS NOT NULL),
  CONSTRAINT ck_member_order CHECK (
    decided_at IS NULL OR decided_at >= requested_at
  )
);

CREATE INDEX ix_member_organisation_status ON organisation_members (organisation_id, status);
CREATE INDEX ix_member_user_status ON organisation_members (user_id, status);
CREATE INDEX ix_member_status_requested ON organisation_members (status, requested_at);

-- -----------------------------------------------------------------------------
-- organisation_documents
-- -----------------------------------------------------------------------------
CREATE TABLE organisation_documents (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id       uuid NOT NULL REFERENCES organisations(id) ON DELETE RESTRICT,
  document_type         text NOT NULL,
  storage_path          text NOT NULL,
  file_name             text NOT NULL,
  mime_type             text,
  uploaded_by_user_id   uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  review_status         document_review_status NOT NULL DEFAULT 'pending',
  reviewed_by_user_id   uuid REFERENCES users(id) ON DELETE RESTRICT,
  reviewed_at           timestamptz,
  review_note           text,
  created_at            timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_org_document_path UNIQUE (organisation_id, storage_path),
  CONSTRAINT ck_doc_type CHECK (
    document_type IN ('registration', 'tax', 'license', 'other')
  ),
  CONSTRAINT ck_doc_mime_type CHECK (
    mime_type IS NULL
    OR mime_type IN ('application/pdf', 'image/jpeg', 'image/png')
  ),
  CONSTRAINT ck_doc_review_fields CHECK (
    review_status NOT IN ('approved', 'rejected')
    OR (reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL)
  ),
  CONSTRAINT ck_doc_rejection_note CHECK (
    review_status <> 'rejected' OR review_note IS NOT NULL
  ),
  CONSTRAINT ck_doc_reviewed_after_created CHECK (
    reviewed_at IS NULL OR reviewed_at >= created_at
  )
);

CREATE INDEX ix_doc_organisation_review ON organisation_documents (organisation_id, review_status);
CREATE INDEX ix_doc_reviewed_by ON organisation_documents (reviewed_by_user_id);

-- -----------------------------------------------------------------------------
-- listings
-- -----------------------------------------------------------------------------
CREATE TABLE listings (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_user_id          uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  organisation_id        uuid REFERENCES organisations(id) ON DELETE RESTRICT,
  parent_listing_id      uuid REFERENCES listings(id) ON DELETE RESTRICT,
  title                  text,
  description            text,
  category               text,
  quantity_total         numeric(10,2),
  quantity_unit          text,
  total_weight_kg        numeric(10,3),
  reserved_quantity      numeric(10,2) NOT NULL DEFAULT 0,
  collected_quantity     numeric(10,2) NOT NULL DEFAULT 0,
  available_quantity     numeric(10,2) GENERATED ALWAYS AS (
                           CASE
                             WHEN status <> 'published' OR review_status <> 'approved'
                             THEN 0
                             ELSE COALESCE(quantity_total, 0)
                                  - reserved_quantity - collected_quantity
                           END
                         ) STORED NOT NULL,
  storage_condition      text,
  temperature_c          numeric(5,2),
  temperature_checked_at timestamptz,
  allergens              text[] NOT NULL DEFAULT '{}'::text[],
  food_safety_declared   boolean NOT NULL DEFAULT false,
  prepared_at            timestamptz,
  rule_safe_until        timestamptz,
  safe_until             timestamptz,
  pickup_start           timestamptz,
  pickup_end             timestamptz,
  pickup_address         text,
  pickup_location        geography(Point,4326),
  pickup_instructions    text,
  transport_notes        text,
  status                 listing_status NOT NULL DEFAULT 'draft',
  review_status          review_status NOT NULL DEFAULT 'pending',
  reviewed_by_user_id    uuid REFERENCES users(id) ON DELETE RESTRICT,
  reviewed_at            timestamptz,
  rejection_reason       text,
  submitted_at           timestamptz,
  published_at           timestamptz,
  cancelled_at           timestamptz,
  cancellation_reason    text,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT ck_listing_quantities CHECK (
    (quantity_total IS NULL OR quantity_total > 0)
    AND reserved_quantity >= 0
    AND collected_quantity >= 0
    AND (quantity_total IS NOT NULL
         OR (reserved_quantity = 0 AND collected_quantity = 0))
    AND (quantity_total IS NULL
         OR reserved_quantity + collected_quantity <= quantity_total)
  ),
  -- RELAXED 2026-12-17. Was:
  --   status <> 'draft' OR (submitted_at IS NULL AND published_at IS NULL)
  -- which made 'draft' + 'pending' unreachable. See DATA_DICTIONARY §23.1.
  CONSTRAINT ck_listing_draft_gate CHECK (
    status <> 'draft' OR published_at IS NULL
  ),
  CONSTRAINT ck_listing_submitted_required CHECK (
    submitted_at IS NULL OR (
      title IS NOT NULL AND char_length(title) BETWEEN 2 AND 120
      AND category IS NOT NULL
      AND quantity_total IS NOT NULL AND quantity_total > 0
      AND quantity_unit IS NOT NULL
      AND storage_condition IS NOT NULL
      AND allergens IS NOT NULL AND cardinality(allergens) >= 1
      AND food_safety_declared
      AND prepared_at IS NOT NULL
      AND rule_safe_until IS NOT NULL
      AND safe_until IS NOT NULL
      AND pickup_start IS NOT NULL
      AND pickup_end IS NOT NULL
      AND pickup_address IS NOT NULL
    )
  ),
  CONSTRAINT ck_listing_title_length CHECK (
    title IS NULL OR char_length(title) BETWEEN 2 AND 120
  ),
  CONSTRAINT ck_listing_description_length CHECK (
    description IS NULL OR char_length(description) <= 2000
  ),
  CONSTRAINT ck_listing_category CHECK (
    category IS NULL OR category IN (
      'cooked_meals', 'bakery', 'packaged', 'raw_produce', 'beverages'
    )
  ),
  CONSTRAINT ck_listing_storage CHECK (
    storage_condition IS NULL OR storage_condition IN (
      'ambient', 'hot_holding', 'refrigerated', 'frozen'
    )
  ),
  CONSTRAINT ck_listing_unit CHECK (
    quantity_unit IS NULL OR quantity_unit IN (
      'kg', 'g', 'litre', 'ml', 'pieces', 'packs', 'boxes', 'bags', 'trays'
    )
  ),
  CONSTRAINT ck_listing_unit_kg CHECK (
    quantity_unit <> 'kg' OR total_weight_kg IS NULL
    OR (quantity_total IS NOT NULL AND total_weight_kg = quantity_total)
  ),
  CONSTRAINT ck_listing_weight CHECK (
    total_weight_kg IS NULL OR total_weight_kg > 0
  ),
  CONSTRAINT ck_listing_safe_window CHECK (
    (prepared_at IS NULL OR safe_until IS NULL OR prepared_at < safe_until)
    AND (prepared_at IS NULL OR rule_safe_until IS NULL
         OR rule_safe_until >= prepared_at)
    AND (safe_until IS NULL OR rule_safe_until IS NULL
         OR safe_until <= rule_safe_until)
  ),
  CONSTRAINT ck_listing_pickup_window CHECK (
    (pickup_start IS NULL OR pickup_end IS NULL OR pickup_start < pickup_end)
    AND (pickup_end IS NULL OR safe_until IS NULL OR pickup_end <= safe_until)
  ),
  CONSTRAINT ck_listing_cold_chain CHECK (
    status <> 'published'
    OR storage_condition NOT IN ('refrigerated', 'frozen')
    OR (temperature_c IS NOT NULL AND temperature_checked_at IS NOT NULL)
  ),
  CONSTRAINT ck_listing_temp_pair CHECK (
    (temperature_c IS NULL) = (temperature_checked_at IS NULL)
  ),
  CONSTRAINT ck_listing_temp_range CHECK (
    temperature_c IS NULL OR temperature_c BETWEEN -40 AND 120
  ),
  CONSTRAINT ck_listing_allergens CHECK (
    submitted_at IS NULL
    OR (allergens IS NOT NULL AND cardinality(allergens) >= 1)
  ),
  CONSTRAINT ck_listing_publish CHECK (
    status <> 'published'
    OR (review_status = 'approved'
        AND submitted_at IS NOT NULL
        AND published_at IS NOT NULL
        AND food_safety_declared)
  ),
  CONSTRAINT ck_listing_review_pending CHECK (
    review_status <> 'pending'
    OR (submitted_at IS NOT NULL AND published_at IS NULL)
  ),
  CONSTRAINT ck_listing_rejected CHECK (
    review_status <> 'rejected'
    OR (rejection_reason IS NOT NULL
        AND reviewed_by_user_id IS NOT NULL
        AND reviewed_at IS NOT NULL
        AND status = 'draft')
  ),
  CONSTRAINT ck_listing_cancelled CHECK (
    status <> 'cancelled'
    OR (cancelled_at IS NOT NULL AND cancellation_reason IS NOT NULL)
  ),
  CONSTRAINT ck_listing_published_after_submitted CHECK (
    published_at IS NULL
    OR (submitted_at IS NOT NULL AND published_at >= submitted_at)
  ),
  CONSTRAINT ck_listing_review_fields CHECK (
    review_status NOT IN ('approved', 'rejected')
    OR (reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL)
  ),
  CONSTRAINT ck_listing_parent CHECK (
    parent_listing_id IS NULL OR parent_listing_id <> id
  )
);

CREATE INDEX ix_listing_browse ON listings (status, review_status, safe_until);
CREATE INDEX ix_listing_donor_created ON listings (donor_user_id, created_at DESC);
CREATE INDEX ix_listing_organisation_created ON listings (organisation_id, created_at DESC);
CREATE INDEX ix_listing_category ON listings (category);
CREATE INDEX ix_listing_pickup_location ON listings USING gist (pickup_location);
CREATE INDEX ix_listing_review_queue ON listings (review_status, submitted_at);
CREATE INDEX ix_listing_drafts ON listings (submitted_at) WHERE submitted_at IS NULL;
CREATE INDEX ix_listing_parent ON listings (parent_listing_id);
CREATE UNIQUE INDEX uq_listing_parent_remainder ON listings (parent_listing_id)
  WHERE parent_listing_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- listing_photos
-- -----------------------------------------------------------------------------
CREATE TABLE listing_photos (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id           uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  storage_path         text NOT NULL,
  caption              text,
  sort_order           smallint NOT NULL DEFAULT 0,
  uploaded_by_user_id  uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at           timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_listing_photo_order UNIQUE (listing_id, sort_order),
  CONSTRAINT uq_listing_photo_path UNIQUE (listing_id, storage_path),
  CONSTRAINT ck_listing_photo_order CHECK (sort_order BETWEEN 0 AND 2),
  CONSTRAINT ck_listing_photo_caption CHECK (
    caption IS NULL OR char_length(caption) <= 200
  )
);

-- -----------------------------------------------------------------------------
-- ai_assessments
-- -----------------------------------------------------------------------------
-- No ck_ai_risk_level. D2 score-to-level bands are provisional project policy
-- and are deliberately not enforced in the database.
CREATE TABLE ai_assessments (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id            uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  source                assessment_source NOT NULL,
  risk_score            smallint NOT NULL,
  risk_level            risk_level NOT NULL,
  confidence            numeric(3,2),
  reasons               jsonb NOT NULL DEFAULT '[]'::jsonb,
  model_name            text,
  model_version         text,
  estimated_safe_until  timestamptz,
  final_safe_until      timestamptz,
  is_current            boolean NOT NULL DEFAULT true,
  assessed_by_user_id   uuid REFERENCES users(id) ON DELETE RESTRICT,
  created_at            timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT ck_ai_risk_score CHECK (risk_score BETWEEN 0 AND 100),
  CONSTRAINT ck_ai_confidence CHECK (
    confidence IS NULL OR confidence BETWEEN 0 AND 1
  ),
  CONSTRAINT ck_ai_model_name CHECK (
    source <> 'ai' OR model_name IS NOT NULL
  ),
  CONSTRAINT ck_ai_admin_actor CHECK (
    source <> 'admin' OR assessed_by_user_id IS NOT NULL
  ),
  CONSTRAINT ck_ai_final_safe CHECK (
    final_safe_until IS NULL OR estimated_safe_until IS NULL
    OR final_safe_until <= estimated_safe_until
  )
);

CREATE UNIQUE INDEX uq_ai_current ON ai_assessments (listing_id) WHERE is_current;
CREATE INDEX ix_ai_listing_created ON ai_assessments (listing_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- demands
-- -----------------------------------------------------------------------------
CREATE TABLE demands (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id  uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  organisation_id    uuid REFERENCES organisations(id) ON DELETE RESTRICT,
  title              text NOT NULL,
  description        text,
  category           text,
  quantity_needed    numeric(10,2) NOT NULL,
  quantity_unit      text NOT NULL,
  urgency            urgency_level NOT NULL DEFAULT 'normal',
  dietary_needs      text[] NOT NULL DEFAULT '{}'::text[],
  transport_notes    text,
  pickup_location    geography(Point,4326),
  address_text       text,
  needed_by          timestamptz,
  status             demand_status NOT NULL DEFAULT 'open',
  expires_at         timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT ck_demand_title_length CHECK (char_length(title) BETWEEN 2 AND 120),
  CONSTRAINT ck_demand_description_length CHECK (
    description IS NULL OR char_length(description) <= 1000
  ),
  CONSTRAINT ck_demand_quantity CHECK (quantity_needed > 0),
  CONSTRAINT ck_demand_quantity_unit CHECK (
    quantity_unit IN (
      'kg', 'g', 'litre', 'ml', 'pieces', 'packs', 'boxes', 'bags', 'trays'
    )
  ),
  CONSTRAINT ck_demand_category CHECK (
    category IS NULL OR category IN (
      'cooked_meals', 'bakery', 'packaged', 'raw_produce', 'beverages'
    )
  ),
  CONSTRAINT ck_demand_expiry CHECK (expires_at > created_at),
  CONSTRAINT ck_demand_needed_by CHECK (
    needed_by IS NULL OR needed_by > created_at
  )
);

CREATE INDEX ix_demand_status_expires ON demands (status, expires_at);
CREATE INDEX ix_demand_recipient_created ON demands (recipient_user_id, created_at DESC);
CREATE INDEX ix_demand_organisation ON demands (organisation_id);
CREATE INDEX ix_demand_pickup_location ON demands USING gist (pickup_location);

-- -----------------------------------------------------------------------------
-- matches
-- -----------------------------------------------------------------------------
CREATE TABLE matches (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id         uuid NOT NULL REFERENCES listings(id) ON DELETE RESTRICT,
  demand_id          uuid REFERENCES demands(id) ON DELETE SET NULL,
  recipient_user_id  uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  score              numeric(5,2) NOT NULL,
  distance_km        numeric(8,2),
  eta_minutes        integer,
  score_breakdown    jsonb NOT NULL DEFAULT '{}'::jsonb,
  status             match_status NOT NULL DEFAULT 'suggested',
  decline_reason     text,
  expires_at         timestamptz NOT NULL,
  responded_at       timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT ck_match_score CHECK (score BETWEEN 0 AND 100),
  CONSTRAINT ck_match_distance CHECK (distance_km IS NULL OR distance_km >= 0),
  CONSTRAINT ck_match_eta CHECK (eta_minutes IS NULL OR eta_minutes >= 0),
  CONSTRAINT ck_match_expiry CHECK (expires_at > created_at),
  CONSTRAINT ck_match_response CHECK (
    status NOT IN ('accepted', 'declined') OR responded_at IS NOT NULL
  ),
  CONSTRAINT ck_match_decline_reason CHECK (
    status <> 'declined' OR decline_reason IS NOT NULL
  )
);

CREATE UNIQUE INDEX uq_match_suggested ON matches (listing_id) WHERE status = 'suggested';
CREATE INDEX ix_match_recipient_status_created
  ON matches (recipient_user_id, status, created_at DESC);
CREATE INDEX ix_match_listing_score ON matches (listing_id, score DESC);
CREATE INDEX ix_match_demand ON matches (demand_id);
CREATE INDEX ix_match_status_expires ON matches (status, expires_at);

-- -----------------------------------------------------------------------------
-- claims
-- -----------------------------------------------------------------------------
CREATE TABLE claims (
  id                            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id                    uuid NOT NULL REFERENCES listings(id) ON DELETE RESTRICT,
  recipient_user_id             uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  recipient_organisation_id     uuid REFERENCES organisations(id) ON DELETE RESTRICT,
  donor_organisation_id         uuid REFERENCES organisations(id) ON DELETE RESTRICT,
  recipient_organisation_name   text,
  donor_organisation_name       text,
  match_id                      uuid REFERENCES matches(id) ON DELETE RESTRICT,
  quantity_reserved             numeric(10,2) NOT NULL,
  quantity_collected            numeric(10,2),
  collected_weight_kg           numeric(10,3),
  status                        claim_status NOT NULL DEFAULT 'provisional',
  pickup_code_hash              text,
  pickup_code_issued_at         timestamptz,
  pickup_code_expires_at        timestamptz,
  pickup_code_used_at           timestamptz,
  pickup_code_attempts          smallint NOT NULL DEFAULT 0,
  pickup_code_last_attempt_at   timestamptz,
  reserved_at                   timestamptz NOT NULL DEFAULT now(),
  expires_at                    timestamptz NOT NULL,
  on_the_way_at                 timestamptz,
  recipient_confirmed_at        timestamptz,
  donor_confirmed_at            timestamptz,
  collected_at                  timestamptz,
  admin_override_by_user_id     uuid REFERENCES users(id) ON DELETE RESTRICT,
  admin_override_at             timestamptz,
  admin_override_reason         text,
  cancelled_at                  timestamptz,
  cancellation_reason           text,
  created_at                    timestamptz NOT NULL DEFAULT now(),
  updated_at                    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_claim_match UNIQUE (match_id),
  CONSTRAINT ck_claim_quantity CHECK (
    quantity_reserved > 0
    AND (quantity_collected IS NULL
         OR (quantity_collected > 0 AND quantity_collected <= quantity_reserved))
  ),
  CONSTRAINT ck_claim_expiry CHECK (expires_at > reserved_at),
  CONSTRAINT ck_claim_completion CHECK (
    status <> 'completed'
    OR (quantity_collected IS NOT NULL AND quantity_collected > 0
        AND collected_at IS NOT NULL
        AND recipient_confirmed_at IS NOT NULL
        AND donor_confirmed_at IS NOT NULL)
  ),
  CONSTRAINT ck_claim_cancelled CHECK (
    status <> 'cancelled'
    OR (cancelled_at IS NOT NULL AND cancellation_reason IS NOT NULL)
  ),
  CONSTRAINT ck_claim_pickup_code CHECK (
    pickup_code_hash IS NULL
    OR (char_length(pickup_code_hash) >= 32
        AND pickup_code_issued_at IS NOT NULL
        AND pickup_code_expires_at IS NOT NULL
        AND pickup_code_expires_at > pickup_code_issued_at
        AND (pickup_code_used_at IS NULL
             OR pickup_code_used_at <= pickup_code_expires_at))
  ),
  CONSTRAINT ck_claim_code_used CHECK (
    pickup_code_used_at IS NULL OR pickup_code_hash IS NOT NULL
  ),
  CONSTRAINT ck_claim_attempts CHECK (pickup_code_attempts >= 0),
  CONSTRAINT ck_claim_weight CHECK (
    collected_weight_kg IS NULL OR collected_weight_kg > 0
  ),
  CONSTRAINT ck_claim_recipient_org CHECK (
    (recipient_organisation_id IS NULL) = (recipient_organisation_name IS NULL)
  ),
  CONSTRAINT ck_claim_donor_org CHECK (
    (donor_organisation_id IS NULL) = (donor_organisation_name IS NULL)
  ),
  CONSTRAINT ck_claim_override CHECK (
    (admin_override_at IS NULL AND admin_override_by_user_id IS NULL
     AND admin_override_reason IS NULL)
    OR (admin_override_at IS NOT NULL AND admin_override_by_user_id IS NOT NULL
        AND admin_override_reason IS NOT NULL)
  )
);

CREATE UNIQUE INDEX uq_claim_pickup_code_hash ON claims (pickup_code_hash)
  WHERE pickup_code_hash IS NOT NULL;
CREATE UNIQUE INDEX uq_active_claim_listing ON claims (listing_id)
  WHERE status IN ('provisional', 'reserved', 'on_the_way', 'awaiting_confirmation');
CREATE INDEX ix_claim_listing_status ON claims (listing_id, status);
CREATE INDEX ix_claim_recipient_created ON claims (recipient_user_id, created_at DESC);
CREATE INDEX ix_claim_recipient_org_created
  ON claims (recipient_organisation_id, created_at DESC);
CREATE INDEX ix_claim_donor_org_created
  ON claims (donor_organisation_id, created_at DESC);
CREATE INDEX ix_claim_status_expires ON claims (status, expires_at);
CREATE INDEX ix_claim_completed_collected ON claims (collected_at)
  WHERE status = 'completed';

-- -----------------------------------------------------------------------------
-- notifications
-- -----------------------------------------------------------------------------
CREATE TABLE notifications (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type                 text NOT NULL,
  title                text NOT NULL,
  body                 text NOT NULL,
  channel              notification_channel NOT NULL DEFAULT 'in_app',
  related_entity_type  text,
  related_entity_id    uuid,
  is_read              boolean NOT NULL DEFAULT false,
  read_at              timestamptz,
  sent_at              timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT ck_notification_type CHECK (
    type IN ('listing', 'claim', 'match', 'verification', 'system')
  ),
  CONSTRAINT ck_notification_title_length CHECK (
    char_length(title) BETWEEN 1 AND 120
  ),
  CONSTRAINT ck_notification_body_length CHECK (char_length(body) <= 2000),
  CONSTRAINT ck_notification_read CHECK (is_read = (read_at IS NOT NULL)),
  CONSTRAINT ck_notification_related CHECK (
    (related_entity_type IS NULL) = (related_entity_id IS NULL)
  )
);

CREATE INDEX ix_notification_user_read_created
  ON notifications (user_id, is_read, created_at DESC);
CREATE INDEX ix_notification_created ON notifications (created_at DESC);

-- -----------------------------------------------------------------------------
-- email_deliveries
-- -----------------------------------------------------------------------------
CREATE TABLE email_deliveries (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id      uuid NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  status               email_delivery_status NOT NULL DEFAULT 'queued',
  provider             text,
  provider_message_id  text,
  attempts             smallint NOT NULL DEFAULT 0,
  last_error           text,
  queued_at            timestamptz NOT NULL DEFAULT now(),
  sent_at              timestamptz,
  next_retry_at        timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT uq_email_delivery_notification UNIQUE (notification_id),
  CONSTRAINT ck_email_delivery_attempts CHECK (attempts >= 0),
  CONSTRAINT ck_email_delivery CHECK (
    (status <> 'sent' OR sent_at IS NOT NULL)
    AND (status <> 'failed' OR last_error IS NOT NULL)
    AND (status IN ('queued', 'failed') OR next_retry_at IS NULL)
  )
);

CREATE INDEX ix_email_delivery_status_retry ON email_deliveries (status, next_retry_at);
CREATE INDEX ix_email_delivery_queued ON email_deliveries (queued_at);

-- -----------------------------------------------------------------------------
-- activity_logs
-- -----------------------------------------------------------------------------
CREATE TABLE activity_logs (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id   uuid REFERENCES users(id) ON DELETE SET NULL,
  actor_role      user_role,
  action          text NOT NULL,
  entity_type     text NOT NULL,
  entity_id       uuid,
  details         jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_address      inet,
  created_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT ck_activity_action_length CHECK (
    char_length(action) BETWEEN 3 AND 120
  ),
  CONSTRAINT ck_activity_entity_type CHECK (
    entity_type IN (
      'listing', 'claim', 'organisation', 'member', 'user', 'match', 'setting'
    )
  ),
  CONSTRAINT ck_activity_details_object CHECK (jsonb_typeof(details) = 'object')
);

CREATE INDEX ix_activity_created ON activity_logs (created_at DESC);
CREATE INDEX ix_activity_actor_created ON activity_logs (actor_user_id, created_at DESC);
CREATE INDEX ix_activity_entity_created
  ON activity_logs (entity_type, entity_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- platform_settings
-- -----------------------------------------------------------------------------
-- The single row is inserted by migration 0002. ck_settings_single_row allows
-- only id = 1; without that row, impact_stats returns nothing (R-12 / AMB-2).
CREATE TABLE platform_settings (
  id                          smallint PRIMARY KEY DEFAULT 1,
  kg_per_meal                 numeric(6,3) NOT NULL DEFAULT 0.4,
  claim_hold_minutes          smallint NOT NULL DEFAULT 15,
  pickup_grace_minutes        smallint NOT NULL DEFAULT 15,
  max_photos_per_listing      smallint NOT NULL DEFAULT 3,
  draft_retention_hours       smallint NOT NULL DEFAULT 24,
  default_match_radius_km     numeric(6,2) NOT NULL DEFAULT 5,
  match_min_score             numeric(5,2) NOT NULL DEFAULT 50,
  match_expiry_minutes        smallint NOT NULL DEFAULT 15,
  max_active_claims           smallint NOT NULL DEFAULT 3,
  max_open_demands            smallint NOT NULL DEFAULT 3,
  demand_expiry_hours         smallint NOT NULL DEFAULT 24,
  notification_retention_days smallint NOT NULL DEFAULT 30,
  email_max_retries           smallint NOT NULL DEFAULT 3,
  "timezone"                  text NOT NULL DEFAULT 'Asia/Dhaka',
  updated_by_user_id          uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT ck_settings_single_row CHECK (id = 1),
  CONSTRAINT ck_settings_kg_per_meal CHECK (kg_per_meal > 0),
  CONSTRAINT ck_settings_claim_hold CHECK (claim_hold_minutes BETWEEN 1 AND 60),
  CONSTRAINT ck_settings_pickup_grace CHECK (pickup_grace_minutes BETWEEN 0 AND 120),
  CONSTRAINT ck_settings_max_photos CHECK (max_photos_per_listing BETWEEN 1 AND 3),
  CONSTRAINT ck_settings_draft_retention CHECK (draft_retention_hours > 0),
  CONSTRAINT ck_settings_match_radius CHECK (default_match_radius_km > 0),
  CONSTRAINT ck_settings_match_score CHECK (match_min_score BETWEEN 0 AND 100),
  CONSTRAINT ck_settings_match_expiry CHECK (match_expiry_minutes BETWEEN 5 AND 60),
  CONSTRAINT ck_settings_max_claims CHECK (max_active_claims > 0),
  CONSTRAINT ck_settings_max_demands CHECK (max_open_demands > 0),
  CONSTRAINT ck_settings_demand_expiry CHECK (demand_expiry_hours > 0),
  CONSTRAINT ck_settings_notification_retention CHECK (notification_retention_days > 0),
  CONSTRAINT ck_settings_email_retries CHECK (email_max_retries > 0)
);

COMMIT;
