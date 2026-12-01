# Database Design Decisions — Smart Food Waste Exchange Platform

**Phase:** 02.2 — Final database design reconciliation after team approval (design only)
**Prepared:** 2 December 2026
**Author:** Backend/database workstream (Nasib)
**Status:** Decisions **U1–U20** and technical questions **TQ1–TQ9** are **formally approved by the team (2 December 2026)**. Nothing has been implemented.
**Supersedes:** the Phase 02 and Phase 02.1 versions of this document.

> This phase records the team's formal approval of U1–U20 and reconciles the four database
> documents with those approved decisions. It does **not** create tables, migrations, RLS
> policies, storage buckets, API endpoints or application code. Every SQL fragment is
> conceptual.

---

## 0. Documents and evidence used

| Document | Location | Availability |
| --- | --- | --- |
| `docs/references/CSE327-UML-Diagram.pdf` (9 pages) | Repository (TQ8) | Verified original, byte-identical to the approved UML; committed 2 December 2026 |
| `docs/references/SRS_Smart_Food_Waste_Exchange_Platform_v1.0.pdf` (46 pages, v1.0, 31 Oct 2026) | Repository (TQ8) | Verified original, byte-identical to the approved SRS v1.0; committed 2 December 2026 |
| `docs/Phase 1/BACKEND_AUDIT.md` | Repository | Read |
| `docs/Phase 1/BACKEND_ARCHITECTURE.md` | Repository | Read |
| `docs/Phase 1/API_IMPLEMENTATION_PLAN.md` | Repository | Read |
| `docs/Phase 1/BACKEND_PHASE_ROADMAP.md` | Repository | Read |
| Phase 02.1 documents | `docs/Phase 2/` | Read and reconciled in this phase |
| Team decision review | U1–U20 formally approved, 2 December 2026 | Recorded in `ERD_REVIEW_CHECKLIST.md` |

> **Repository note:** the four database documents live at `docs/Phase 2/`. The verified
> approved SRS and UML PDFs are committed at `docs/references/` (TQ8, closed 2 December 2026).
> The SRS is byte-identical to the approved v1.0 source (31 Oct 2026); it was renamed from
> the local download artifact `SRS_Smart_Food_Waste_Exchange_Platform-2.pdf` — a
> browser-generated duplicate suffix that would be confusing in the repository — to record
> the document's own approved version label. No PDF content was modified.

### 0.1 UML evidence

| UML element | Page | What it establishes |
| --- | --- | --- |
| Use Case Diagram | 2 | Actors Recipient, Donor, Administrator; browse, reserve, confirm collection, matching, notifications, moderation |
| Submit Food Donation specification | 3–4 | Main flow; alternates A1–A6; exceptions E1–E2; business rules BR-01…BR-06 |
| Submit Food Donation sequence | 4 | Validation and verification; saves draft or submits for review |
| Reserve Food sequence | 5 | Atomic quantity hold; provisional reservation; stock-race rejection |
| Confirm Food Collection communication | 6 | `confirmCollection(reservationId, collectedQty)`; `collectedQty ≤ reservedQty`; completion; impact update |
| Class diagram | 8 | `User`, `Donor`, `Recipient`, `Administrator`, `Donation`, `FoodPhoto`, `Reservation`, `Notification`, `ActivityLog`, services |

### 0.2 SRS evidence

§3.4 modules (M-01…M-08), §4.3 listing lifecycle, §4.4 AI risk and safe-time rules, §4.5 key
data entities, §5.3 use cases UC-01…UC-15, §7 non-functional requirements, Appendix B open
decisions. UC-11 A1 (remainder becomes a new Available listing) is treated as an
**SRS-derived requirement** — see §10.3.

### 0.3 Source conflicts and their resolution

| Conflict | Sources | Resolution (approved) |
| --- | --- | --- |
| Cold-chain temperature missing | UML A3 pending review vs SRS UC-03 A1 keeps data | Drafts may omit temperature; missing cold-chain evidence blocks publication (U3) |
| Draft state | SRS lifecycle starts at Draft vs UML saves directly | Draft is a real database state with incomplete columns (U3) |
| Claim quantity model | SRS UC-09 one recipient vs UC-11 A1 partial quantity | Partial claims approved (U1); one active reservation per listing |
| Organisation membership | SRS singular `Organisation.user id` vs multi-user reality | `organisation_members` join table approved (U7) |
| ImpactStat | SRS entity vs derived reporting | Normal database view approved (U4/U19) |
| Photo maximum | SRS 1–3 photos vs frontend 4 | Design maximum 3; frontend correction is integration work |
| Remainder re-listing | SRS UC-11 A1 new listing vs Phase 02.1 same-listing simplification | SRS UC-11 A1 behaviour preserved; **not** part of U13 |

---

## 1. Status labels used in this document

| Label | Meaning |
| --- | --- |
| **APPROVED DECISION (U#)** | Formally approved by the team (U1–U20). The design must follow it. |
| **SRS/UML REQUIREMENT** | Stated in the SRS or the approved UML. Followed unless an approved U# supersedes it; the supersession is recorded. |
| **SRS-DERIVED REQUIREMENT** | A requirement carried from the SRS that no U# covers. Followed and clearly labelled, not invented. |
| **TECHNICAL DESIGN** | An implementation-shape choice derived from approved decisions, not itself a team decision. |
| **APPROVED TQ (TQ#)** | A technical question formally approved by the team (TQ1–TQ9, 2 December 2026). Recorded in §21; approving one is **not** implementation approval. |

---

## 2. Approved decisions summary (U1–U20)

All twenty decisions were formally approved by the team on 2 December 2026.

| # | Approved decision (one line) |
| --- | --- |
| U1 | Partial claims; one active reservation per listing; 15-minute provisional hold; exactly-once release; idempotent and concurrency-safe transitions |
| U2 | `provisional` claim created on request, quantity held immediately, confirmation turns it into `reserved` without re-reserving |
| U3 | Food categories (`cooked_meals`, `bakery`, `packaged`, `raw_produce`, `beverages`) separate from storage conditions (`ambient`, `hot_holding`, `refrigerated`, `frozen`); drafts may be incomplete; publication validates; AI never extends rule-based safe time |
| U4 | Impact statistics from a normal database VIEW over completed claims |
| U5 | Quantity, `quantity_unit` and optional `total_weight_kg`; controlled unit list; no automatic piece-to-kg conversion |
| U6 | Organisation types: `ngo`, `shelter`, `community`, `business`, `other`; businesses cover restaurants/supermarkets/event hosts in V1 |
| U7 | Multiple organisation memberships via an `organisation_members` join table with per-organisation roles and approval |
| U8 | Both direct claims (`match_id NULL`) and AI-recommended claims; AI never reserves automatically |
| U9 | `completed` is the final successful claim status; collection time in `collected_at`; actual collected quantity in `quantity_collected` |
| U10 | Listing statuses `draft / published / expired / cancelled` kept separate from review statuses `pending / approved / rejected` |
| U11 | Email stored only in Supabase Auth; no duplicate email column in `public.users` |
| U12 | In-app (primary) + email notifications; email delivery tracked separately with safe retries |
| U13 | Historical organisation IDs and name snapshots on claims; `RESTRICT` deletion; soft deactivation. **Organisation history only** |
| U14 | Nullable `collected_weight_kg` on claims; actual collected weight, never guessed |
| U15 | One active AI suggestion per listing; history preserved; AI never reserves |
| U16 | Pickup code stored as a keyed hash only; single use; issue/expiry/used tracking; attempt limits |
| U17 | Controlled administrator override for handover exceptions; mandatory reason, actor and audit |
| U18 | Both individual users and organisations can receive food; no forced organisation membership |
| U19 | Confirms U4: normal VIEW for V1; no physical `impact_stats` table |
| U20 | User-based RLS driven by the authenticated user's identity; FastAPI also authenticates and authorizes; service role never used for ordinary user requests |

---

## 3. Final model at a glance

### 3.1 One-paragraph design

A single `users` table stores profile and role; Supabase Auth owns credentials and email
(U11). `organisation_members` links users to organisations with per-organisation roles and
approval (U7), and recipients may be individuals with no organisation (U18). `listings`
stores food, safety and pickup data with a four-value lifecycle and a separate three-value
review state (U10); drafts may be incomplete (U3). `claims` are quantity holds with a
`provisional → reserved → … → completed` lifecycle, one active reservation per listing,
hashed single-use pickup tokens and actual collected quantity/weight snapshots
(U1/U2/U9/U14/U16). `matches` are suggestions only and never reserve stock (U8/U15).
`impact_stats` is a normal read-only view over completed claims (U4/U19). Historical
organisation attribution is preserved with `RESTRICT` foreign keys, soft deactivation and
name snapshots (U13). RLS is user-based: policies evaluate the authenticated user's identity
from the JWT, FastAPI performs request authorization, and the service role is reserved for
audited background/admin operations (U20).

### 3.2 Objects (14 tables + 1 view + external auth)

| # | Object | Type | Purpose |
| --- | --- | --- | --- |
| 1 | `organisations` | table | Donor businesses and recipient NGOs/shelters; verification, location, soft deactivation |
| 2 | `users` | table | Profile for every Supabase Auth user; role and account status; **no email column** (U11) |
| 3 | `organisation_members` | table | Approved multi-organisation memberships with per-organisation roles (U7) |
| 4 | `organisation_documents` | table | Private verification documents for admin review |
| 5 | `listings` | table | Surplus food offer; draft/publish lifecycle, safety evidence, inventory counters |
| 6 | `listing_photos` | table | 0–3 photos per listing; at least 1 required to publish |
| 7 | `ai_assessments` | table | Append-only rule/AI/admin assessment history |
| 8 | `demands` | table | Recipient food requests (organisation optional, U18) |
| 9 | `matches` | table | Explainable suggestions with score, route, expiry |
| 10 | `claims` | table | Reservation hold, pickup token, handover record, collected quantity and weight |
| 11 | `notifications` | table | Per-user in-app (primary) and email notifications (U12) |
| 12 | `email_deliveries` | table | Email delivery status and safe retries, separate from notification records (U12) |
| 13 | `activity_logs` | table | Append-only audit trail |
| 14 | `platform_settings` | table | Single-row configuration |
| — | `impact_stats` | **view** | Read-only impact reporting over completed claims (U4/U19) |
| — | `auth.users` | **external** | Supabase-managed credentials, email and sessions (U11) |

> **`email_deliveries` note:** U12 approves tracking email delivery status separately from
> notification records and supporting safe retries without duplicate notifications. This
> table is the TECHNICAL DESIGN consequence of that approval, not a new team decision.

### 3.3 Key integrity guarantees

| Guarantee | Mechanism |
| --- | --- |
| No plaintext passwords or emails in `public` | Credentials and email stay in Supabase Auth (U11) |
| Drafts can be incomplete | Business-required fields nullable while `submitted_at IS NULL` (U3) |
| Invalid or unapproved listings cannot be published | `review_status = 'approved'` + publication gates + conditional checks (U10) |
| Only one active reservation per listing | Partial unique index on active `claims` (U1) |
| No over-reservation or negative stock | Row lock + guarded claim transitions + `CHECK` backstops (U1) |
| Release happens exactly once | Guarded `UPDATE … WHERE status IN (active)` + same-transaction counter update (U1) |
| Confirmation never double-reserves | Confirmation only extends the deadline; no counter change (U2) |
| Completion is idempotent | Guarded terminal transition; counters move once (U1/U9) |
| Pickup token cannot be reused | Keyed hash, `pickup_code_used_at`, expiry, scoped verification (U16) |
| Historical attribution survives | Soft-deactivated organisations, `RESTRICT` FKs, name snapshots (U13) |
| Admin override is audited | Override columns on claims + `activity_logs` entry (U17) |
| Impact cannot drop unknown-weight pickups | `count(*)` for pickups; `sum` only over known weight (U4/U14/U19) |
| RLS is user-based and never bypassed for user requests | JWT identity propagation to the database (U20) |

---

## 4. U1/U2 — Reservation lifecycle and concurrency

### 4.1 Claim state machine (approved)

```text
                 confirm (before 15-min hold expires)
provisional ─────────────────► reserved ──► on_the_way ──► awaiting_confirmation ──► completed
     │                            │              │                  │
     │ expire (15 min)            │ expire / cancel                │ expire / cancel
     └────────────────────────────┴──────────────┴──────────────────┴──► cancelled / expired
```

- `provisional` — created on request; **holds the requested quantity immediately**; expires
  after `claim_hold_minutes` (15). The 15-minute timer applies **only** while the claim is
  `provisional`.
- `reserved` — the recipient confirmed in time. No quantity changes; the deadline moves to
  `pickup_end + pickup_grace_minutes` and the 15-minute timer stops.
- `on_the_way` / `awaiting_confirmation` — collection progress; no quantity change.
- `completed` — final successful status (U9); requires `collected_at`,
  `quantity_collected > 0` and both confirmations. Terminal.
- `cancelled` / `expired` — terminal; the held quantity is released exactly once.

### 4.2 One active reservation per listing

A partial unique index (conceptual) enforces U1's single-active-reservation rule:

```sql
CREATE UNIQUE INDEX uq_active_claim_listing
  ON claims (listing_id)
  WHERE status IN ('provisional','reserved','on_the_way','awaiting_confirmation');
```

While an active claim exists, no second claim can be created for the listing, even if
quantity remains. Competing near-simultaneous requests: the listing row lock serializes
them; the second request fails the unique index and receives HTTP 409.

### 4.3 Quantity definitions

| Term | Column | Meaning |
| --- | --- | --- |
| Total quantity | `listings.quantity_total` | Amount offered, in `quantity_unit`. `NULL` only while a draft. |
| Active reserved | `listings.reserved_quantity` | Cache: sum of `claims.quantity_reserved` for the single active claim. |
| Collected | `listings.collected_quantity` | Cache: sum of `claims.quantity_collected` for completed claims. |
| Available | `listings.available_quantity` | Generated:  unless `published` and review-approved, else `total − reserved − collected`. |
| Claim hold | `claims.quantity_reserved` | Amount held while the claim is active. |
| Claim collected | `claims.quantity_collected` | Actual collected amount at completion; `0 < collected ≤ reserved` (U9). |
| Remainder | calculated | `quantity_reserved − quantity_collected`; released on completion. |

All quantities use the listing's `quantity_unit` (U5). Weight is separate and only used for
impact.

### 4.4 Lifecycle transactions (conceptual)

Creation, confirmation, cancellation, expiry and completion are single transactions that
lock the listing row first, use guarded transitions, and send notifications after commit.
A guarded transition updates the claim only when its status is still active, and updates
the listing counters **only if a claim row was returned**. Repeating the same request
therefore changes nothing (idempotent). Completion requires both confirmations and a verified
pickup token (or an audited admin override, U17).

```text
BEGIN;
  SELECT * FROM listings WHERE id = :listing_id FOR UPDATE;
  -- service checks: published, review approved, safe_until > now(), quantity available,
  --   recipient eligible (U18), no active claim for this listing (U1)
  UPDATE listings SET reserved_quantity = reserved_quantity + :qty ...;
  INSERT INTO claims (... status='provisional', expires_at = now() + interval '15 minutes' ...);
COMMIT;
```

```text
-- release (cancel or expire), exactly once:
UPDATE claims SET status = :terminal, ...
 WHERE id = :claim_id AND status IN ('provisional','reserved','on_the_way','awaiting_confirmation')
 RETURNING quantity_reserved;
-- only if a row returned:
UPDATE listings SET reserved_quantity = reserved_quantity - :quantity_reserved ...;
```

```text
-- completion (U9): whole hold removed, actual collected amount added.
UPDATE claims SET status='completed', collected_at = now(),
       quantity_collected = :collected, collected_weight_kg = :weight_or_null, ...
 WHERE id = :claim_id
   AND status IN ('provisional','reserved','on_the_way','awaiting_confirmation')
 RETURNING quantity_reserved;
-- only if a row returned:
UPDATE listings SET reserved_quantity = reserved_quantity - :quantity_reserved,
       collected_quantity = collected_quantity + :collected ...;
```

### 4.5 Concurrency and idempotency rules

1. Lock the listing first, then the claim, always in that order.
2. `FOR UPDATE SKIP LOCKED` in the expiry worker; multiple workers never double-process.
3. Never call AI, maps, email or storage inside the transaction.
4. Return HTTP 409 for a lost race or stale state; HTTP 422 for invalid input.
5. Never compute availability on the client.
6. Cancellation, expiry and completion are idempotent: a repeated request matches zero rows
   and must not release, subtract or complete twice.
7. Confirmation (U2) must never create a second claim or reserve the quantity again.

### 4.6 Reconciliation

Because listing counters are a cache of claim facts, a reconciliation query must exist and
report mismatches for repair inside a transaction, with an `activity_logs` entry. It must
never repair silently.

### 4.7 Tests required

| Test | Expected result |
| --- | --- |
| Two sessions claim the same listing concurrently | Exactly one succeeds; the other gets 409; the active-claim unique index holds |
| Claim more than available | Rejected; counters unchanged |
| Second claim while one is active | Rejected by the one-active-reservation rule |
| Confirm after the 15-minute hold | `provisional → reserved`; deadline extends; quantity unchanged |
| Confirm after expiry | Rejected; the claim is already terminal |
| Cancel/expire/complete twice | First applies; second is a no-op |
| Cancel vs expire race | One terminal transition; one release |
| Complete twice | One completion; one collected increment |
| Partial completion | Whole hold removed, collected added; remainder handled per §10.3 |
| Completed claim attempts cancel | Rejected; inventory unchanged |
| Reconciliation after every test | No mismatch |

---

## 5. U3 — Drafts, publication, categories and storage

### 5.1 Draft and publication gates

| Gate | Column | Meaning |
| --- | --- | --- |
| Completeness | `submitted_at` | Set when the donor submits. Completeness checks apply from this moment. |
| Public availability | `published_at` | Set when an approved listing becomes public. `NULL` for drafts and pending listings. |

A **draft** (`status = 'draft'`, `submitted_at NULL`) may have null title/category/quantity/
unit/storage/allergens/safety/pickup fields. A **submitted** listing is still `draft` with
`review_status = 'pending'` and must satisfy the submission completeness check. Publication
requires admin approval (U10) and all safety checks.

### 5.2 Enforcement layers

| Layer | What it enforces |
| --- | --- |
| Database invariants (always) | Counters `>= 0`; `reserved + collected <= total` when total present; zero counters when total is null; paired timestamps; `safe_until <= rule_safe_until`; `collected <= reserved` |
| Database submission gate | Completeness once `submitted_at` is set |
| Database publication gate | `status = 'published'` only with `review_status = 'approved'`, `submitted_at`, `published_at`, safety declaration and cold-chain evidence |
| Application validation | At least one photo; AI risk 67–100 blocks publication; MIME/size checks; ownership; exact transition legality |
| Service transaction | Lock, validate, transition, log, notify after commit |
| RLS/API projection | Drafts are owner/admin only; recipients see published, approved, safe listings only |

### 5.3 Food category vs storage condition (approved vocabulary)

| Concept | Values | Column |
| --- | --- | --- |
| Food category | `cooked_meals`, `bakery`, `packaged`, `raw_produce`, `beverages` | `listings.category`, `demands.category` |
| Storage condition | `ambient`, `hot_holding`, `refrigerated`, `frozen` | `listings.storage_condition` |

Rules (U3): the two concepts stay separate; drafts may be incomplete; required fields are
validated before publication; temperature evidence is required by storage and food-safety
rules (a `published` refrigerated/frozen listing must have `temperature_c` and
`temperature_checked_at`), not for every draft; storage condition alone does not prove safety;
**AI may shorten but never extend the rule-based safe time** (`final_safe_until <=
estimated/rule safe time`).

### 5.4 Photos

SRS M-02/UC-03 allow **1–3 photos**. `sort_order` is `0..2`; a draft may have 0 photos;
publication requires at least 1 (service-enforced, because a table `CHECK` cannot count child
rows). TQ7 (approved) fixes the maximum at **3**; the existing frontend's 4-photo allowance
must be corrected during the integration phase, enforced consistently by frontend and
backend. That is a **future integration task, not a completed code change** — and not a
database change.

---

## 6. U4/U14/U19 — Impact statistics

### 6.1 Approved rules

- Normal database **VIEW** for V1 (U4/U19); no physical `impact_stats` table.
- Derived from **completed** claims only; cancelled and expired claims are excluded.
- **Every completed pickup counts**, including claims with unknown weight.
- `kg_rescued` sums only **known** `claims.collected_weight_kg` (U14); unknown weight is
  never guessed and never substituted with the original listing weight.
- `meals_saved` uses only valid known weight and the documented conversion
  (`platform_settings.kg_per_meal`, default 0.4 per SRS).
- Unknown weight is distinct from zero weight; a known zero is invalid for a completed pickup.
- Materialized view / caching only if performance later requires it.

### 6.2 View shape

One row per owner side, owner and month: `pickups` (all completed),
`pickups_with_known_weight`, `pickups_with_unknown_weight`, `kg_rescued` (nullable),
`meals_saved` (nullable), `computed_at`. The view reads only `claims`, `listings` and
`platform_settings` — no join to `matches` or `demands`, so no row multiplication. Each claim
contributes exactly one pickup per owner side. Platform totals query `claims` directly, never
by summing donor + recipient rows (that would double-count).

---

## 7. U5 — Quantity units and optional weight

- `quantity_total`, `quantity_unit`, optional `total_weight_kg` on listings.
- Controlled unit list: `kg, g, litre, ml, pieces, packs, boxes, bags, trays`.
- Quantity must be positive. Reserved and collected quantities use the listing's unit.
- Weight may be unknown (`total_weight_kg` and `claims.collected_weight_kg` nullable).
- **No automatic conversion** of pieces/packs/boxes/bottles into kg.
- Actual collected weight is recorded on the claim when known (U14).
- Reserved/collected cannot exceed valid amounts (`CHECK` backstops).
- When the listing unit is `kg`, a second conflicting weight value is avoided:
  `total_weight_kg` must be `NULL` or equal `quantity_total` (conceptual check).

---

## 8. U6/U7/U18 — Organisations, memberships, recipients

### 8.1 Organisation types (U6)

`ngo`, `shelter`, `community`, `business`, `other`. Restaurants, supermarkets and event hosts
use `business` in V1; a business subtype is future scope. Organisation type is separate from
donor/recipient capabilities; an organisation may donate, receive, or both, subject to
permissions.

### 8.2 Memberships (U7 — replaces the superseded one-organisation-per-user model)

```text
users ||--o{ organisation_members }o--|| organisations
```

- One user may belong to **multiple** organisations.
- Membership roles are per organisation; a user may hold different roles in different
  organisations.
- Membership requires approval before access.
- Users operate within a **selected organisation context** (application-level selection of an
  active membership) and that organisation's permissions.
- Individual donation remains possible without membership.
- Membership statuses: `pending`, `active`, `rejected`, `suspended`, `left`.
- Organisation verification is separate from membership approval.
- The old `users.organisation_id` single-FK model is **superseded and removed**.

### 8.3 Recipients (U18)

- Both individual users and registered organisations can receive food.
- Individuals do **not** need organisation membership; no fake organisation is required.
- Organisation recipients require approved membership and the necessary permissions.
- Normal verification and eligibility rules apply to both; both follow the same claim and
  reservation workflow (U1).
- Organisation-based claims preserve organisation IDs and name snapshots (U13).

### 8.4 Member roles and selected organisation context (TQ3/TQ4, approved 2 December 2026)

**Role vocabulary (TQ3):** `owner`, `manager`, `staff` — one role per membership, per
organisation (U7 preserved: a user may hold different roles in different organisations).

| Role | Responsibilities and permissions |
| --- | --- |
| `owner` | Full control of the organisation: approves/rejects/suspends memberships, invites members, edits the organisation profile, uploads verification documents, manages organisation listings, demands and claims; controls ownership transfer. |
| `manager` | Day-to-day management: approves memberships (but cannot add, remove, suspend or demote owners), edits the organisation profile, manages organisation listings, demands and claims. |
| `staff` | Operational access: creates and manages listings and demands on behalf of the organisation and participates in its claims; no membership-approval or organisation-management permissions. |

- Every organisation must retain **at least one active owner**. The design prevents removing,
  suspending or demoting the last active owner of an organisation.
- **Ownership transfer is controlled:** an active owner transfers ownership explicitly to an
  existing active member of that organisation; the transfer is recorded in `activity_logs`;
  the organisation is never left without an active owner during the transition.
- Membership approval (U7) remains **separate from organisation verification**.

**Selected organisation context (TQ4):** stored in **application-level state** only. No
selected-organisation column is added to `users` for this purpose. The backend must
independently verify, on every relevant request, the authenticated user's membership, the
organisation context, the role and the permissions — the frontend selection is **never
trusted alone**.

---

## 9. U8/U15 — Matching and claims

- Both direct claims and AI recommendations are supported; recommendations are optional.
- **AI never reserves food automatically**; actual reservations always go through the claim
  workflow (U1).
- Both paths use the same `claims` table: direct claims have `match_id NULL`; AI-matched
  claims reference the match.
- The backend rechecks availability before every reservation.
- Direct claiming remains available when AI is unavailable.
- One **active** AI suggestion per listing at a time (U15), enforced by a partial unique
  index on `matches(listing_id) WHERE status = 'suggested'`.
- Rejected/expired/invalid suggestions can be replaced; previous suggestions remain in
  history.
- A match leads to at most one claim (`claims.match_id` unique when present).

---

## 10. U9/U13-related corrections — completion and remaining food

### 10.1 Completion (U9)

`completed` is the only final successful claim status. Completion records the collection time
in `claims.collected_at`, the actual collected quantity in `claims.quantity_collected`, and
the actual collected weight in `claims.collected_weight_kg` when known (U14). Partial
collection can still complete a claim. Only confirmed successful collections become
completed, and completed claims count toward impact statistics.

### 10.2 U13 scope correction (critical)

**U13 concerns organisation history only.** It approves organisation IDs and name snapshots
on claims, soft deactivation and `RESTRICT` deletion. The Phase 02.1 documents incorrectly
also used the U13 label for the separate question of how remaining food quantity is
re-listed. That association is removed from all four documents.

### 10.3 Remaining food — SRS-derived requirement (not U13)

SRS UC-11 A1: after a partial collection, **the uncollected remainder becomes a new
Available listing**. U1 approves the remainder becoming available again but does **not**
approve replacing the SRS's new-listing behaviour with same-listing reuse. The design
therefore preserves the SRS behaviour:

- On completion with `remainder = quantity_reserved − quantity_collected > 0`, and only while
  the food is still valid and safe (`safe_until > now()`), the completion service creates a
  **new listing** for the remainder (same food/safety/pickup data, `quantity_total =
  remainder`, `parent_listing_id` = the original listing) and closes the original listing.
- **Review inheritance is conditional (TQ2, approved 2 December 2026).** The remainder
  listing may inherit the parent's approved review **only when all** of the following hold:
  1. the original listing was approved (`review_status = 'approved'` at completion);
  2. the remaining food is still valid and safe (`safe_until > now()` at completion);
  3. the required storage conditions have been maintained (cold-chain evidence current for
     `refrigerated`/`frozen` storage);
  4. no unresolved safety issue exists (no current blocking rule/AI/admin assessment).
  If any condition cannot be established, the remainder listing must **not** be published
  automatically: it is created in `draft` with `review_status = 'pending'` so it receives
  the appropriate review. These conditions are identical in all four documents.
- If the remainder is unsafe or zero, no new listing is created; the original listing keeps
  `available_quantity = 0` until expiry or cancellation.
- The uncollected remainder is released **exactly once** in the same completion transaction
  (U1).
- Within the approved U10 vocabulary there is no dedicated "fully collected" listing status;
  closing the original listing when its remainder is re-listed uses `cancelled` with a
  **system-generated** reason (TQ1, approved 2 December 2026). Completed claim history and
  the parent relationship are preserved through `parent_listing_id`.

**Traceability note:** this behaviour is an SRS-derived requirement. If the team later
prefers same-listing reuse, that must be an explicit new decision superseding SRS UC-11 A1;
it must not be introduced silently.

---

## 11. U10 — Listing and review statuses

### 11.1 Approved vocabulary

| Column | Values |
| --- | --- |
| `listings.status` | `draft`, `published`, `expired`, `cancelled` |
| `listings.review_status` | `pending`, `approved`, `rejected` |

### 11.2 Rules

- Listing lifecycle status and review status are **never mixed**.
- Only `published` listings with `review_status = 'approved'` are public or claimable.
- A submitted draft has `status = 'draft'`, `review_status = 'pending'`.
- Rejected listings cannot be reserved; rejection requires `rejection_reason`,
  `reviewed_by_user_id` and `reviewed_at`.
- Donors can correct rejected listings and resubmit (review returns to `pending`).
- Previous review decisions are preserved in `activity_logs`.
- Approval never overrides expiry, cancellation or food-safety restrictions.
- **Recorded SRS deviation:** the SRS's flagged-only review allowed automatic publication;
  approved U10 requires admin approval before any publication. This supersedes the SRS
  automatic-publish path and is recorded here for traceability.

### 11.3 Superseded vocabulary mapping

| Phase 02.1 value | Final design (U10) |
| --- | --- |
| listing `pending_review` | `draft` with `review_status = 'pending'` after submission |
| listing `available` | `published` (approved, safe, quantity available) |
| listing `reserved` | `published` while the active claim holds quantity (no separate status) |
| listing `picked_up` | `published` with `available_quantity = 0` (all quantity collected); closed by expiry/cancellation |
| review `not_required` | superseded — every publication requires `approved` |
| claim `completed_at` | renamed `collected_at` (U9) |

---

## 12. U11 — Authentication and email

- Email is stored **only** in Supabase Auth (`auth.users`).
- `public.users` has **no email column**; no duplicate authentication email.
- The backend retrieves email from Supabase Auth when needed, after checking authorization.
- Supabase Auth manages email verification and email changes.
- A separately shareable contact email, if a feature needs one, must be an explicit separate
  field with consent and access controls (not the login email).

---

## 13. U12 — Notifications and email delivery

- V1 channels: in-app (primary) and email (important updates and selected reminders).
- **Email provider (TQ9, approved 2 December 2026):** **Resend**. The database design stays
  **provider-neutral** — `email_deliveries.provider` merely records the identifier — so a
  provider swap must not require a schema change.
- **`email_deliveries` retention (TQ9):** **30 days**, aligned with notification retention;
  a scheduled job deletes delivery rows older than 30 days.
- In-app notifications are **preserved regardless of email delivery failure** (restates U12):
  a failed or superseded email never removes or blocks the in-app record.
- Users may manage optional email preferences (`users.notify_email`); important in-app
  notifications remain available regardless.
- `notifications` holds one record per user per event (in-app record always exists).
- **Email delivery tracking is a separate concern**: the `email_deliveries` table (TECHNICAL
  DESIGN consequence of U12) tracks `queued/sent/failed/superseded` status, attempts, provider
  message id and retry time per email notification.
- Failed email delivery never removes the in-app notification.
- Retries update the same `email_deliveries` row — they never create duplicate notifications.
- SMS and push are future scope.

---

## 14. U13 — Historical organisation information on claims

Approved scope (organisation history **only**):

- Donor and recipient organisation IDs are kept on claims (`recipient_organisation_id`,
  `donor_organisation_id`, both nullable for individuals, U18).
- Donor and recipient organisation **names are snapshotted** on the claim when it is created
  (`recipient_organisation_name`, `donor_organisation_name`).
- Snapshots never change automatically after an organisation rename.
- Organisations with historical records are **deactivated**, not deleted
  (`deactivated_at` / `deactivated_by_user_id`).
- `ON DELETE RESTRICT` for historical organisation relationships.
- Important organisation changes and deactivations are recorded in `activity_logs`.
- V1 stores organisation-**name** snapshots only; historical address snapshots are future
  scope.

---

## 15. U16 — Pickup code security

- A secure pickup code is generated by the backend and shown once; only a **keyed hash** is
  stored — never the plaintext.
- **Hashing choice (low-entropy codes):** a plain unsalted SHA-256 is **not** sufficient for
  a short numeric code, because the hash can be brute-forced offline. The design uses
  HMAC-SHA-256 with a server-side secret: `pickup_code_hash = HMAC-SHA256(token, secret)`.
  The secret lives in server environment/secret management **outside the database and the
  repository**, and verification compares in constant time.
- Issue time (`pickup_code_issued_at`), expiry (`pickup_code_expires_at`), used state
  (`pickup_code_used_at`, NULL means unused) and failed attempts
  (`pickup_code_attempts`, `pickup_code_last_attempt_at`) are tracked.
- Verification is scoped to the claim (donor ownership + listing + claim id), never a global
  lookup by code; a code from another claim is rejected.
- Codes are single use and invalid after successful use, expiry, cancellation or completion.
- Attempt limits lock verification until the recipient rotates the code or an admin
  intervenes; rotation issues a fresh token and invalidates the old one immediately.
- The stored hash is never exposed through an API, and no token value is logged.
- **Secret management (TQ6, approved 2 December 2026):** local development keeps the HMAC
  secret in `.env` (excluded from Git); production uses **managed secret storage**. The
  secret remains **server-side only** — never stored in the database, never in the frontend,
  never committed; secrets and pickup codes are **never logged**.
- **Secret rotation (TQ6):** rotation is a controlled operation recorded in
  `activity_logs`. Rotating the HMAC secret means existing unverified pickup-code hashes can
  no longer be verified — existing pickup codes are effectively invalidated and affected
  claims must rotate their codes. Rotation must therefore be scheduled and announced, never
  silent.

---

## 16. U17 — Controlled administrator override

- An administrator may resolve exceptional pickup/handover problems (e.g., a recipient lost
  the code at the door) without the normal code verification.
- The reason is **mandatory**; the override records `admin_override_by_user_id`,
  `admin_override_reason` and `admin_override_at` on the claim.
- Every override is also written to `activity_logs`.
- No silent or unaudited override is possible; normal pickup-code verification remains the
  default path.

---

## 17. U20 — User-based Row-Level Security

### 17.1 Posture (approved)

User-based RLS is enabled on the relevant database tables. Policies evaluate the
**authenticated user's identity and permissions** from the request JWT. The FastAPI backend
also authenticates and authorizes every request (defence in depth). The Supabase
service-role key is never exposed to the frontend and is **never used as the ordinary
user-request path**, because a service-role connection bypasses RLS.

### 17.2 JWT identity propagation (how RLS is actually applied)

For an ordinary user request:

1. The client authenticates with Supabase Auth and holds a JWT.
2. FastAPI validates the JWT and authorizes the endpoint.
3. FastAPI queries PostgreSQL/Supabase **with the user's JWT context** (Supabase
   `authenticated` role with `auth.uid()` available to policies — for example via Supabase's
   data API with the user access token, or a pooled connection that sets the request JWT
   claims per transaction).
4. RLS policies such as "owner rows only" evaluate `auth.uid()` and membership/permission
   helper functions; the database enforces them.
5. The connection is never silently switched to a service-role identity for user requests.

Service-role access is reserved for tightly controlled trusted operations — the expiry
scheduler, email dispatch, admin override functions and storage administration — with secrets
kept server-side and every use recorded in `activity_logs`.

### 17.3 Role vocabulary for the matrix

| Code | Role |
| --- | --- |
| PU | Anonymous/public visitor |
| AU | Any authenticated user (basic identity) |
| D | Donor (may be an individual or act for an organisation) |
| R | Individual recipient (no organisation required, U18) |
| OM | Organisation member with an **active** membership and a selected organisation context (U7) |
| A | Administrator |
| S | Trusted service/background role (scheduler, email, audited admin functions) |

### 17.4 Effective access matrix

Legend: `R` read, `C` create, `U` update, `D` delete, `—` none, `own` own rows,
`org` rows of the selected/active organisation membership, `scoped` rows the user
participates in, `all` all rows.

| Object | Anonymous | Authenticated | Donor | Individual recipient | Organisation member | Admin | Trusted service |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `users` | — | own safe profile | own | own | org: co-member basic profile via API only | all | all (provisioning/anonymisation) |
| `organisations` | — | verified public summary | verified summary | verified summary | own org full | all | all |
| `organisation_documents` | — | — | — | — | org: own org docs | all | all (retention) |
| `organisation_members` | — | — | — | — | org: own org roster; own row read/leave | all | all (approvals via audited functions) |
| `listings` | — | published, approved, safe, available listings | own drafts/listings | browse published | org: own org listings | all | all (scheduler expiry) |
| `listing_photos` | — | photos of visible listings | own | with visible listing | org: with visible listing | all | all |
| `ai_assessments` | — | — | own listing summaries | current risk summary via API | org: own listings | all | insert only (rules/AI/admin) |
| `demands` | — | — | — | own | org: own org demands | all | all (matching, expiry) |
| `matches` | — | — | — | own | org: own org matches | all | create/expire only |
| `claims` | — | — | claims on own listings | own | org: own org claims (both sides) | all | transitions, expiry, counters |
| `notifications` | — | own | own | own | own | own | create/deliver only |
| `email_deliveries` | — | — | — | — | — | all (own audit scope) | status updates, retries |
| `activity_logs` | — | — | — | — | — | all (read) | insert only |
| `platform_settings` | — | safe subset via API | safe subset | safe subset | safe subset | all | all |
| `impact_stats` (view) | — | own rows | own rows | own rows | org rows | all + platform totals | all |
| `auth.users` (external) | own session only | own session | own session | own session | own session | via Supabase Auth admin only | backend verification only |

### 17.5 Mandatory security rules

1. A user cannot change their own `role` or `account_status`; admin assignment happens only
   through a trusted, audited process.
2. Ordinary users cannot manipulate inventory counters, status, `safe_until` or review
   fields; those are service-written.
3. Draft listings are private to their owners and authorized admins.
4. Exact pickup addresses are not exposed before an authorized claim (area/distance only).
5. Organisation documents remain private to the owning organisation and admins.
6. Users access only their own notifications.
7. Activity logs cannot be modified by ordinary users (append-only).
8. AI assessment history cannot be edited by ordinary users (append-only).
9. Claim access follows donor/recipient ownership and organisation membership permissions.
10. The service-role key never appears in frontend code or `NEXT_PUBLIC_*` variables.

---

## 18. Consolidated business rules

| ID | Rule | Source | Enforcement |
| --- | --- | --- | --- |
| BR-01 | `safe_until > prepared_at` | UML | DB check when both present; submission gate |
| BR-02 | Cold-chain evidence required for published refrigerated/frozen listings | UML/U3 | DB check on `published`; drafts may lack it |
| BR-03 | Allergens explicitly declared, including `None` | UML | Submission gate + app |
| BR-04 | At least one photo and safety declaration before publish | UML | Service + `food_safety_declared` gate |
| BR-05 | Unapproved/unsafe listings have zero availability | UML/U10 | Generated availability + review status |
| BR-06 | Only approved, valid, safe listings are discoverable/claimable | UML/U10 | Browse query + availability + RLS |
| BR-07 | One active reservation per listing; first valid claim wins | U1/SRS | Row lock + partial unique index + guarded transitions |
| BR-08 | `collected ≤ reserved` | UML/U9 | DB check |
| BR-09 | Uncollected remainder becomes a new Available listing while safe | SRS UC-11 A1 (SRS-derived) | Completion service; TQ1/TQ2 |
| BR-10 | AI may shorten, never extend, the rule safe time | U3/SRS §4.4 | Service + DB check |
| BR-11 | Risk 67–100 blocks publication | SRS §4.4 | Service; stays unapproved |
| BR-12 | Match score < 50 is not suggested | SRS §4.4 | Matching service |
| BR-13 | Suggested match expires in 10–15 minutes | SRS UC-08 | `expires_at` + scheduler |
| BR-14 | Only eligible recipients claim/post demands (U18) | SRS §3.5/U18 | Service check |
| BR-15 | Max 3 active claims and 3 open demands | SRS UC-06/09 | Service check inside transaction |
| BR-16 | Demand expires after 24 hours | SRS UC-06 | Scheduler |
| BR-17 | Pickup code is single-use and hashed | U16/SRS UC-11 | Keyed hash + used_at + guarded verification |
| BR-18 | Both sides confirm handover | SRS UC-11 | Two confirmation timestamps + completion check |
| BR-19 | Exact address/phone only after an authorized claim | SRS UC-03/09 | API projection + RLS |
| BR-20 | Only completed claims count for impact | U4/U9/SRS UC-13 | View filter |
| BR-21 | Admins cannot self-register | SRS UC-01 | Registration service |
| BR-22 | Rejection requires a reason; decisions audited | U10/SRS UC-02/14 | DB check + activity log |
| BR-23 | Notifications retained 30 days | SRS UC-12 | Cleanup job |
| BR-24 | Expired listings are never reactivated | U10/SRS UC-15 | Terminal status |
| BR-25 | A draft may be incomplete but is never public | U3/SRS UC-03 A6 | Nullable draft columns + status |
| BR-26 | Completed claims with unknown weight still count as pickups | U4/U14/SRS UC-13 | Impact view |
| BR-27 | Cancellation/expiry/completion release exactly once and are idempotent | U1 | Guarded update + transaction |
| BR-28 | Historical organisation attribution is preserved | U13 | Soft deactivation + RESTRICT + snapshots |
| BR-29 | AI never reserves food automatically | U8/U15 | Claims only via claim service |
| BR-30 | Membership requires approval before access | U7 | Membership status + service checks |

---

## 19. Deletion policy

| Relationship | Action | Reason |
| --- | --- | --- |
| `users.id` → `auth.users.id` | `RESTRICT` | Protects history; accounts are anonymised instead |
| `organisation_members.user_id` / `.organisation_id` | `RESTRICT` | Membership history |
| `organisation_members.decided_by_user_id` | `RESTRICT` | Approval audit |
| `organisation_documents.organisation_id` / uploader / reviewer | `RESTRICT` | Verification evidence is historical; reviewer required by check |
| `listings.donor_user_id` / `.organisation_id` / `.reviewed_by_user_id` | `RESTRICT` | Preserve donor, org and reviewer (checks require them) |
| `listings.parent_listing_id` | `RESTRICT` | Remainder lineage is history (SRS UC-11 A1) |
| `listing_photos.listing_id`, `ai_assessments.listing_id` | `CASCADE` | Child evidence of a deleted listing has no meaning |
| `listing_photos.uploaded_by_user_id` | `RESTRICT` | Attribution |
| `demands.recipient_user_id` / `.organisation_id` | `RESTRICT` | History |
| `matches.listing_id` / `.recipient_user_id` | `RESTRICT` | Suggestion history |
| `matches.demand_id` | `SET NULL` | A browse-only match stays valid without a demand |
| `claims.listing_id` / `.recipient_user_id` / `.match_id` / org FKs / `.admin_override_by_user_id` | `RESTRICT` | Handover history and audit |
| `notifications.user_id` | `CASCADE` | Personal inbox; not business history |
| `email_deliveries.notification_id` | `CASCADE` | Child tracking row |
| `activity_logs.actor_user_id` | `SET NULL` | Keep the log if the actor is removed; no check requires the actor |
| `platform_settings.updated_by_user_id` | `SET NULL` | Configuration survives admin removal |
| `organisations.verified_by_user_id` / `.deactivated_by_user_id` | `RESTRICT` | Checks require the actor once verified/deactivated |
| `ai_assessments.assessed_by_user_id` | `RESTRICT` | `ck_ai_admin_actor` requires the admin for an override |

---

## 20. Assumptions

| # | Assumption | Impact if wrong |
| --- | --- | --- |
| A1 | `kg_per_meal = 0.4` (SRS default) and unknown weight is reported, never guessed. | Non-kg units need a conversion policy; U5 forbids automatic conversion. |
| A2 | **Superseded by approved TQ5 (2 December 2026):** prefer **PostGIS** for geospatial queries; **verify PostGIS availability in the actual Supabase project before implementation**; use spatial indexes where appropriate; retain **Haversine** distance as the fallback. The extension is **not** claimed verified or enabled without actual project evidence. Historical assumption (PostGIS assumed enabled) retained for traceability. | If PostGIS is unavailable, matching falls back to numeric lat/lng + Haversine with b-tree indexes. |
| A3 | Admin accounts are seeded/invited; no self-registration. | Registration rules and RLS change. |
| A4 | Photos/documents live in private buckets with signed URLs. | If public, remove signed-URL logic but keep access rules. |
| A5 | Timestamps are UTC; display uses `platform_settings.timezone`. | Reporting "today" boundaries must use a configured timezone. |
| A6 | **Superseded by approved TQ6 (2 December 2026):** the HMAC secret lives in server-side configuration — `.env` excluded from Git for local development, managed secret storage in production; never in the database or frontend. Rotation effects are documented in §15. Historical assumption retained for traceability. | Rotation invalidates existing unverified pickup codes; affected claims rotate their codes. |
| A7 | **Superseded by approved TQ4 (2 December 2026):** the selected organisation context is application-level state; no `users` column is added for it. The backend independently verifies membership, context, role and permissions on every relevant request (§8.4). Historical assumption retained for traceability. | None for the database; backend authorization becomes mandatory per §8.4. |

---

## 21. Technical questions TQ1–TQ9 — all approved (2 December 2026)

All nine technical questions were formally reviewed and **approved** by the team on
2 December 2026. They are implementation-shape decisions layered on top of the approved
U1–U20 design. **Approving them is not implementation approval.**

| # | Question | Approved resolution |
| --- | --- | --- |
| TQ1 | Which U10 status closes the original listing when its remainder is re-listed (SRS UC-11 A1)? | `cancelled` with a **system-generated** reason. Completed claim history and the lineage are preserved through `parent_listing_id` (§10.3). |
| TQ2 | Does a remainder listing inherit the parent's approved review? | **Conditionally.** Inherit only when the original listing was approved, the remaining food is still valid and safe, the required storage conditions have been maintained and no unresolved safety issue exists. Otherwise do not publish automatically; require the appropriate review (§10.3). |
| TQ3 | Exact `organisation_members.member_role` vocabulary. | `owner`, `manager`, `staff` — responsibilities and permissions in §8.4, including at least one active owner per organisation and controlled ownership transfer. U7's multi-organisation membership model is preserved; membership approval stays separate from organisation verification. |
| TQ4 | Where is the selected organisation context stored (U7)? | Application-level state; **no** `users` column. The backend independently verifies the authenticated user's membership, organisation context, role and permissions on every relevant request — never trusting the frontend selection alone (§8.4). |
| TQ5 | Geospatial implementation. | Prefer **PostGIS**; **verify availability in the actual Supabase project before implementation**; use spatial indexes where appropriate; retain **Haversine** distance calculation as the fallback. The extension is not claimed verified or enabled without project evidence. |
| TQ6 | Pickup-code HMAC secret management. | Local: `.env` excluded from Git. Production: managed secret storage. Secrets stay **server-side** — never in the database or frontend, never committed; pickup codes never logged. Controlled rotation and its effect on existing pickup codes: §15. |
| TQ7 | Photo limit. | Maximum **3** listing photos, enforced consistently by frontend **and** backend during the integration phase — a future integration task, **not** a completed code change. The database stays at 3 now. |
| TQ8 | SRS/UML PDF references. | Verified approved originals committed to `docs/references/` (§0); closed by this commit. |
| TQ9 | Email provider and `email_deliveries` retention. | Provider: **Resend**. Retention: **30 days**. In-app notifications preserved regardless of email delivery failure; the database design stays provider-neutral; safe retries and delivery tracking without duplicate notifications (§13). |

---

## 22. What must happen before implementation

1. ~~Confirm TQ1–TQ3~~ — **done**: all technical questions TQ1–TQ9 are approved (§21).
2. Freeze this design as the basis for migrations. Before writing geospatial migrations,
   verify PostGIS availability in the actual Supabase project (TQ5).
3. ~~Commit the SRS/UML PDFs to `docs/references/`~~ — **done** (TQ8, §0).
4. Write SQL migrations, RLS policies and FastAPI models in a **separately approved phase**.
5. Run integration tests for reservation races, one-active-reservation, exactly-once
   release, food-safety rules, pickup-code security and impact counting.
6. Enforce the 3-photo maximum consistently in frontend and backend during the integration
   phase (TQ7).

**Nothing in this phase creates a table, migration, policy or API.**

---

## 23. Plain-language summary for the team

- **The team's twenty decisions are now the design**, not proposals: partial claims with one
  active reservation, 15-minute provisional holds, admin approval before publication,
  multi-organisation memberships, individual recipients, a real impact view, hashed pickup
  codes, audited admin overrides and user-based RLS.
- **Drafts can be unfinished**; submission and approval gate what becomes public.
- **Only one reservation is active per listing**, and every release or completion happens
  exactly once.
- **The remainder becomes a new listing**, exactly as the SRS requires — and that rule is an
  SRS requirement, not part of U13.
- **Email lives only in Supabase Auth**; notifications are in-app first, with email delivery
  tracked separately.
- **History is preserved**: organisations are deactivated, claims keep organisation name
  snapshots, and admin actions are audited.
- **RLS knows who you are**: the database sees the user's identity on every ordinary request;
  the service role is only for audited background work.
- **All nine technical questions are approved too** (TQ1–TQ9): the original listing closes
  as `cancelled` with a system reason when its remainder is re-listed, remainder review
  inheritance is conditional on continued safety, member roles are `owner`/`manager`/
  `staff` with at least one active owner, the selected organisation is application state
  verified by the backend every request, PostGIS is preferred with a Haversine fallback
  pending project verification, the pickup-code secret stays server-side with controlled
  rotation, the photo maximum is 3 (integration-phase enforcement), Resend sends email with
  30-day delivery retention, and the approved SRS/UML PDFs are now in `docs/references/`.

---

*End of DATABASE_DESIGN_DECISIONS.md*
