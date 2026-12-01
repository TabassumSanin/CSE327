# ERD Review Checklist — Smart Food Waste Exchange Platform

**Phase:** 02.2 — Final database design after team approval (documentation only)
**Purpose:** Records the team's formal approval of decisions U1–U20 **and technical questions
TQ1–TQ9**, and the documentation validation performed in this phase. It does **not** approve
or record any implementation: no migration, policy, endpoint or test exists yet.

**Documents under review (after the Phase 02.2 reconciliation)**

- [x] `docs/Phase 2/DATABASE_DESIGN_DECISIONS.md` — Confirmed by document/design
- [x] `docs/Phase 2/DATABASE_ERD.md` — Confirmed by document/design
- [x] `docs/Phase 2/DATABASE_DATA_DICTIONARY.md` — Confirmed by document/design
- [x] `docs/Phase 2/ERD_REVIEW_CHECKLIST.md` — Confirmed by document/design

**Status legend**

| Mark | Status | Meaning |
| --- | --- | --- |
| `[x]` | **Confirmed by document/design** | The documents consistently state this. |
| `[x]` | **Team-approved decision (U#)** | Formally approved by the team, 2 December 2026. |
| `[ ]` | **Needs team review** | A remaining open technical question (TQ#). |
| `[ ]` | **Future implementation task** | Pending work for a later, separately approved phase. |
| `[ ]` | **Needs correction** | A defect remains. Do not start migrations. |

**Distinguish carefully:**

- **Team-approved design decisions** — U1–U20, approved 2 December 2026.
- **Documentation validation completed in this phase** — structural checks listed in §17.
- **Implementation work still pending** — §18; nothing there is done.

---

## 1. Formal approval of decisions U1–U20

All twenty decisions were formally reviewed and **approved** by the team on 2 December 2026.
They are recorded as approved consistently in all four documents.

| # | Approved decision | Team decision |
| --- | --- | --- |
| U1 | Partial claims; one active reservation per listing; 15-minute provisional hold; exactly-once, idempotent, concurrency-safe releases | ☑ Approved |
| U2 | Provisional claim holds quantity immediately; confirmation moves to `reserved` without re-reserving | ☑ Approved |
| U3 | Food categories separate from storage conditions; drafts may be incomplete; publication validates; AI never extends rule-based safe time | ☑ Approved |
| U4 | Impact statistics from a normal database VIEW over completed claims | ☑ Approved |
| U5 | Quantity + `quantity_unit` + optional `total_weight_kg`; controlled unit list; no automatic conversion to kg | ☑ Approved |
| U6 | Organisation types `ngo, shelter, community, business, other` | ☑ Approved |
| U7 | Multiple organisation memberships via `organisation_members` with per-organisation roles and approval | ☑ Approved |
| U8 | Both direct claims (`match_id NULL`) and AI-recommended claims; AI never reserves automatically | ☑ Approved |
| U9 | `completed` final claim status; collection time in `collected_at`; actual quantity in `quantity_collected` | ☑ Approved |
| U10 | Listing statuses `draft/published/expired/cancelled` separate from review statuses `pending/approved/rejected` | ☑ Approved |
| U11 | Email stored only in Supabase Auth; no duplicate in `public.users` | ☑ Approved |
| U12 | In-app (primary) + email notifications; email delivery tracked separately with safe retries | ☑ Approved |
| U13 | Historical organisation IDs and name snapshots on claims; `RESTRICT` deletion; soft deactivation — **organisation history only** | ☑ Approved |
| U14 | Nullable `collected_weight_kg` on claims; actual collected weight, never guessed | ☑ Approved |
| U15 | One active AI suggestion per listing; history preserved; AI never reserves | ☑ Approved |
| U16 | Pickup code stored as a keyed hash only; single use; issue/expiry/used/attempt tracking | ☑ Approved |
| U17 | Controlled administrator override with mandatory reason, actor and audit | ☑ Approved |
| U18 | Both individuals and organisations can receive food; no forced organisation membership | ☑ Approved |
| U19 | Confirms U4: normal VIEW for V1; no physical `impact_stats` table | ☑ Approved |
| U20 | User-based RLS with JWT identity; FastAPI authorization; service role never the user path | ☑ Approved |

**Superseded recommendations removed:** one-organisation-per-user, organisation-only
recipients, deny-all RLS with service-role user access, `not_required` review status,
`pending_review/available/reserved/picked_up` listing statuses, `users.email`, and the U13
label on remaining-quantity behaviour.

---

## 2. SRS alignment

- [x] User registration, login and role rules match SRS §3.5. — Confirmed by document/design
- [x] Organisation verification and document review match UC-01/UC-02. — Confirmed by document/design
- [x] Listing creation, safety evidence and review match UC-03/UC-04, with the approved U10
      approval-before-publication rule recorded as a supersession of the SRS automatic-publish
      path. — Team-approved decision (U10) + traceability note
- [x] Browse, reservation and collection match UC-07/UC-09/UC-11. — Confirmed by document/design
- [x] Demand posting and 24-hour expiry match UC-06. — Confirmed by document/design
- [x] Matching score, distance, urgency and 10–15 minute expiry match UC-08. — Confirmed by document/design
- [x] Notification read/unread and 30-day retention match UC-12. — Confirmed by document/design
- [x] Impact reporting matches UC-13 and counts only confirmed pickups. — Confirmed by document/design
- [x] Admin moderation and audit match UC-14/UC-15. — Confirmed by document/design
- [x] The SRS §4.5 entities are accounted for. — Confirmed by document/design
- [x] SRS UC-11 A1 remainder behaviour (new Available listing) is preserved and labelled as an
      **SRS-derived requirement**, not as U13. — Confirmed by document/design
- [x] Individual recipients without organisations are supported per U18. — Team-approved decision (U18)
- [x] Remainder-listing implementation details are confirmed by the team: the original
      listing closes as `cancelled` with a system-generated reason (TQ1), and review
      inheritance is conditional — only when the original was approved, the remaining food
      is still valid and safe, the required storage conditions have been maintained and no
      unresolved safety issue exists (TQ2). — Team-approved decisions (TQ1/TQ2)

---

## 3. UML alignment

- [x] `User` maps to `users`; Donor/Recipient/Administrator are role values. — Confirmed by document/design
- [x] `Donation` maps to `listings`; `FoodPhoto` maps to `listing_photos`;
      `Reservation` maps to `claims`; `Notification` and `ActivityLog` map to their tables. — Confirmed by document/design
- [x] Service classes are application code, not tables. — Confirmed by document/design
- [x] UML BR-01…BR-06 traceability is present. — Confirmed by document/design
- [x] The UML's provisional-reservation sequence is the approved U2 flow. — Team-approved decision (U2)
- [x] `collectedQty ≤ reservedQty` is enforced (`ck_claim_quantity`). — Confirmed by document/design

---

## 4. Entity and relationship completeness

- [x] All 14 approved tables are listed: `organisations`, `users`, `organisation_members`,
      `organisation_documents`, `listings`, `listing_photos`, `ai_assessments`, `demands`,
      `matches`, `claims`, `notifications`, `email_deliveries`, `activity_logs`,
      `platform_settings`. — Confirmed by document/design
- [x] `impact_stats` is documented as a **view**, not a table (U4/U19). — Team-approved decision (U4/U19)
- [x] `email_deliveries` is documented as the technical-design consequence of approved U12. — Confirmed by document/design
- [x] `auth.users` is the only credential **and email** store (U11). — Team-approved decision (U11)
- [x] Every entity in the ERD appears in the data dictionary (script check). — Confirmed by document/design
- [x] Every dictionary foreign key appears in the ERD as a relationship or documented FK. — Confirmed by document/design
- [x] `organisation_members` exists and represents multiple memberships per user with
      per-organisation roles and approval (U7). — Team-approved decision (U7)
- [x] Individual recipients with no organisation are supported (U18); recipient organisation
      references are nullable. — Team-approved decision (U18)
- [x] Claims keep organisation IDs and name snapshots (U13). — Team-approved decision (U13)
- [x] `listings.parent_listing_id` represents the SRS UC-11 A1 remainder lineage. — Confirmed by document/design
- [x] `matches` and `claims` are separate; AI never reserves (U8/U15). — Team-approved decision (U8/U15)
- [x] No many-to-many relationship is missing a join table (memberships use
      `organisation_members`). — Confirmed by document/design
- [x] No orphaned entity exists in the ERD (script check). — Confirmed by document/design

---

## 5. Primary and foreign keys

- [x] Every table has a primary key. — Confirmed by document/design
- [x] `users.id` is the same UUID as `auth.users.id`, `ON DELETE RESTRICT`. — Confirmed by document/design
- [x] Every foreign key references an existing table and column (script check, 0 bad). — Confirmed by document/design
- [x] `organisation_members` has correct FKs to `users` and `organisations` with `RESTRICT`. — Confirmed by document/design
- [x] Reviewer/verifier FKs that a `CHECK` requires use `RESTRICT` (verified_by,
      deactivated_by, reviewed_by, assessed_by, decided_by). — Confirmed by document/design
- [x] `claims.match_id` and `claims.pickup_code_hash` uniqueness is correct. — Confirmed by document/design
- [x] One current AI assessment per listing (partial unique index). — Confirmed by document/design
- [x] One suggested match per listing (partial unique index, U15). — Team-approved decision (U15)
- [x] **One active claim per listing** (partial unique index, U1). — Team-approved decision (U1)
- [x] Historical FKs (`claims.listing_id/recipient_user_id/match_id`, organisation snapshots,
      `listings.parent_listing_id`) use `RESTRICT`. — Confirmed by document/design
- [x] `listing_photos` and `ai_assessments` cascade from a deleted listing; `notifications`
      and `email_deliveries` cascade from their parents. — Confirmed by document/design
- [x] `users` has **no email column** (U11) and **no organisation column** (U7). — Team-approved decisions (U7/U11)

---

## 6. Status vocabulary (U10/U9)

- [x] Listing statuses are exactly `draft, published, expired, cancelled`. — Team-approved decision (U10)
- [x] Review statuses are exactly `pending, approved, rejected`. — Team-approved decision (U10)
- [x] Listing lifecycle and review status are never mixed. — Confirmed by document/design
- [x] Only `published` + `review_status = 'approved'` listings are public/claimable. — Confirmed by document/design
- [x] Rejection requires reason, reviewer and timestamp; donors can correct and resubmit;
      previous decisions preserved in `activity_logs`. — Team-approved decision (U10)
- [x] Claim statuses are `provisional, reserved, on_the_way, awaiting_confirmation,
      completed, cancelled, expired`; `completed` is the only successful final status (U9). — Team-approved decision (U9)
- [x] Collection time is stored in `claims.collected_at`; actual quantity in
      `claims.quantity_collected`. — Team-approved decision (U9)
- [x] Superseded Phase 02.1 values are shown only in a clearly labelled mapping table. — Confirmed by document/design

---

## 7. Draft/publish validation (U3)

- [x] A donor can save an incomplete listing as a draft (nullable fields while
      `submitted_at IS NULL`). — Team-approved decision (U3)
- [x] Drafts are private to their owners and authorized admins. — Confirmed by document/design
- [x] Required fields are validated on submission and before publication. — Confirmed by document/design
- [x] Food category and storage condition are separate approved vocabularies. — Team-approved decision (U3)
- [x] Cold-chain evidence is required for `published` refrigerated/frozen listings, not for
      every draft. — Confirmed by document/design
- [x] AI may shorten, never extend, the rule-based safe time. — Team-approved decision (U3)
- [x] At least one photo required to publish; maximum 3 (SRS); the frontend 4-photo limit is a
      later integration correction, not a database change. — Confirmed by document/design
- [x] `{"None"}` is a valid allergen declaration. — Confirmed by document/design

---

## 8. Reservation lifecycle and inventory (U1/U2/U5)

- [x] A provisional claim holds the requested quantity immediately on creation. — Team-approved decision (U2)
- [x] The 15-minute timer applies only while `provisional`; confirmation stops it and extends
      the deadline to the pickup window plus grace. — Team-approved decision (U1/U2)
- [x] Confirmation never creates another claim or reserves quantity twice. — Confirmed by document/design
- [x] Only one active reservation per listing (partial unique index + row lock). — Team-approved decision (U1)
- [x] Near-simultaneous competing requests: exactly one succeeds; the loser gets HTTP 409. — Confirmed by document/design
- [x] `reserved + collected <= quantity_total` when total is present; zero counters when total
      is null; no negative availability. — Confirmed by document/design
- [x] `quantity_collected <= quantity_reserved`; partial collection can complete a claim. — Team-approved decision (U9)
- [x] Expiry, cancellation and completion each release exactly once and are idempotent
      (guarded transitions). — Team-approved decision (U1)
- [x] The uncollected remainder is released once and becomes a new Available listing while the
      food remains valid and safe (SRS UC-11 A1, SRS-derived). — Confirmed by document/design
- [x] Quantity unit vocabulary is the approved U5 list; no automatic piece-to-kg conversion. — Team-approved decision (U5)
- [x] Listing counters are a cache of claim facts; a reconciliation query exists. — Confirmed by document/design
- [x] Concurrency, repeated-cancel, expiry and completion tests are specified. — Confirmed by document/design
- [ ] The service implements the guarded transitions exactly as designed. — Future implementation task
- [ ] Reconciliation runs as a monitored admin job. — Future implementation task

---

## 9. Pickup-code security and admin override (U16/U17)

- [x] Only a keyed hash (`HMAC-SHA256` with a server-side secret) is stored — never plaintext;
      a plain unsalted SHA-256 is explicitly rejected for low-entropy codes. — Team-approved decision (U16)
- [x] Issue, expiry, used state/timestamp and failed attempts are tracked. — Confirmed by document/design
- [x] Verification is scoped to the claim (ownership + listing + claim id); a code from another
      claim is rejected. — Confirmed by document/design
- [x] Single use: a used or expired code is rejected; cancel/expire/completion invalidate it. — Confirmed by document/design
- [x] Attempt limits and lockout; rotation invalidates the old token immediately. — Confirmed by document/design
- [x] The hash is never exposed through an API; no token values are logged. — Confirmed by document/design
- [x] Administrators can override handover exceptions with a **mandatory reason**, recorded
      actor and timestamp, plus an `activity_logs` entry (U17). — Team-approved decision (U17)
- [x] Both sides confirm the handover before completion. — Confirmed by document/design
- [x] HMAC secret management is approved (TQ6): `.env` excluded from Git for local
      development; managed secret storage in production; secrets server-side only — never in
      the database or frontend, never committed; pickup codes never logged; controlled
      rotation documented with its effect on existing pickup codes. — Team-approved decision (TQ6)
- [ ] Override and code-verification tests are implemented. — Future implementation task

---

## 10. Organisation membership and history (U6/U7/U13/U18)

- [x] Approved organisation types: `ngo, shelter, community, business, other`; businesses
      cover restaurants/supermarkets/event hosts in V1 (U6). — Team-approved decision (U6)
- [x] `organisation_members` supports multiple organisations per user with per-organisation
      roles and approval; statuses `pending, active, rejected, suspended, left` (U7). — Team-approved decision (U7)
- [x] The superseded `users.organisation_id` single-membership model is removed. — Confirmed by document/design
- [x] Membership approval is separate from organisation verification. — Confirmed by document/design
- [x] Individuals can donate and receive without an organisation (U18); no fake organisation is
      required. — Team-approved decision (U18)
- [x] Claims keep organisation IDs and **name snapshots** at claim time; snapshots never change
      automatically after a rename (U13). — Team-approved decision (U13)
- [x] **U13 is not used for remaining-quantity behaviour**; that is SRS UC-11 A1. — Confirmed by document/design
- [x] Organisations with history are deactivated, not deleted; historical organisation FKs use
      `RESTRICT` (U13). — Team-approved decision (U13)
- [x] Membership and organisation changes are recorded in `activity_logs`. — Confirmed by document/design
- [x] Historical address snapshots remain out of scope for V1. — Confirmed by document/design
- [x] Exact member-role vocabulary is approved: `owner`, `manager`, `staff`, with documented
      responsibilities and permissions, at least one active owner per organisation and
      controlled, audited ownership transfer (U7 membership model preserved; membership
      approval separate from organisation verification). — Team-approved decision (TQ3)
- [x] Selected-organisation-context storage is approved: application-level state only — no
      `users` column; the backend independently verifies the authenticated user's membership,
      organisation context, role and permissions on every relevant request, never trusting
      the frontend selection alone. — Team-approved decision (TQ4)

---

## 11. User-based RLS (U20)

- [x] RLS is user-based: policies evaluate the authenticated user's identity and permissions
      from the JWT (`auth.uid()` + membership/permission helpers). — Team-approved decision (U20)
- [x] The access matrix covers all required objects: `users`, `organisations`,
      `organisation_documents`, `organisation_members`, `listings`, `listing_photos`,
      `ai_assessments`, `demands`, `matches`, `claims`, `notifications`, `activity_logs`,
      `platform_settings`, `impact_stats` view, `email_deliveries` and the Supabase Auth
      identity relationship. — Confirmed by document/design
- [x] Each object documents anonymous, authenticated, donor, individual recipient,
      organisation member, admin and trusted service access with least privilege. — Confirmed by document/design
- [x] The ordinary user-request path preserves the user's JWT identity to the database — it
      never switches to a service-role connection. — Team-approved decision (U20)
- [x] Service-role access is reserved for tightly controlled trusted operations with secrets
      server-side and use recorded in `activity_logs`. — Confirmed by document/design
- [x] Users cannot change their own role to admin; admin assignment is trusted and audited. — Confirmed by document/design
- [x] Users cannot manipulate inventory counters, statuses or review fields directly. — Confirmed by document/design
- [x] Draft listings are private to owners and authorized admins. — Confirmed by document/design
- [x] Exact pickup addresses are not exposed before an authorized claim. — Confirmed by document/design
- [x] Organisation documents remain private. — Confirmed by document/design
- [x] Users access only their own notifications. — Confirmed by document/design
- [x] Activity logs and AI assessment history cannot be modified by ordinary users. — Confirmed by document/design
- [x] Claim access follows donor/recipient ownership and approved membership context. — Confirmed by document/design
- [x] The service-role key never appears in frontend code. — Confirmed by document/design
- [ ] Actual RLS policies and policy tests are written and applied. — Future implementation task

---

## 12. Impact statistics (U4/U14/U19)

- [x] `impact_stats` is a normal database VIEW; no physical table (U4/U19). — Team-approved decision (U4/U19)
- [x] Every completed claim counts as a pickup, **including unknown weight**. — Team-approved decision (U4)
- [x] Cancelled and expired claims are excluded. — Confirmed by document/design
- [x] `kg_rescued` sums only known **actual collected** weights (`claims.collected_weight_kg`);
      the original listing weight is never a substitute (U14). — Team-approved decision (U14)
- [x] `meals_saved` uses only valid known weight with the documented conversion
      (`kg_per_meal`). — Confirmed by document/design
- [x] Unknown weight is distinct from zero weight and is reported separately. — Confirmed by document/design
- [x] No duplicate counting: one claim, one row per owner side; platform totals query `claims`
      directly; no join to `matches`/`demands`. — Confirmed by document/design
- [x] Materialized view/caching is a later performance option only (U19). — Confirmed by document/design
- [ ] Impact view tests are implemented. — Future implementation task

---

## 13. Notifications and email (U11/U12)

- [x] Email is stored only in Supabase Auth; no duplicate email column in `public.users`. — Team-approved decision (U11)
- [x] The backend retrieves email from Auth only after an authorization check. — Confirmed by document/design
- [x] In-app is the primary channel; email is for important updates/reminders; users manage
      optional email preferences (U12). — Team-approved decision (U12)
- [x] Failed email delivery never removes the in-app notification. — Confirmed by document/design
- [x] Email delivery status and retries are tracked in a separate `email_deliveries` table;
      retries never create duplicate notifications. — Team-approved decision (U12)
- [x] SMS and push are future scope. — Confirmed by document/design
- [x] Email provider and delivery retention are approved: provider **Resend**, `email_deliveries`
      retention **30 days**, in-app notifications preserved regardless of email delivery
      failure, provider-neutral database design, safe retries and delivery tracking without
      duplicate notifications. — Team-approved decision (TQ9)

---

## 14. Naming and vocabulary consistency

- [x] `listings`, `claims`, `listing_photos`, `organisation_members`, `email_deliveries`
      naming is consistent across all four documents. — Confirmed by document/design
- [x] `collected_at` (not `completed_at`) is the claim collection timestamp (U9). — Confirmed by document/design
- [x] `quantity_unit` (not `unit`) is used consistently. — Confirmed by document/design
- [x] `pickup_code_hash` / `pickup_code_used_at` naming is consistent. — Confirmed by document/design
- [x] `recipient_organisation_id` / `donor_organisation_id` and name snapshots are consistent. — Confirmed by document/design
- [x] Food category and storage condition are separate concepts with approved vocabularies. — Team-approved decision (U3)
- [x] The photo limit is 3 (SRS); the frontend's 4 is corrected during the integration phase,
      enforced consistently by frontend and backend (TQ7 approved — a future integration task,
      not a completed code change). — Team-approved decision (TQ7)
- [x] PostGIS is the approved preferred geospatial implementation, with spatial indexes where
      appropriate, availability to be verified in the actual Supabase project before
      implementation, and Haversine distance as the documented fallback; the extension is not
      claimed verified or enabled without project evidence (TQ5). — Team-approved decision (TQ5)
- [x] `organisations` uses British spelling consistently. — Confirmed by document/design

---

## 15. Technical questions TQ1–TQ9 (all approved 2 December 2026)

All nine technical questions were formally reviewed and **approved** by the team on
2 December 2026. No open technical question remains. Approving them is **not** implementation
approval; TQ7 in particular remains a future integration task.

| # | Question | Approved resolution |
| --- | --- | --- |
| TQ1 | Which U10 status closes the original listing when its remainder is re-listed (SRS UC-11 A1)? | `cancelled` with a **system-generated** reason; completed claim history and lineage preserved via `parent_listing_id` |
| TQ2 | Does a remainder listing inherit the parent's approved review? | **Conditionally** — only when the original was approved, the remaining food is still valid and safe, the required storage conditions have been maintained and no unresolved safety issue exists; otherwise do not publish automatically and require the appropriate review |
| TQ3 | Exact `member_role` vocabulary for `organisation_members`. | `owner`, `manager`, `staff` — with responsibilities/permissions, at least one active owner per organisation and controlled ownership transfer |
| TQ4 | Where the selected organisation context is stored (U7). | Application-level state only (no `users` column); the backend independently verifies membership, context, role and permissions on every relevant request |
| TQ5 | Geospatial implementation. | Prefer PostGIS; verify availability in the actual Supabase project before implementation; spatial indexes where appropriate; Haversine distance fallback |
| TQ6 | Pickup-code HMAC secret management. | `.env` (local, Git-excluded) / managed secret storage (production); server-side only; never committed or logged; controlled rotation invalidating existing unverified codes |
| TQ7 | Photo limit. | Maximum **3**, enforced consistently by frontend and backend during the integration phase (future task — **not** done) |
| TQ8 | SRS/UML PDF references. | Verified approved originals committed at `docs/references/` (`CSE327-UML-Diagram.pdf`, `SRS_Smart_Food_Waste_Exchange_Platform_v1.0.pdf`) |
| TQ9 | Email provider and `email_deliveries` retention. | Provider **Resend**; retention **30 days**; in-app preserved on email failure; provider-neutral schema |

---

## 16. Superseded content verification

- [x] "None is approved" / "Requires team approval" labels for U1–U20 are removed. — Confirmed by document/design
- [x] One-organisation-per-user (old Option A) is removed and replaced by `organisation_members`. — Confirmed by document/design
- [x] Organisation-only recipients are removed (U18). — Confirmed by document/design
- [x] Deny-all RLS with service-role user access is replaced by user-based RLS (U20). — Confirmed by document/design
- [x] U13 no longer labels remaining-quantity rules. — Confirmed by document/design
- [x] `users.email`, `users.organisation_id`, `not_required` review status and the
      `pending_review/available/reserved/picked_up` listing statuses are removed; superseded
      values appear only in a labelled mapping table. — Confirmed by document/design

---

## 17. Validation evidence (re-run at Phase 02.2 closure, 2 December 2026)

| Check | Result |
| --- | --- |
| All four documents exist at `docs/Phase 2/` | ☑ Yes (script check) |
| Every ERD entity appears in the data dictionary | ☑ Yes (script check, 16/16) |
| Every dictionary table appears in the ERD | ☑ Yes (script check) |
| ERD attributes match dictionary columns | ☑ Yes (script check, 242 attributes, 0 mismatches) |
| Every FK names an existing table and column | ☑ Yes (script check, 31 FKs, 0 bad) |
| All ERD relationship endpoints declared; cardinality syntax valid | ☑ Yes (script check, 31 relationships) |
| U1–U20 marked approved in decisions and checklist | ☑ Yes (20/20 in both) |
| TQ1–TQ9 marked approved consistently; no open-question status remains | ☑ Yes (9/9 in both; stale-phrase scan clean) |
| Status vocabularies agree across all four documents | ☑ Yes (5 vocabularies: listing, review, claim, member-role, membership) |
| Remainder-listing rules (TQ1 `cancelled` + system reason; TQ2 conditional inheritance) agree across documents | ☑ Yes (script check) |
| Organisation role definitions (TQ3) agree across documents | ☑ Yes (script check) |
| PostGIS preference + Haversine fallback (TQ5) documented consistently | ☑ Yes (script check) |
| HMAC secret handling (TQ6) documented consistently | ☑ Yes (script check) |
| Resend + 30-day `email_deliveries` retention (TQ9) documented consistently | ☑ Yes (script check) |
| Three-photo maximum (TQ7) documented consistently | ☑ Yes (script check) |
| Reviewer/verifier FKs use `RESTRICT` where checks require them | ☑ Yes |
| No banned superseded phrases remain (`None is approved`, `REQUIRES TEAM APPROVAL` for U1–U20, `users.email`, `users.organisation_id`, `not_required`, `deny-all`) | ☑ Yes (script check; occurrences only inside labelled verified-removal rows) |
| One active claim per listing (partial unique index documented) | ☑ Yes |
| Impact view counts unknown-weight pickups | ☑ Yes (design + conceptual SQL) |
| Mermaid fences balanced | ☑ Yes (script check) |
| Mermaid syntax structurally checked (entities, relationships, attributes) | ☑ Yes (script check, 16 entities, 31 relationships) |
| **Mermaid visual rendering attempted with a real renderer** | ☑ Yes — Mermaid 11 (CDN) in the already-installed Google Chrome (headless) reported `RENDER_OK`; the produced SVG contains all 16 entity names and 713 edge/row paths; a PNG preview was saved outside the repository for human inspection |
| Markdown tables consistent (pipe counts) | ☑ Yes (script check) |
| No obvious secrets in the four documents | ☑ Yes (script check) |
| No migration, table, policy or API created | ☑ Yes |
| No implementation code or unrelated files changed | ☑ Yes (git diff review) |

**Mermaid note:** the ER diagram is a standard Mermaid `erDiagram`. Structural validation
confirmed balanced fences, valid entity blocks, attribute lines and relationship syntax
including the `listings` self-relationship for remainder lineage. Visual rendering was then
attempted without installing any package: the already-installed Google Chrome rendered the
diagram with Mermaid 11 loaded from CDN and reported success (`RENDER_OK`, 16/16 entity names
in the rendered SVG). The rendered preview (`erd_render.png`) is kept **outside the
repository** and is available for human visual inspection; a final human look before
freezing the schema remains recommended.

---

## 18. Future implementation tasks (NOT started)

- [ ] Write SQL migrations for the 14 tables, the `impact_stats` view, enums and indexes.
- [ ] Enable user-based RLS policies for every table and the view, with policy tests.
- [ ] Configure private storage buckets and signed-URL access.
- [ ] Seed `platform_settings` and admin accounts through a trusted, audited process.
- [ ] Implement FastAPI models/endpoints against the approved schema with JWT identity
      propagation to the database.
- [ ] Implement the reservation service (locks, guarded transitions, one-active-reservation,
      exactly-once release) and the expiry scheduler.
- [ ] Implement pickup-code issue/verify/rotate and the audited admin override.
- [ ] Implement the completion flow with the SRS UC-11 A1 remainder re-listing.
- [ ] Integration tests: reservation races, quantity invariants, idempotency, pickup security,
      impact counting, RLS policy coverage.
- [ ] Correct the frontend photo limit from 4 to 3 during integration, enforced consistently
      by frontend and backend (TQ7 approved as the target; the work itself is not started).

**None of the above has been started.** This phase is documentation only.

---

## 19. Sign-off

| Role | Name | Decision | Date |
| --- | --- | --- | --- |
| Database/backend lead | | ☑ Approved (design decisions U1–U20) | 2 Dec 2026 |
| Frontend lead | | ☐ Approved ☐ Approved with changes ☐ Rejected | |
| Project lead | | ☐ Approved ☐ Approved with changes ☐ Rejected | |
| Instructor/reviewer (if required) | | ☐ Approved ☐ Approved with changes ☐ Rejected | |

**Approval means:** the design — including the approved technical questions TQ1–TQ9 — is good
enough to write migrations from, in a **separately approved phase**. It does **not** mean the
database has been implemented, and it does not approve any future-phase task in §18 as done.

---

*End of ERD_REVIEW_CHECKLIST.md*
