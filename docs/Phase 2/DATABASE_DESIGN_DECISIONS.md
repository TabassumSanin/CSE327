# Database Design Decisions — Smart Food Waste Exchange Platform

**Phase:** 02.1 — Database design correction and reconciliation (design only)
**Prepared:** 1 December 2026
**Author:** Backend/database workstream (Nasib)
**Status:** Proposed for team review. **Not approved.** Nothing has been implemented.
**Supersedes:** the Phase 02 version of this document.

> This phase corrects six design defects found in the Phase 02 database documents. It does
> **not** create tables, migrations, API endpoints, storage buckets or RLS policies. Every SQL
> fragment is conceptual. Every recommendation that changes an approved SRS/UML statement is
> marked **REQUIRES TEAM APPROVAL**.

---

## 0. Documents and evidence used

| Document | Location used | Availability |
| --- | --- | --- |
| `CSE327-UML-Diagram.pdf` (9 pages) | `/Users/nasib/Downloads/CSE327-UML-Diagram.pdf` | **Read with permission** — outside the repository, not committed |
| SRS v1.0, 31 Oct 2026 (46 pages) | `/Users/nasib/Downloads/SRS_Smart_Food_Waste_Exchange_Platform-2.pdf` | **Read with permission** — outside the repository, not committed |
| `docs/Phase 1/BACKEND_AUDIT.md` | Repository | Read |
| `docs/Phase 1/BACKEND_ARCHITECTURE.md` | Repository | Read |
| `docs/Phase 1/API_IMPLEMENTATION_PLAN.md` | Repository | Read |
| `docs/Phase 1/BACKEND_PHASE_ROADMAP.md` | Repository | Read |
| `ALL_PROJECT_CODE.md`, `PROJECT_CODE.md` | Repository | Read (code dumps, not requirements) |
| Phase 02 documents | `docs/Phase 2/` | Read and corrected in this phase |

> **Repository note:** the four Phase 02 files were moved locally from `docs/` to
> `docs/Phase 2/` before this correction. The correction is written to the new location. The
> move is part of the same four-file documentation change; no Phase 01 file is modified.

### 0.1 UML evidence inspected

| UML element | Page | What it establishes |
| --- | --- | --- |
| Use Case Diagram | 2 | Actors Recipient, Donor, Administrator; browse, reserve, confirm collection, matching, notifications, moderation |
| Submit Food Donation specification | 3–4 | Main flow; alternates A1–A6; exceptions E1–E2; business rules BR-01…BR-06 |
| Submit Food Donation sequence | 4 | Validation and verification; saves `AVAILABLE` or `PENDING_REVIEW` |
| Reserve Food sequence | 5 | Atomic quantity hold; provisional reservation; stock-race rejection |
| Confirm Food Collection communication | 6 | `confirmCollection(reservationId, collectedQty)`; `collectedQty ≤ reservedQty`; `COMPLETED`; impact update |
| Submit Donation activity | 7 | Insufficient evidence → `PENDING_REVIEW` with quantity 0 |
| Class diagram | 8 | `User`, `Donor`, `Recipient`, `Administrator`, `Donation`, `FoodPhoto`, `Reservation`, `Notification`, `ActivityLog`, services |

### 0.2 SRS evidence inspected

The following SRS sections are used repeatedly below:

- §3.4 module details (M-01…M-08)
- §4.3 listing lifecycle
- §4.4 AI risk and safe-time rules
- §4.5 key data entities
- §5.3 use cases UC-01…UC-15
- §7 non-functional requirements, especially data integrity and privacy
- Appendix B open decisions

### 0.3 Source conflicts and how this document handles them

| Conflict | Sources | Impact | Resolution in this design |
| --- | --- | --- | --- |
| Cold-chain temperature missing | UML A3 says save as **pending review**; SRS UC-03 A1 says a required field error **keeps the data**; UML BR-02 says temperature evidence is required | A strict DB check would block drafts and pending review | Drafts may omit temperature. A listing with missing cold-chain evidence may be **submitted to admin review**, but it can **never become `available`**. The DB and publication service both enforce this. See §4. |
| Draft state | SRS lifecycle starts at **Draft**; UML sequence saves `AVAILABLE` or `PENDING_REVIEW` | Draft must not be forced to have all fields | Draft is a real database state with incomplete columns. Publication is a separate validation step. See §4. |
| Claim quantity model | SRS UC-09 postcondition says "Reserved for exactly one recipient"; SRS UC-11 A1 allows a partial actual quantity; the UI uses a quantity picker | Partial claims affect constraints and status meaning | Partial claims are **recommended** and remain **U1**, not approved. The quantity rules in §6 work for either decision. |
| Organisation membership | SRS §4.5 lists `Organisation` with a singular `user id`; UC-01 has one organisation per recipient; the design allows many users per organisation | Cardinality is not explicitly approved | One organisation per user (Option A) is recommended for v1, with many users per organisation as a proposed extension. See §8 and U7. |
| ImpactStat | SRS §4.5 lists `ImpactStat` as an entity; UC-13 requires only confirmed pickups | A physical table can drift; a view is not the SRS entity | The **concept** is preserved; the **physical implementation** is a read-only view. See §5 and U4. |
| Photo maximum | SRS M-02 and UC-03 say **1 to 3 photos**; the existing frontend allows 4 | A 4-photo listing would violate the SRS | The design maximum is **3**. The frontend must change during integration. See §10.C. |

---

## 1. Status labels used in this document

| Label | Meaning |
| --- | --- |
| **APPROVED REQUIREMENT** | Explicitly stated in the SRS or the approved UML. The design must not silently contradict it. |
| **RECOMMENDED** | A proposed design choice made by the database workstream. It needs team review but is technically justified. |
| **ASSUMPTION** | A guess about something the SRS/UML does not settle. It must be checked. |
| **OPEN (U#)** | An unresolved team decision. It must be decided before migrations. |
| **CONFIRMED BY DESIGN** | The document consistently describes this rule. It does **not** mean the team approved it. |

---

## 2. Summary of the six corrections

| # | Defect in Phase 02 | Correction in Phase 02.1 | Status |
| --- | --- | --- | --- |
| 1 | Draft listings were impossible because allergens and cold-chain checks were unconditional | Draft columns are nullable; publication requirements are a separate, conditional gate; app validation and DB checks are separated | RECOMMENDED |
| 2 | Impact view dropped completed claims with unknown weight, so pickups disappeared | Every completed claim counts as a pickup; weight/kg/meals use only known weight; unknown weight is reported separately; no join multiplication | RECOMMENDED |
| 3 | Reservation transaction was described but lifecycle release rules were incomplete | Full state/quantity rules, guarded transitions, exactly-once release, completion formula, reconciliation query and tests | RECOMMENDED |
| 4 | Pickup code had no usage tracking and no secure verification design | Hashed code, issue/expiry/used timestamps, attempt counter, scoped verification, replay protection | RECOMMENDED |
| 5 | One-organisation assumption and `ON DELETE SET NULL` could destroy historical attribution | Option A/B comparison; soft-deactivated organisations; `RESTRICT` on history; name snapshots on claims | RECOMMENDED |
| 6 | RLS was mentioned but not specified per table | Deny-by-default RLS posture plus a full effective-access matrix for every table | RECOMMENDED |

---

## 3. Corrected model at a glance

### 3.1 One-paragraph design

The model keeps the UML donation/reservation model and adds the SRS entities the UML omits
(organisation, AI assessment, demand, match, impact reporting). A single `users` table stores
the profile and role; Donor, Recipient and Administrator are role values. `listings` replaces
the UML "Donation" and stores food, safety, pickup and inventory data. Photos and AI assessments
are child tables so evidence history is preserved. `claims` replaces the UML "Reservation" and
is the quantity hold/handover record. `matches` is deliberately separate: a match is a
suggestion, a claim is a commitment. Listing availability is **derived** from stored reserved
and collected counters, and the publication state is guarded by a `submitted_at` gate. Impact
is a read-only reporting view over completed claims, active organisation history is preserved
by soft deactivation and restrictive foreign keys, and RLS is deny-by-default at the database
while FastAPI performs the real authorization.

### 3.2 Objects (12 tables + 1 view + external auth)

| # | Object | Type | Purpose |
| --- | --- | --- | --- |
| 1 | `organisations` | table | Donor businesses and recipient NGOs/shelters; verification, location, soft deactivation |
| 2 | `users` | table | Profile for every Supabase Auth user; role, status, contact, organisation link |
| 3 | `organisation_documents` | table | Private verification documents for admin review |
| 4 | `listings` | table | Surplus food offer; draft/publish lifecycle, safety evidence, inventory counters |
| 5 | `listing_photos` | table | 0–3 photos per listing; at least 1 required to publish |
| 6 | `ai_assessments` | table | Append-only rule/AI/admin assessment history |
| 7 | `demands` | table | Verified recipient food requests |
| 8 | `matches` | table | Explainable donor–recipient suggestions with score, route, expiry |
| 9 | `claims` | table | Reservation hold, pickup token and handover record |
| 10 | `notifications` | table | Per-user in-app/email notifications |
| 11 | `activity_logs` | table | Append-only audit trail |
| 12 | `platform_settings` | table | Single-row configuration |
| — | `impact_stats` | **view** | Read-only impact reporting over completed claims |
| — | `auth.users` | **external** | Supabase-managed credentials; `users.id` references it 1:1 |

No `organisation_members` table is proposed for v1. That is Option A below and remains a team
decision (U7).

### 3.3 Key integrity guarantees

| Guarantee | Mechanism |
| --- | --- |
| No plaintext passwords | Credentials stay in Supabase `auth.users` |
| Drafts can be incomplete | Business-required fields are nullable while `submitted_at IS NULL` |
| Invalid listings cannot become public | `submitted_at`/`published_at` gates, conditional DB checks, generated availability and service validation |
| No over-reservation or negative stock | Row lock + conditional claim transitions + `CHECK` backstops |
| Cancellation/expiry releases exactly once | Guarded `UPDATE … WHERE status IN (active)` + same-transaction counter update |
| Completion does not double-count | Claim becomes terminal once; impact is derived from rows, not incremented counters |
| Pickup token cannot be reused | `pickup_code_hash` unique, `pickup_code_used_at`, expiry, scoped verification |
| Historical attribution survives | Soft-deactivated organisations, `ON DELETE RESTRICT` on history, name snapshots on claims |
| Admin cannot be self-assigned | No client write to `users.role`; trusted server-side provisioning + audit |
| Impact cannot drop unknown-weight pickups | `count(*)` for pickups; `count`/`sum` only for known weight |

---

## 4. Issue 1 — Draft listing validation

### 4.1 The defect

Phase 02 applied publication rules to every row:

- `allergens NOT NULL` with `cardinality(allergens) >= 1`
- refrigerated/frozen always required `temperature_c` and `temperature_checked_at`
- safe-time and pickup-window checks were unconditional
- a publish `CHECK` existed, but the other checks still stopped a draft being saved

A donor who has only started a form cannot satisfy those rules, so a draft insert/update fails.
That is wrong: SRS UC-03 A6 explicitly says leaving the form saves the data as a draft.

### 4.2 Corrected rule

A listing has two separate ideas:

1. **Draft state** — the row may be incomplete. It is private to the donor.
2. **Submission/publication state** — the row has passed the required checks and may enter the
   admin review or public workflow.

The database stores `submitted_at` and `published_at`:

| Field | Meaning |
| --- | --- |
| `submitted_at` | The donor submitted the listing for review or publication. From this moment, the completeness rules apply. |
| `published_at` | The listing first became publicly discoverable. `NULL` for drafts and pending-review listings. |

A **draft** has `status = 'draft'`, `submitted_at IS NULL`, `published_at IS NULL`.
A **pending-review** listing has `submitted_at` set, `published_at` NULL and availability 0.
An **available** listing has both timestamps set (or was approved from review) and passes all
publication checks.

### 4.3 Field-by-field draft/publication matrix

| Field | Draft | Submission/publication requirement | Where enforced |
| --- | --- | --- | --- |
| `title` | nullable | non-empty, 2–120 characters | DB submission `CHECK` + app |
| `category` | nullable | one allowed food type | DB `CHECK` + app |
| `quantity_total` | nullable | `> 0` | DB `CHECK` + app |
| `unit` | nullable | allowed unit | DB `CHECK` + app |
| `storage_condition` | nullable | allowed storage value | DB `CHECK` + app |
| `temperature_c`, `temperature_checked_at` | nullable | required for refrigerated/frozen **before `available`**; may still be missing in `pending_review` | DB `CHECK` on `available` + app review flow |
| `allergens` | `'{}'` allowed | at least one item; `{"None"}` is valid | DB submission `CHECK` + app |
| `food_safety_declared` | `false` | must be `true` | DB submission `CHECK` + app |
| `prepared_at` | nullable | required; must be before `safe_until` | DB submission `CHECK` + app |
| `rule_safe_until` | nullable | required; `>= prepared_at` | DB submission `CHECK` + app |
| `safe_until` | nullable | required; `<= rule_safe_until` and `> prepared_at` | DB submission `CHECK` + service |
| `pickup_start`, `pickup_end` | nullable | required; `start < end`; `end <= safe_until` | DB submission `CHECK` + app |
| `pickup_address` | nullable | required | DB submission `CHECK` + app |
| `pickup_location` | nullable | required for matching/discovery | app validation (PostGIS point) |
| `listing_photos` | 0 rows allowed | at least 1 photo | app/service (child row count) |
| `review_status` | `not_required` | correct review state | DB/state service |

**Why photo count is not a table `CHECK`:** a `CHECK` cannot count rows in another table. The
publish service must count `listing_photos` inside the publication transaction. The database
can still enforce the 3-photo maximum with a trigger later, but the design recommendation is
application enforcement plus `sort_order BETWEEN 0 AND 2`.

### 4.4 Enforcement layers (clear separation)

| Layer | What it enforces | Examples |
| --- | --- | --- |
| **Database invariants (always)** | Values that must never be contradictory if present | counters `>= 0`; `reserved + collected <= total`; `quantity_collected <= quantity_reserved`; paired timestamps; `safe_until <= rule_safe_until` when both exist; no negative quantities |
| **Database submission gate** | Completeness once `submitted_at` is set | title/category/quantity/unit/safe window/pickup window/address non-null; allergens declared; safety declaration true |
| **Database publication gate** | A listing cannot be `available` unless it is safe to expose | `published_at` set; review approved/not_required; cold-chain temperature present; status not rejected |
| **Application publication validation** | Rules a database row cannot see or should not hard-code | at least one photo; AI risk 67–100 blocks publication; photo MIME/size; donor ownership; exact transition legality; match/safe-time checks |
| **Service transaction** | Atomic state change | lock listing, run checks, set `submitted_at`/`published_at`, write activity log and notification |
| **RLS / API projection** | Drafts never reach recipients | no direct table access; browse query filters `status='available'`, `available_quantity > 0`, `safe_until > now()`; draft is owner/admin only |

### 4.5 Publication algorithm (conceptual)

```text
BEGIN;
  SELECT * FROM listings WHERE id = :id FOR UPDATE;

  -- 1. authorization: donor owns listing, account active
  -- 2. required fields complete (application check + DB submission gate)
  -- 3. at least one listing_photos row
  -- 4. food_safety_declared = true
  -- 5. allergens non-empty; "None" is a valid declaration
  -- 6. safe window and pickup window valid
  -- 7. cold-chain: if refrigerated/frozen and temperature missing -> pending_review,
  --    never available
  -- 8. AI risk:
  --      0-33: publish
  --      34-66: publish with warning and shorter safe time
  --      67-100: do not publish; pending/rejected by service, availability 0
  -- 9. set submitted_at = now()
  -- 10. if review required: status = pending_review, review_status = pending, published_at = NULL
  --     else: status = available, review_status = not_required/approved, published_at = now()
  -- 11. insert activity log and notify donor
COMMIT;
```

The exact status chosen is a service decision. The database only refuses states that would make
unsafe food public. An incomplete draft row is never visible because availability is generated
as 0 for `draft`/`pending_review` and the browse policy excludes those states.

### 4.6 Invalid listings cannot become publicly available

Three independent protections exist:

1. **Generated availability** returns 0 for `draft`, `pending_review`, `expired`, `cancelled`,
   `picked_up`, and for rejected review.
2. **Database publication `CHECK`** rejects `status = 'available'` without `submitted_at`,
   `published_at`, approval state, safety declaration and cold-chain evidence (when required).
3. **Service and RLS** prevent clients from writing status, counters or safety fields directly.

### 4.7 Status of this correction

RECOMMENDED. The draft/publish split follows SRS UC-03 A6 and the UML's pending-review path.
The exact nullable set may be adjusted by the team, but the principle (draft incomplete,
publication validated) is required.

---

## 5. Issue 2 — Impact statistics

### 5.1 The defect

The Phase 02 view joined `claims` to `listings` and then applied:

```sql
WHERE c.status = 'completed'
  AND l.total_weight_kg IS NOT NULL
```

A completed claim for a listing measured in boxes, portions or items has no weight. The filter
removed that claim from the result entirely, so the pickup count fell even though a real pickup
happened.

### 5.2 Corrected meaning

| Measure | Rule |
| --- | --- |
| **Completed pickups** | Count **every** claim with `status = 'completed'` and `completed_at IS NOT NULL`. Never filter by weight. |
| **Pickups with known weight** | Count completed claims where the collected weight snapshot is not null. |
| **Pickups with unknown weight** | Count completed claims where weight is null. This is a reported number, not a hidden error. |
| **kg rescued** | Sum only known weights. Unknown weights contribute nothing to the sum. |
| **meals saved** | `kg rescued / kg_per_meal`, only when the kg value is valid. If every claim in the group has unknown weight, `meals_saved` is `NULL`, not `0`. |
| **Zero weight** | Not the same as unknown. A known zero is invalid for a completed pickup; weight must be `> 0` when present. |

### 5.3 Recommended physical structure

`ImpactStat` in SRS §4.5 is a **conceptual reporting entity**. It has no natural transactional
identity and can be derived from `claims`. The recommendation is:

- **Now:** a read-only SQL **view** `impact_stats`.
- **If reports become slow:** a **materialized view** with a scheduled refresh.
- **If the course requires a physical table:** an `impact_stat_snapshots` cache table refreshed
  from the view, clearly marked as a cache. It must never be the source of truth.
- **Never:** hand-written totals updated by business code.

This changes the SRS's "entity" into a reporting object. It is **REQUIRES TEAM APPROVAL (U4)**.

### 5.4 Corrected view shape

The view exposes one row per owner side, owner and month:

| Column | Meaning |
| --- | --- |
| `owner_side` | `donor` or `recipient` |
| `owner_user_id` | User who owns the report |
| `owner_organisation_id` | Organisation at the time of the claim, when present |
| `period_month` | First day of the month of `completed_at` |
| `pickups` | Count of completed claims (all weights) |
| `pickups_with_known_weight` | Completed claims with a non-null collected weight |
| `pickups_with_unknown_weight` | Completed claims with a null collected weight |
| `kg_rescued` | Sum of known collected weights |
| `meals_saved` | `kg_rescued / kg_per_meal`, nullable |
| `computed_at` | Query time |

The measurement comes from `claims.collected_weight_kg`, a nullable snapshot written at
completion. If the team rejects that column (U14), the view can calculate
`listings.total_weight_kg * quantity_collected / quantity_total`, but the snapshot is safer
because later listing edits cannot rewrite history.

### 5.5 Duplicate-count prevention

1. The view reads only `claims` and `listings`. It does **not** join `matches` or `demands`, so
   no row multiplication is possible.
2. One claim row contributes exactly one pickup per owner side.
3. Platform totals must be queried from `claims` directly, **not** by summing the donor and
   recipient rows (that would count every pickup twice).
4. Completion changes an existing claim from an active state to `completed`; it never inserts a
   second claim for the same handover.
5. Retried completion requests are idempotent (see §6).

### 5.6 A completed claim with missing weight

Example: a claim for 10 boxes is completed, but the listing has no `total_weight_kg`.

- `pickups` increases by 1.
- `pickups_with_unknown_weight` increases by 1.
- `pickups_with_known_weight` does not change.
- `kg_rescued` and `meals_saved` are unchanged for that claim.
- The report can display "1 pickup, weight not recorded" instead of hiding the pickup.

### 5.7 Status of this correction

RECOMMENDED. Counting all completed claims is required by SRS UC-13 ("only confirmed pickups
are counted") and by basic data integrity. Using a view instead of a table is U4.

---

## 6. Issue 3 — Reservation and inventory consistency

This is the highest-risk part of the design. The authoritative facts live on `claims`; the
counters on `listings` are a cached rollup maintained in the same transaction.

### 6.1 Quantity definitions

| Term | Column | Meaning |
| --- | --- | --- |
| **Total quantity** | `listings.quantity_total` | The amount of food offered, in the listing's unit. `NULL` only while a draft. |
| **Active reserved quantity** | `listings.reserved_quantity` | Sum of `quantity_reserved` for claims in active states: `provisional`, `reserved`, `on_the_way`, `awaiting_confirmation`. |
| **Collected quantity** | `listings.collected_quantity` | Sum of `quantity_collected` for claims in `completed`. |
| **Available quantity** | `listings.available_quantity` | Generated: 0 when not discoverable; otherwise `total - reserved - collected`. |
| **Claim hold** | `claims.quantity_reserved` | Amount this claim holds while active. |
| **Claim collected** | `claims.quantity_collected` | Actual amount collected at completion; `0 < collected <= reserved`. |
| **Remainder** | calculated | `quantity_reserved - quantity_collected`; released on completion. |

All quantities use the listing's unit. Weight is separate and only used for impact.

### 6.2 Stored vs calculated

- **Stored:** `quantity_total`, `reserved_quantity`, `collected_quantity` on `listings`;
  `quantity_reserved`, `quantity_collected` on `claims`.
- **Calculated:** `available_quantity` on `listings`; remainder; impact totals.
- **Authoritative:** claim rows. Listing counters are a cache that must equal the claim sums.
- **Never client-written:** all counters and status fields.

### 6.3 Availability formula

```text
available_quantity =
  CASE
    WHEN status IN ('draft', 'pending_review', 'expired', 'cancelled', 'picked_up')
      OR review_status = 'rejected'
      THEN 0
    ELSE COALESCE(quantity_total, 0) - reserved_quantity - collected_quantity
  END
```

For a draft, `quantity_total` may be null; availability is still 0. For a valid listing the
result cannot be negative because of the quantity `CHECK`.

### 6.4 Claim state machine

```text
                 confirm                 start travel              both confirm
provisional ──────────────► reserved ──────────────► on_the_way ──────────────► awaiting_confirmation ──► completed
     │                         │                         │                              │
     │ cancel/expire           │ cancel/expire           │ cancel/expire                │ cancel/expire
     └─────────────────────────┴─────────────────────────┴──────────────────────────────┴──► cancelled / expired
```

- `provisional`: hold created; waiting for confirmation; expires in `claim_hold_minutes`.
- `reserved`: confirmed hold; `expires_at` becomes `pickup_end + pickup_grace_minutes`.
- `on_the_way`: recipient travelling; no quantity change.
- `awaiting_confirmation`: one side confirmed; waiting for the other; no quantity change.
- `completed`: both confirmed and quantity collected recorded; terminal.
- `cancelled`: terminal; hold released.
- `expired`: terminal; hold released by scheduler.

`completed`, `cancelled` and `expired` never change inventory again.

### 6.5 Lifecycle transaction rules

#### A. Create reservation

```text
BEGIN;
  SELECT id, quantity_total, reserved_quantity, collected_quantity,
         status, review_status, safe_until, pickup_end
    FROM listings WHERE id = :listing_id
    FOR UPDATE;

  -- reject if not available, review rejected, safe_until <= now()
  -- reject if requested qty <= 0
  -- reject if qty > available_quantity
  -- reject if recipient not verified, account not active
  -- reject if active claims for recipient >= max_active_claims
  -- reject if match_id provided but match is not suggested/owned by recipient

  UPDATE listings
     SET reserved_quantity = reserved_quantity + :qty,
         updated_at = now()
   WHERE id = :listing_id;

  INSERT INTO claims (
    listing_id, recipient_user_id, recipient_organisation_id,
    donor_organisation_id, recipient_organisation_name, donor_organisation_name,
    match_id, quantity_reserved, status, pickup_code_hash,
    pickup_code_issued_at, pickup_code_expires_at, expires_at
  ) VALUES (...);

  UPDATE matches SET status = 'accepted', responded_at = now()
   WHERE id = :match_id AND status = 'suggested';
COMMIT;
```

The listing row lock serializes competing claims. The loser sees the updated counters after the
lock is released and must return HTTP 409, not a generic error. The `CHECK` constraints are the
last line of defence.

#### B. Confirm reservation

```text
BEGIN;
  SELECT * FROM listings WHERE id = :listing_id FOR UPDATE;
  UPDATE claims
     SET status = 'reserved',
         expires_at = :pickup_end + :pickup_grace,
         pickup_code_expires_at = :pickup_end + :pickup_grace
   WHERE id = :claim_id
     AND status = 'provisional'
  RETURNING *;
  -- if no row: the claim already moved or was cancelled; return current state/409
COMMIT;
```

No quantity changes. Confirmation only extends the deadline.

#### C. Cancel reservation

```text
BEGIN;
  SELECT * FROM listings WHERE id = :listing_id FOR UPDATE;
  UPDATE claims
     SET status = 'cancelled',
         cancelled_at = now(),
         cancellation_reason = :reason,
         pickup_code_expires_at = now()
   WHERE id = :claim_id
     AND status IN ('provisional','reserved','on_the_way','awaiting_confirmation')
  RETURNING quantity_reserved;

  -- ONLY if a row was returned:
  UPDATE listings
     SET reserved_quantity = reserved_quantity - :quantity_reserved,
         updated_at = now()
   WHERE id = :listing_id;
COMMIT;
```

The guarded `UPDATE` is the exactly-once mechanism. A repeated cancel sees zero matching rows
and must not subtract again. `completed` is never in the allowed set.

#### D. Expire reservation

The scheduler uses the same guarded transition, in one transaction per claim:

```text
BEGIN;
  SELECT id, listing_id, quantity_reserved
    FROM claims
   WHERE status IN ('provisional','reserved','on_the_way','awaiting_confirmation')
     AND expires_at <= now()
   FOR UPDATE SKIP LOCKED
   LIMIT :batch;

  -- for each claim:
  UPDATE claims SET status = 'expired', pickup_code_expires_at = now()
   WHERE id = :claim_id
     AND status IN ('provisional','reserved','on_the_way','awaiting_confirmation')
  RETURNING quantity_reserved;

  -- if updated: UPDATE listings SET reserved_quantity = reserved_quantity - :r ...
  -- if not updated: another worker already handled it; do nothing
COMMIT;
```

`SKIP LOCKED` lets multiple workers run without double-processing. Cancellation and expiry race
safely: only one transition wins.

#### E. Complete reservation

Completion is the handover. It requires both confirmations and a verified pickup token.

```text
BEGIN;
  SELECT * FROM listings WHERE id = :listing_id FOR UPDATE;
  SELECT * FROM claims WHERE id = :claim_id FOR UPDATE;

  -- require active status, both confirmations, code verified, collected <= reserved
  UPDATE claims
     SET status = 'completed',
         completed_at = now(),
         quantity_collected = :collected,
         collected_weight_kg = :weight_or_null,
         pickup_code_used_at = COALESCE(pickup_code_used_at, now())
   WHERE id = :claim_id
     AND status IN ('provisional','reserved','on_the_way','awaiting_confirmation')
  RETURNING quantity_reserved;

  -- ONLY if a row was returned:
  UPDATE listings
     SET reserved_quantity = reserved_quantity - :quantity_reserved,
         collected_quantity = collected_quantity + :collected,
         updated_at = now()
   WHERE id = :listing_id;

  -- if available_quantity = 0 and no active claim remains: status = 'picked_up'
  -- if remainder remains and safe_until > now(): status = 'available'
  -- if remainder remains and safe time is gone: status = 'expired'
COMMIT;
```

The remainder `reserved - collected` automatically returns to availability because the whole
hold is removed from `reserved_quantity` and only `collected` is added to `collected_quantity`.
If the team prefers SRS UC-11 A1 literally ("the rest becomes a new Available listing"), the
service must create a new listing and close the old one. That is U13.

#### F. Reject or fail

The SRS does not define a donor "reject claim" action. The supported paths are:

- donor cancels the listing (cancels active claims, releases holds, notifies);
- recipient cancels;
- scheduler expires a missed pickup;
- administrator override with an audit reason.

There is no separate `rejected` claim status. If the team wants one, it must be added to the
claim enum and to this lifecycle (U10/U17).

### 6.6 Concurrency and lock rules

1. Lock the **listing first**, then the claim. Always use the same order to avoid deadlocks.
2. Use `SELECT … FOR UPDATE` on the listing for create, cancel, expire and complete.
3. Use `FOR UPDATE SKIP LOCKED` in the expiry worker.
4. Keep the lock duration short; do not call AI, maps, email or storage inside the transaction.
5. Send notifications after commit.
6. Return HTTP 409 for a lost race or stale state; HTTP 422 for invalid input.
7. Never compute availability on the client and trust it.

### 6.7 Reconciliation

Because listing counters are a cache, a reconciliation query must exist:

```sql
SELECT l.id,
       l.reserved_quantity,
       COALESCE(SUM(c.quantity_reserved) FILTER (
         WHERE c.status IN ('provisional','reserved','on_the_way','awaiting_confirmation')
       ), 0) AS expected_reserved,
       l.collected_quantity,
       COALESCE(SUM(c.quantity_collected) FILTER (
         WHERE c.status = 'completed'
       ), 0) AS expected_collected
FROM listings l
LEFT JOIN claims c ON c.listing_id = l.id
WHERE l.status <> 'draft'
GROUP BY l.id
HAVING l.reserved_quantity <> expected_reserved
    OR l.collected_quantity <> expected_collected;
```

Run it as an admin diagnostic job. If a mismatch is found, repair inside a transaction by
recomputing both counters from claims, then write an `activity_logs` entry. The query must
never repair silently.

### 6.8 Tests required

| Test | Expected result |
| --- | --- |
| Two sessions claim the last unit concurrently | One succeeds; the other gets a conflict; `reserved_quantity` never exceeds total |
| Claim more than available | Rejected; counters unchanged |
| Draft listing with null required fields | Saves successfully; availability 0; not browsable |
| Publish incomplete draft | Rejected by service/DB; status remains draft |
| Cold-chain food published without temperature | Cannot become `available`; may become `pending_review` |
| Cancel twice | First releases the hold; second changes nothing |
| Expire twice / cancel vs expire race | One terminal transition; one release |
| Complete twice | One completion; one collected increment; one impact row |
| Partial completion | `reserved -= r`, `collected += c`, remainder available if safe |
| Completed claim attempts cancel | Rejected; inventory unchanged |
| Reconciliation after every test | No mismatch |
| Pickup code reuse/expiry/wrong claim | Rejected; no state change |
| Completed claim with unknown weight | Pickup counted; kg/meals unaffected |

---

## 7. Issue 4 — Single-use pickup code

### 7.1 Corrected claim fields

| Field | Purpose |
| --- | --- |
| `pickup_code_hash` | HMAC/SHA-256 hash of the one-time token. Unique when present. No plaintext code is stored. |
| `pickup_code_issued_at` | When the current token was issued |
| `pickup_code_expires_at` | When the token stops being valid |
| `pickup_code_used_at` | When the token was successfully used; **NULL means unused** |
| `pickup_code_attempts` | Failed verification attempts, for rate limiting/lockout |
| `pickup_code_last_attempt_at` | Last failed attempt time |

The token is generated by the backend, returned once to the recipient's pickup screen (and
encoded in the QR), and stored only as a hash. If the recipient needs a new code, the service
rotates it: generate a new token, replace the hash, reset attempts, set new issue/expiry times.
Rotation invalidates the old token immediately.

### 7.2 Expiry and invalidation

- A provisional claim's code is valid until `pickup_code_expires_at`
  (default `claim_hold_minutes` after issue).
- On confirmation, the code expiry moves to `pickup_end + pickup_grace_minutes`.
- On cancel or expiry, `pickup_code_expires_at = now()`.
- On completion, `pickup_code_used_at` is set and the claim becomes terminal.
- A token is invalid if the claim is not active, the claim is not the one presented, the token
  is expired, or `pickup_code_used_at` is not null.

### 7.3 Verification algorithm

```text
BEGIN;
  -- 1. authenticate the caller as the donor who owns the listing (or admin override)
  -- 2. load the claim by claim_id and lock it FOR UPDATE
  -- 3. reject if claim.listing_id is not owned by caller
  -- 4. reject if claim.status not in ('reserved','on_the_way','awaiting_confirmation')
  -- 5. reject if pickup_code_used_at IS NOT NULL
  -- 6. reject if pickup_code_expires_at <= now()
  -- 7. reject if attempts >= limit
  -- 8. compare hash in constant time
  --    on failure: attempts += 1, last_attempt_at = now(), commit, return 401/429
  -- 9. on success: pickup_code_used_at = now(), donor_confirmed_at = now(),
  --    status = 'awaiting_confirmation' (or completed if recipient already confirmed)
  -- 10. write activity log
COMMIT;
```

The comparison is scoped to the claim, not a global lookup by code. That prevents a code from
another claim being accepted even if the value collides. The unique hash also makes collisions
practically impossible.

### 7.4 Protection against the four attacks

| Risk | Protection |
| --- | --- |
| Reusing an already-used code | `pickup_code_used_at` is checked inside the row lock; a second attempt sees non-null and fails; the guarded update prevents double completion |
| Using an expired code | `pickup_code_expires_at <= now()` is rejected; cancel/expire sets expiry to now |
| Using a code from another claim | Verification loads the claim first and checks donor ownership + listing + claim id; it never searches globally by code and accepts a match |
| Unauthorized collection confirmation | Only the listing's donor (or an audited admin override) can verify; the recipient cannot mark the donor confirmation; both confirmations are required for completion |

### 7.5 Privacy and storage

- Do not store a plaintext pickup code or password.
- Do not store the QR payload as text; generate it at issue time from the claim id and token.
- Do not expose `pickup_code_hash` in any API response.
- Rate-limit verification by claim and by user; after the limit, the code is locked until the
  recipient rotates it or an admin intervenes.
- Log verification success/failure metadata in `activity_logs` without the token.

### 7.6 Status of this correction

RECOMMENDED. The SRS requires a single-use code; hashing and attempt limits are security
hardening, not a new product requirement. The hashing choice is U16.

---

## 8. Issue 5 — Organisation membership and historical records

### 8.1 Option A vs Option B

| Criterion | Option A: one organisation per user | Option B: membership table |
| --- | --- | --- |
| Structure | `users.organisation_id` | `organisation_members(user_id, organisation_id, member_role)` |
| SRS fit | Close to SRS `Organisation.user id` and UC-01 (one organisation at registration) | Extends the SRS; no membership entity is listed |
| Beginner-team effort | Low: one nullable FK, simple RLS | Higher: join table, role per membership, invitation flow, more RLS |
| Multiple staff per organisation | Supported (many users point to one org) | Supported |
| One person in several organisations | Not supported | Supported |
| Organisation-specific roles (owner/staff) | Not supported | Supported |
| Historical membership | Lost when `users.organisation_id` changes | Retained as rows |
| RLS complexity | Low | Medium |
| Fit for v1 scope | **Recommended** | Recommended only if the team expects shared/multi-org users |

**Recommendation: Option A for v1.** It matches the SRS registration flow and is much easier
for a three-member beginner team to implement safely. Many staff accounts can already share one
organisation. If the team expects volunteers to work for multiple shelters, choose Option B
before migrations. This is **U7 and requires team approval**.

If Option B is approved later, the migration path is: create `organisation_members`, copy
`users.organisation_id` into it, keep `users.organisation_id` temporarily for compatibility,
then drop it after all queries move. Do not implement both as competing sources of truth.

### 8.2 SRS conflict to record

SRS §4.5 lists `Organisation` with a singular `user id`, which could imply one user per
organisation. The recommended Option A allows **many users per organisation** and **at most one
organisation per user**. That is an extension, not a contradiction of the registration flow,
but it must be acknowledged in the team review.

### 8.3 Historical attribution

Phase 02 used `claims.organisation_id ON DELETE SET NULL`, which silently erases the
organisation from a completed claim if the organisation row is removed. That is unacceptable
for impact reporting and audit.

Recommended approach, combining soft deletion, restrictive FKs and snapshots:

1. **Soft-deactivate organisations.** Add `organisations.deactivated_at` and
   `deactivated_by_user_id`. A deactivated organisation remains readable for history but cannot
   be used for new listings/demands/claims. Normal platform use excludes it.
2. **Never hard-delete an organisation with history.** Use `ON DELETE RESTRICT` for
   `claims.recipient_organisation_id`, `claims.donor_organisation_id`, `listings.organisation_id`,
   `demands.organisation_id`, `users.organisation_id` and `organisation_documents.organisation_id`.
3. **Snapshot names on claims.** Add `recipient_organisation_name` and
   `donor_organisation_name` at claim creation. If the organisation is renamed or deactivated,
   the claim still shows the name used at handover. These are display snapshots, not foreign
   keys.
4. **Keep donor attribution through the listing.** `claims.listing_id` is `RESTRICT`; the
   listing keeps `donor_user_id` and `organisation_id`. The claim also stores the donor
   organisation snapshot so a later listing edit cannot rewrite the claim's history.
5. **Anonymise users instead of deleting history.** Users may request account deletion. Set
   `account_status = 'deactivated'`, replace PII with anonymised values, record
   `anonymised_at`, and keep claim/listing IDs. A hard delete is allowed only when the user has
   no historical rows.
6. **Audit every deactivation/override.** Write `activity_logs` with actor, reason and time.

### 8.4 Deletion policy summary

| Relationship | Action | Reason |
| --- | --- | --- |
| `claims.listing_id` → `listings.id` | `RESTRICT` | Completed claims are history |
| `claims.recipient_user_id` → `users.id` | `RESTRICT` | Preserve who collected |
| `claims.match_id` → `matches.id` | `RESTRICT` | Preserve the suggestion that led to the claim |
| `claims.recipient_organisation_id` / `donor_organisation_id` | `RESTRICT` | Preserve attribution |
| `listings.donor_user_id` → `users.id` | `RESTRICT` | Preserve donor |
| `listings.organisation_id` → `organisations.id` | `RESTRICT` | Preserve donor organisation |
| `users.organisation_id` → `organisations.id` | `RESTRICT` | Prevent accidental loss; deactivate instead |
| `organisation_documents.organisation_id` | `RESTRICT` | Verification evidence is historical |
| `listing_photos.listing_id`, `ai_assessments.listing_id` | `CASCADE` | Child evidence of a deleted draft has no meaning |
| `notifications.user_id` | `CASCADE` | Personal inbox; not business history |
| `activity_logs.actor_user_id` | `SET NULL` | Keep the log if the actor is removed; no check requires the actor |
| `matches.demand_id` | `SET NULL` | A browse-only match stays valid without a demand |
| `platform_settings.updated_by_user_id` | `SET NULL` | Configuration survives admin removal |
| `organisations.verified_by_user_id` | `RESTRICT` | `ck_org_verified_fields` requires the verifier once verified |
| `organisations.deactivated_by_user_id` | `RESTRICT` | `ck_org_deactivation` requires the actor once deactivated |
| `organisation_documents.reviewed_by_user_id` | `RESTRICT` | A completed document review must keep its reviewer |
| `listings.reviewed_by_user_id` | `RESTRICT` | `ck_listing_review_fields` requires the reviewer once reviewed |
| `ai_assessments.assessed_by_user_id` | `RESTRICT` | `ck_ai_admin_actor` requires the admin for an override |

**Why reviewer columns use `RESTRICT`:** `SET NULL` would clear a column that an existing
`CHECK` requires on the same row, so the delete would fail anyway or leave an invalid row. These
columns are history, and users with history are deactivated/anonymised rather than hard-deleted,
so `RESTRICT` does not block normal account closure.

### 8.5 Status of this correction

RECOMMENDED. Soft deletion and `RESTRICT` protect history. Name snapshots are a small extension
to the SRS; they are U13.

---

## 9. Issue 6 — Row Level Security (RLS)

### 9.1 Posture

Phase 01 recommends **deny-by-default at the database, authorization in FastAPI**. This design
keeps that posture:

- Enable RLS on every table in `public`.
- Create **no permissive policies for `anon` or `authenticated`** on business tables.
- FastAPI uses a server-side database role; the browser never receives the service-role key.
- RLS is defence in depth: even if someone obtains the anon key, direct table reads/writes fail.
- The effective permission matrix below is what the **service layer must enforce**. It is the
  contract for API tests.

If the team later wants direct read-only Supabase queries, add narrow `SELECT` policies only,
never write policies. That is U20.

### 9.2 Role vocabulary

| Code | Role |
| --- | --- |
| PU | Public/unauthenticated visitor |
| D | Authenticated donor |
| R | Authenticated recipient |
| OM | Organisation member (a donor/recipient linked to an organisation) |
| A | Administrator |
| S | System/service role (FastAPI, scheduler, worker) |

`S` is not a user type and must never be exposed to the frontend.

### 9.3 Effective access matrix

Legend: `R` read, `C` create, `U` update, `D` delete, `—` no access, `own` own rows only,
`scoped` rows the user participates in, `all` all rows.

| Table | Read | Create | Update | Delete | Direct DB RLS |
| --- | --- | --- | --- | --- | --- |
| `users` | D/R: own; OM: own (same-org basic profile via API only, no private contact); A: all; S: all; PU: — | S only (signup hook); A creates via trusted service | D/R: own safe profile fields; A: role/status via admin service; S: all | S/A only via deactivation/anonymisation; no hard delete with history | Deny anon/auth |
| `organisations` | D/R: verified public summary; OM: own org; A: all; S: all; PU: — | S/A (registration/verification service) | OM: own profile; A: verification/deactivation; S: all | A/S: soft deactivate only; no hard delete with history | Deny anon/auth |
| `organisation_documents` | OM: own org; A: all; S: all; PU: — | OM: own org via signed upload; S; A only if assisting | A: review fields; S: all; OM: replace by new version, not overwrite | No hard delete; supersede/reject; A/S retention only | Deny anon/auth |
| `listings` | D: own; R: published/available only; OM: own org; A: all; S: all; PU: — | D/OM donor: own; S; R: — | D/OM: own draft/editable fields; A: review/status; S: all status/counters | D: own draft with no claims; S/A cleanup; otherwise cancel | Deny anon/auth |
| `listing_photos` | Same as parent listing; R sees published photos only; PU: — | D/OM listing owner; S | D/OM: caption/order before claim; S | D/OM: own unclaimed listing; S/A | Deny anon/auth |
| `ai_assessments` | D: own listing; R: current risk summary via API only; A: all; S: all; PU: — | S only (rules/AI/admin override) | None (append-only; `is_current` flag may be toggled by S) | None (history retained) | Deny anon/auth |
| `demands` | R: own; A: all; S: all; D: —; PU: — | R: verified only; S | R: own open demand; S: status | R: close via status; S/A cleanup only | Deny anon/auth |
| `matches` | R: own; A: all; S: all; D: —; PU: — | S only (matching service) | R: accept/decline own via service; S: expiry; A: override | None; expire/archive only | Deny anon/auth |
| `claims` | R: own; D: claims on own listings; OM: org-scoped; A: all; S: all; PU: — | R: verified only via service; S | R: cancel/on-the-way/confirm own; D: handover confirm on own listing; S: all transitions/counters; A: audited override | None; cancel/expire only | Deny anon/auth |
| `notifications` | Own only; A: own only by default; S: all; PU: — | S only | Own `is_read`/`read_at`; S: delivery metadata | S retention job only | Deny anon/auth |
| `activity_logs` | A: all; S: all; D/R/OM: —; PU: — | S only | None | None | Deny anon/auth |
| `platform_settings` | A: all; authenticated: safe subset via API; S: all; PU: — | S seed only | A via admin service; S | None | Deny anon/auth |
| `impact_stats` (view) | D/R/OM: own/org rows; A: all + platform totals; S: all; PU: — (aggregate only if approved) | — | — | — | View; `security_invoker` or backend only |
| `auth.users` (external) | Supabase Auth own session only; S: backend verification; PU: — | Supabase Auth signup only | Supabase Auth only | Supabase Auth/admin only | Not in `public`; no PostgREST access |

### 9.4 Mandatory security rules and where they are enforced

| # | Rule | Enforcement |
| --- | --- | --- |
| 1 | A user cannot change their own role to administrator | No client write to `users.role`; service-only admin endpoint; DB trigger/column privilege rejects direct role changes |
| 2 | Admin assignment is trusted server-side | Seed/invite or `SECURITY DEFINER` admin function; audit log; never a signup role |
| 3 | Donors cannot access another donor's private information | API scoping by `donor_user_id`; RLS deny; no generic listing query for donors |
| 4 | Recipients cannot see exact pickup address before an authorized claim | API projection/view excludes `pickup_address` and exact `pickup_location`; only area/distance before claim; reveal after claim |
| 5 | Private organisation documents are not public | Private bucket; no anon policy; signed URLs; admin/owner only |
| 6 | Users cannot directly manipulate reserved/collected counters | Service-only writes; column privileges/trigger; no counters in client payloads |
| 7 | AI assessment history is not editable by ordinary users | Append-only; no update/delete grants; service inserts; owner sees summary only |
| 8 | Users only access their own notifications | `notifications.user_id = auth.uid()` in any future policy; service scopes every query |
| 9 | Activity logs cannot be modified | Append-only; no update/delete policy; service insert only |
| 10 | Service-role access is never exposed to the frontend | Backend-only secret; never in `NEXT_PUBLIC_*`; key rotation procedure |

### 9.5 Administrator provisioning

Recommended flow:

1. Admin accounts are created by seed or by an existing administrator through a trusted
   server-side endpoint.
2. The endpoint requires an authenticated admin and writes `activity_logs`.
3. `users.role` and `users.account_status` are not in the client-updatable field set.
4. A database trigger (conceptual) rejects `role`/`account_status` changes unless the session
   carries a trusted admin context set by the service, or the change is made by the service
   role.
5. Self-registration accepts only `donor` or `recipient`; an `admin` selection is rejected.
6. No invitation code is stored in the database in plaintext.

### 9.6 Storage policies (conceptual)

| Bucket | Access |
| --- | --- |
| `food-photos` | Owner donor/org uploads; recipients read only photos of listings they may view; admin read; no public bucket |
| `avatars` | Owner upload; authenticated read of avatars; admin read |
| `verification-documents` | Organisation members upload; admin reads; no other user; no public URL |
| `impact-reports` (if used) | Owner/admin only; signed URL |

### 9.7 Status of this correction

RECOMMENDED. The deny-by-default posture matches Phase 01. The matrix is conceptual; no policy
SQL is created in this phase.

---

## 10. Additional design reviews

### A. Matching cardinality

**Evidence:** SRS UC-08 says the Matching Agent picks the highest-scoring pair for each listing,
creates a Match with status `suggested`, and "a listing has only one active suggested match at a
time." A recipient can receive suggestions for different listings. A match expires in 10–15
minutes. UC-09 allows a claim from a suggested match **or** directly from browsing. SRS §4.5
lists Match and Claim as separate entities.

**Recommendation:**

- Keep `matches` and `claims` separate.
- One **active suggested** match per listing at a time, enforced by a partial unique index
  `UNIQUE (listing_id) WHERE status = 'suggested'`.
- One recipient may have many match rows across listings and over time.
- A listing may have many historical matches (declined, expired, accepted) but only one live
  suggestion.
- `expires_at` marks staleness; the scheduler sets `expired`. A new suggestion is allowed only
  after the old one is no longer `suggested`.
- A claim may be direct (`match_id NULL`) or from a match. `claims.match_id` is unique when
  present, so one match leads to at most one claim.
- Accepted/declined matches are terminal; re-dispatch creates a new match row.
- Do not combine the tables. A suggestion has no reserved quantity; a claim does.

**Open:** parallel suggestions to several recipients at once would require dropping the partial
unique index and adding a new "offer" concept. That is U15; it is not recommended for v1.

### B. Food category and storage condition

These are different concepts and must stay separate:

| Concept | Values | Column |
| --- | --- | --- |
| Food category/type | `cooked_meals`, `bakery`, `packaged`, `raw_produce`, `beverages` (SRS §4.4) | `listings.category`, `demands.category` |
| Storage condition | `ambient`, `hot_holding`, `refrigerated`, `frozen` | `listings.storage_condition` |

The frontend's six "categories" include Refrigerated and Frozen. Those are storage conditions
and must be mapped to `storage_condition`, not stored as food types. Beverages must be added to
the category list. The final vocabulary is U3. The AI safe-time rules depend on food type and
storage, so mixing them produces wrong deadlines.

### C. Maximum food photos

SRS M-02 and UC-03 say **1 to 3 photos**. The existing frontend allows 4. The SRS is the
primary requirement. The design maximum is **3**:

- `sort_order` is `0..2` (not `0..5`).
- The upload service enforces at most 3 rows per listing.
- A draft may have 0 photos; publication requires at least 1.
- If the team formally approves a change to 4, update the SRS/requirement record first, then the
  schema and UI. Do not silently follow the frontend.

### D. Administrator permissions

Covered in §9.5. The key rule: `role` and `account_status` are never client-writable. Admin
assignment is a trusted server-side operation with an audit entry. Ordinary users cannot
promote themselves by editing a profile or crafting a request.

### E. ImpactStat

Covered in §5. Summary:

- **SRS conceptual entity:** `ImpactStat` (owner, period, meals, kg, pickups).
- **Physical table:** not recommended as source of truth; can drift.
- **Database view:** recommended now.
- **Materialized view:** recommended later if performance requires.
- **Calculated report:** the API/PDF layer groups the view; it is not a separate entity.

The team must approve replacing the SRS entity with a reporting view (U4).

### F. Organisation requirements

- **Donors:** SRS §3.5 actors include restaurants, supermarkets, event hosts **or individuals**.
  A donor organisation is therefore optional. `listings.organisation_id` is nullable.
- **Recipients:** SRS describes a recipient as a verified shelter, food bank or community group;
  UC-01 requires organisation name, type, address and documents; UC-02 verifies the recipient
  account/organisation. A recipient should therefore have an organisation, and claim/demand
  operations require `verification_status = 'verified'`.
- **Do not assume every individual recipient has an organisation** unless this SRS reading is
  confirmed. The design keeps `users.organisation_id` nullable at the database level and
  enforces the recipient-organisation requirement in the service. This lets registration start
  before the organisation is verified and avoids blocking a future individual-recipient policy.
  The product decision is U18.

---

## 11. Consolidated business rules

| ID | Rule | Source | Enforcement |
| --- | --- | --- | --- |
| BR-01 | `safe_until > prepared_at` | UML | DB check when both present; submission gate |
| BR-02 | Refrigerated/frozen food requires temperature evidence before publication | UML | DB check on `available`; pending-review path allowed |
| BR-03 | Allergens explicitly declared, including `None` | UML | Submission gate + app |
| BR-04 | At least one photo and safety declaration before publish | UML | App/service + `food_safety_declared` gate |
| BR-05 | Flagged food has zero available quantity | UML | Generated availability + status |
| BR-06 | Only available, unexpired, approved food is discoverable | UML | Browse query + availability |
| BR-07 | First valid claim wins; no overbooking | SRS/NFR | Row lock + guarded transitions + checks |
| BR-08 | `collected ≤ reserved` | UML | DB check |
| BR-09 | Partial collection remainder is re-offered only if safe | SRS UC-11 | Service; U13 |
| BR-10 | AI may shorten, never extend, the rule safe time | SRS §4.4 | Service + DB check |
| BR-11 | Risk 67–100 blocks publication | SRS §4.4 | Service + pending/rejected state |
| BR-12 | Match score < 50 is not suggested | SRS §4.4 | Matching service |
| BR-13 | Suggested match expires in 10/15 minutes | SRS UC-08 | `expires_at` + scheduler |
| BR-14 | Only verified recipients claim/post demands | SRS §3.5 | Service check |
| BR-15 | Max 3 active claims and 3 open demands | SRS UC-06/09 | Service check inside transaction |
| BR-16 | Demand expires after 24 hours | SRS UC-06 | Scheduler |
| BR-17 | Pickup code is single-use | SRS UC-11 | Hash + used_at + guarded verification |
| BR-18 | Both sides confirm handover | SRS UC-11 | Two timestamps + completion check |
| BR-19 | Exact address/phone only after claim | SRS UC-03/09 | API projection + RLS |
| BR-20 | Only completed claims count for impact | SRS UC-13 | View filter |
| BR-21 | Admins cannot self-register | SRS UC-01 | Registration service |
| BR-22 | Rejection requires a reason; decisions audited | SRS UC-02/14 | Service + activity log |
| BR-23 | Notifications retained 30 days | SRS UC-12 | Cleanup job |
| BR-24 | Expired food is never re-activated | SRS UC-15 | Terminal status |
| BR-25 | A draft may be incomplete but is never public | SRS UC-03 A6 | Nullable draft columns + status |
| BR-26 | Completed claims with unknown weight still count as pickups | SRS UC-13 + integrity | Impact view |
| BR-27 | Cancellation/expiry releases a hold exactly once | SRS/NFR | Guarded update + transaction |
| BR-28 | Historical organisation attribution is preserved | SRS UC-02/13 + audit | Soft delete + RESTRICT + snapshots |

---

## 12. Assumptions

These are **assumptions**, not approved requirements.

| # | Assumption | Impact if wrong |
| --- | --- | --- |
| A1 | One organisation per user is enough for v1. | Need `organisation_members` and membership roles (Option B). |
| A2 | Partial-quantity claims are allowed. | Need the strict whole-listing claim model and a different status/remainder rule. |
| A3 | A provisional hold exists before confirmation. | If claim = reserved immediately, remove `provisional` and adjust expiry. |
| A4 | `kg_per_meal = 0.4` and impact may be reported with unknown weight. | Non-kg units need a conversion policy; see U5. |
| A5 | Supabase PostGIS is enabled. | Fall back to numeric lat/lng + Haversine. |
| A6 | Recipients need an organisation; donors may be individuals. | If donors must be organisations, make `listings.organisation_id` required. |
| A7 | Admin accounts are seeded/invited; no self-registration. | Registration rules and RLS change. |
| A8 | Photos/documents live in private buckets. | If public, remove signed-URL logic but keep access rules. |
| A9 | Timestamps are UTC; display uses `platform_settings.timezone`. | Reporting "today" boundaries must use a configured timezone. |
| A10 | Food categories are a fixed list for v1. | Add a `food_categories` lookup table. |
| A11 | A pickup code can be hashed and re-issued/rotated without storing plaintext. | If the UI must re-display the same code indefinitely, the design needs a different secret-retrieval mechanism. |
| A12 | A completed claim can store a nullable weight snapshot. | If rejected, impact must derive weight from the listing pro rata. |

---

## 13. Unresolved decisions requiring team approval

U1–U12 were carried from Phase 02. U13–U20 are new in Phase 02.1. **None is approved.**

| # | Decision | Options | Recommended | Why it matters |
| --- | --- | --- | --- | --- |
| U1 | Partial vs whole-listing claims | (a) partial claims; (b) one active claim per listing | (a) partial | Changes constraints, status meaning, UI copy, remainder handling |
| U2 | Provisional claim state | (a) `provisional → reserved`; (b) claim immediately `reserved` | (a) preserves UML sequence | Affects pickup code timing, expiry and donor notifications |
| U3 | Food category vocabulary | SRS 5 types vs UI 6 categories | SRS types, with storage separated | AI safe-time rules need food type |
| U4 | Impact storage | (a) view; (b) stored table; (c) materialized view | (a) now, (c) later | Deviates from SRS "ImpactStat" entity |
| U5 | Weight for non-kg units | (a) optional `total_weight_kg`; (b) only kg counts; (c) per-category conversion | (a) + unknown-weight reporting | Otherwise meals/kg reporting is wrong |
| U6 | Organisation types | SRS (NGO/shelter/community) + donor businesses | `ngo, shelter, community, business, other` | Drives validation and reporting |
| U7 | Multi-user organisations | (a) one org per user; (b) membership table | (a) for v1 | Affects verification, ownership and RLS |
| U8 | Claim from match vs direct | (a) both; (b) match only | (a) per SRS UC-09 | Removes a valid user path if wrong |
| U9 | `picked_up` vs `completed` naming | listing `picked_up`; claim `completed` | as proposed | Frontend status mapping |
| U10 | Rejection representation | `review_status = rejected` + `status = cancelled` vs new `rejected` status | as proposed | Status enums and UI badges |
| U11 | Store `email` in `users` | duplicate of Auth vs convenience | keep a synced copy | Search/reporting without Auth joins |
| U12 | Notification channels | in-app + email vs add SMS/push | in-app + email for v1 | Extra provider work |
| U13 | Historical organisation snapshots | (a) FK only; (b) FK + name snapshots on claims | (b) name snapshots | Preserves attribution after rename/deactivation |
| U14 | `collected_weight_kg` snapshot on claims | (a) add nullable snapshot; (b) derive from listing each report | (a) snapshot | History stays correct after listing edits |
| U15 | Suggested match cardinality | (a) one active suggestion per listing (SRS); (b) parallel suggestions | (a) | Parallel offers need a different model and status |
| U16 | Pickup code storage | (a) hash + rotation; (b) plaintext code + used_at | (a) hash | Security vs UI re-display complexity |
| U17 | Admin handover override | (a) no override without code; (b) audited admin override | (a) for v1, (b) documented exception | Dispute handling in SRS UC-14 A2 |
| U18 | Recipient organisation requirement | (a) required for claim/demand; (b) individual recipients allowed | (a) for v1 per SRS | Registration and verification flow |
| U19 | Physical ImpactStat table | (a) no, view; (b) yes, course deliverable; (c) cache table | (a)/(c) | Course submission may expect the entity as a table |
| U20 | RLS implementation posture | (a) deny-all + FastAPI auth; (b) database policies | (a) for v1 | Complexity vs defence in depth |

---

## 14. What must happen before implementation

1. Team reviews and approves this document, `DATABASE_ERD.md`, `DATABASE_DATA_DICTIONARY.md`
   and `ERD_REVIEW_CHECKLIST.md`.
2. Resolve U1–U20, especially U1, U2, U3, U4, U5, U7, U13, U14, U16 and U18.
3. Commit the UML PDF and SRS to `docs/references/` so the approved sources live with the code.
4. Confirm the photo limit is 3 (SRS) and update the frontend requirement if it is not.
5. Only then write SQL migrations and FastAPI models in a separately approved phase.

**Nothing in this phase creates a table, migration, policy or API.**

---

## 15. Plain-language summary for the team

- **Drafts are allowed to be unfinished.** The database only checks the important things when
  the donor submits or publishes, not while typing.
- **Incomplete or unsafe food can never become public.** The database and the publish service
  both refuse it.
- **Impact always counts every completed pickup.** Missing weight affects kilograms and meals,
  but it never deletes the pickup from the count.
- **Two people cannot take the same food.** The reservation locks the listing, and every cancel
  or expiry releases the hold exactly once.
- **The pickup code is one-time.** We store a hash and the time it was used; a second use,
  expired code or code from another claim is rejected.
- **History is not erased.** Organisations are deactivated, not deleted, and completed claims
  keep their organisation names.
- **Drafts and private data are protected.** RLS blocks direct database access; FastAPI enforces
  who can see what; the service-role key never goes to the browser.
- **Matching and claiming are different.** A match is a suggestion; a claim is a real quantity
  hold.

---

*End of DATABASE_DESIGN_DECISIONS.md*
