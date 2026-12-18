/**
 * Client-side entry points for the backend's custom Google OAuth sign-in.
 *
 * This is a thin wrapper around two URLs. Everything that matters — PKCE, the
 * CSRF state, the token exchange, ID-token verification, and the session
 * cookie — happens on the backend in `backend/app/auth/`. Nothing here holds a
 * secret, and nothing here reads or writes a token.
 *
 * Why a plain link and not `fetch`
 * --------------------------------
 * `/auth/google/start` answers with a 307 to Google's consent page, and the
 * callback answers with a 303 to the frontend carrying `Set-Cookie`. A
 * `fetch` cannot follow that chain: the browser refuses to expose a
 * cross-origin redirect to script, and a cookie set on a redirect response is
 * not readable by `fetch` either. The sign-in has to be a real top-level
 * browser navigation, so the control is an `<a href>` and the caller is
 * expected to let the browser leave the page.
 *
 * Why the backend origin is an explicit variable
 * ----------------------------------------------
 * There is no `src/app/api` directory and no Next.js rewrite, so nothing
 * proxies the backend. The browser talks to `http://localhost:8000` directly,
 * which is why the origin has to be named in the frontend environment. The
 * session cookie is therefore set by the backend's own origin; see
 * `backend/README.md` for what that means for deployment.
 */

export const DEFAULT_BACKEND_ORIGIN = "http://localhost:8000";

/**
 * The backend origin, without a trailing slash.
 *
 * Falls back to the local development port when `NEXT_PUBLIC_API_ORIGIN` is
 * unset. A misconfigured deployment therefore fails visibly — the browser
 * navigates to a URL that does not answer — rather than silently pointing at
 * the frontend's own origin.
 */
export function backendOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_API_ORIGIN;
  const origin = configured && configured.trim() ? configured.trim() : DEFAULT_BACKEND_ORIGIN;
  return origin.replace(/\/+$/, "");
}

/** Where the backend begins a Google sign-in. */
export function googleSignInUrl(): string {
  return `${backendOrigin()}/auth/google/start`;
}

/** Where the backend clears the session cookie and returns to the login page. */
export function logoutUrl(): string {
  return `${backendOrigin()}/auth/logout`;
}

/**
 * The only two failure slugs the callback redirects with.
 *
 * The backend deliberately collapses every cause it will not name — a forged
 * state, an expired code, a token rejected by the audience check, a suspended
 * account, a database error — into `sign_in_failed`, so the endpoint cannot be
 * used to probe which check failed. The frontend must not invent finer
 * messages than the backend chose to give.
 */
export const AUTH_ERROR_SLUGS = ["no_account", "sign_in_failed"] as const;

export type AuthErrorSlug = (typeof AUTH_ERROR_SLUGS)[number];

export function isAuthErrorSlug(value: string | null): value is AuthErrorSlug {
  return value !== null && (AUTH_ERROR_SLUGS as readonly string[]).includes(value);
}

/**
 * What to show for a slug. An unknown value is treated as `sign_in_failed`
 * rather than rendered, because the query string is attacker-controlled and
 * echoing arbitrary text into the page is not worth the risk.
 */
export const AUTH_ERROR_MESSAGES: Record<AuthErrorSlug, string> = {
  no_account:
    "No Smart Food Exchange account uses that Google address. Ask an administrator to create one, or register first.",
  sign_in_failed:
    "Google sign-in could not be completed. Please try again, and tell an administrator if it keeps happening.",
};

export function authErrorMessage(slug: string | null): string | null {
  if (slug === null) return null;
  return AUTH_ERROR_MESSAGES[isAuthErrorSlug(slug) ? slug : "sign_in_failed"];
}
