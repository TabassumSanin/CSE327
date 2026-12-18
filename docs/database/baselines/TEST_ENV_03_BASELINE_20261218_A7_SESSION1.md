# A7 Session 1 — Evidence (18 December 2026)

**Plan:** `docs/architecture/A7_SESSION_1_IMPLEMENTATION_PLAN.md`, Revision 1, authorized
18 December 2026 ("Authorize A7 session 1"), D1–D12 as recommended
**Record:** `docs/architecture/TEST_ENV_03_SECURITY_CONFIGURATION_DECISION.md`, Revision 5.12, §9.7
**Test project:** `cse327-smart-food-waste-test` (`mvmwdbmipymmevoidbyf`)

> Contains **no password, publishable key, access token or connection string with
> credentials**. The Project Lead handled every credential outside Claude.

## 1. Phase A — read-only checks

- **A1 (project JWKS, public):** one key: `kty` EC, `crv` P-256, `alg` ES256, `use` sig,
  `kid` `b2be1f00-1746-40e3-982c-78d09794673e`. Asymmetric-only verification applies.
  **GO A.**
- **A2 (Auth settings):** not separately reported. Email/password sign-in was shown to be
  enabled by the successful Phase E sign-in. The access-token lifetime from the token's
  claims is 3600 s.

## 2. Phase B — code and local tests

| Item | Value |
|---|---|
| Package | PyJWT 2.15.1, cryptography 51.0.1 (into the repository-root `.venv`) |
| New code | `app/identity/` (`supabase_jwt.py`, `context.py`, `errors.py`); `app/api/v1/` (`routes.py`, `schemas.py`). The plan named separate `me.py`, `listings.py` and `claims.py`; the endpoints were placed in one `routes.py` instead. |
| Additive edits | `pyproject.toml` (+1 dependency), `config.py` (+3 optional settings), `main.py` (+1 router), `.env.example` (placeholders), `README.md` (+1 section) |
| Untouched | `get_db()` and its tests; `app/auth/` (custom Google OAuth) and its tests |
| Lint | `ruff check backend`: all checks passed |
| Default test run | 450 passed, 14 skipped (`pg`) |
| Local PostgreSQL run | Throwaway PostgreSQL 17.12 cluster in the session scratchpad. It ran migrations 0001 (PostGIS types replaced by `text`), 0002, `enable_rls`, the seed and the session 3 migration, with a dummy `app_backend` password. **464 passed.** The cluster was then stopped and deleted. |

The PostgreSQL tests cover:
- the runtime connection is `app_backend` without BYPASSRLS;
- `/me`, `/listings` and `/claims` for four session 3 identities equal the owner-side
  reference;
- a spoofed organisation header (I5) gets 403, and so does a pending membership (I4);
- a valid token with no profile gets 403;
- identity is empty on a reused connection after commit, rollback and exception, on the
  same backend PID;
- a control case shows that a session-level `set_config(..., false)` does leak;
- 12 threads on a pool of 3 never saw another identity.

**GO B** (Project Lead).

**Git:** `backend/` had never been committed. On the Project Lead's instruction it was
committed in two parts:
- `09cebeb`: the pre-existing backend, reconstructed without the A7 edits. Its own 368
  tests pass when its own code is imported.
- `db045e7`: the A7 changes.

A secret scan of all 51 files found nothing.

> **Commit ID correction (18 December 2026).** At the Project Lead's request, the commit
> messages on `nasib` were later rewritten to remove a co-author line. File contents,
> authors and dates are unchanged, but the commit IDs changed: `09cebeb` is now `dc8ed22`,
> and `db045e7` is now `1380013`. The IDs above are kept as originally written.

## 3. Phase C — test identity

1. The first profile insert failed with the guard exception ("Auth user ... not found"),
   because the Auth user had not yet been created. The block rolled back.
2. The Project Lead created `a7.donor@example.com` in the dashboard, auto-confirmed.
   `auth.users` went from 14 to 15.
3. Profile insert: Success.

Check: `5eb7e5bc-fe6d-4401-adf5-bfebce8e513f | A7 Test Donor | donor | active |
email_confirmed true | users_total 15`.

## 4. Phase D — backend configuration

- The Project Lead wrote `DATABASE_URL` (session pooler, `app_backend`) and `SUPABASE_URL`
  into `backend/.env`.
- `nano` was once opened through the chat's command input in the Claude terminal panel.
  Only nano's title line reached the conversation, and the file was empty and unsaved at
  that point. The password was entered later and never appeared in chat.
- Backend started in the macOS Terminal app.
- `/health` returned `{"status":"ok"}`; `/api/v1/me` without a token returned
  `{"detail":"Not authenticated"}`.

## 5. Phase E — end to end

Script run by the Project Lead in the macOS Terminal app. It reads the key and password
without echo and prints no token. Output, verbatim:

```text
=== A7 Phase E 2026-12-18T12:33:42Z ===
sign-in OK (token not shown)
token header: {'alg': 'ES256', 'kid': 'b2be1f00-1746-40e3-982c-78d09794673e', 'typ': 'JWT'}
token claims: {'iss': 'https://mvmwdbmipymmevoidbyf.supabase.co/auth/v1', 'aud': 'authenticated', 'role': 'authenticated', 'sub': '5eb7e5bc-fe6d-4401-adf5-bfebce8e513f'} lifetime_s: 3600
E1 /me, no token:           HTTP 401
E2 /me, malformed token:    HTTP 401
E3 /me, real token:
  {"id":"5eb7e5bc-fe6d-4401-adf5-bfebce8e513f","full_name":"A7 Test Donor","role":"donor","account_status":"active","memberships":[]}  [HTTP 200]
E4 /listings:
  HTTP 200 | rows 6 | md5(ids) 10031c7a85c2545ee552163a4911c300
  fields: ['allergens', 'available_quantity', 'category', 'id', 'is_own', 'organisation_id', 'pickup_end', 'pickup_start', 'quantity_total', 'quantity_unit', 'review_status', 'safe_until', 'status', 'title']
  sensitive fields present: []
  is_own/side values: ['False']
E5 /claims:
  HTTP 200 | rows 0 | md5(ids) d41d8cd98f00b204e9800998ecf8427e
  fields: (no rows)
  sensitive fields present: n/a
  is_own/side values: []
E6 /listings, X-Organisation-Id Green Harvest (not a member):
  {"detail":"Not an active member of this organisation"}  [HTTP 403]
E7 /health:                 HTTP 200
=== done; token, key and password cleared from this shell ===
```

**Owner-side reference** (SQL Editor, immediately after): `browse_rows 6`,
`ids_md5 10031c7a85c2545ee552163a4911c300`. This equals E4.

**Fingerprint** (SQL Editor): `914 | 9 | 51 | 0 | 854 | 0b062c8dea66a6da9eafdfd8f755a7ec`;
`default_acl_rows` 25; policies 12; `users` 15; `activity_logs` 6.

**GO E.**

## 6. Carried forward

- The frontend still uses mock data. The next step is a frontend session with Supabase
  Auth that calls `/api/v1`.
- Sharing the runtime credential, or a deployed test backend, with the teammate is
  undecided.
- Registration and provisioning (D14-01), write endpoints, DEC-1, A5.
- Removing the custom Google OAuth code needs a separate decision.
- The test user `a7.donor@example.com` is kept for later sessions; its password is in the
  Project Lead's Passwords app.
