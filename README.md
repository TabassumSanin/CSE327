# Smart Food Waste Exchange Platform

A web platform where restaurants, bakeries, farms and event hosts list surplus food, an administrator reviews it, and registered recipients reserve and collect it.

**Live demo:** https://cse-327-seven.vercel.app
The first request can take a minute or more, because the free backend sleeps when nobody uses it.

> **Status:** a working student project with sample data. It is not open for real food sharing yet.

| Home | Sign in |
| --- | --- |
| ![Home page](docs/images/readme/home.jpg) | ![Sign-in page](docs/images/readme/login.jpg) |

## How it works

1. A **donor** lists food with its quantity, storage, allergens, preparation time and pickup time.
2. Fixed rules limit the safe time for each food type. An **administrator** approves or rejects every listing.
3. A **recipient** reserves approved food, or posts a demand and sees suggested matches with a score.
4. The recipient confirms and gets the pickup address and a 6-digit code. The donor enters the code at the handover.

## Features

**Donor**
- List food, follow its review, and cancel it with a reason
- See reservations, history and notifications

**Recipient**
- Join a verified organisation, after an administrator approves the request
- Browse food, post demands and see matches
- Reserve, confirm, cancel and collect with a pickup code

**Administrator**
- Review food and requests to join organisations
- Suspend and reactivate users
- See reservations, donations and reports

**Accounts**
- Email and password, Google sign-in, and password reset

## Technology

| Part | Used |
| --- | --- |
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS |
| Backend | Python 3.13, FastAPI, SQLAlchemy 2, psycopg 3 |
| Database and sign-in | PostgreSQL 17 and Supabase Auth |
| Tests | Vitest, pytest, GitHub Actions |
| Hosting | Vercel (frontend), Render (backend), Supabase (database) |

```mermaid
flowchart LR
  U[Browser] -->|pages| V[Next.js on Vercel]
  U -->|sign in| A[Supabase Auth]
  U -->|REST API with access token| B[FastAPI on Render]
  B -->|checks the token with public keys| A
  B -->|limited database role| D[(PostgreSQL on Supabase)]
```

## Design decisions

- **The browser never decides the role.** The backend verifies the access token and reads the role from the database for every request.
- **The database protects the data too.** Row-level security is on for all 14 tables. The backend uses a limited role and changes listings, reservations and accounts only through database functions.
- **Two people cannot reserve the same food.** Reservations lock the listing first. A test sends two requests at the same time and checks that only one wins.
- **Pickup codes are not stored as plain text.** Only a keyed hash is saved, and a code locks after 5 wrong attempts.
- **Matching uses clear rules, not AI.** The score uses time left, quantity, dietary needs and urgency.

## Run it on your computer

You need Node.js 22, Python 3.13 and a Supabase project.

**1. Database.** Run the files in `supabase/migrations/` in order. [backend/README.md](backend/README.md) explains the database role and the settings.

**2. Backend**, from the project folder:

```bash
python3.13 -m venv .venv
source .venv/bin/activate
pip install -e "backend[dev]"
cp backend/.env.example backend/.env   # then fill in your own values
uvicorn app.main:app --app-dir backend --port 8000
```

**3. Frontend.** Create `.env.local` with these names and your own values:

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
NEXT_PUBLIC_API_ORIGIN=http://localhost:8000
```

Then, in a second terminal:

```bash
npm install
npm run dev
```

Open http://localhost:3000. Without `.env.local`, the website runs in a demo mode with sample data.

Never commit `.env` files.

## Tests

```bash
npm test                              # 96 frontend tests
cd backend && python -m pytest        # 758 backend tests
```

167 of the backend tests need a separate PostgreSQL test database and are skipped without one. Never point them at a real database. GitHub Actions runs the frontend tests and the build for every pull request.

## Not built yet

- Food photos and document upload
- Email notifications
- Distance and map support
- AI food checks
- Automatic backend tests in GitHub Actions

Some pages are still only in English, and the numbers on the home page are sample data.

## Project structure

```
src/                   Next.js frontend
backend/app/           FastAPI backend
backend/tests/         Backend tests
supabase/migrations/   Database changes, in order
docs/                  Architecture, database and deployment documents
```

## Team

Built for CSE 327 at North South University in 2026.

- **Nasib Talukder** (Project Lead): backend, database, live frontend screens and deployment
- **Sanin Tabassum**: user interface, Google sign-in and documentation
- **Shajuti Das Ety**: first rule-based matching and risk logic, frontend tests and GitHub Actions

Nasib Talukder continues the project after the course. Contact: nasibtang@gmail.com

## License

No license has been chosen yet. Please ask before you reuse the code.
