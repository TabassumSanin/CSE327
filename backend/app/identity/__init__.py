"""Supabase Auth identity for the /api/v1 endpoints (AUTH-01, A7).

Request flow, in this order and in one dependency (see context.py):

1. Verify the Supabase access token. No database work happens before this.
2. Open one explicit transaction as the runtime role (app_backend).
3. set_config('app.user_id', <verified sub>, true) with a bound parameter.
4. Load the caller's own profile; RLS returns only that row.
5. Optionally verify an active organisation membership, then set app.org_id.

This package does not use or change the custom Google OAuth code in
app/auth/, which was never approved (AUTH-01 section 26.2).
"""
