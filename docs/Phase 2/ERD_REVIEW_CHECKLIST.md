# ERD Review Checklist — Smart Food Waste Exchange Platform

**Phase:** 02.1 — Database design correction (design only)
**Purpose:** A practical approval checklist for the three-member team. It records what the
documents now say; it does **not** approve implementation and does **not** create any database
object.

**Documents under review (after the Phase 02.1 correction)**

- [x] `docs/Phase 2/DATABASE_DESIGN_DECISIONS.md` — Confirmed by document/design
- [x] `docs/Phase 2/DATABASE_ERD.md` — Confirmed by document/design
- [x] `docs/Phase 2/DATABASE_DATA_DICTIONARY.md` — Confirmed by document/design
- [x] `docs/Phase 2/ERD_REVIEW_CHECKLIST.md` — Confirmed by document/design

**Status legend**

| Mark | Status | Meaning |
| --- | --- | --- |
| `[x]` | **Confirmed by document/design** | The documents consistently state this. It is not a team approval. |
| `[ ]` | **Needs team review** | A recommendation, assumption or open decision. The team must decide. |
| `[ ]` | **Needs correction** | A defect remains. Do not start migrations. |

**How to use this checklist:** read the item, open the referenced section, then tick only if the
documents support it. Anything marked **REQUIRES TEAM APPROVAL** must be decided before
migrations. Do not mark a recommendation approved just because the database workstream
recommends it.

---

## 1. SRS alignment

- [x] User registration, login and role rules match SRS §3.5. — Confirmed by document/design
- [x] Organisation verification and document review match UC-01/UC-02. — Confirmed by document/design
- [x] Listing creation, safety evidence and review match UC-03/UC-04. — Confirmed by document/design
- [x] Browse, reservation and collection match UC-07/UC-09/UC-11. — Confirmed by document/design
- [x] Demand posting and 24-hour expiry match UC-06. — Confirmed by document/design
- [x] Matching score, distance, urgency and 10–15 minute expiry match UC-08. — Confirmed by document/design
- [x] Notification read/unread and 30-day retention match UC-12. — Confirmed by document/design
- [x] Impact reporting matches UC-13 and counts only confirmed pickups. — Confirmed by document/design
- [x] Admin moderation and audit match UC-14/UC-15. — Confirmed by document/design
- [x] The ten SRS §4.5 entities are accounted for. — Confirmed by document/design
- [ ] The SRS requirement that a **partial collection remainder becomes a new Available listing**
      (UC-11 A1) is reconciled with the proposed same-listing remainder. — Needs team review (U13)
- [ ] The SRS "ImpactStat" entity is accepted as a read-only reporting view rather than a
      physical table. — Needs team review (U4/U19)
- [ ] The SRS singular `Organisation.user id` is accepted as "many users per organisation,
      one organisation per user" for v1. — Needs team review (U7)
- [ ] The SRS requirement that recipients are organisations (not individuals) is confirmed for
      the claim/demand flow. — Needs team review (U18)

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 2. UML alignment

- [x] `User` maps to `users`; Donor/Recipient/Administrator are role values. — Confirmed by document/design
- [x] `Donation` maps to `listings`; the UI may keep the word "donation". — Confirmed by document/design
- [x] `FoodPhoto` maps to `listing_photos`. — Confirmed by document/design
- [x] `Reservation` maps to `claims`; the UI may keep "reservation". — Confirmed by document/design
- [x] `Notification` maps to `notifications`. — Confirmed by document/design
- [x] `ActivityLog` maps to `activity_logs`. — Confirmed by document/design
- [x] Service classes are application code, not tables. — Confirmed by document/design
- [x] UML BR-01…BR-06 traceability is present in the ERD and decisions documents. — Confirmed by document/design
- [x] The UML's provisional-reservation sequence is represented. — Confirmed by document/design
- [ ] The provisional state itself is approved for v1. — Needs team review (U2)
- [ ] The UML "insufficient evidence → pending review with quantity 0" path is approved as the
      chosen behaviour for missing cold-chain evidence (vs. blocking the submit). — Needs team review

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 3. Entity and relationship completeness

- [x] All 12 proposed tables are listed: `organisations`, `users`, `organisation_documents`,
      `listings`, `listing_photos`, `ai_assessments`, `demands`, `matches`, `claims`,
      `notifications`, `activity_logs`, `platform_settings`. — Confirmed by document/design
- [x] `impact_stats` is documented as a **view**, not a stored table. — Confirmed by document/design
- [x] `auth.users` is the only credential store; no password column exists in `public`. — Confirmed by document/design
- [x] Every entity in the ERD appears in the data dictionary. — Confirmed by document/design
- [x] No orphaned entity exists in the ERD. — Confirmed by document/design
- [x] No many-to-many relationship is missing a join table. — Confirmed by document/design
- [x] `matches` and `claims` are separate entities with different purposes. — Confirmed by document/design
- [x] A listing can have multiple photos and multiple assessments. — Confirmed by document/design
- [x] A listing has exactly one accountable donor user and an optional organisation. — Confirmed by document/design
- [x] A claim has exactly one listing and one recipient user. — Confirmed by document/design
- [x] A claim may be direct or from a match; `match_id` is nullable and unique. — Confirmed by document/design
- [x] A match has one listing and one recipient, with an optional demand. — Confirmed by document/design
- [x] A demand belongs to one recipient user and an optional organisation. — Confirmed by document/design
- [x] A notification belongs to exactly one user. — Confirmed by document/design
- [x] Activity log actors may be null for system jobs. — Confirmed by document/design
- [ ] `organisation_members` (Option B) is not needed for v1. — Needs team review (U7)
- [ ] One active suggested match per listing is the intended rule. — Needs team review (U15)

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 4. Primary and foreign keys

- [x] Every table has a primary key. — Confirmed by document/design
- [x] UUID primary keys are used for all tables except `platform_settings` (`smallint`). — Confirmed by document/design
- [x] Every foreign key references an existing table and column. — Confirmed by document/design
- [x] `users.id` is the same UUID as `auth.users.id`. — Confirmed by document/design
- [x] `claims.match_id` and `claims.pickup_code_hash` uniqueness is correct. — Confirmed by document/design
- [x] One current AI assessment per listing is enforced by a partial unique index. — Confirmed by document/design
- [x] One suggested match per listing is enforced by a partial unique index. — Confirmed by document/design
- [x] `claims.recipient_organisation_id` and `claims.donor_organisation_id` use `RESTRICT`. — Confirmed by document/design
- [x] `claims.listing_id`, `claims.recipient_user_id` and `claims.match_id` use `RESTRICT`. — Confirmed by document/design
- [x] `listing_photos` and `ai_assessments` cascade from a deleted draft/listing. — Confirmed by document/design
- [x] `notifications` cascade from user deletion; business history does not. — Confirmed by document/design
- [x] Circular FKs (`users.organisation_id` ↔ `organisations.verified_by_user_id`) are understood
      as a migration detail. — Confirmed by document/design
- [x] Reviewer/verifier foreign keys that a `CHECK` requires use `RESTRICT`, so removing an admin
      cannot invalidate a completed review, verification or deactivation. — Confirmed by document/design
- [ ] No FK relies on a column that a client can edit freely. — Needs team review (service/RLS implementation)

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 5. Constraint correctness

- [x] Availability is a generated column, never hand-edited. — Confirmed by document/design
- [x] `reserved_quantity >= 0`, `collected_quantity >= 0`. — Confirmed by document/design
- [x] `reserved_quantity + collected_quantity <= quantity_total` when total is present. — Confirmed by document/design
- [x] A listing with `quantity_total IS NULL` must have zero reserved and collected counters. — Confirmed by document/design
- [x] `quantity_collected <= quantity_reserved`. — Confirmed by document/design
- [x] Pending review, rejected, expired, cancelled and picked-up listings return zero
      availability. — Confirmed by document/design
- [x] `safe_until > prepared_at` when both are present. — Confirmed by document/design
- [x] `safe_until <= rule_safe_until` when both are present. — Confirmed by document/design
- [x] Pickup window cannot end after `safe_until`. — Confirmed by document/design
- [x] Temperature value and checked timestamp are stored together or both null. — Confirmed by document/design
- [x] Cold-chain evidence is required for every published state (`available`, `reserved`,
      `picked_up`), not only `available`. — Confirmed by document/design
- [x] The rule-based limit and final safe time are both stored. — Confirmed by document/design
- [x] AI may shorten, never extend, the rule-based safe time. — Confirmed by document/design
- [x] Risk 67–100 blocks publication / requires review. — Confirmed by document/design
- [x] Expired food cannot be reactivated. — Confirmed by document/design
- [ ] The exact `CHECK` expressions are reviewed against PostgreSQL syntax before migration. — Needs team review
- [ ] The nullable draft fields and the `submitted_at` gate are approved as the draft model. — Needs team review

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 6. Draft/publish validation

- [x] A donor can save an incomplete listing as a draft. — Confirmed by document/design
- [x] Draft listings are not visible to recipients. — Confirmed by document/design
- [x] Required information is validated when the donor submits/publishes. — Confirmed by document/design
- [x] Food safety requirements are enforced before publication. — Confirmed by document/design
- [x] Invalid listings cannot become publicly available. — Confirmed by document/design
- [x] Database constraints and application publication validation are clearly separated. — Confirmed by document/design
- [x] At least one photo is required before publish. — Confirmed by document/design
- [x] `{"None"}` is a valid allergen declaration. — Confirmed by document/design
- [x] Missing cold-chain evidence may enter admin review but never becomes `available`. — Confirmed by document/design
- [ ] The team accepts "missing temperature → pending review" rather than "block submit". — Needs team review
- [ ] The service-layer photo-count check is implemented in a later phase. — Needs team review (implementation)

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 7. Inventory consistency

- [x] Total, reserved, collected and available quantities are defined. — Confirmed by document/design
- [x] `available_quantity = total - reserved - collected` for discoverable listings. — Confirmed by document/design
- [x] `reserved_quantity` is the sum of active claim holds. — Confirmed by document/design
- [x] `collected_quantity` is the sum of completed collected quantities. — Confirmed by document/design
- [x] Claim rows are the authoritative facts; listing counters are a cache. — Confirmed by document/design
- [x] Completion subtracts the whole hold and adds the collected amount. — Confirmed by document/design
- [x] The uncollected remainder returns to availability. — Confirmed by document/design
- [x] A completed or cancelled claim cannot change inventory again. — Confirmed by document/design
- [x] A reconciliation query exists. — Confirmed by document/design
- [ ] The same-listing remainder is approved instead of creating a new listing per SRS UC-11 A1. — Needs team review (U13)
- [ ] The team accepts partial claims (U1). — Needs team review (U1)

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 8. Reservation concurrency

- [x] Reservation creation uses one transaction and a row lock. — Confirmed by document/design
- [x] Two recipients cannot reserve more than available. — Confirmed by document/design
- [x] Listing quantity cannot become negative. — Confirmed by document/design
- [x] A lost race returns a conflict (HTTP 409). — Confirmed by document/design
- [x] Cancellation and expiry release the hold exactly once. — Confirmed by document/design
- [x] Completion updates collected quantity correctly. — Confirmed by document/design
- [x] Repeated requests do not release or subtract twice. — Confirmed by document/design
- [x] Expiry uses `FOR UPDATE SKIP LOCKED`. — Confirmed by document/design
- [x] Lock order is documented (listing first, then claim). — Confirmed by document/design
- [x] Notifications are sent after commit. — Confirmed by document/design
- [x] Concurrency, repeated-cancel, expiry and completion tests are listed. — Confirmed by document/design
- [ ] The service implements the guarded transitions exactly as designed. — Needs team review (implementation)
- [ ] The active-claim limit and verification checks are tested under concurrency. — Needs team review (implementation)

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 9. Pickup-code security

- [x] A pickup token/hash field exists. — Confirmed by document/design
- [x] `pickup_code_used_at` records when the token was used. — Confirmed by document/design
- [x] `pickup_code_expires_at` records invalidation. — Confirmed by document/design
- [x] The token belongs to exactly one claim. — Confirmed by document/design
- [x] Reusing an already-used code is rejected. — Confirmed by document/design
- [x] Using an expired code is rejected. — Confirmed by document/design
- [x] Using a code from another claim is rejected. — Confirmed by document/design
- [x] Unauthorized collection confirmation is rejected. — Confirmed by document/design
- [x] Both sides must confirm the handover. — Confirmed by document/design
- [x] No plaintext code or password is stored. — Confirmed by document/design
- [x] The hash is never returned by an API. — Confirmed by document/design
- [ ] The hashing/rotation approach is approved. — Needs team review (U16)
- [ ] The admin override path for handover disputes is decided. — Needs team review (U17)

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 10. Organisation history

- [x] Organisations are soft-deactivated, not hard-deleted when they have history. — Confirmed by document/design
- [x] `claims.recipient_organisation_id` and `claims.donor_organisation_id` use `RESTRICT`. — Confirmed by document/design
- [x] Claims store recipient and donor organisation name snapshots. — Confirmed by document/design
- [x] A completed claim keeps its historical attribution. — Confirmed by document/design
- [x] A deactivated organisation cannot be used for new business. — Confirmed by document/design
- [x] Users with history are deactivated/anonymised, not hard-deleted. — Confirmed by document/design
- [x] Admin deactivation/override is audited. — Confirmed by document/design
- [ ] The name-snapshot approach is approved. — Needs team review (U13)
- [ ] One-organisation-per-user (Option A) is approved. — Needs team review (U7)
- [ ] The recipient-organisation requirement is approved. — Needs team review (U18)

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 11. RLS coverage

- [x] RLS is planned for every table. — Confirmed by document/design
- [x] A matrix exists for `users`. — Confirmed by document/design
- [x] A matrix exists for `organisations`. — Confirmed by document/design
- [x] A matrix exists for `organisation_documents`. — Confirmed by document/design
- [x] A matrix exists for `listings`. — Confirmed by document/design
- [x] A matrix exists for `listing_photos`. — Confirmed by document/design
- [x] A matrix exists for `ai_assessments`. — Confirmed by document/design
- [x] A matrix exists for `demands`. — Confirmed by document/design
- [x] A matrix exists for `matches`. — Confirmed by document/design
- [x] A matrix exists for `claims`. — Confirmed by document/design
- [x] A matrix exists for `notifications`. — Confirmed by document/design
- [x] A matrix exists for `activity_logs`. — Confirmed by document/design
- [x] A matrix exists for `platform_settings`. — Confirmed by document/design
- [x] A matrix exists for the `impact_stats` view and external `auth.users`. — Confirmed by document/design
- [x] A user cannot change their own role to administrator. — Confirmed by document/design
- [x] Admin assignment is controlled by a trusted server-side process. — Confirmed by document/design
- [x] Donors cannot access another donor's private information. — Confirmed by document/design
- [x] Recipients cannot see exact pickup addresses before an authorized claim. — Confirmed by document/design
- [x] Private organisation documents are not publicly accessible. — Confirmed by document/design
- [x] Users cannot directly manipulate reserved/collected counters. — Confirmed by document/design
- [x] AI assessment history is not editable by ordinary users. — Confirmed by document/design
- [x] Users only access their own notifications. — Confirmed by document/design
- [x] Activity logs are protected against unauthorized modification. — Confirmed by document/design
- [x] Service-role access is never exposed to the frontend. — Confirmed by document/design
- [ ] The deny-by-default RLS posture (service-layer authorization) is approved for v1. — Needs team review (U20)
- [ ] The implementation phase adds the actual policies and tests. — Needs team review (implementation)

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 12. Impact statistics

- [x] Every completed claim contributes to the pickup count. — Confirmed by document/design
- [x] Weight totals include only completed claims with known weight. — Confirmed by document/design
- [x] Meal equivalents use only valid known weight. — Confirmed by document/design
- [x] Unknown weight does not remove a completed pickup from the count. — Confirmed by document/design
- [x] Unknown-weight pickups are reported separately. — Confirmed by document/design
- [x] Duplicate impact counting is prevented (one claim, one row; platform totals not summed
      from donor + recipient rows). — Confirmed by document/design
- [x] A completed claim with missing weight is explained. — Confirmed by document/design
- [x] `ImpactStat` is documented as a conceptual entity mapped to a view. — Confirmed by document/design
- [ ] The view approach is approved instead of a physical table. — Needs team review (U4/U19)
- [ ] The `collected_weight_kg` snapshot is approved. — Needs team review (U14)

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 13. Data privacy

- [x] No plaintext password, OTP, refresh token or service key is stored in `public`. — Confirmed by document/design
- [x] Supabase Auth is the only authentication mechanism. — Confirmed by document/design
- [x] Exact address and phone are revealed only after a claim. — Confirmed by document/design
- [x] Photos, avatars and organisation documents use private buckets. — Confirmed by document/design
- [x] Activity logs are append-only. — Confirmed by document/design
- [x] Notifications are readable only by their intended user. — Confirmed by document/design
- [x] Impact reports do not expose another user's private claim details. — Confirmed by document/design
- [x] Personal data is limited to what the service needs. — Confirmed by document/design
- [x] No secrets or credentials are committed to the repository. — Confirmed by document/design
- [ ] Account deletion/anonymisation is tested against history retention. — Needs team review (implementation)
- [ ] The private-bucket configuration is verified in the implementation phase. — Needs team review (implementation)

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 14. Naming consistency

- [x] `listings`, not `donations`, is the technical table name. — Confirmed by document/design
- [x] `claims`, not `reservations`, is the technical table name. — Confirmed by document/design
- [x] `listing_photos`, not `food_photos`, is the technical table name. — Confirmed by document/design
- [x] `organisations` uses British spelling consistently. — Confirmed by document/design
- [x] `pickup_code_hash` / `pickup_code_used_at` naming is consistent. — Confirmed by document/design
- [x] `recipient_organisation_id` / `donor_organisation_id` naming is consistent. — Confirmed by document/design
- [x] Food category and storage condition are separate concepts. — Confirmed by document/design
- [x] The photo limit is documented as **3**, following the SRS. — Confirmed by document/design
- [ ] The frontend's 4-photo limit will be changed to 3 during integration. — Needs team review (frontend work)
- [ ] The final category vocabulary is approved. — Needs team review (U3)

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 15. Additional design reviews

- [x] Matching cardinality is documented: one active suggestion per listing, many suggestions
      over time, many suggestions per recipient. — Confirmed by document/design
- [x] A match can expire and be replaced after it leaves `suggested`. — Confirmed by document/design
- [x] A claim can originate from a match or directly. — Confirmed by document/design
- [x] `matches` and `claims` are not combined. — Confirmed by document/design
- [x] Food category and storage condition are separate. — Confirmed by document/design
- [x] The maximum number of photos is 3 (SRS), not 4. — Confirmed by document/design
- [x] Administrator permissions cannot be self-assigned. — Confirmed by document/design
- [x] `ImpactStat` is explained as concept/table/view/report. — Confirmed by document/design
- [x] Recipients and donors are not both forced into organisations without SRS support. — Confirmed by document/design
- [ ] Parallel suggestions to several recipients are decided. — Needs team review (U15)
- [ ] The frontend 4-photo limit is formally corrected. — Needs team review
- [ ] The recipient-organisation requirement is formally approved. — Needs team review (U18)

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 16. Unresolved decisions (must be decided before migrations)

Mark each decision **APPROVED**, **CHANGED** or **REJECTED**. Do not leave blank. **None is
approved by this document.**

| # | Decision | Recommendation | Team decision |
| --- | --- | --- | --- |
| U1 | Partial claims vs one active claim per listing | Partial claims | ☐ Approved ☐ Changed ☐ Rejected |
| U2 | Provisional claim state | `provisional → reserved` | ☐ Approved ☐ Changed ☐ Rejected |
| U3 | Food category vocabulary | SRS types; storage separated | ☐ Approved ☐ Changed ☐ Rejected |
| U4 | Impact storage | Read-only view now | ☐ Approved ☐ Changed ☐ Rejected |
| U5 | Weight for non-kg units | Optional `total_weight_kg` + unknown reporting | ☐ Approved ☐ Changed ☐ Rejected |
| U6 | Organisation types | `ngo, shelter, community, business, other` | ☐ Approved ☐ Changed ☐ Rejected |
| U7 | Multi-user organisations | One organisation per user for v1 | ☐ Approved ☐ Changed ☐ Rejected |
| U8 | Claim from match or direct | Both paths allowed | ☐ Approved ☐ Changed ☐ Rejected |
| U9 | `picked_up` vs `completed` naming | Listing `picked_up`, claim `completed` | ☐ Approved ☐ Changed ☐ Rejected |
| U10 | Rejection representation | `review_status = rejected` + `status = cancelled` | ☐ Approved ☐ Changed ☐ Rejected |
| U11 | Store email in `users` | Keep a synced copy | ☐ Approved ☐ Changed ☐ Rejected |
| U12 | Notification channels | In-app + email for v1 | ☐ Approved ☐ Changed ☐ Rejected |
| U13 | Historical organisation snapshots / remainder | Name snapshots; same-listing remainder | ☐ Approved ☐ Changed ☐ Rejected |
| U14 | `collected_weight_kg` on claims | Nullable snapshot | ☐ Approved ☐ Changed ☐ Rejected |
| U15 | Suggested match cardinality | One active per listing | ☐ Approved ☐ Changed ☐ Rejected |
| U16 | Pickup code storage | Hash + rotation | ☐ Approved ☐ Changed ☐ Rejected |
| U17 | Admin handover override | No override without code for v1 | ☐ Approved ☐ Changed ☐ Rejected |
| U18 | Recipient organisation requirement | Required for claim/demand | ☐ Approved ☐ Changed ☐ Rejected |
| U19 | Physical ImpactStat table | No; view (or cache only) | ☐ Approved ☐ Changed ☐ Rejected |
| U20 | RLS implementation posture | Deny-all + FastAPI auth | ☐ Approved ☐ Changed ☐ Rejected |

**Additional open items**

- [ ] The UML PDF and SRS are committed to `docs/references/` so the approved sources live with
      the code. — Needs team review
- [ ] PostGIS is enabled on the Supabase project (or the fallback is approved). — Needs team review
- [ ] The final notification provider (email) is chosen. — Needs team review
- [ ] The final photo limit is confirmed as 3 and the frontend is changed. — Needs team review
- [ ] The team accepts that `impact_stats` may need a materialized view later if reports are slow. — Needs team review
- [ ] The team accepts the `submitted_at`/`published_at` draft model. — Needs team review
- [ ] The team accepts name snapshots and soft-deleted organisations. — Needs team review
- [ ] The team accepts hashed pickup tokens and rotation. — Needs team review

---

## 17. Validation evidence (completed by the author)

| Check | Result |
| --- | --- |
| All four documents exist at `docs/Phase 2/` | ☑ Yes |
| Every ERD entity appears in the data dictionary | ☑ Yes (script check) |
| Every dictionary table appears in the ERD | ☑ Yes (script check) |
| Every FK names an existing table and column | ☑ Yes (manual + script check) |
| Relationship cardinalities reviewed | ☑ Yes |
| SRS coverage table present | ☑ Yes |
| UML BR-01–BR-06 traceability present | ☑ Yes |
| Draft insert path possible without bypassing publication checks | ☑ Yes (design) |
| Completed claims counted even with unknown weight | ☑ Yes (design + conceptual SQL) |
| Inventory updates are atomic and consistent | ☑ Yes (design) |
| Cancellation/expiry release once | ☑ Yes (guarded transition design) |
| Pickup codes single-use with usage tracking | ☑ Yes (design) |
| Historical organisation attribution preserved | ☑ Yes (design) |
| RLS coverage for every table | ☑ Yes (matrix) |
| Admin privileges cannot be self-assigned | ☑ Yes (design) |
| Food category and storage condition separated | ☑ Yes |
| Photo limit follows SRS (3) | ☑ Yes |
| All unresolved decisions listed (U1–U20) | ☑ Yes |
| Mermaid fences balanced | ☑ Yes (script check) |
| Mermaid syntax structurally checked | ☑ Yes (no renderer installed; GitHub/Mermaid preview still recommended) |
| No migration, table, policy or API created | ☑ Yes |
| No implementation code or unrelated files changed | ☑ Yes (git diff review) |
| No secrets committed | ☑ Yes |

**Mermaid note:** the ER diagram is a standard Mermaid `erDiagram` with entity blocks,
`PK`/`FK`/`UK` markers, simple attribute types and quoted relationship labels. A structural
check confirmed balanced fences, valid entity blocks and relationship syntax. A renderer is not
installed in this environment, so the team should open the file in GitHub or a Mermaid preview
before freezing the schema.

---

## 18. Sign-off

| Role | Name | Decision | Date |
| --- | --- | --- | --- |
| Database/backend lead | | ☐ Approved ☐ Approved with changes ☐ Rejected | |
| Frontend lead | | ☐ Approved ☐ Approved with changes ☐ Rejected | |
| Project lead | | ☐ Approved ☐ Approved with changes ☐ Rejected | |
| Instructor/reviewer (if required) | | ☐ Approved ☐ Approved with changes ☐ Rejected | |

**Approval means:** the design is good enough to write migrations from. It does **not** mean the
database has been implemented, and it does **not** approve any U# decision that is still marked
open.

---

## 19. What happens after approval

1. Freeze the decisions in U1–U20.
2. Write SQL migrations in a new, separately approved phase.
3. Add RLS policies and storage bucket policies.
4. Add seed data for `platform_settings` and admin accounts.
5. Implement backend models and endpoints against the approved schema.
6. Run integration tests for reservation races, quantity invariants and food-safety rules.

**Do not start step 1 until every required box in this checklist is ticked or explicitly
waived.**

---

*End of ERD_REVIEW_CHECKLIST.md*
