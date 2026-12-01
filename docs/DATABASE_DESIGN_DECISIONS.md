# Database Design Decisions — Smart Food Waste Exchange Platform

**Phase:** 02 — Database ERD design and reconciliation (design only)
**Prepared:** 1 December 2026
**Author:** Backend/database workstream (Nasib)
**Status:** Proposed for team review. **Not approved.** Nothing has been implemented.

---

## 0. Documents and evidence used

| Document | Location used | Availability |
| --- | --- | --- |
| `CSE327-UML-Diagram.pdf` (9 pages) | `/Users/nasib/Downloads/CSE327-UML-Diagram.pdf` | **Read with permission** — found outside the repository, not committed to it |
| SRS v1.0, 31 Oct 2026 (46 pages) | `/Users/nasib/Downloads/SRS_Smart_Food_Waste_Exchange_Platform-2.pdf` | **Read with permission** — found outside the repository, not committed to it |
| `docs/BACKEND_AUDIT.md` | Repository | Read |
| `docs/BACKEND_ARCHITECTURE.md` | Repository | Read |
| `docs/API_IMPLEMENTATION_PLAN.md` | Repository | Read |
| `docs/BACKEND_PHASE_ROADMAP.md` | Repository | Read |
| `ALL_PROJECT_CODE.md`, `PROJECT_CODE.md` | Repository | Read (code dumps, no requirements) |

> **Important:** the UML PDF and the SRS are **not inside the repository**. The team should
> commit both to `docs/references/` so the design is reviewable from the repo itself. The
> paths above are recorded so no one assumes a document was inspected from the repo.

### 0.1 UML evidence actually inspected

| UML element | Page | What it contains |
| --- | --- | --- |
| Use Case Diagram | 2 (image) | Actors Recipient, Donor, Administrator; use cases: get ranked recommendations, reserve food, confirm collection, browse verified food, view reservations, manage profile, receive notifications, register/sign in, view donation status, manage donations, submit food donations (include attach food/safety evidence), view reports and impact, moderate food listings, review flagged donation (include approve/reject donation), manage users. Supporting actors: AI matching engine, Notification service. |
| Use Case Specification — Submit Food Donation | 3–4 (text) | Main flow, alternates A1–A6, exceptions E1–E2, business rules **BR-01…BR-06**. |
| Sequence Diagram — Submit Food Donation | 4 (image) | Form UI → controller → validation → verification rules → repository → notification service → donor/admin. Saves `AVAILABLE` or `PENDING_REVIEW`. |
| Sequence Diagram — Reserve Food | 5 (image) | Matching service ranks verified listings; reservation service **atomically holds quantity**; provisional reservation saved; both recipient and donor notified; on failure returns "provisional reservation/error" and refreshes stock. |
| Communication Diagram — Confirm Food Collection | 6 (image) | `confirmCollection(reservationId, collectedQty)`; validate `collectedQty ≤ reservedQty`; mark reservation `COMPLETED`; release reserved / add collected quantity; notify donor; update impact totals. |
| Activity Diagram — Submit Donation & Verify Food | 7 (image) | Form → safe-handling confirmation → validation → automated verification. Sufficient evidence → **save AVAILABLE, publish quantity**. Insufficient → **save PENDING_REVIEW, quantity = 0**, queue admin review, notify donor. |
| Class Diagram | 8 (image) | 13 classes and their attributes, methods, inheritance, associations and multiplicities (detailed in §2). |

> Page numbers are PDF page numbers. The class diagram is on **page 8**, as stated in the
> task.

---

## 1. Summary of the proposed database design

### 1.1 Design in one paragraph

The design keeps the **UML's donation and reservation model** and adds the **SRS entities the
UML omits** (organisation, AI assessment, demand, match, impact). It uses **one user table with
a role column** instead of separate Donor/Recipient/Administrator tables, because the UML
subclasses add no data of their own. Listings (UML "Donation") store food, safety and pickup
data; photos and AI assessments are separate child tables so history is preserved. Claims
(UML "Reservation") are the reservation rows, with quantity and status; a separate `matches`
table keeps suggestion history. Inventory is protected by storing `reserved_quantity` and
`collected_quantity` and **deriving `available_quantity` as a generated column**, never
trusting a hand-edited availability number. Impact is calculated from completed claims through
a read-only view, so reports cannot drift from the transactions.

### 1.2 Proposed tables (12) and one reporting view

| # | Object | Type | Purpose |
| --- | --- | --- | --- |
| 1 | `organisations` | table | Donor businesses and recipient NGOs/shelters; holds verification status and location |
| 2 | `users` | table | Application profile for every Supabase Auth user; role, status, contact, organisation link |
| 3 | `organisation_documents` | table | Private verification documents uploaded by recipients for admin review |
| 4 | `listings` | table | Surplus food offered (UML Donation + SRS Listing) with inventory counters |
| 5 | `listing_photos` | table | 1–3 food photos per listing (UML FoodPhoto / SRS ListingPhoto) |
| 6 | `ai_assessments` | table | Immutable history of rule-based and AI risk assessments per listing |
| 7 | `demands` | table | Verified recipient food requests (SRS only) |
| 8 | `matches` | table | Explainable donor–recipient suggestions (SRS only) |
| 9 | `claims` | table | Reservation/hold and handover record (UML Reservation / SRS Claim) |
| 10 | `notifications` | table | Per-user in-app/email notifications |
| 11 | `activity_logs` | table | Append-only audit/activity trail (UML ActivityLog) |
| 12 | `platform_settings` | table | Single-row configuration (kg per meal, safety and matching parameters) |
| — | `impact_stats` | **view** | Read-only aggregation of completed claims; not a physical table |
| — | `auth.users` | **external** | Supabase-managed credentials; `users.id` references it 1:1 |

No other tables are proposed. Service classes from the UML are **not** tables.

### 1.3 Key integrity guarantees

| Guarantee | Mechanism |
| --- | --- |
| No plaintext passwords | Passwords live only in Supabase `auth.users`; the public schema never stores them |
| Available quantity cannot drift | `available_quantity` is a PostgreSQL **generated column** from total/reserved/collected |
| No negative or over-reserved stock | `CHECK` constraints on listing counters |
| Pending/flagged food cannot be claimed | Generated availability is forced to **0** for draft, pending review, rejected, expired, cancelled and picked-up listings |
| Collected ≤ reserved | `CHECK (collected_quantity <= reserved_quantity)` on claims |
| Two users cannot take the same quantity | Row lock on the listing + atomic update in one transaction (implementation rule) |
| One active suggestion per listing | Partial unique index on `matches(listing_id) WHERE status = 'suggested'` |
| One pickup code per claim | `UNIQUE` partial index on `claims(pickup_code)` where not null |
| AI cannot extend safe time | `safe_until` must be `<= rule_safe_until` (CHECK), and the service takes the minimum |
| Notifications reach one user | `notifications.user_id` is NOT NULL and references `users.id` (fixes the role-broadcast mock) |
| Admin actions are traceable | Append-only `activity_logs` with actor, action, entity and details |
| Impact cannot double-count | Derived from claims with `status = 'completed'` only |

---

## 2. UML-to-database mapping

### 2.1 Class-by-class decision

| UML class | Becomes | Why |
| --- | --- | --- |
| `User` | **`users` table** | Identity/contact/role/status. Credentials go to Supabase Auth, not this table. |
| `Recipient` | **Role value `recipient`** on `users` (+ optional organisation) | Adds no attributes; only behaviour (`browseFood`, `reserveFood`, `confirmCollection`), which becomes API/service logic. A separate table would duplicate user data and complicate login. |
| `Donor` | **Role value `donor`** on `users` (+ optional organisation) | Same reason. |
| `Administrator` | **Role value `admin`** on `users` | Same reason. Admin accounts are invited/seeded, not self-registered. |
| `Donation` | **`listings` table** | The SRS calls the same concept a Listing. The word "donation" remains in the UI, but `listing` is the canonical technical name. |
| `FoodPhoto` | **`listing_photos` table** | One-to-many child; SRS names it ListingPhoto. |
| `Reservation` | **`claims` table** | The SRS calls the hold a Claim. One row = one reservation/hold with quantity, status, code and collection facts. The UI may keep the label "Reservation". |
| `Notification` | **`notifications` table** | Per-user message with read state and timestamp. |
| `ActivityLog` | **`activity_logs` table** | Append-only audit trail. |
| `NotificationService` | **Application service** (FastAPI + worker) | No persisted state of its own; it writes `notifications` and sends email. |
| `MatchingService` | **Application service** (deterministic scoring) | Suggestions are saved in `matches`; the scoring algorithm is code, not a table. |
| `DonationService` | **Application service** | Implements validation, rule check, publish, flag, quantity updates. |
| `ReservationService` | **Application service** | Implements atomic hold, completion, cancellation and inventory updates. |
| *(no UML class)* | **`organisations` table** | Required by SRS §4.5, UC-02 and the recipient registration form. |
| *(no UML class)* | **`ai_assessments` table** | Required by SRS AI-01/AI-05 and UC-04; UML only has a `flag()` method. |
| *(no UML class)* | **`demands` table** | Required by SRS F-05/UC-06/SC-08. |
| *(no UML class)* | **`matches` table** | Required by SRS Match entity and UC-08; UML keeps matching transient. |
| *(no UML class)* | **`organisation_documents` table** | Required by UC-02 (admin previews uploaded documents). |
| *(no UML class)* | **`platform_settings` table** | Required by UC-13 (configurable kg-per-meal) and admin settings. |
| *(no UML class)* | **`impact_stats` view** | SRS lists ImpactStat; derived from claims to avoid drift. |

### 2.2 UML attribute mapping (class diagram, page 8)

| UML class.attribute | Database destination | Notes |
| --- | --- | --- |
| `User.id` | `users.id` (UUID, PK) | Equals `auth.users.id` |
| `User.name` | `users.full_name` | NOT NULL |
| `User.email` | `users.email` | Unique; kept in sync with Auth |
| `User.phone` | `users.phone` | |
| `User.status` | `users.account_status` | `active`, `suspended`, `deactivated` |
| `Donation.id` | `listings.id` | UUID |
| `Donation.foodName` | `listings.food_name` | |
| `Donation.category` | `listings.category` | Food type, not storage |
| `Donation.quantity` | `listings.quantity_total` | |
| `Donation.availableQty` | `listings.available_quantity` (generated) | Never manually written |
| `Donation.unit` | `listings.unit` | |
| `Donation.status` | `listings.status` + `review_status` | Lifecycle + review workflow |
| `Donation.preparedAt` | `listings.prepared_at` | |
| `Donation.safeUntil` | `listings.safe_until` | Final (minimum of rule and AI) |
| `Donation.temperature` | `listings.temperature_c` + `temperature_checked_at` | Cold-chain evidence |
| `Donation.allergens` | `listings.allergens` (text array) | `{"None"}` is a valid explicit declaration |
| `Donation.pickupLocation` | `listings.pickup_address` + `pickup_location` (geography) | Text + coordinates |
| `Reservation.id` | `claims.id` | |
| `Reservation.quantity` | `claims.quantity_reserved` | |
| `Reservation.status` | `claims.status` | |
| `Reservation.reservedAt` | `claims.reserved_at` | |
| `Reservation.collectedQty` | `claims.quantity_collected` | Nullable until completion |
| `FoodPhoto.id/url/uploadedAt` | `listing_photos.id/storage_path/created_at` | Store object path, not a permanent public URL |
| `Notification.id/message/channel/createdAt` | `notifications.id/body/channel/created_at` | Plus `user_id`, `type`, `title`, `is_read` from SRS |
| `ActivityLog.id/action/createdAt/details` | `activity_logs.id/action/created_at/details` | Plus actor and entity columns |

**Not carried into the database:** methods (`authenticate`, `publish`, `flag`, `rankListings`,
`calculateFit`, `reserveFood`, `complete`, `cancel`, `notifyUser`, `dispatch`, `record`) become
service functions. Storing methods as data would be wrong.

### 2.3 UML associations and multiplicities

| UML association | Database relationship | Preserved? |
| --- | --- | --- |
| `User 1 — 0..* Notification` | `users 1 — 0..* notifications` | Yes, via `notifications.user_id` |
| `Donor 1 — 0..* Donation` | `users 1 — 0..* listings` (`donor_user_id`) | Yes |
| `Donation 1 — 1..* FoodPhoto` | `listings 1 — 1..* listing_photos` | Yes (enforced at publish: at least one photo) |
| `Donation 1 — 0..* Reservation` | `listings 1 — 0..* claims` | Yes |
| `Recipient 1 — 0..* Reservation` | `users 1 — 0..* claims` (`recipient_user_id`) | Yes |
| `Administrator reviews 0..* flagged Donations` | `users(admin) — activity_logs` + `listings.review_status` | Yes, through the audit log and review fields |
| `MatchingService ranks verified listings` | `matches` rows + service | Yes, persisted for explainability |
| `NotificationService creates/dispatches` | Service + `notifications` | Yes |
| `DonationService manages Donations` | Service + `listings` | Yes |
| `ReservationService updates inventory` | Service + `claims` + listing counters | Yes, atomic rule documented |

### 2.4 UML business rules (must not be lost)

| ID | UML rule | Where it is enforced in the design |
| --- | --- | --- |
| BR-01 | Safe-until must be later than preparation time | `CHECK (safe_until > prepared_at)` |
| BR-02 | Refrigerated/frozen food requires temperature evidence | `CHECK` for storage in (`refrigerated`,`frozen`) → `temperature_c IS NOT NULL`; missing → pending review |
| BR-03 | Allergens must be explicitly declared, including "None" | `allergens` NOT NULL; service requires at least one element |
| BR-04 | At least one photo and safety certification mandatory | Publish service check + `food_safety_declared = true`; at least one `listing_photos` row |
| BR-05 | Flagged donations have zero available quantity until approved | Generated availability is 0 when `status = 'pending_review'` or `review_status = 'rejected'` |
| BR-06 | Only verified available quantity enters discovery/reservation | Browse query filters `status = 'available' AND available_quantity > 0 AND safe_until > now()` |
| — | Reservation hold must be atomic ("stock race rejection") | One transaction with `SELECT … FOR UPDATE` on the listing; rejected requests return a conflict |
| — | Provisional reservation then confirmation | `claims.status = 'provisional'` → `reserved` (see Q10) |
| — | `collectedQty ≤ reservedQty` | `CHECK (quantity_collected <= quantity_reserved)` |
| — | Completing a claim releases the remainder and adds collected quantity | Service updates `reserved_quantity` / `collected_quantity`; availability is generated |
| — | Impact updates on confirmed collection | Impact view counts only completed claims |
| — | Pending review queue + notify donor | `listings.review_status = 'pending'`, notification row, activity log |

---

## 3. SRS-to-database mapping

| SRS §4.5 entity | Database object | Mapping decision |
| --- | --- | --- |
| User | `users` | 1:1 with `auth.users`; role/status/profile here |
| Organisation | `organisations` + `organisation_documents` | Organisation record + private documents |
| Listing | `listings` | Full listing with safety and pickup fields |
| ListingPhoto | `listing_photos` | Path + order; private bucket |
| AIAssessment | `ai_assessments` | Multiple rows per listing; latest used; source AI/rules |
| Demand | `demands` | Verified-recipient requests |
| Match | `matches` | Score, breakdown, distance, ETA, status, expiry |
| Claim | `claims` | Reservation/hold + code + collection facts |
| Notification | `notifications` | Per-user, read state, channel |
| ImpactStat | `impact_stats` **view** | Calculated from completed claims; see Q8 |

**SRS requirements not represented as their own table (intentional):**

| SRS requirement | Representation |
| --- | --- |
| Audit log (UC-02, UC-14) | `activity_logs` |
| Platform settings / meal conversion (UC-13) | `platform_settings` |
| Verification documents (UC-02) | `organisation_documents` |
| Notification preferences / quiet hours (UC-12) | Columns on `users` |
| Food categories | Constrained `listings.category` (see Q10); no lookup table in v1 |
| Session/refresh tokens | Supabase Auth (external) |

**SRS requirements that remain gaps and need team approval:**

1. Exact weight conversion for non-kg units used by impact reporting (see §6).
2. Whether impact is a view or a stored table (Q8).
3. The final food-category vocabulary (SRS 5 types vs UI 6 categories).
4. Whether a listing can be claimed partially by multiple recipients (Q3/Q5).
5. Multi-user organisation membership (one organisation per user proposed).

---

## 4. The ten design questions

Each answer gives the evidence, the recommendation, a plain-language reason, and a status.

---

### Q1. Should a Listing belong to a User, an Organisation, or both?

**Evidence**
- SRS §4.5: `Listing` has `donor id`; `Organisation` has `user id`.
- SRS §3.5: donors create/edit their own listings.
- UML class diagram: `Donor 1 — 0..* Donation` (association to the user, no organisation class).
- Frontend: donor registration supports Individual **or** Organization, and the listing card shows the organisation name when present.

**Recommendation**
`listings.donor_user_id` **NOT NULL** (the accountable person) **and**
`listings.organisation_id` **NULL** (the business/charity, when the donor acts for one).

**Reason (simple)**
The person who created the listing must always be known. The organisation is useful for display,
reporting, and history, but individual donors do not have one. Keeping both avoids forcing every
donor into an organisation and still lets a restaurant's listing be attributed to the restaurant.

**Status: CONFIRMED for the user; RECOMMENDED for the optional organisation.**

---

### Q2. Should a Claim belong to a User or an Organisation?

**Evidence**
- SRS §4.5: `Claim` has `recipient id`.
- SRS §3.5: only verified recipients can claim; verification is of an organisation/account.
- UML: `Recipient 1 — 0..* Reservation` (user association).
- UC-09: the donor's address/phone becomes visible to the claiming recipient after the claim.

**Recommendation**
`claims.recipient_user_id` **NOT NULL** and `claims.organisation_id` **NULL** (snapshot at claim
time).

**Reason (simple)**
The volunteer/user who holds the claim is accountable, but the food bank they collected for
should remain on the record even if that user later moves to another organisation. The snapshot
keeps historical reports correct.

**Status: CONFIRMED for the user; RECOMMENDED for the snapshot organisation.**

---

### Q3. Should Match and Claim be separate entities?

**Evidence**
- SRS §4.5 lists **Match** (score, route, distance, ETA, status suggested/accepted/declined/
  expired) and **Claim** (pickup code, status, claimed/picked-up times, actual quantity) as
  different entities.
- UC-08: a suggested match expires in 10–15 minutes and the next recipient is offered.
- UC-09: a recipient can claim from a suggested match **or** directly from browsing.
- UML has no Match class; `MatchingService.rankListings()` produces suggestions at runtime.

**Recommendation**
Keep **two tables**: `matches` (suggestions) and `claims` (commitments).
A match is a recommendation with a score and expiry; a claim is a quantity actually held.
One listing can have many declined/expired matches but only valid claims within available quantity.

**Reason (simple)**
A suggestion and a promise are different things. If you store only claims, you lose the
explanation of why the AI suggested a recipient and the history of declines, which the SRS
requires for monitoring. If you store only matches, you cannot track pickup codes or collected
quantity.

**Status: CONFIRMED by SRS; RECOMMENDED to persist matches even though UML keeps them transient.**

---

### Q4. Should a Claim always originate from a Match?

**Evidence**
- SRS UC-09 main flow: claim from a **listing details page** (SC-07) **or** a suggested match
  (SC-09). Alternate flow A1 covers losing a race to another recipient.
- SRS F-06/F-07: browse and claim directly.
- UML Reserve sequence: browse verified food → reserve; matching is optional ("get ranked
  recommendations" is a separate use case).

**Recommendation**
`claims.match_id` is **NULL-able**. A direct claim has `NULL`; a claim accepted from a match
stores the match id (unique when present).

**Reason (simple)**
Forcing every claim through a match would block recipients who simply browse and find food.
The SRS explicitly allows both paths.

**Status: CONFIRMED by SRS.**

---

### Q5. Should available quantity be stored or calculated?

**Evidence**
- UML `Donation` has both `quantity` and `availableQty`.
- SRS BR-05 and the activity diagram: flagged food must have **zero** available quantity.
- SRS UC-09/NFR: two recipients must never take the same quantity; claims need a transaction.
- Frontend keeps `quantity`, `availableQty`, `reservedQty`, `collectedQty` and can drift because
  they are updated by hand.

**Recommendation**
Store three physical counters on `listings`:
`quantity_total`, `reserved_quantity`, `collected_quantity`.
**Derive** `available_quantity` as a generated column:

```text
available_quantity =
  CASE
    WHEN status IN ('draft','pending_review','expired','cancelled','picked_up')
      OR review_status = 'rejected' THEN 0
    ELSE quantity_total - reserved_quantity - collected_quantity
  END
```

Add checks: `quantity_total > 0`, `reserved_quantity >= 0`, `collected_quantity >= 0`,
`reserved_quantity + collected_quantity <= quantity_total`.

**Reason (simple)**
A stored `available_quantity` can be edited or updated incorrectly and then disagree with the
claims. A generated value is recalculated by PostgreSQL every time the row changes, so it can
never drift. The "zero when flagged" rule is built into the same formula, which directly
implements BR-05.

**Status: CONFIRMED that availability must be reliable; RECOMMENDED generated-column implementation.**

---

### Q6. Where should allergens, storage conditions, temperature evidence, and pickup instructions live?

**Evidence**
- UML `Donation`: `temperature`, `allergens`, `pickupLocation`.
- SRS UC-03/SC-04: food name, type, quantity, cooked time, pickup window/location, allergen
  notes, storage.
- SRS BR-02: chilled/frozen food requires temperature evidence.
- UML activity: missing cold-chain temperature → pending review.
- Frontend add-donation form: storage select, temperature input, allergens chips, pickup
  location and instructions.

**Recommendation**
All on `listings`:

| Field | Type | Rule |
| --- | --- | --- |
| `allergens` | `text[]` NOT NULL | At least one value; `{"None"}` allowed |
| `storage_condition` | text + CHECK | `ambient`, `hot_holding`, `refrigerated`, `frozen` |
| `temperature_c` | `numeric(5,2)` NULL | Required for refrigerated/frozen |
| `temperature_checked_at` | `timestamptz` NULL | When the temperature was measured |
| `pickup_address` | `text` NOT NULL | Human-readable |
| `pickup_location` | `geography(Point,4326)` | Coordinates for distance/matching |
| `pickup_instructions` | `text` | Entry point, contact notes |
| `transport_notes` | `text` | Who transports / cold chain |

**Reason (simple)**
These describe one specific batch of food. Putting them on a shared "food" table would mix
different batches; putting them in a separate table would add joins without benefit. Arrays are
enough for a small fixed allergen list and can be indexed for filtering.

**Status: CONFIRMED by UML/SRS.**

---

### Q7. Should pickup windows and safe-until timestamps be separate fields?

**Evidence**
- SRS §4.5 Listing: `cooked at`, `pickup start and end`, `expires at`.
- SRS UC-03 business rules: "Pickup window must end before the safe-time deadline."
- UML `Donation` has only `preparedAt` and `safeUntil`; the UML sequence and UI still use a
  pickup window.
- Frontend form has separate "Prepared at", "Safe until", pickup location and (implicit)
  collection window.

**Recommendation**
Keep **three separate concepts**:

| Field | Meaning |
| --- | --- |
| `prepared_at` | When the food was cooked/produced |
| `safe_until` | Food-safety deadline (min of rule and AI) |
| `pickup_start` / `pickup_end` | When the recipient may collect |

Constraints:
`prepared_at < safe_until`, `pickup_start < pickup_end`, `pickup_end <= safe_until`.

Also store `rule_safe_until` (the rule-based limit) for audit; `safe_until` may be earlier but
never later.

**Reason (simple)**
Safe-until answers "is the food still safe?"; the pickup window answers "when can someone
collect?". They can differ, and the platform must never let the pickup window extend past the
safety deadline.

**Status: CONFIRMED by SRS; RECOMMENDED to store the rule limit separately.**

---

### Q8. How should ImpactStat be associated with users and organisations?

**Evidence**
- SRS §4.5: `ImpactStat` = id, owner id, period, meals saved, kg rescued, pickups.
- SRS UC-13: only **confirmed pickups** count; meals = kg / 0.4 (admin-configurable).
- UML communication diagram: completing a reservation updates "impact totals".
- Claim rows already contain recipient, listing (donor), quantities and timestamps.

**Recommendation**
**Do not store impact totals as a source of truth.** Create a read-only SQL view
`impact_stats` that aggregates completed claims:

```
owner_user_id, owner_organisation_id, period_month,
meals_saved, kg_rescued, pickups
```

The API can group by donor user/organisation or recipient user/organisation and by period.
If performance later requires it, add a **materialized view** with a scheduled refresh; do not
write totals by hand.

**Reason (simple)**
Totals are just the sum of completed claims. If you also store them, a cancelled or corrected
claim can leave the total wrong. A view always matches the transactions and is simple to audit.
The SRS entity is honoured as a reporting object, not a duplicated table.

**Status: RECOMMENDED. This deviates from "ImpactStat is a table" in SRS §4.5; it needs team
approval (see §7).**

---

### Q9. How should user roles and organisation verification work?

**Evidence**
- SRS §3.5 roles table: donor, recipient, admin; recipients must be verified to claim/post.
- SRS UC-01/UC-02: recipients start pending; admin approves/rejects with a reason; donors are
  active immediately; admins are invitation-only.
- SRS §4.5: Organisation has verification status and documents.
- UML: `User.status: AccountStatus`; `Administrator.manageUsers()`; no Organisation class.
- Frontend: account statuses include active, inactive, pending, rejected, under-review.

**Recommendation**

| Field | Table | Values |
| --- | --- | --- |
| `role` | `users` | `donor`, `recipient`, `admin` |
| `account_status` | `users` | `active`, `suspended`, `deactivated` |
| `verification_status` | `organisations` | `not_required`, `pending`, `under_review`, `verified`, `rejected`, `changes_requested` |
| `organisation_id` | `users` | NULL for admins/individuals; required for recipient accounts |

Rules:
- Donor: `account_status = active`; organisation optional; verification `not_required` unless a
  donor organisation chooses to register.
- Recipient: account can sign in and browse immediately, but claim/demand endpoints require a
  linked organisation with `verification_status = verified`.
- Admin: created by seed/invite; no organisation.
- Rejection requires a reason and is stored in `organisation_documents`/`activity_logs`.

**Reason (simple)**
Login status and verification are different questions. A suspended user must be blocked
everywhere; an unverified recipient may still browse. Keeping verification on the organisation
matches how shelters are actually approved and lets several staff accounts share one approved
organisation.

**Status: CONFIRMED by SRS; RECOMMENDED separation of account and verification status.**

---

### Q10. How should listing, matching, and claim statuses be represented?

**Evidence**
- SRS §4.3 listing lifecycle: Draft → Available → Reserved → Picked up / Expired / Cancelled.
- UML activity: `AVAILABLE` or `PENDING_REVIEW`; flagged quantity = 0.
- UML Reservation status (values not enumerated); communication says `COMPLETED`.
- SRS Match status: `suggested`, `accepted`, `declined`, `expired`.
- Frontend statuses: available, reserved, completed, pending-review, rejected, expired,
  cancelled; reservations: provisional, awaiting, confirmed, declined, expired, in-progress,
  completed, cancelled.

**Recommendation**

| Enum | Values |
| --- | --- |
| `listing_status` | `draft`, `pending_review`, `available`, `reserved`, `picked_up`, `expired`, `cancelled` |
| `review_status` | `not_required`, `pending`, `approved`, `rejected` |
| `match_status` | `suggested`, `accepted`, `declined`, `expired` |
| `claim_status` | `provisional`, `reserved`, `on_the_way`, `awaiting_confirmation`, `completed`, `cancelled`, `expired` |
| `demand_status` | `open`, `matched`, `fulfilled`, `closed`, `expired` |

Rules:
- `reserved` on a listing means **zero available quantity**, not "one claim exists" (partial
  claims keep the listing `available` until the remainder is zero).
- `pending_review` is kept from UML; `review_status` tracks the admin decision.
- Admin rejection sets `review_status = rejected` and `status = cancelled`.
- `picked_up` (listing) and `completed` (claim) describe the same event at different levels.
- Statuses are **native PostgreSQL enums** because the sets are small and stable; category/unit
  use `text + CHECK` because they may be extended (see §5).
- Every status change is validated in the service layer; invalid direct transitions are rejected.

**Reason (simple)**
Each table should have one clear lifecycle. Separating "review" from "availability" lets the
platform say "this food is waiting for an admin" without inventing a fake quantity. The claim
states match the real handover steps (held → on the way → confirmed → completed).

**Status: RECOMMENDED. Exact status values (especially `provisional`, partial claims, and
`picked_up` vs `completed`) need team approval.**

---

## 5. Important relationships explained

### 5.1 User ↔ Organisation

`organisations 1 — 0..* users`

- A user belongs to at most one organisation (`users.organisation_id`).
- An organisation can have many user accounts (staff/volunteers).
- `organisations.verified_by_user_id` references an admin (`users.id`).
- This creates a circular FK (`users.organisation_id` ↔ `organisations.verified_by_user_id`);
  the migration must create both tables first and add one FK with `ALTER TABLE`. This is normal
  and does not require a join table.
- **Limitation:** there is no per-organisation role (owner vs member). If the team needs that,
  add `organisation_members(user_id, organisation_id, member_role)` later. Not needed for v1.

### 5.2 Listing ↔ Photos

`listings 1 — 1..* listing_photos`

- At least one photo is required before publish (BR-04).
- Maximum 3 (SRS; the UI currently allows 4 — see audit).
- Store `storage_path`, not a permanent public URL.

### 5.3 Listing ↔ AI assessment

`listings 1 — 0..* ai_assessments`

- Each assessment is immutable history.
- The listing's `safe_until` is the **minimum** of `rule_safe_until` and the latest AI estimate.
- Pending review and rejected listings expose zero availability.

### 5.4 Listing ↔ Claims

`listings 1 — 0..* claims`

- With partial claims, several claims can exist over time; active claims hold reserved quantity.
- Only one active claim per **whole-listing** if the team chooses the strict SRS model (see §7).
- The atomic reserve transaction locks the listing row, checks availability, then inserts the
  claim and increments `reserved_quantity`.

### 5.5 Demand ↔ Match ↔ Claim

`demands 1 — 0..* matches` and `listings 1 — 0..* matches`
`matches 0..1 — 0..1 claims` (a match may lead to at most one claim)

- A match pairs one listing with one demand.
- A claim may be direct (`match_id NULL`) or from a match.
- Declined/expired matches remain for history.

### 5.6 Notification and activity

- `notifications.user_id` NOT NULL — one row per recipient. This fixes the mock's role-wide
  `audience` field.
- `activity_logs.actor_user_id` NULL for system jobs; otherwise the user.
- Notification sending is a side effect; it never blocks the business transaction.

### 5.7 Impact (derived)

- `claims` + `listings` → `impact_stats` view.
- Meals = collected kg ÷ `platform_settings.kg_per_meal`.
- Only `claim.status = 'completed'` counts.
- Organisation totals group by `claims.organisation_id`; user totals by `recipient_user_id` /
  `listings.donor_user_id`.

---

## 6. Business rules (consolidated)

| ID | Rule | Source | Enforcement |
| --- | --- | --- | --- |
| BR-01 | `safe_until > prepared_at` | UML | CHECK |
| BR-02 | Refrigerated/frozen requires temperature | UML | CHECK + pending review flow |
| BR-03 | Allergens declared (including None) | UML | NOT NULL + service |
| BR-04 | ≥1 photo + safety certification | UML | publish service + flag |
| BR-05 | Flagged = zero available quantity | UML | generated column + status |
| BR-06 | Only verified/available food is discoverable | UML | query filter |
| BR-07 | First valid claim wins; no overbooking | SRS/NFR | transaction + row lock |
| BR-08 | Collected ≤ reserved | UML | CHECK |
| BR-09 | Partial collection remainder is re-listed only if safe | SRS UC-11 | service + new listing |
| BR-10 | AI may shorten, never extend, rule safe time | SRS §4.4 | `safe_until <= rule_safe_until` |
| BR-11 | Risk 67–100 blocks publish | SRS §4.4 | service + status |
| BR-12 | Match score < 50 is not suggested | SRS §4.4 | matching service |
| BR-13 | Suggested match expires in 10/15 min | SRS UC-08 | `expires_at` + scheduler |
| BR-14 | Only verified recipients claim/post demands | SRS §3.5 | service check |
| BR-15 | Max 3 active claims and 3 open demands | SRS UC-06/09 | service check inside transaction |
| BR-16 | Demand expires after 24 h | SRS UC-06 | scheduler |
| BR-17 | Pickup code is single-use | SRS UC-11 | unique code + used_at |
| BR-18 | Both sides confirm handover | SRS UC-11 | two confirmation timestamps |
| BR-19 | Exact address/phone only after claim | SRS UC-03/09 | API projection |
| BR-20 | Only completed claims count for impact | SRS UC-13 | view filter |
| BR-21 | Admins cannot self-register | SRS UC-01 | registration service |
| BR-22 | Rejection requires a reason; decisions audited | SRS UC-02/14 | service + activity log |
| BR-23 | Notifications retained 30 days | SRS UC-12 | cleanup job |
| BR-24 | Expired food is never re-activated | SRS UC-15 | status terminal + scheduler |

---

## 7. Assumptions

These are **assumptions**, not confirmed requirements. Each must be checked by the team.

| # | Assumption | Impact if wrong |
| --- | --- | --- |
| A1 | One organisation per user account is enough for v1. | Need an `organisation_members` table and membership roles. |
| A2 | Partial-quantity claims are allowed (multiple recipients per listing over time). | Need the strict whole-listing claim model and a unique active-claim constraint. |
| A3 | A provisional hold exists before confirmation (UML sequence). | If SRS "claim = Reserved immediately" wins, remove `provisional`. |
| A4 | `kg_per_meal = 0.4` default and impact is reported in kg. | Non-kg units need a weight conversion; add `total_weight_kg` or conversion rules. |
| A5 | Supabase PostGIS is enabled (available on Supabase). | Fall back to numeric lat/lng + Haversine. |
| A6 | Recipients must have an organisation; donors may be individuals. | If donors must be organisations too, `organisation_id` becomes required for donors. |
| A7 | Admin accounts are seeded/invited; no admin self-registration. | Registration rules and RLS change. |
| A8 | Photos/documents live in private Supabase Storage buckets. | If public, remove signed-URL logic but keep access rules. |
| A9 | All timestamps are stored in UTC and displayed in Asia/Dhaka. | Reporting "today" boundaries must use a configured timezone. |
| A10 | Food categories are a fixed list for v1. | A `food_categories` lookup table is needed if admins can add categories. |

---

## 8. Unresolved decisions requiring team approval

| # | Decision | Options | Recommended | Why it matters |
| --- | --- | --- | --- | --- |
| U1 | Partial vs whole-listing claims | (a) partial claims; (b) one active claim per listing | **(a)** partial, matching UML 0..* and the UI quantity picker | Changes constraints, status meaning, UI copy |
| U2 | Provisional claim state | (a) `provisional → reserved`; (b) claim is immediately `reserved` | **(a)** preserves UML sequence | Affects pickup code timing and donor notifications |
| U3 | Food category vocabulary | SRS 5 types vs UI 6 categories | Separate **category** (food type) from **storage condition** | AI safe-time rules need food type |
| U4 | Impact storage | (a) view; (b) stored table; (c) materialized view | **(a)** view now, (c) later if slow | Deviates from SRS "ImpactStat" entity |
| U5 | Weight for non-kg units | (a) add `total_weight_kg`; (b) only kg counts; (c) per-category conversion | **(a)** optional weight, required for impact | Otherwise meals/kg reporting is wrong |
| U6 | Organisation types | SRS (NGO/shelter/community) + donor businesses | `ngo, shelter, community, business, other` | Drives validation and reporting |
| U7 | Multi-user organisations | (a) one org per user; (b) membership table | **(a)** for v1 | Affects verification and ownership |
| U8 | Claim from match vs direct | (a) both; (b) match only | **(a)** per SRS UC-09 | Removes a valid user path if wrong |
| U9 | `picked_up` vs `completed` naming | listing `picked_up`; claim `completed` | as proposed | Frontend status mapping |
| U10 | Rejection representation | `review_status = rejected` + `status = cancelled` vs new `rejected` status | as proposed | Status enums and UI badges |
| U11 | Store `email` in `users` | duplicate of Auth vs convenience | keep a synced copy | Search/reporting without Auth joins |
| U12 | Notification channels | in-app + email vs add SMS/push | in-app + email for v1 | Extra provider work |

---

## 9. Plain-language summary for the team

- **One login table** (`users`) with a `role` column: donor, recipient, or admin. Separate
  Donor/Recipient/Admin tables would just repeat the same columns.
- **Organisations** are separate because a food bank has a name, address and verification
  documents that are not the same as a person.
- **Food listings** replace "Donations" in the database vocabulary. Each listing has photos,
  safety answers and pickup details.
- **Reservations** become `claims` in the database. A claim records how much food one recipient
  is holding and whether it was collected.
- **AI checks are saved as history**, not overwritten, so an admin can see why food was flagged.
- **Available quantity is calculated by the database**, so two people cannot quietly take the
  same food.
- **Impact numbers are calculated from completed collections**, so reports cannot lie.
- **Matching suggestions are saved**, but the scoring itself is code, not a table.
- **Notifications belong to one user**, not to an entire role.
- **Service classes** (MatchingService, DonationService, ReservationService,
  NotificationService) are Python code, not database tables.

---

## 10. What must happen before implementation

1. Team reviews and approves this document, `DATABASE_ERD.md`, and
   `DATABASE_DATA_DICTIONARY.md`.
2. Resolve U1–U12 (especially U1 partial claims, U2 provisional state, U3 categories, U5 weight).
3. Commit the UML PDF and SRS to `docs/references/` so the approved sources live with the code.
4. Only then write SQL migrations and FastAPI models (Phase 02 implementation, separate approval).

**Nothing in this phase creates a table, migration, or API.**

---

*End of DATABASE_DESIGN_DECISIONS.md*
