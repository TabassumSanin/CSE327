# AI Methodology (Member 3)

> **Status:** the two modules described below (`src/lib/ai/matching.ts`, `src/lib/ai/risk.ts`) are
> **frontend prototype code**. As of this revision they are imported **only** by their own test
> files; no page imports them. They are not connected to the backend, not connected to the UI, and
> their thresholds are **proposed**, not approved.
>
> **Correction (Part 1, C4 — 15 December 2026).** The current frontend displays a **hardcoded
> `92%` match score** and a **hardcoded `Automatically verified` label**. These are
> **MOCK/DEMO DATA**. They are **not** produced by the modules below, not by any model, and not by
> any backend assessment. **No frontend file or mock-data file was modified in this correction** —
> the values are documented here so that no demo script, report or UI caption describes them as
> genuine AI results.

---

## Matching (`src/lib/ai/matching.ts`)

Rule-based weighted scoring, **not** a trained model.

1. Filter: expired/invalid listing, ineligible, wrong category, over 20 km.
2. Score (0–100): quantity 35 + distance 35 + urgency 30.
3. Return ranked suggestions with reasons. **Nothing is reserved automatically.**

> **Correction (C4 / C3).** Point 3 is not a stylistic note — it is a rule the approved backend
> contract also states. **AI matching only suggests recipients. It never reserves food and never
> creates a claim** (U8, U15). A suggestion enters only the `match_status` machine
> (`suggested → accepted | declined | expired`); acceptance is what creates a **provisional**
> claim, and that claim still requires the human confirmation sequence before it can become
> `reserved`.

---

## Risk assessment (`src/lib/ai/risk.ts`)

Points: missing expiry 40, expired 90, expires within 6 h 35, unknown temperature 20,
temperature between 5 and 60 °C 35, spoilage signs 90. Maximum 100.

> **Correction (C4 / C3).** The approved backend contract does **not** use this prototype's point
> scheme. It uses the **approved** storage/category enums and a **rule-based safe-time engine**
> (U3):
>
> | Concept | Prototype (`src/lib/ai/risk.ts`) | Approved backend contract |
> | --- | --- | --- |
> | Categories | UI's 6 display categories | `cooked_meals, bakery, packaged, raw_produce, beverages` (U3) |
> | Storage | free text | `ambient, hot_holding, refrigerated, frozen` (U3) |
> | Safe-time deadline | prototype points | `safe_until`, computed as `safe_until <= rule_safe_until` (U3) |
> | Thresholds | `APPROVED_THRESHOLDS = null` — **not approved** | rule engine owned by the backend (Phase 04 task 4.4) |
>
> The prototype's weights, distance limit and risk points remain **PROPOSED** and must not be
> presented as the approved safety model.

---

## The AI safety boundary (APPROVED — U3, U8, U15)

These are the rules the backend contract enforces, and they constrain any future AI work:

1. **The AI may only shorten the food-safety deadline, never extend it.**
   `safe_until <= rule_safe_until`. If a model returns a longer time, the server keeps the
   rule-based value and surfaces the rejection (error code `AI_EXTENDED_SAFE_TIME`).
2. **Publication is never driven by AI.** Every new listing requires explicit **admin
   approval** before publication (U10). An assessment is one input to that human decision.
3. **AI matching only suggests.** It never reserves food and never creates a claim.
4. **The AI never certifies food as safe.** It is advisory. A human admin makes the publication
   decision, and the food-safety deadline itself comes from the rule engine.
5. **Assessments are auditable.** Prompt version, model, latency and fallback usage are stored;
   admins can inspect what the AI saw.

---

## Where the demo's "92%" and "Automatically verified" come from

| On-screen value | Where it appears | What it actually is | What it must become |
| --- | --- | --- | --- |
| `92%` match score | Recipient food-details screen; also surfaced in the reservation interface | A **hardcoded literal** in the page source | The score breakdown returned by the **approved API response fields**, once frontend integration is separately authorized |
| `Automatically verified` | Recipient food-details screen | A **hardcoded literal** label, not the output of any assessment | The real listing status (`status='published' AND review_status='approved'`) and the admin review state, from the API |
| Any "match score" in the reservation interface | Recipient reservations | Same hardcoded literal | The API's real match score, once available |

**Rules for anyone demonstrating or reporting on this project:**

- Do **not** say, write, or imply that the `92%` was computed by the matching engine, by a model,
  or by the backend. It was typed into the page.
- Do **not** present `Automatically verified` as an AI safety verdict. The real safety decision
  is the **admin approval** recorded against the listing, and the safety deadline is the
  **rule-based** `safe_until`.
- When the real values arrive, they must be read from the approved API response fields — not
  computed in the browser, and not carried over from these literals.

---

## Status and limitations

- Weights, distance limit, risk points and D2 thresholds are **PROPOSED**, pending team
  approval. In `src/lib/ai/risk.ts`, `APPROVED_THRESHOLDS` is `null` and `WEIGHTS` /
  `MAX_DISTANCE_KM` are marked PROPOSED.
- These modules are imported **only** by their own `.test.ts` files; no page imports them. They
  are effectively **dead code** in the current application.
- No image analysis. No smell or contamination detection.
- Advisory only; **never certifies food as safe**.
- Not yet connected to the backend or the UI.
- The approved category and storage enums (above) differ from the frontend's display vocabulary;
  the mapping obligation is recorded in `docs/architecture/API_IMPLEMENTATION_PLAN.md` §5.1.
