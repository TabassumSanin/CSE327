/**
 * A small client for the backend's `/api/v1` endpoints.
 *
 * It is deliberately free of React and of the Supabase library, so it can be
 * unit-tested with Node's test runner: the caller passes in how to read the
 * current access token and, in tests, a fake `fetch`.
 *
 * Rules it enforces:
 * - The token travels only in the `Authorization` header. It is never put in a
 *   URL and never logged.
 * - Requests only go to the configured backend origin. A path must be a plain
 *   relative path such as `/listings`; absolute and protocol-relative URLs are
 *   refused, so a caller cannot point the token at another host.
 * - Failures are reduced to a few kinds the UI can explain. The backend's own
 *   error text is never shown: a known fixed message is translated through
 *   KNOWN_DETAILS, and anything else gets the kind's generic message.
 */

export type ApiErrorKind =
  | "not_configured" // sign-in or the backend origin is not set up in this build
  | "signed_out" // no session, or the backend answered 401
  | "forbidden" // the backend answered 403
  | "invalid" // the backend answered 400 or 422: the request was refused as sent
  | "not_found" // the backend answered 404
  | "conflict" // the backend answered 409: the data changed in the meantime
  | "unavailable" // the backend answered 503 (not configured on the server)
  | "unreachable" // network failure: backend not running or blocked
  | "bad_response"; // any other status, or a body that is not JSON

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;

  constructor(kind: ApiErrorKind, status?: number, message?: string) {
    super(message ?? API_ERROR_MESSAGES[kind]);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
  }
}

export const API_ERROR_MESSAGES: Record<ApiErrorKind, string> = {
  not_configured: "Sign-in is not configured in this build of the app.",
  signed_out: "Your session has ended. Please sign in again.",
  forbidden: "Your account cannot open this information.",
  invalid: "The server did not accept this request. Check what you entered and try again.",
  not_found: "This item could not be found. It may no longer be available.",
  conflict: "This has changed in the meantime. Refresh and try again.",
  unavailable: "The server is not ready yet. Please try again later.",
  unreachable: "The server could not be reached. Check that the backend is running.",
  bad_response: "The server sent an unexpected answer. Please try again.",
};

/**
 * The backend's fixed `detail` texts that the UI explains, with the wording
 * shown. They come from `backend/app/claims/service.py`,
 * `backend/app/claims/pickup.py`,
 * `backend/app/listings/service.py` and `backend/app/identity/context.py`. A text missing here is not shown.
 */
const KNOWN_DETAILS: ReadonlyMap<string, string> = new Map([
  // backend/app/claims/service.py
  ["X-Organisation-Id is required to reserve food", "Choose the organisation you are reserving for."],
  ["This organisation cannot reserve food", "This organisation cannot reserve food right now."],
  ["Listing not found", "This food is no longer available."],
  ["This listing can no longer be reserved", "This listing can no longer be reserved."],
  ["This listing is already reserved", "This listing is already reserved."],
  ["That quantity is not available", "That quantity is not available. Check how much is left and try again."],
  ["Reservation not found", "This reservation could not be found."],
  ["A cancellation reason is required", "Enter a reason for cancelling."],
  ["The hold has ended and the food was released", "The hold has ended and the food was released."],
  ["This reservation is not waiting for confirmation", "This reservation is not waiting for confirmation."],
  ["The pickup window has ended", "The pickup window has ended."],
  ["This reservation is no longer active", "This reservation is no longer active."],
  ["This reservation is not confirmed", "This reservation is not confirmed."],
  ["You already have 3 active reservations", "You already have 3 active reservations. Collect or cancel one first."],
  // backend/app/claims/pickup.py
  ["That pickup code is not correct", "That code is not correct. Check it with the recipient and try again."],
  ["Too many wrong codes. The recipient must get a new code", "Too many wrong codes. Ask the recipient to get a new code."],
  ["The recipient has not created a pickup code yet", "The recipient has not created a pickup code yet."],
  ["This reservation is not ready for collection", "This reservation is not ready for collection."],
  // backend/app/listings/service.py
  ["Some listing details are not valid", "Some details are not valid. Check the form and try again."],
  ["A temperature is required for refrigerated or frozen food", "Enter the temperature for refrigerated or frozen food."],
  ["The preparation time cannot be in the future", "The preparation time cannot be in the future."],
  ["The safe time has already passed", "The safe time has already passed."],
  ["The safe time is longer than allowed for this food and storage", "The safe time is longer than allowed for this food and storage."],
  ["The pickup window must end in the future and before the safe time", "The pickup window must end in the future and before the safe time."],
  ["This listing is not waiting for review", "This listing is no longer waiting for review."],
  ["This listing is past its safe time or pickup window", "This food is past its safe time or pickup window, so it cannot be approved."],
  ["This listing is missing required details", "This listing is missing required details, so it cannot be approved."],
  ["A rejection reason is required", "Enter a reason for rejecting."],
  ["This listing can no longer be cancelled", "This donation can no longer be cancelled."],
  // backend/app/demands/service.py
  ["Posting a demand needs a verified organisation", "Join a verified organisation before posting a demand."],
  ["Some demand details are not valid", "Some details are not valid. Check the form and try again."],
  ["The needed-by time must be in the future", "The needed-by time must be in the future."],
  ["You already have 3 open demands", "You already have 3 open demands. Close one before posting another."],
  ["This demand is no longer open", "This demand is no longer open."],
  // backend/app/admin/service.py
  ["User not found", "This user could not be found."],
  ["An administrator account cannot be suspended here", "An administrator account cannot be suspended here."],
  ["This account has already been changed", "This account has already been changed."],
  ["A reason is required", "Enter a reason."],
  // backend/app/memberships/service.py
  ["This organisation cannot be joined", "This organisation cannot be joined right now. Choose another one."],
  ["You already have a request or an organisation", "You already have an open request or an organisation."],
  ["Request not found", "This request could not be found."],
  ["This request has already been decided", "This request has already been decided."],
  // backend/app/identity/context.py
  ["Not an active member of this organisation", "You are not an active member of this organisation."],
  ["Account is not active", "Your account is not active. Please contact an administrator."],
  ["Profile not provisioned", "Your account is not set up yet. Please contact an administrator."],
]);

/** The UI wording for an error body's `detail`, or undefined when it is not a known text. */
export function knownDetailMessage(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const detail = (body as { detail?: unknown }).detail;
  return typeof detail === "string" ? KNOWN_DETAILS.get(detail) : undefined;
}

const KIND_BY_STATUS: Record<number, ApiErrorKind> = {
  400: "invalid",
  401: "signed_out",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  422: "invalid",
  503: "unavailable",
};

/** Kinds whose known `detail` text is worth explaining to the user. */
const EXPLAINED_KINDS: readonly ApiErrorKind[] = ["invalid", "forbidden", "not_found", "conflict"];

async function errorFrom(response: Response): Promise<ApiError> {
  const kind = KIND_BY_STATUS[response.status] ?? "bad_response";
  if (!EXPLAINED_KINDS.includes(kind)) return new ApiError(kind, response.status);
  const body: unknown = await response.json().catch(() => null);
  return new ApiError(kind, response.status, knownDetailMessage(body));
}

export const DEFAULT_API_ORIGIN = "http://localhost:8000";

/** The backend origin without a trailing slash; same fallback as `src/lib/auth.ts`. */
export function normaliseOrigin(configured: string | undefined | null): string {
  const origin = configured && configured.trim() ? configured.trim() : DEFAULT_API_ORIGIN;
  return origin.replace(/\/+$/, "");
}

/**
 * Builds `${origin}/api/v1${path}`. Throws for anything but a plain relative
 * path, so the token can never be sent to a different host.
 */
export function buildApiUrl(origin: string, path: string): string {
  const isPlainRelative =
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !path.includes("\\") &&
    !path.includes("://") &&
    !/[\s#]/.test(path);
  if (!isPlainRelative) {
    throw new TypeError("API path must be a plain relative path such as /listings");
  }
  return `${normaliseOrigin(origin)}/api/v1${path}`;
}

export interface ApiClientOptions {
  origin: string;
  /** Returns the current access token, or null when signed out. */
  getAccessToken: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
}

export interface ApiRequestOptions {
  /** Sent as X-Organisation-Id. The backend re-checks the membership. */
  organisationId?: string;
  signal?: AbortSignal;
}

export interface ApiClient {
  get<T>(path: string, init?: ApiRequestOptions): Promise<T>;
  /** `body` is sent as JSON; leave it out for an action without one. */
  post<T>(path: string, body?: unknown, init?: ApiRequestOptions): Promise<T>;
}

export function createApiClient({ origin, getAccessToken, fetchImpl }: ApiClientOptions): ApiClient {
  const doFetch = fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  async function send<T>(method: "GET" | "POST", path: string, body: unknown, init?: ApiRequestOptions): Promise<T> {
    const url = buildApiUrl(origin, path);
    const token = await getAccessToken();
    if (!token) throw new ApiError("signed_out");

    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    };
    if (init?.organisationId) headers["X-Organisation-Id"] = init.organisationId;
    if (body !== undefined) headers["Content-Type"] = "application/json";

    let response: Response;
    try {
      response = await doFetch(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        // No cookies: identity is the bearer token only.
        credentials: "omit",
        cache: "no-store",
        signal: init?.signal,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      throw new ApiError("unreachable");
    }

    if (!response.ok) throw await errorFrom(response);

    try {
      return (await response.json()) as T;
    } catch {
      throw new ApiError("bad_response", response.status);
    }
  }

  return {
    get: <T>(path: string, init?: ApiRequestOptions) => send<T>("GET", path, undefined, init),
    post: <T>(path: string, body?: unknown, init?: ApiRequestOptions) => send<T>("POST", path, body, init),
  };
}
