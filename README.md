# Smart Food Exchange

A food redistribution platform that connects food donors with verified recipients to reduce food waste. Built with **Next.js 15**, **React 19**, **TypeScript**, and **Tailwind CSS**, on a **FastAPI** backend with a **PostgreSQL** database.

## Overview

Smart Food Exchange lets restaurants, bakeries, farms, and households donate surplus food, while verified recipients reserve and collect it. The platform covers the full lifecycle: donation listing, admin safety review, reservation tracking, pickup-code collection, and organisation membership approval. The interface is bilingual (English / Bengali).

> This platform has a **FastAPI backend** (`backend/`) and a **PostgreSQL database** (Supabase, migrations in `supabase/migrations/`). The frontend calls the backend over REST, authenticating with a Supabase session token; the backend verifies that token and PostgreSQL row-level security decides what each person may read.
>
> When the frontend environment variables are not set, the app falls back to a clearly-labelled **demo mode** that serves sample data from `src/data/mock.ts`. Demo mode is a fallback, not the primary build.

## Features

### Implemented and backend-backed

- **Real authentication** — Supabase Auth (email/password) with a browser-only client. The role is never taken from the browser: it is read from the backend's `GET /api/v1/me`.
- **Google sign-in (implemented, not yet verified end to end)** — OAuth 2.0 with PKCE. `/login` starts the flow, `/auth/callback` exchanges the code, and a first-time user chooses donor or recipient once at `/complete-profile`. *A sign-in with a real Google account has not yet been exercised; see "Signing in" below.*
- **Donor flow** — submit food with safety details → an administrator approves or rejects it → published listings become visible to recipients.
- **Recipient flow** — browse published food → reserve → confirm or cancel → receive a pickup code → complete the collection with the donor entering that code.
- **Organisation membership** — a recipient joins an organisation, and an administrator approves the request before the recipient can reserve food.
- **Admin workspace** — live overview counts, food-review queue, reservation monitoring, and membership approvals, all read from the database.
- **Database** — PostgreSQL with row-level security enabled on all 14 tables; write paths implemented as `SECURITY DEFINER` functions under the `app_private` schema so allocations are atomic.
- **Bilingual UI** — English and Bengali via `src/lib/i18n.ts`.
- **Reusable UI kit** — buttons, forms, tables, tabs, modals, cards, charts, toasts, pagination, and more.

### Partially implemented — the screen exists but still serves demo data

These screens show sample data even to a signed-in user:

- Admin: **Manage Users**, **Reports**, **Platform Settings**, **Manage Donations**
- Recipient: **Demand**, **Matches**
- Donor: **Donation detail**, **Safety assessment**

### Not yet implemented

- **Notifications** — no API endpoint exists. The tables are in the schema, but a signed-in user sees an explicit "not available yet" state instead.
- **File and photo upload** — no storage integration. Listing photos and organisation verification documents are not uploaded or stored.
- **CSV / PDF export** — not implemented on the live screens.
- **Server-side matching** — `src/lib/ai/matching.ts` and `risk.ts` implement rule-based scoring and have unit tests, but no live screen consumes them and the backend has no matching endpoint.
- **Notification delivery** and **scheduled expiry jobs** — claim expiry is applied on request rather than by a background job.

## Tech Stack

| Category   | Technology                                                                 |
| ---------- | -------------------------------------------------------------------------- |
| Framework  | Next.js 15 (App Router)                                                    |
| Language   | TypeScript 5.7 (frontend), Python 3.13+ (backend)                          |
| UI         | React 19, Tailwind CSS 3.4                                                 |
| Icons      | lucide-react                                                               |
| Fonts      | Inter, Noto Sans Bengali                                                   |
| Backend    | FastAPI ≥0.115, Uvicorn, Pydantic Settings, SQLAlchemy 2, psycopg 3        |
| Database   | PostgreSQL 17 on Supabase; 8 migrations in `supabase/migrations/`           |
| Auth       | `@supabase/supabase-js` 2.120.1 (browser client); ES256 JWT verified server-side |
| Testing    | Vitest 5.1 (frontend), pytest ≥8 and ruff (backend)                        |
| Linting    | `next lint` is declared as a script, but **no ESLint configuration exists in this repository**, so it cannot currently run |

## Getting Started

### Prerequisites

- Node.js **22.x** (the version CI uses) and npm
- Python **3.13+** for the backend
- A Supabase project with the Auth provider enabled and the migrations applied

### Installation

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

To run the backend as well:

```bash
cd backend
uvicorn app.main:app --app-dir backend --port 8000
```

### Environment variables

Variable **names** only — no values belong in this file. See `backend/.env.example` for the backend template.

**Frontend** (`.env.local`):

| Name | Purpose |
| ---- | ------- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL. Without it the app runs in demo mode. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable (or legacy anon) key. |
| `NEXT_PUBLIC_API_ORIGIN` | Backend origin, e.g. `http://localhost:8000`. |

**Backend** (`backend/.env`):

| Name | Purpose |
| ---- | ------- |
| `SUPABASE_URL` | Supabase project URL, used to fetch signing keys for JWT verification. |
| `DATABASE_URL` | PostgreSQL connection string. Must use the runtime role `app_backend` (non-owner, `NOBYPASSRLS`) — never `postgres` and never a service-role credential. |
| `APP_ENV` | `development` or `production`. |
| `FRONTEND_ORIGIN` | Allowed frontend origins; several may be separated by commas. |
| `PICKUP_CODE_SECRET` | At least 32 characters. Keys the pickup-code hashes. |

`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET` and `GOOGLE_REDIRECT_URI` belong to the older custom backend OAuth path, which is **not** used by the current frontend and was never approved.

### Scripts

| Command         | Description                                             |
| --------------- | ------------------------------------------------------- |
| `npm run dev`   | Start the development server                            |
| `npm run build` | Create a production build                               |
| `npm start`     | Run the production build                                |
| `npm test`      | Run the frontend test suite (Vitest)                    |
| `npm run lint`  | Declared, but **not runnable** — no ESLint config exists |

### Signing in

There are no demo accounts and no demo passwords. Sign in on `/login` with either:

- **Email and password** — a Supabase Auth account.
- **Continue with Google** — OAuth 2.0 with PKCE. A first-time Google user is asked to choose donor or recipient once, at `/complete-profile`; the profile is created from the Google account's name.

> **Status:** the Google provider is configured in Supabase and the code path is implemented, but **sign-in with a real Google account has not yet been tested.** The Supabase redirect allowlist must also contain the deployed `/auth/callback` URL before a hosted sign-in can complete.

When the environment variables above are absent, the app runs in demo mode, which shows sample data and is labelled as such on screen.

## Project Structure

```
backend/                    FastAPI application
├─ app/
│  ├─ api/v1/               Routes and schemas for /api/v1
│  ├─ identity/             Supabase JWT verification, role guards, provisioning
│  ├─ auth/                 Older custom Google OAuth path (mounted, unused by the frontend)
│  ├─ claims/ listings/     Claim, pickup and listing services
│  ├─ admin/ memberships/   Admin and membership services
│  └─ models/               SQLAlchemy models and enums
└─ tests/                   pytest suites, including PostgreSQL integration tests

supabase/migrations/        Numbered SQL migrations, applied in order

src/
├─ app/
│  ├─ (auth)/               Login and registration
│  ├─ (public)/             Landing, about, how-it-works, contact
│  ├─ admin/ donor/ recipient/   Workspace pages
│  ├─ auth/callback/        OAuth code exchange
│  ├─ complete-profile/     First-time role choice
│  ├─ layout.tsx            Root layout, fonts, providers
│  └─ globals.css
├─ components/
│  ├─ admin/ donor/ recipient/ auth/ dashboard/   Live, backend-backed screens
│  ├─ how-it-works/ layout/ notifications/ providers/ ui/
│  └─ ...
├─ data/
│  └─ mock.ts               Sample data used only in demo mode
├─ lib/
│  ├─ api/                  Backend client, typed endpoints, error kinds
│  ├─ supabase.ts           The single browser Supabase client
│  ├─ ai/                   Rule-based matching and risk scoring (unit-tested)
│  ├─ i18n.ts nav.ts utils.ts safe-redirect.ts
│  └─ use-api-data.ts use-claims.ts use-dashboard-data.ts
└─ types/
   └─ index.ts              Domain types for the demo data
```

## Routes

| Area      | Paths                                                                                                                              |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Public    | `/`, `/about`, `/how-it-works`, `/contact`                                                                                         |
| Auth      | `/login`, `/register`, `/auth/callback`, `/complete-profile`                                                                        |
| Donor     | `/donor/dashboard`, `/donor/add-donation`, `/donor/donations`, `/donor/donations/[id]`, `/donor/donations/[id]/assessment`, `/donor/reservations`, `/donor/history`, `/donor/notifications`, `/donor/profile` |
| Recipient | `/recipient/dashboard`, `/recipient/available-food`, `/recipient/food/[id]`, `/recipient/reservations`, `/recipient/collections`, `/recipient/history`, `/recipient/notifications`, `/recipient/profile`, `/recipient/demand`, `/recipient/matches` |
| Admin     | `/admin/dashboard`, `/admin/users`, `/admin/approvals`, `/admin/food-reviews`, `/admin/donations`, `/admin/reservations`, `/admin/reports`, `/admin/settings` |

## Domain Model

Two vocabularies coexist. The **live** one is enforced by the database; the **demo** one is used only by the sample data.

**Live (database) — `supabase/migrations/20261217000001_initial_schema.sql`:**

- **Roles** — `donor`, `recipient`, `admin` (`user_role`)
- **Account status** — `active`, `suspended`, `deactivated`
- **Listing status** — `draft`, `published`, `expired`, `cancelled`, with a separate `review_status` of `pending`, `approved`, `rejected`
- **Claim (reservation) status** — `provisional`, `reserved`, `on_the_way`, `awaiting_confirmation`, `completed`, `cancelled`, `expired`
- **Organisation verification** — `pending`, `verified`, `rejected`; membership status — `pending`, `active`, and others
- **Risk level** — `low`, `medium`, `high`, `critical`; **demand status** — `open`, `matched`, `fulfilled`, `closed`, `expired`

**Demo only — `src/types/index.ts`:** the sample data uses display names such as `available`, `pending-review` and `in-progress`, which do not correspond to the database enums.

## Notes

- The **backend is the security boundary**. Every `/api/v1` endpoint applies a default-deny role guard, and PostgreSQL row-level security decides what each person may read. The role always comes from the `public.users` row, never from the token.
- There is **no Next.js middleware**. The `role-guard.tsx` component used by the three workspace layouts is a convenience for navigation only, and says so in its own comment; bypassing it reveals no data.
- The frontend sends the access token only in an `Authorization` header, never in a URL.
- The older custom backend OAuth path (`backend/app/auth/`) is still mounted, so `/auth/...` and `/api/v1/...` both expose a `/me` endpoint with different session mechanisms. **The current frontend uses only `/api/v1`.**
- The Next.js config allows remote images from `images.unsplash.com`.
- Status documentation, session plans and per-session evidence live in `docs/`. `docs/architecture/HANDOFF_20261218.md` is the current record of project status.

## Contributing

This project is developed as coursework for **CSE327** by the group members on the `sanin`, `nasib`, `shajuti` and `google-signin` branches. Create a feature branch, make your changes, and open a pull request.

Note that `npm run lint` cannot currently be run, because the repository has no ESLint configuration. `npm test` and `npm run build` scripts are defined, but they were not executed for this documentation verification.
