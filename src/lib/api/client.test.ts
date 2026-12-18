import { test } from "vitest";
import assert from "node:assert/strict";
import { API_ERROR_MESSAGES, ApiError, buildApiUrl, createApiClient, normaliseOrigin } from "./client";

/**
 * Tests for the /api/v1 client.
 *
 * Run with: npm test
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
    [400, "invalid"],
    [404, "not_found"],
    [409, "conflict"],
    [422, "invalid"],
    [418, "bad_response"],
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

function clientAnswering(status: number, body: unknown) {
  const { impl, calls } = fakeFetch(() => json(status, body));
  return { calls, client: createApiClient({ origin: "http://localhost:8000", getAccessToken: async () => TOKEN, fetchImpl: impl }) };
}

test("post sends JSON with the same header rules as get", async () => {
  const { client, calls } = clientAnswering(201, { id: "c1" });
  const organisationId = "5c4c8696-cd80-5dcd-95ba-ea53150681ae";
  assert.deepEqual(await client.post("/claims", { listing_id: "l1", quantity: 1.5 }, { organisationId }), { id: "c1" });
  const [{ url, init }] = calls;
  assert.equal(url, "http://localhost:8000/api/v1/claims");
  assert.equal(init.method, "POST");
  assert.equal(init.body, '{"listing_id":"l1","quantity":1.5}');
  assert.equal(init.credentials, "omit");
  assert.equal(init.cache, "no-store");
  const headers = init.headers as Record<string, string>;
  assert.equal(headers["Content-Type"], "application/json");
  assert.equal(headers.Authorization, `Bearer ${TOKEN}`);
  assert.equal(headers["X-Organisation-Id"], organisationId);
});

test("post without a body sends none", async () => {
  const { client, calls } = clientAnswering(200, {});
  await client.post("/claims/c1/confirm");
  assert.equal(calls[0].init.body, undefined);
  assert.equal((calls[0].init.headers as Record<string, string>)["Content-Type"], undefined);
});

test("post refuses other hosts and needs a session", async () => {
  const { impl, calls } = fakeFetch(() => json(200, {}));
  const client = createApiClient({ origin: "http://localhost:8000", getAccessToken: async () => null, fetchImpl: impl });
  await assert.rejects(client.post("//evil.example/claims", {}), TypeError);
  await assert.rejects(client.post("/claims", {}), (error: unknown) => error instanceof ApiError && error.kind === "signed_out");
  assert.equal(calls.length, 0);
});

test("explains known backend refusals in the UI's wording", async () => {
  const cases: Array<[number, string, string, string]> = [
    [409, "This listing is already reserved", "conflict", "This listing is already reserved."],
    [403, "This organisation cannot reserve food", "forbidden", "This organisation cannot reserve food right now."],
    [400, "X-Organisation-Id is required to reserve food", "invalid", "Choose the organisation you are reserving for."],
    [404, "Reservation not found", "not_found", "This reservation could not be found."],
  ];
  for (const [status, detail, kind, message] of cases) {
    const { client } = clientAnswering(status, { detail });
    await assert.rejects(client.post("/claims", {}), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.deepEqual([error.kind, error.status, error.message], [kind, status, message]);
      return true;
    });
  }
});

test("never shows validation arrays, unknown text or non-JSON error bodies", async () => {
  const bodies: unknown[] = [
    { detail: [{ loc: ["body", "quantity"], msg: "Input should be greater than 0" }] },
    { detail: "constructor" },
    { detail: "This listing is already reserved; DROP TABLE" },
    {},
    null,
  ];
  for (const body of bodies) {
    const { client } = clientAnswering(422, body);
    await assert.rejects(client.post("/claims", {}), (error: unknown) => error instanceof ApiError && error.message === API_ERROR_MESSAGES.invalid);
  }
  const { impl } = fakeFetch(() => new Response("<html>oops</html>", { status: 409 }));
  const client = createApiClient({ origin: "http://localhost:8000", getAccessToken: async () => TOKEN, fetchImpl: impl });
  await assert.rejects(client.post("/claims", {}), (error: unknown) => error instanceof ApiError && error.message === API_ERROR_MESSAGES.conflict);
});
