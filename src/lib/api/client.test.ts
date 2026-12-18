import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Same resolver hook as src/lib/assessment.test.ts: lets extensionless
// relative imports load the .ts file under Node's test runner.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]sx?$/.test(specifier)) {
      try {
        return nextResolve(specifier + ".ts", context);
      } catch {
        /* fall through to the default resolution */
      }
    }
    return nextResolve(specifier, context);
  },
});

const { ApiError, buildApiUrl, createApiClient, normaliseOrigin } = await import("./client");

/**
 * Tests for the /api/v1 client.
 *
 * Run with: node --experimental-strip-types --test src/lib/api/client.test.ts
 */

const TOKEN = "header.payload.signature";

type Call = { url: string; init: RequestInit };

function fakeFetch(respond: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = { url: String(input), init: init ?? {} };
    calls.push(call);
    return respond(call);
  }) as typeof fetch;
  return { impl, calls };
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

test("origin falls back to localhost:8000 and loses trailing slashes", () => {
  assert.equal(normaliseOrigin(undefined), "http://localhost:8000");
  assert.equal(normaliseOrigin("   "), "http://localhost:8000");
  assert.equal(normaliseOrigin("https://api.example.test///"), "https://api.example.test");
});

test("builds /api/v1 URLs from plain relative paths", () => {
  assert.equal(buildApiUrl("http://localhost:8000/", "/me"), "http://localhost:8000/api/v1/me");
  assert.equal(buildApiUrl("http://localhost:8000", "/listings?limit=5"), "http://localhost:8000/api/v1/listings?limit=5");
});

test("refuses paths that could send the token to another host", () => {
  for (const bad of [
    "https://evil.example/me",
    "//evil.example/me",
    "/\\evil.example",
    "me",
    "",
    "/me#frag",
    "/a b",
    "/x://y",
  ]) {
    assert.throws(() => buildApiUrl("http://localhost:8000", bad), TypeError, `accepted ${JSON.stringify(bad)}`);
  }
});

test("sends the token only in the Authorization header, never in the URL", async () => {
  const { impl, calls } = fakeFetch(() => json(200, { ok: true }));
  const client = createApiClient({ origin: "http://localhost:8000", getAccessToken: async () => TOKEN, fetchImpl: impl });
  await client.get("/me");
  assert.equal(calls.length, 1);
  const [call] = calls;
  assert.equal(call.url, "http://localhost:8000/api/v1/me");
  assert.ok(!call.url.includes(TOKEN));
  const headers = call.init.headers as Record<string, string>;
  assert.equal(headers.Authorization, `Bearer ${TOKEN}`);
  assert.equal(call.init.credentials, "omit");
  assert.equal(call.init.method, "GET");
});

test("adds X-Organisation-Id only when asked", async () => {
  const { impl, calls } = fakeFetch(() => json(200, []));
  const client = createApiClient({ origin: "http://localhost:8000", getAccessToken: async () => TOKEN, fetchImpl: impl });
  await client.get("/listings");
  await client.get("/listings", { organisationId: "4a6bc6ef-9035-5cc1-984b-0f187e39b720" });
  assert.equal((calls[0].init.headers as Record<string, string>)["X-Organisation-Id"], undefined);
  assert.equal(
    (calls[1].init.headers as Record<string, string>)["X-Organisation-Id"],
    "4a6bc6ef-9035-5cc1-984b-0f187e39b720"
  );
});

test("with no session it does not call the backend at all", async () => {
  const { impl, calls } = fakeFetch(() => json(200, {}));
  const client = createApiClient({ origin: "http://localhost:8000", getAccessToken: async () => null, fetchImpl: impl });
  await assert.rejects(client.get("/me"), (error: unknown) => error instanceof ApiError && error.kind === "signed_out");
  assert.equal(calls.length, 0);
});

test("maps backend statuses to a few explainable kinds", async () => {
  const cases: Array<[number, string]> = [
    [401, "signed_out"],
    [403, "forbidden"],
    [503, "unavailable"],
    [400, "bad_response"],
    [500, "bad_response"],
  ];
  for (const [status, kind] of cases) {
    const { impl } = fakeFetch(() => json(status, { detail: "internal detail that must not be shown" }));
    const client = createApiClient({ origin: "http://localhost:8000", getAccessToken: async () => TOKEN, fetchImpl: impl });
    await assert.rejects(client.get("/me"), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.kind, kind);
      assert.equal(error.status, status);
      assert.ok(!error.message.includes("internal detail"));
      return true;
    });
  }
});

test("a network failure becomes 'unreachable'", async () => {
  const { impl } = fakeFetch(() => {
    throw new TypeError("Failed to fetch");
  });
  const client = createApiClient({ origin: "http://localhost:8000", getAccessToken: async () => TOKEN, fetchImpl: impl });
  await assert.rejects(client.get("/me"), (error: unknown) => error instanceof ApiError && error.kind === "unreachable");
});

test("a body that is not JSON becomes 'bad_response'", async () => {
  const { impl } = fakeFetch(() => new Response("<html>oops</html>", { status: 200 }));
  const client = createApiClient({ origin: "http://localhost:8000", getAccessToken: async () => TOKEN, fetchImpl: impl });
  await assert.rejects(client.get("/me"), (error: unknown) => error instanceof ApiError && error.kind === "bad_response");
});

test("returns the parsed body on success", async () => {
  const me = { id: "5eb7e5bc-fe6d-4401-adf5-bfebce8e513f", full_name: "A7 Test Donor", role: "donor", account_status: "active", memberships: [] };
  const { impl } = fakeFetch(() => json(200, me));
  const client = createApiClient({ origin: "http://localhost:8000", getAccessToken: async () => TOKEN, fetchImpl: impl });
  assert.deepEqual(await client.get("/me"), me);
});
