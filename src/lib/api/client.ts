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
 *   error text is not shown, except as a fixed, known message.
 */

export type ApiErrorKind =
  | "not_configured" // sign-in or the backend origin is not set up in this build
  | "signed_out" // no session, or the backend answered 401
  | "forbidden" // the backend answered 403
  | "unavailable" // the backend answered 503 (not configured on the server)
  | "unreachable" // network failure: backend not running or blocked
  | "bad_response"; // any other status, or a body that is not JSON

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;

  constructor(kind: ApiErrorKind, status?: number) {
    super(API_ERROR_MESSAGES[kind]);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
  }
}

export const API_ERROR_MESSAGES: Record<ApiErrorKind, string> = {
  not_configured: "Sign-in is not configured in this build of the app.",
  signed_out: "Your session has ended. Please sign in again.",
  forbidden: "Your account cannot open this information.",
  unavailable: "The server is not ready yet. Please try again later.",
  unreachable: "The server could not be reached. Check that the backend is running.",
  bad_response: "The server sent an unexpected answer. Please try again.",
};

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

export interface ApiClient {
  get<T>(path: string, init?: { organisationId?: string; signal?: AbortSignal }): Promise<T>;
}

export function createApiClient({ origin, getAccessToken, fetchImpl }: ApiClientOptions): ApiClient {
  const doFetch = fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  return {
    async get<T>(path: string, init?: { organisationId?: string; signal?: AbortSignal }): Promise<T> {
      const url = buildApiUrl(origin, path);
      const token = await getAccessToken();
      if (!token) throw new ApiError("signed_out");

      const headers: Record<string, string> = {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      };
      if (init?.organisationId) headers["X-Organisation-Id"] = init.organisationId;

      let response: Response;
      try {
        response = await doFetch(url, {
          method: "GET",
          headers,
          // No cookies: identity is the bearer token only.
          credentials: "omit",
          cache: "no-store",
          signal: init?.signal,
        });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") throw error;
        throw new ApiError("unreachable");
      }

      if (response.status === 401) throw new ApiError("signed_out", 401);
      if (response.status === 403) throw new ApiError("forbidden", 403);
      if (response.status === 503) throw new ApiError("unavailable", 503);
      if (!response.ok) throw new ApiError("bad_response", response.status);

      try {
        return (await response.json()) as T;
      } catch {
        throw new ApiError("bad_response", response.status);
      }
    },
  };
}
