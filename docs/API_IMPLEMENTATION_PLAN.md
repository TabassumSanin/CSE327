# API Implementation Plan — Smart Food Waste Exchange Platform

**Phase:** 01 — Proposed API contracts (design only)
**Status:** Draft for review. No endpoint is implemented.
**Base URL:** `https://<backend-host>/api/v1`
**Date:** 1 December 2026

> The API is derived from SRS v1.0 (use cases UC-01…UC-15, functions FN-01…FN-20, screens
> SC-01…SC-13) and from the existing frontend forms. It is **not** derived from an approved
> ERD, because that document was not available. Fields marked **PENDING-ERD** must be
> confirmed before implementation.

---

## 1. Conventions

| Item | Rule |
| --- | --- |
| Format | JSON, UTF-8 |
| Timestamps | UTC ISO-8601 with `Z` (`2026-12-01T14:30:00Z`) |
| IDs | UUID v4 strings; display codes (e.g. `FW-4821`) are separate fields |
| Auth header | `Authorization: Bearer <supabase_access_token>` |
| Success envelope | `{ "data": <object or array>, "meta": { ... } }` |
| Error envelope | `{ "error": { "code": "LISTING_NOT_AVAILABLE", "message": "...", "details": [], "request_id": "..." } }` |
| Pagination | `?page=1&page_size=20` (max 100); `meta: { page, page_size, total, total_pages }` |
| Sorting | `?sort=created_at:desc` with a whitelist per endpoint |
| Idempotency | `Idempotency-Key: <uuid>` on claim creation and other retry-prone POSTs |
| Partial updates | `PATCH` with only changed fields |
| Validation errors | `422` with `details: [{field, message}]` |
| Soft deletion | Listings and demands use status, not hard delete, once referenced |
| Currency of business rules | All rules re-checked server-side; the client is never trusted |

### 1.1 Role vocabulary

| Role | Meaning |
| --- | --- |
| `public` | No token required |
| `authenticated` | Any valid Supabase token with a profile |
| `donor` | `users.role = donor` |
| `recipient` | `users.role = recipient` |
| `verified_recipient` | recipient **and** `verification_status = verified` |
| `admin` | `users.role = admin` |
| `owner` | the row belongs to the caller |
| `participant` | donor/recipient party to a listing, claim, or match |
| `internal` | worker/scheduler with `X-Internal-Secret` |

### 1.2 What Supabase handles, not FastAPI

These are **not** FastAPI endpoints:

| Action | Handled by |
| --- | --- |
| Sign up (email + password) | `supabase.auth.signUp` in the browser |
| Sign in / sign out | `supabase.auth.signInWithPassword` / `signOut` |
| Session refresh | `supabase-js` automatically |
| Forgot password / reset | `supabase.auth.resetPasswordForEmail` |
| Email confirmation link/code | Supabase Auth |
| Login rate limits / lockout | Supabase Auth settings |

FastAPI only **verifies** the resulting token and manages the application profile, role,
organisation, verification, and all business data.

---

## 2. Endpoint catalogue

### 2.1 Authentication and onboarding (M-01)

| Method | Path | Purpose | Role | Request fields | Response fields |
| --- | --- | --- | --- | --- | --- |
| POST | `/auth/register` | Complete the application profile after Supabase sign-up; create organisation for recipients. Idempotent by `sub`. | `authenticated` (new) | `name`, `phone`, `role` (`donor`\|`recipient`), `language`, `organisation{name,type,address,lat,lng}` (recipient required), `documents[{path,document_type}]` | `user{id,name,email,phone,role,status,language}`, `organisation`, `verification_status` |
| GET | `/auth/me` | Return the current profile, organisation, role and verification status. | `authenticated` | — | same as above + `unread_notifications`, `active_claims`, `open_demands` |
| POST | `/auth/verification/resend` | Ask Supabase to resend the email confirmation. | `authenticated` (unconfirmed) | `email` | `message` |
| POST | `/auth/admin-invites` | Invite an administrator (SRS: admins are invitation-only). | `admin` | `email`, `name` | `invite{id,email,status,expires_at}` |

**Rules**

- `role = admin` is rejected with `403 ADMIN_INVITE_ONLY`.
- Donor → `status = active`; recipient → `status = pending`, `verification_status = pending`.
- One profile per `auth.users.id`; duplicate registration returns the existing profile (200),
  not a second row.
- No password ever crosses this API.

---

### 2.2 Profiles and documents (M-01, M-08)

| Method | Path | Purpose | Role | Request fields | Response fields |
| --- | --- | --- | --- | --- | --- |
| GET | `/me` | Full own profile. | `authenticated` | — | `user`, `organisation`, `verification{status,reason,decided_at}`, `preferences` |
| PATCH | `/me` | Update own name, phone, language, address, bio, organisation contact fields. | `authenticated` | any of `name`, `phone`, `language`, `address`, `bio`, `organisation{...}` | updated `user`, `organisation` |
| GET | `/me/notification-preferences` | Read channel/quiet-hour preferences. | `authenticated` | — | `in_app`, `email`, `push`, `quiet_hours_start`, `quiet_hours_end` |
| PATCH | `/me/notification-preferences` | Update preferences. | `authenticated` | same fields | updated preferences |
| POST | `/me/documents/upload-url` | Issue a signed upload URL for a verification document. | `recipient` | `filename`, `content_type` (`image/jpeg\|image/png\|application/pdf`), `size_bytes`, `document_type` | `path`, `token`, `upload_url`, `expires_at` |
| POST | `/me/documents` | Confirm an uploaded document and attach it to the profile. | `recipient` | `path`, `document_type`, `filename` | `document{id,type,filename,status,uploaded_at}` |
| GET | `/me/documents` | List own documents and review status. | `recipient` | — | `documents[]` |
| DELETE | `/me/documents/{document_id}` | Remove a document that has not been approved. | `recipient` (owner) | — | `204` |
| GET | `/me/summary` | Compact counts for the role dashboard. | `donor` \| `recipient` | — | donor: `active_listings`, `reserved`, `collected`, `meals_saved`; recipient: `available_nearby`, `active_claims`, `collections_today` |

**Rules**

- Document upload only before approval or when status is `rejected` / `changes_requested`.
- Documents are private; URLs are admin-scoped signed URLs (see architecture §6).
- Changing the organisation address after approval triggers re-review (SRS verification
  integrity). Proposed rule — **confirm**.

**PENDING-ERD:** document table, preference columns, organisation verification columns.

---

### 2.3 Listings (M-02 / M-04)

| Method | Path | Purpose | Role | Request fields | Response fields |
| --- | --- | --- | --- | --- | --- |
| GET | `/listings` | Browse/search available listings (recipient view). | `authenticated` | `q`, `category`, `lat`, `lng`, `radius_km` (default 5, max 10), `risk`, `expires_before`, `sort` (`distance\|expires_at\|created_at`), `page`, `page_size` | `listings[]` in **public projection** (approximate area, no exact address/phone), `meta` |
| GET | `/listings/{listing_id}` | Listing detail for browsing or pre-claim. | `authenticated` | — | public projection + `distance_km`, `match_score?`, `photos[]` (signed URLs), `ai_assessment` (label/score/safe_hours/confidence), `pickup_window`, `is_owner`, `can_claim` |
| POST | `/listings` | Create a listing in `draft`. | `donor` | `name`, `category`, `description`, `quantity`, `unit`, `prepared_at`, `pickup_start`, `pickup_end`, `storage`, `temperature?`, `allergens[]`, `pickup_address`, `lat`, `lng`, `pickup_instructions`, `transportation` | `listing{id,status=draft,...}`, `validation_warnings[]` |
| PATCH | `/listings/{listing_id}` | Edit draft/available listing. | `donor` owner | any editable field | updated listing; `requires_reassessment` if photos/prepared_at changed |
| POST | `/listings/{listing_id}/photos/upload-url` | Sign a direct photo upload. | `donor` owner | `filename`, `content_type`, `size_bytes`, `order` | `path`, `token`, `upload_url`, `expires_at` |
| POST | `/listings/{listing_id}/photos` | Confirm an uploaded photo. | `donor` owner | `path`, `order` | `photo{id,url,order}` |
| DELETE | `/listings/{listing_id}/photos/{photo_id}` | Remove a photo. | `donor` owner | — | `204` |
| POST | `/listings/{listing_id}/assess` | Run photo-quality + perishability assessment. | `donor` owner | `force` (bool, re-run) | `assessment{id,risk_score,label,safe_hours,confidence,observations[],source,created_at}`, `rule_limit_hours`, `final_safe_hours` |
| POST | `/listings/{listing_id}/publish` | Publish a draft after assessment and start the countdown. | `donor` owner | `acknowledge_risk` (bool, required for Medium) | `listing{status=available,safe_deadline,published_at}`, `matching_triggered` |
| POST | `/listings/{listing_id}/cancel` | Cancel a listing and release claims. | `donor` owner | `reason` (required) | `listing{status=cancelled}`, `released_claims[]`, `notifications_sent` |
| GET | `/donor/listings` | Donor's own listings with management fields. | `donor` | `status`, `q`, `page`, `page_size` | `listings[]` with counters, reservation summary |
| GET | `/donor/listings/{listing_id}` | Full donor detail incl. recipient contact once reserved. | `donor` owner | — | listing + `claims[]`, `photos[]`, `assessments[]`, `recipient_contact?` |

**Validation (server)**

| Rule | Response |
| --- | --- |
| `quantity > 0`, unit in whitelist | `422` |
| `prepared_at` not in the future | `422` |
| `pickup_end <= final_safe_deadline` | `422 PICKUP_WINDOW_EXCEEDS_SAFE_TIME` |
| 1–3 photos before publish | `422 PHOTOS_REQUIRED` / `TOO_MANY_PHOTOS` |
| Risk 67–100 → cannot publish | `409 FOOD_RISK_TOO_HIGH` |
| No completed assessment → cannot publish | `409 ASSESSMENT_REQUIRED` |
| Draft older than 24 h | cleaned by job (SRS A6) |
| Reserved listing edit | allowed, but recipient is notified and quantity cannot drop below reserved |
| Cancel with active claims | allowed for donor; claims cancelled with reason; SRS allows donor cancel |

**Status mapping from the current UI (proposal, needs approval)**

| Frontend status | API equivalent |
| --- | --- |
| `pending-review` | `draft` + `review_required = true` |
| `rejected` | `cancelled` + `cancellation_reason = "rejected_by_admin"` |
| `completed` | `picked_up` |
| `available`, `reserved`, `expired`, `cancelled` | unchanged |

---

### 2.4 Demands (M-03)

| Method | Path | Purpose | Role | Request fields | Response fields |
| --- | --- | --- | --- | --- | --- |
| POST | `/demands` | Post a food demand. | `verified_recipient` | `category`, `quantity`, `unit`, `urgency` (`low\|medium\|high`), `dietary_needs[]`, `preferred_from`, `preferred_to`, `transport`, `pickup_address`, `notes?` | `demand{id,status=open,expires_at}` |
| GET | `/demands` | List own demands (admin: all). | `recipient` \| `admin` | `status`, `page`, `page_size` | `demands[]` |
| GET | `/demands/{demand_id}` | Demand detail. | owner \| `admin` | — | demand + `matches_count` |
| PATCH | `/demands/{demand_id}` | Edit an open demand. | owner | editable fields | updated demand |
| POST | `/demands/{demand_id}/close` | Close/withdraw a demand. | owner | `reason?` | `demand{status=closed}` |
| GET | `/demands/{demand_id}/matches` | Ranked matches for this demand. | owner | — | `matches[]` with score breakdown |

**Rules**

- Max **3 open demands** per recipient (`409 DEMAND_LIMIT_REACHED`).
- Demand expires after 24 hours (job).
- Unverified recipients get `403 RECIPIENT_NOT_VERIFIED`.
- Category must match the approved food-type list (PENDING-ERD vocabulary).

---

### 2.5 Matches (M-05)

| Method | Path | Purpose | Role | Request fields | Response fields |
| --- | --- | --- | --- | --- | --- |
| GET | `/matches` | Suggested matches for the current recipient. | `verified_recipient` | `status` (`suggested\|accepted\|declined\|expired`), `page` | `matches[]` incl. listing summary, demand summary, `score`, `score_breakdown{distance,shelf_life,quantity,dietary,priority}`, `distance_km`, `eta_minutes`, `expires_at` |
| GET | `/matches/{match_id}` | Match detail with route and explanation. | participant \| `admin` | — | match + route geometry/summary + explanation |
| POST | `/matches/{match_id}/accept` | Accept and atomically create a claim. | `verified_recipient` | `quantity`, `idempotency_key` | `claim{id,status=reserved,pickup_code,pickup_code_expires_at}`, `match{status=accepted}` |
| POST | `/matches/{match_id}/decline` | Decline and ask for the next best. | `verified_recipient` | `reason` (`too_far\|wrong_food\|no_transport\|other`), `note?` | `match{status=declined}`, `next_match?` |
| POST | `/admin/listings/{listing_id}/rematch` | Force a new matching run. | `admin` | `reason` | `job{id,status}` |

**Rules**

- Accept is the **only** path from a match to a claim; it must re-validate listing availability
  inside the transaction (the match may be stale).
- Match acceptance expires after 10 min (15 non-urgent).
- One active suggested match per listing (partial unique index).
- Score < 50 is never returned.
- `accept` is idempotent: repeated calls with the same `Idempotency-Key` return the same claim.

**Why matching has no public "run" endpoint:** it is triggered automatically by publish,
demand creation, decline, cancel, and expiry. Admins can force it; recipients cannot.

---

### 2.6 Claims, pickup and handover (M-03)

| Method | Path | Purpose | Role | Request fields | Response fields |
| --- | --- | --- | --- | --- | --- |
| POST | `/listings/{listing_id}/claims` | Direct claim of an available listing. | `verified_recipient` | `quantity`, `transport`, `match_id?`, `idempotency_key` | `claim{id,status=reserved,quantity,unit,pickup_code,pickup_code_expires_at,address,instructions,donor_contact}` |
| GET | `/claims` | List claims visible to the caller. | `authenticated` | `status`, `role_view` (`recipient\|donor`), `page` | `claims[]` with listing summary and counterpart display name |
| GET | `/claims/{claim_id}` | Claim detail; full address/phone for participants. | participant \| `admin` | — | claim + listing + counterpart contact (role-appropriate) |
| POST | `/claims/{claim_id}/start` | Mark "on the way". | recipient owner | — | `claim{status=on_the_way,started_at}` |
| POST | `/claims/{claim_id}/cancel` | Cancel claim and release quantity. | recipient owner | `reason` | `claim{status=cancelled}`, `listing{status=available\|expired}`, `redispatch_queued` |
| POST | `/claims/{claim_id}/verify-code` | Donor checks the pickup code without changing state. | donor participant | `code` | `valid`, `claim_summary` |
| POST | `/claims/{claim_id}/handover` | Donor confirms handover with code and actual quantity. | donor participant | `code`, `actual_quantity`, `note?` | `claim{status=awaiting_recipient_confirmation,donor_confirmed_at}`, `remainder_listing?` |
| POST | `/claims/{claim_id}/pickup-confirm` | Recipient confirms receipt; closes the claim when both sides confirmed. | recipient owner | `actual_quantity`, `note?` | `claim{status=picked_up}` or `{status=awaiting_donor_confirmation}`; `impact_updated` |

**State machine**

```
reserved ──start──> on_the_way ──handover(donor)──> awaiting_recipient_confirmation
   │                    │                                   │
   │                    │                                   └──pickup-confirm──> picked_up
   │                    └──cancel──> cancelled
   └──cancel──> cancelled
```

- Both confirmations are required (SRS UC-11). The first confirmation moves to
  `awaiting_*`; the second closes to `picked_up`.
- Partial collection: `actual_quantity < reserved`; the remainder becomes a new available
  listing **only if** safe time remains (SRS UC-11 A1).
- Pickup code: 6–8 characters, unique per claim, single-use, expires with the claim.
- Donor and recipient must both be participants; admin override is separate.
- Cancel after the pickup window +15 min is done by the scheduler, not this endpoint.
- All state changes write an audit/event row (PENDING-ERD) and enqueue notifications.

**Concurrency requirement**

```
BEGIN;
SELECT ... FROM listings WHERE id = :id FOR UPDATE;
-- verify status=available, quantity, deadline, verified recipient, active claims < 3
UPDATE listings SET reserved_qty = reserved_qty + :qty, status = 'reserved' ...;
INSERT INTO claims (...);
COMMIT;
```

A second concurrent request must receive `409 LISTING_NOT_AVAILABLE`, never a second claim.

---

### 2.7 Notifications (M-06)

| Method | Path | Purpose | Role | Request fields | Response fields |
| --- | --- | --- | --- | --- | --- |
| GET | `/notifications` | Paginated inbox for the current user. | `authenticated` | `unread_only`, `type`, `page`, `page_size` | `notifications[]`, `unread_count`, `meta` |
| GET | `/notifications/unread-count` | Badge count. | `authenticated` | — | `unread_count` |
| PATCH | `/notifications/{notification_id}/read` | Mark one as read. | owner | — | `notification{read=true}` |
| POST | `/notifications/read-all` | Mark all as read. | `authenticated` | `type?` | `updated_count` |

**Rules**

- A notification belongs to a **user id**, not a role (fixes the current mock limitation).
- Response includes `related_entity_type` and `related_entity_id` so the UI can deep-link.
- Urgent notifications bypass quiet hours; others respect preferences (SRS UC-12 A2).
- Retention: 30 days for read notifications (job).
- Delivery channels and statuses are internal fields (not required in the inbox response).

---

### 2.8 Impact and reports (M-08)

| Method | Path | Purpose | Role | Request fields | Response fields |
| --- | --- | --- | --- | --- | --- |
| GET | `/impact/summary` | Meals saved, kg rescued, pickups and monthly series. | `authenticated` (own) / `admin` (platform with `scope=platform`) | `period` (`month\|quarter\|year\|all`), `from`, `to`, `scope` | `meals_saved`, `kg_rescued`, `pickups`, `series[{period,meals,kg}]`, `conversion{kg_per_meal}`, `badges[]` |
| GET | `/impact/summary.pdf` | Download the same report as PDF. | same | same | `application/pdf` stream |
| GET | `/admin/reports/impact` | Platform-wide report (admins). | `admin` | `period`, `from`, `to`, `group_by` (`month\|donor\|recipient`) | totals + breakdown + `expired_rate` |

**Rules**

- Only **confirmed pickups** count (SRS UC-13).
- `meals = kg / kg_per_meal`, default `0.4`, configurable in settings.
- Empty period returns zeros and an `empty_state` hint, not an error.
- PDF generation is server-side (reportlab/WeasyPrint); the frontend only downloads.

---

### 2.9 Admin operations (M-08)

| Method | Path | Purpose | Role | Request fields | Response fields |
| --- | --- | --- | --- | --- | --- |
| GET | `/admin/stats` | Dashboard KPIs. | `admin` | — | `active_listings`, `pending_verifications`, `expired_today`, `pickups_today`, `flagged_listings`, `failed_assessments` |
| GET | `/admin/verifications` | Verification queue. | `admin` | `status`, `type`, `q`, `page` | `applicants[]` with organisation summary and document count |
| GET | `/admin/verifications/{user_id}` | Applicant detail. | `admin` | — | user + organisation + `documents[]` (short-lived signed URLs) + history |
| POST | `/admin/verifications/{user_id}/decision` | Approve or reject. | `admin` | `decision` (`approved\|rejected`), `reason` (required for reject), `notes?` | `user{verification_status}`, `audit_id`, `notification_sent` |
| POST | `/admin/verifications/{user_id}/request-documents` | Ask for new documents; status stays pending. | `admin` | `message` (≥10 chars) | `user{status=pending,request_message}` |
| GET | `/admin/listings/flagged` | Flagged/at-risk listings. | `admin` | `reason` (`high_risk\|ai_failed\|low_confidence\|no_pickup`), `page` | `listings[]` with flag reasons and assessment summary |
| POST | `/admin/listings/{listing_id}/review` | Keep, re-route or remove a flagged listing. | `admin` | `action` (`keep\|reroute\|remove`), `reason` | updated listing, `audit_id`, `rematch_job?` |
| GET | `/admin/users` | User management. | `admin` | `role`, `status`, `q`, `page` | `users[]` with listing/claim counts |
| GET | `/admin/users/{user_id}` | User detail. | `admin` | — | profile, organisation, activity summary |
| PATCH | `/admin/users/{user_id}/status` | Suspend/reactivate. | `admin` | `status` (`active\|suspended`), `reason` | updated user, `cancelled_listings`, `cancelled_claims`, `notifications_sent` |
| GET | `/admin/claims` | Claim monitoring. | `admin` | `status`, `listing_id`, `recipient_id`, `page` | `claims[]` |
| POST | `/admin/claims/{claim_id}/override` | Dispute resolution override. | `admin` | `status`, `reason` (required) | updated claim, `audit_id` |
| GET | `/admin/settings` | Read platform settings. | `admin` | — | `kg_per_meal`, `safe_time_limits`, `matching_weights`, `default_radius_km`, notification defaults |
| PATCH | `/admin/settings` | Update settings. | `admin` | partial settings | updated settings, `audit_id` |
| GET | `/admin/audit-logs` | Audit trail. | `admin` | `actor_id`, `entity_type`, `entity_id`, `from`, `to`, `page` | `logs[]` — **PENDING-ERD** |
| GET | `/admin/ai-assessments` | AI monitoring / human-review queue (Master Prompt). | `admin` | `source`, `label`, `confidence_below`, `page` | `assessments[]` — **P1, PENDING-ERD** |

**Rules**

- Rejection requires a written reason (SRS UC-02).
- Every admin mutation writes an immutable audit entry (actor, action, entity, reason, time).
- Suspension cascades: cancel active listings and claims, notify counterparties (SRS UC-14 A1).
- Settings changes are audited and invalidate cached matching weights.

---

### 2.10 System endpoints

| Method | Path | Purpose | Role | Request | Response |
| --- | --- | --- | --- | --- | --- |
| GET | `/health` | Liveness. | `public` | — | `{status:"ok",version}` |
| GET | `/ready` | Readiness (DB + storage reachable). | `public` (or internal) | — | `{status,checks:{db,storage}}` |
| POST | `/internal/jobs/run` | Manually trigger the expiry/re-dispatch job (only if `pg_cron` is not used). | `internal` | `job` (`expire\|redispatch\|notifications`) | `{queued,processed,failed}` |

---

## 3. Full endpoint index (quick reference)

| # | Method | Path | Role |
| --- | --- | --- | --- |
| 1 | POST | `/auth/register` | authenticated |
| 2 | GET | `/auth/me` | authenticated |
| 3 | POST | `/auth/verification/resend` | authenticated |
| 4 | POST | `/auth/admin-invites` | admin |
| 5 | GET | `/me` | authenticated |
| 6 | PATCH | `/me` | authenticated |
| 7 | GET | `/me/notification-preferences` | authenticated |
| 8 | PATCH | `/me/notification-preferences` | authenticated |
| 9 | POST | `/me/documents/upload-url` | recipient |
| 10 | POST | `/me/documents` | recipient |
| 11 | GET | `/me/documents` | recipient |
| 12 | DELETE | `/me/documents/{document_id}` | recipient |
| 13 | GET | `/me/summary` | donor/recipient |
| 14 | GET | `/listings` | authenticated |
| 15 | GET | `/listings/{listing_id}` | authenticated |
| 16 | POST | `/listings` | donor |
| 17 | PATCH | `/listings/{listing_id}` | donor owner |
| 18 | POST | `/listings/{listing_id}/photos/upload-url` | donor owner |
| 19 | POST | `/listings/{listing_id}/photos` | donor owner |
| 20 | DELETE | `/listings/{listing_id}/photos/{photo_id}` | donor owner |
| 21 | POST | `/listings/{listing_id}/assess` | donor owner |
| 22 | POST | `/listings/{listing_id}/publish` | donor owner |
| 23 | POST | `/listings/{listing_id}/cancel` | donor owner |
| 24 | GET | `/donor/listings` | donor |
| 25 | GET | `/donor/listings/{listing_id}` | donor owner |
| 26 | POST | `/demands` | verified recipient |
| 27 | GET | `/demands` | recipient/admin |
| 28 | GET | `/demands/{demand_id}` | owner/admin |
| 29 | PATCH | `/demands/{demand_id}` | owner |
| 30 | POST | `/demands/{demand_id}/close` | owner |
| 31 | GET | `/demands/{demand_id}/matches` | owner |
| 32 | GET | `/matches` | verified recipient |
| 33 | GET | `/matches/{match_id}` | participant/admin |
| 34 | POST | `/matches/{match_id}/accept` | verified recipient |
| 35 | POST | `/matches/{match_id}/decline` | verified recipient |
| 36 | POST | `/admin/listings/{listing_id}/rematch` | admin |
| 37 | POST | `/listings/{listing_id}/claims` | verified recipient |
| 38 | GET | `/claims` | authenticated |
| 39 | GET | `/claims/{claim_id}` | participant/admin |
| 40 | POST | `/claims/{claim_id}/start` | recipient owner |
| 41 | POST | `/claims/{claim_id}/cancel` | recipient owner |
| 42 | POST | `/claims/{claim_id}/verify-code` | donor participant |
| 43 | POST | `/claims/{claim_id}/handover` | donor participant |
| 44 | POST | `/claims/{claim_id}/pickup-confirm` | recipient owner |
| 45 | GET | `/notifications` | authenticated |
| 46 | GET | `/notifications/unread-count` | authenticated |
| 47 | PATCH | `/notifications/{notification_id}/read` | owner |
| 48 | POST | `/notifications/read-all` | authenticated |
| 49 | GET | `/impact/summary` | authenticated |
| 50 | GET | `/impact/summary.pdf` | authenticated |
| 51 | GET | `/admin/stats` | admin |
| 52 | GET | `/admin/verifications` | admin |
| 53 | GET | `/admin/verifications/{user_id}` | admin |
| 54 | POST | `/admin/verifications/{user_id}/decision` | admin |
| 55 | POST | `/admin/verifications/{user_id}/request-documents` | admin |
| 56 | GET | `/admin/listings/flagged` | admin |
| 57 | POST | `/admin/listings/{listing_id}/review` | admin |
| 58 | GET | `/admin/users` | admin |
| 59 | GET | `/admin/users/{user_id}` | admin |
| 60 | PATCH | `/admin/users/{user_id}/status` | admin |
| 61 | GET | `/admin/claims` | admin |
| 62 | POST | `/admin/claims/{claim_id}/override` | admin |
| 63 | GET | `/admin/settings` | admin |
| 64 | PATCH | `/admin/settings` | admin |
| 65 | GET | `/admin/audit-logs` | admin |
| 66 | GET | `/admin/ai-assessments` | admin |
| 67 | GET | `/impact/summary` (scope=platform) | admin |
| 68 | GET | `/admin/reports/impact` | admin |
| 69 | GET | `/health` | public |
| 70 | GET | `/ready` | public |
| 71 | POST | `/internal/jobs/run` | internal |

---

## 4. Status machines (single source of truth)

### 4.1 Listing

```
(new) ──create──> draft
draft ──publish (risk low/medium, has assessment, photos)──> available
draft ──risk high / no assessment──> stays draft (publish blocked)
available ──claim accepted──> reserved
available ──donor cancel──> cancelled
available ──safe_deadline reached (job)──> expired
reserved ──both handover confirmations──> picked_up
reserved ──recipient cancel / no-show +15 min──> available (if safe time left) | expired
reserved ──donor cancel──> cancelled
expired / picked_up / cancelled are terminal
```

Frontend `completed` is **not** a listing status; it becomes `picked_up`.

### 4.2 Claim

```
reserved → on_the_way → awaiting_recipient_confirmation → picked_up
reserved/on_the_way → cancelled
```

### 4.3 Match

```
suggested → accepted | declined | expired
```

### 4.4 Demand

```
open → matched → fulfilled | closed | expired
```

### 4.5 Recipient verification

```
pending → under_review → verified | rejected
rejected → pending (after new documents)
```

---

## 5. Frontend integration map

This table is the bridge between existing screens and the proposed API. It also records where
the **UI must change later** (Phase 02+); no frontend file is modified in Phase 01.

| Screen / file | Today | Backend endpoints needed | Frontend change required later |
| --- | --- | --- | --- |
| `(auth)/login` | Fake login, role chips | Supabase SDK + `GET /auth/me` | Real `signIn`, remove demo creds, redirect by server role |
| `(auth)/register` | Fake success | Supabase `signUp` + `POST /auth/register` + document upload | Real signup, email confirmation state |
| `donor/add-donation` | In-memory create | `POST /listings`, photo upload, `POST /assess`, `POST /publish` | Add AI result step (SC-05), 3-photo limit, draft handling |
| `donor/donations` | In-memory list | `GET /donor/listings` | Server pagination/status filters |
| `donor/donations/[id]` | In-memory edit/cancel | `GET /donor/listings/{id}`, `PATCH`, `POST /cancel` | Show assessment history; reserved-edit warning |
| `donor/reservations` | In-memory confirm | `GET /claims?role_view=donor`, confirm/cancel endpoints | Real pickup code verification, both-side confirmation |
| `donor/history` | Derived | `GET /claims?status=picked_up`, `GET /impact/summary` | Server data |
| `donor/dashboard` | Derived | `GET /me/summary`, `GET /donor/listings?limit=5` | Live counts |
| `donor/profile` | Local state | `GET/PATCH /me` | Real persistence |
| `recipient/available-food` | Client filter | `GET /listings` with geo filters | Send lat/lng, server pagination, radius |
| `recipient/food/[id]` | Fake 92% + fake map | `GET /listings/{id}`, `POST /claims` | Real score, hide exact address pre-claim, real map |
| `recipient/reservations` | In-memory | `GET /claims`, `POST /claims/{id}/cancel` | Match vs claim separation |
| `recipient/collections` | In-memory; no code | `POST /start`, `/handover`, `/pickup-confirm`, `GET /claims/{id}` | QR/short code display and donor scanner view |
| `recipient/history` | Derived + CSV | `GET /claims?status=picked_up`, `GET /impact/summary` | Optional server CSV/PDF |
| `recipient/dashboard` | Derived slices | `GET /me/summary`, `GET /matches`, `GET /listings` | Real recommendations |
| `recipient/profile` | Simulated docs | `GET/PATCH /me`, document upload endpoints | Real document status |
| **Demand screen (missing)** | — | `POST/GET/PATCH /demands` | **New page SC-08** |
| **Match screen (missing)** | — | `GET /matches`, accept/decline | **New page SC-09** |
| `admin/dashboard` | Derived | `GET /admin/stats` | Live KPIs |
| `admin/approvals` | In-memory status | `GET /admin/verifications*`, decision, request docs | Real document preview, reason enforcement |
| `admin/food-reviews` | In-memory | `GET /admin/listings/flagged`, `POST /admin/listings/{id}/review` | Real AI flags |
| `admin/users` | In-memory | `GET /admin/users*`, `PATCH status` | Cascade feedback |
| `admin/donations` | In-memory edit | admin listing review / `GET /listings` | Real moderation actions |
| `admin/reservations` | In-memory override | `GET /admin/claims`, `POST override` | Dispute workflow |
| `admin/reports` | Mock charts | `GET /admin/reports/impact`, PDF | Real data + download |
| `admin/settings` | Toasts only | `GET/PATCH /admin/settings` | Real save, validation |
| `notifications/*` | Role-broadcast | `GET /notifications` etc. | Per-user inbox, deep links |
| `public/contact` | Toast | none in v1 (out of SRS scope) | Leave as is or add a later endpoint — **do not invent** |

---

## 6. Error codes

| Code | HTTP | Meaning |
| --- | --- | --- |
| `UNAUTHENTICATED` | 401 | Missing/invalid/expired token |
| `PROFILE_NOT_FOUND` | 401 | Valid token, no application profile |
| `ACCOUNT_SUSPENDED` | 403 | `users.status = suspended` |
| `FORBIDDEN` | 403 | Role/ownership failure |
| `RECIPIENT_NOT_VERIFIED` | 403 | Claim/demand before approval |
| `ADMIN_INVITE_ONLY` | 403 | Attempt to self-register as admin |
| `NOT_FOUND` | 404 | Entity absent or hidden by authorization |
| `LISTING_NOT_AVAILABLE` | 409 | Already claimed/expired/cancelled |
| `INSUFFICIENT_QUANTITY` | 409 | Requested > available |
| `CLAIM_LIMIT_REACHED` | 409 | >3 active claims |
| `DEMAND_LIMIT_REACHED` | 409 | >3 open demands |
| `FOOD_RISK_TOO_HIGH` | 409 | Risk 67–100, publish blocked |
| `ASSESSMENT_REQUIRED` | 409 | Publish without assessment |
| `PICKUP_WINDOW_EXCEEDS_SAFE_TIME` | 422 | Window ends after safe deadline |
| `INVALID_CODE` | 422 | Wrong pickup code |
| `DUPLICATE_EMAIL` | 409 | Email already registered |
| `RATE_LIMITED` | 429 | Too many requests |
| `AI_UNAVAILABLE` | 200 (fallback) | Not an error; response marks `source=rules` |
| `INTERNAL_ERROR` | 500 | Unexpected; details only in logs |

---

## 7. Validation and business-rule test matrix

Every endpoint above needs tests. The high-risk cases from the Master Prompt (Phase 9) must
exist before the backend is considered done:

| # | Scenario | Expected |
| --- | --- | --- |
| 1 | Two recipients claim the last quantity concurrently | Exactly one `201/200`; the other `409 LISTING_NOT_AVAILABLE` |
| 2 | Claim quantity > available | `409 INSUFFICIENT_QUANTITY`; no state change |
| 3 | Unverified recipient claims/posts demand | `403 RECIPIENT_NOT_VERIFIED` |
| 4 | Donor A edits donor B's listing | `403`/`404` (no existence leak) |
| 5 | Recipient reads another recipient's claim | `403`/`404` |
| 6 | Publish with risk 80 | `409 FOOD_RISK_TOO_HIGH` |
| 7 | Publish without photos/assessment | `409`/`422` |
| 8 | Pickup window beyond safe deadline | `422` |
| 9 | Demand #4 for one recipient | `409 DEMAND_LIMIT_REACHED` |
| 10 | Claim #4 for one recipient | `409 CLAIM_LIMIT_REACHED` |
| 11 | Scheduler passes safe deadline | Listing `expired`; disappears from search; donor notified |
| 12 | No-show 15 min after window | Claim cancelled; listing re-dispatched if safe |
| 13 | AI timeout | `source=rules`, "Not AI-checked", listing still publishable per rules |
| 14 | AI returns longer safe time than rule | Final time = rule limit |
| 15 | Wrong pickup code | `422 INVALID_CODE`; no state change |
| 16 | Only donor confirms handover | `awaiting_recipient_confirmation`; not counted in impact |
| 17 | Both confirm | `picked_up`; impact increases once |
| 18 | Partial collection | Remainder handled per SRS UC-11 A1 |
| 19 | Invalid/expired JWT | `401` |
| 20 | Suspended user | `403 ACCOUNT_SUSPENDED` |
| 21 | Admin rejects without reason | `422` |
| 22 | Direct PostgREST read with anon key | Denied by RLS |
| 23 | Upload 6 MB / wrong MIME | `422` |
| 24 | Non-owner requests a document signed URL | `403` |
| 25 | Retry claim with same Idempotency-Key | Same claim returned, no duplicate |

---

## 8. Implementation order (for Phase 02+, after approval)

Ordered by dependency, not by screen. Each step ends with tests and a commit.

| Step | Deliverable | Depends on |
| --- | --- | --- |
| 0 | **ERD sign-off + vocabulary freeze + Supabase project setup** | Team decision |
| 1 | FastAPI skeleton: config, logging, health, error envelope, DB session, CI | 0 |
| 2 | SQL migrations for ERD tables, enums, indexes, RLS deny-all, seed | 0 |
| 3 | JWT verification, `get_current_user`, role dependencies | 1, 2 |
| 4 | `POST /auth/register`, `GET/PATCH /me`, summary | 3 |
| 5 | Storage buckets, signed URLs, document upload/confirm | 3 |
| 6 | Listings CRUD + photos + validation | 4, 5 |
| 7 | Rule engine (safe time) + perishability service with fallback + publish | 6 |
| 8 | Browse/search with geo + public projection | 6 |
| 9 | Demand CRUD + limits | 4 |
| 10 | Matching service + match endpoints + explainability | 7, 8, 9 |
| 11 | Claims: transaction, lock, code, states, both-side confirmation | 6, 10 |
| 12 | Scheduler: expiry, no-show, re-dispatch | 7, 11 |
| 13 | Notifications: per-user, preferences, email worker | 11, 12 |
| 14 | Admin: verification, users, moderation, settings, audit | 4, 6, 11 |
| 15 | Impact summary + PDF | 11, 14 |
| 16 | Frontend integration (auth, then donor, then recipient, then admin) | 4–15 |
| 17 | Hardening: rate limits, security tests, load test, docs | all |

**Critical path:** ERD → migrations → auth → listings → assess/publish → claims → scheduler →
frontend integration.

---

## 9. Open contract questions (must be answered before coding)

1. **ERD authority** — where is the approved ERD, and does it match SRS §4.5?
2. **`donor_id` / `recipient_id`** — User or Organisation?
3. **Availability** — stored counters or derived from active claims?
4. **Allergens/storage/temperature/pickup instructions** — which entity owns them?
5. **Food categories** — SRS 5 types vs UI 6 categories; which is the enum?
6. **Claim-to-match link** — is `match_id` required on a claim?
7. **Partial collection remainder** — new listing, or same listing with reduced quantity?
8. **Pickup code format** — numeric, alphanumeric, QR payload structure?
9. **Admin invitation** — Supabase invite or seeded accounts?
10. **Map provider** — decides whether coordinates are PostGIS and which fields the API returns.
11. **PDF generation** — server (reportlab/WeasyPrint) vs browser; SRS says "Download report
    (PDF)", so server is proposed.
12. **AI provider and budget** — Gemini vs OpenAI affects timeout, payload, and fallback tests.
13. **Email provider** — Resend/SendGrid/Supabase built-in; affects notification worker.
14. **Photo visibility** — signed URLs vs public bucket.

Until these are answered, endpoints that depend on them are **provisional** and must not be
implemented as final.

---

*End of API_IMPLEMENTATION_PLAN.md*
