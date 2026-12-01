# ERD Review Checklist — Smart Food Waste Exchange Platform

**Phase:** 02 — Database design (design only)
**Purpose:** A simple approval checklist for the team. Tick each box only after reading the
relevant document. This checklist does **not** approve implementation and does **not** create
any database object.

**Documents under review**

- [ ] `docs/DATABASE_DESIGN_DECISIONS.md`
- [ ] `docs/DATABASE_ERD.md`
- [ ] `docs/DATABASE_DATA_DICTIONARY.md`
- [ ] `docs/ERD_REVIEW_CHECKLIST.md` (this file)

**How to use it:** read the item, check the supporting document, then tick the box. If something
is wrong, write the correction under "Review comments" instead of ticking. Anything marked
**REQUIRES TEAM APPROVAL** must be decided before migrations start.

---

## 1. Entity correctness

- [ ] All 12 proposed tables are necessary: `organisations`, `users`,
      `organisation_documents`, `listings`, `listing_photos`, `ai_assessments`, `demands`,
      `matches`, `claims`, `notifications`, `activity_logs`, `platform_settings`.
- [ ] `impact_stats` is accepted as a **view**, not a stored table (decision U4).
- [ ] `auth.users` is accepted as the only credential store; no password column is designed in
      the public schema.
- [ ] UML `Donation` is correctly renamed to `listings`.
- [ ] UML `FoodPhoto` is correctly renamed to `listing_photos`.
- [ ] UML `Reservation` is correctly renamed to `claims`.
- [ ] UML `Notification` maps to `notifications`.
- [ ] UML `ActivityLog` maps to `activity_logs`.
- [ ] UML `User` maps to `users`; Donor/Recipient/Administrator are role values, not tables.
- [ ] UML service classes (`NotificationService`, `MatchingService`, `DonationService`,
      `ReservationService`) are accepted as application code, not tables.
- [ ] SRS `Organisation`, `AIAssessment`, `Demand`, `Match` and `ImpactStat` are represented.
- [ ] No unnecessary table has been added just to look advanced.
- [ ] Food categories and storage conditions are separate concepts (decision U3).

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 2. Relationship correctness

- [ ] `auth.users` 1:1 `users` is correct.
- [ ] Organisation ↔ user membership is correctly drawn as one optional organisation per user
      and many users per organisation.
- [ ] A listing has exactly one accountable donor user and an optional organisation.
- [ ] A listing can have multiple photos; at least one is required before publish.
- [ ] A listing can have multiple AI assessments; only one is current.
- [ ] A claim has exactly one listing and one recipient user, with an optional organisation
      snapshot.
- [ ] A claim may be direct or may come from a match; `match_id` is nullable and unique.
- [ ] A match has one listing and one recipient, with an optional demand.
- [ ] A demand belongs to one recipient user and an optional organisation.
- [ ] A notification belongs to exactly one user (not a whole role).
- [ ] Activity log actors may be null for system jobs.
- [ ] Impact rows are shown as derived and are not treated as foreign-key rows.
- [ ] No many-to-many relationship is missing a join table.
- [ ] Circular foreign keys (`users.organisation_id` ↔ `organisations.verified_by_user_id`) are
      understood and accepted as a migration detail.

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 3. Primary and foreign keys

- [ ] Every table has a primary key.
- [ ] UUID primary keys are accepted for all tables except `platform_settings` (`smallint`).
- [ ] Every foreign key points to an existing proposed primary key.
- [ ] `users.id` is the same UUID as `auth.users.id`.
- [ ] `claims.match_id` and `claims.pickup_code` uniqueness is correct.
- [ ] One suggested match per listing is the intended rule.
- [ ] One current AI assessment per listing is the intended rule.
- [ ] Delete actions are intentional:
  - [ ] `CASCADE` for photos, assessments, notifications and organisation documents.
  - [ ] `RESTRICT` for listings and claims that must survive as history.
  - [ ] `SET NULL` for optional reviewer/organisation references.
- [ ] No foreign key relies on a column that can be edited freely by the client.

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 4. Food safety requirements

- [ ] `safe_until` must be later than `prepared_at` (UML BR-01).
- [ ] Refrigerated and frozen food require temperature evidence (UML BR-02).
- [ ] Allergens must be declared, including an explicit "None" value (UML BR-03).
- [ ] At least one photo and the food-safety declaration are required before publish
      (UML BR-04).
- [ ] A flagged or pending-review listing has **zero** available quantity (UML BR-05).
- [ ] Only available, unexpired, approved food is discoverable (UML BR-06).
- [ ] AI may shorten but never extend the rule-based safe time.
- [ ] Risk score 67–100 blocks publish / requires admin review.
- [ ] The rule-based limit and the final safe time are both stored for audit.
- [ ] Pickup window cannot end after `safe_until`.
- [ ] Expired food cannot be re-activated.
- [ ] Temperature value and timestamp are stored together or both null.
- [ ] The evidence is sufficient for an admin to understand why food was flagged.

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 5. Reservation and inventory consistency

- [ ] `available_quantity` is a generated column, not a hand-edited value.
- [ ] `reserved_quantity` and `collected_quantity` are the only physical counters.
- [ ] `reserved_quantity + collected_quantity <= quantity_total` is enforced.
- [ ] `quantity_collected <= quantity_reserved` is enforced (UML rule).
- [ ] Pending review, rejected, expired, cancelled and picked-up listings return zero
      availability.
- [ ] The reservation flow uses a row lock and one transaction (design in ERD §5.2).
- [ ] Two recipients cannot reserve the same quantity; a lost race returns a conflict.
- [ ] A provisional hold expires and releases its quantity.
- [ ] Cancellation and expiry release the held quantity.
- [ ] Completion records the collected quantity and closes the claim.
- [ ] The remainder of a partial collection is handled according to the team's decision
      (U1 / BR-09).
- [ ] Active-claim limit (default 3) is enforced in the service layer.
- [ ] The impact view counts only completed claims, so it cannot double-count.

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 6. User and organisation relationships

- [ ] Donor, recipient and admin are roles on one `users` table.
- [ ] Recipients can browse before verification but cannot claim until verified.
- [ ] Donors can be individuals or organisations.
- [ ] An organisation has a verification status and a reviewer.
- [ ] Rejection and "changes requested" require a reason.
- [ ] Verification documents are stored privately.
- [ ] One organisation per user is acceptable for v1 (decision U7). If not, approve an
      `organisation_members` table instead.
- [ ] Admin accounts are seeded/invited and cannot self-register.
- [ ] Exact address and phone are revealed only after a claim.
- [ ] Deleting a user does not silently delete completed donation history.

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 7. Security and privacy

- [ ] No plaintext password, OTP, refresh token or service key is stored in the public schema.
- [ ] Supabase Auth is the only authentication mechanism.
- [ ] RLS is planned for every table.
- [ ] Clients cannot directly change quantities, statuses, `safe_until` or review fields.
- [ ] Photos, avatars and organisation documents use private buckets and signed URLs.
- [ ] `activity_logs` is append-only for normal users.
- [ ] Notifications are readable only by their intended user.
- [ ] Admin-only tables/columns are protected.
- [ ] Personal data is limited to what the service needs.
- [ ] No secrets or credentials are committed to the repository.
- [ ] Impact reports do not expose another user's private claim details.

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 8. SRS consistency

- [ ] User registration, login and role rules match SRS §3.5.
- [ ] Organisation verification and document review match UC-01/UC-02.
- [ ] Listing creation, safety evidence and review match UC-03/UC-04.
- [ ] Browse, reservation and collection match UC-07/UC-09/UC-11.
- [ ] Demand posting and expiry match UC-06.
- [ ] Matching score, distance, urgency and expiry match UC-08.
- [ ] Notification read/unread and retention match UC-12.
- [ ] Impact reporting matches UC-13 and uses only confirmed pickups.
- [ ] Admin moderation and audit match UC-14/UC-15.
- [ ] The ten SRS entities are all accounted for.
- [ ] The UML business rules BR-01 to BR-06 are not lost.
- [ ] Any deliberate deviation from the SRS (for example impact as a view) is recorded and
      approved.

**Reviewer notes:**

```text
(Write corrections here.)
```

---

## 9. Unresolved decisions (must be decided before migrations)

Mark each decision **APPROVED**, **CHANGED** or **REJECTED**. Do not leave blank.

| # | Decision | Recommendation | Team decision |
| --- | --- | --- | --- |
| U1 | Partial claims vs one active claim per listing | Partial claims | ☐ Approved ☐ Changed ☐ Rejected |
| U2 | Provisional claim state | `provisional → reserved` | ☐ Approved ☐ Changed ☐ Rejected |
| U3 | Food category vocabulary | Separate food type from storage | ☐ Approved ☐ Changed ☐ Rejected |
| U4 | Impact storage | Read-only view now | ☐ Approved ☐ Changed ☐ Rejected |
| U5 | Weight for non-kg units | Optional `total_weight_kg` | ☐ Approved ☐ Changed ☐ Rejected |
| U6 | Organisation types | `ngo, shelter, community, business, other` | ☐ Approved ☐ Changed ☐ Rejected |
| U7 | Multi-user organisations | One organisation per user for v1 | ☐ Approved ☐ Changed ☐ Rejected |
| U8 | Claim from match or direct | Both paths allowed | ☐ Approved ☐ Changed ☐ Rejected |
| U9 | `picked_up` vs `completed` naming | Listing `picked_up`, claim `completed` | ☐ Approved ☐ Changed ☐ Rejected |
| U10 | Rejection representation | `review_status = rejected` + `status = cancelled` | ☐ Approved ☐ Changed ☐ Rejected |
| U11 | Store email in `users` | Keep a synced copy | ☐ Approved ☐ Changed ☐ Rejected |
| U12 | Notification channels | In-app + email for v1 | ☐ Approved ☐ Changed ☐ Rejected |

**Additional open items**

- [ ] The UML PDF and SRS will be committed to `docs/references/` so the approved sources live
      with the code.
- [ ] PostGIS is enabled on the Supabase project (or the fallback is approved).
- [ ] The final notification provider (email) is chosen.
- [ ] The final photo limit is agreed: SRS says 3, the UI currently allows 4.
- [ ] The team accepts that `impact_stats` needs a materialized view later if reports are slow.

---

## 10. Validation evidence (completed by the author)

| Check | Result |
| --- | --- |
| All four documents exist | ☑ Yes |
| Mermaid ER diagram syntax checked | ☑ Yes (see note below) |
| Every FK points to a proposed PK | ☑ Yes |
| Relationship cardinalities reviewed | ☑ Yes |
| SRS coverage table present | ☑ Yes |
| UML BR-01–BR-06 traceability present | ☑ Yes |
| Unresolved decisions listed (U1–U12) | ☑ Yes |
| No migration, table or API created | ☑ Yes |
| No frontend or Phase 01 document modified | ☑ Yes |
| No secrets committed | ☑ Yes |

**Mermaid note:** the ER diagram is a standard Mermaid `erDiagram` with entity blocks,
`PK`/`FK`/`UK` markers, simple attribute types and quoted relationship labels. It was checked
for balanced fences and valid relationship syntax. Rendering should be confirmed in the GitHub
or Mermaid preview before the design is frozen.

---

## 11. Sign-off

| Role | Name | Decision | Date |
| --- | --- | --- | --- |
| Database/backend lead | | ☐ Approved ☐ Approved with changes ☐ Rejected | |
| Frontend lead | | ☐ Approved ☐ Approved with changes ☐ Rejected | |
| Project lead | | ☐ Approved ☐ Approved with changes ☐ Rejected | |
| Instructor/reviewer (if required) | | ☐ Approved ☐ Approved with changes ☐ Rejected | |

**Approval means:** the design is good enough to write migrations from. It does **not** mean the
database has been implemented.

---

## 12. What happens after approval

1. Freeze the decisions in U1–U12.
2. Write SQL migrations in a new, separately approved phase.
3. Add RLS policies and storage bucket policies.
4. Add seed data for `platform_settings` and admin accounts.
5. Implement backend models and endpoints against the approved schema.
6. Run integration tests for reservation races, quantity invariants and food-safety rules.

**Do not start step 1 until every required box in this checklist is ticked or explicitly
waived.**

---

*End of ERD_REVIEW_CHECKLIST.md*
