import { test } from "vitest";
import assert from "node:assert/strict";
import {
  LINK_INVALID,
  checkNewPassword,
  isEmail,
  openResetLink,
  requestReset,
  saveNewPassword,
} from "./password-reset";

/**
 * Password reset, with a stand-in for Supabase Auth (no network).
 *
 * Run with: npm test
 */

type Auth = Parameters<typeof requestReset>[0];

function fakeAuth(answers: { reset?: object; exchange?: object; update?: object; signOut?: object[] } = {}) {
  const calls: unknown[][] = [];
  const signOut = [...(answers.signOut ?? [])];
  const auth = {
    resetPasswordForEmail: async (...args: unknown[]) => {
      calls.push(["reset", ...args]);
      return answers.reset ?? { data: {}, error: null };
    },
    exchangeCodeForSession: async (...args: unknown[]) => {
      calls.push(["exchange", ...args]);
      return answers.exchange ?? { data: { redirectType: "recovery" }, error: null };
    },
    updateUser: async (...args: unknown[]) => {
      calls.push(["update", ...args]);
      return answers.update ?? { data: {}, error: null };
    },
    signOut: async (...args: unknown[]) => {
      calls.push(["signOut", ...args]);
      return signOut.shift() ?? { error: null };
    },
  } as unknown as Auth;
  return { auth, calls };
}

const failed = (status: number | undefined, code?: string, name = "AuthApiError") => ({
  data: {},
  error: { status, code, name, message: "secret detail" },
});

test("the link goes back to this site's reset page", async () => {
  const { auth, calls } = fakeAuth();
  assert.deepEqual(await requestReset(auth, " a@example.com ", "http://localhost:3000"), { ok: true });
  assert.deepEqual(calls, [
    ["reset", "a@example.com", { redirectTo: "http://localhost:3000/reset-password" }],
  ]);
});

test("the answer does not reveal whether an account exists", async () => {
  for (const [status, code] of [
    [400, "email_address_not_authorized"],
    [429, "over_email_send_rate_limit"],
    [422, "user_not_found"],
    [500, "unexpected_failure"],
  ] as const) {
    const { auth } = fakeAuth({ reset: failed(status, code) });
    assert.deepEqual(await requestReset(auth, "a@example.com", "http://localhost:3000"), { ok: true }, code);
  }
});

test("no connection and too many requests are explained", async () => {
  const offline = await requestReset(
    fakeAuth({ reset: failed(undefined, undefined, "AuthRetryableFetchError") }).auth, "a@example.com", "http://localhost:3000");
  assert.ok(!offline.ok && /could not be reached/.test(offline.message));
  const busy = await requestReset(
    fakeAuth({ reset: failed(429, "over_request_rate_limit") }).auth, "a@example.com", "http://localhost:3000");
  assert.ok(!busy.ok && /Too many attempts/.test(busy.message));
});

test("only a password-reset link opens the form", async () => {
  assert.deepEqual(await openResetLink(fakeAuth().auth, "code"), { ok: true });

  const missing = fakeAuth();
  assert.deepEqual(await openResetLink(missing.auth, null), { ok: false, message: LINK_INVALID });
  assert.equal(missing.calls.length, 0);

  const used = fakeAuth({ exchange: failed(400, "flow_state_not_found") });
  assert.deepEqual(await openResetLink(used.auth, "code"), { ok: false, message: LINK_INVALID });

  // A Google sign-in code must not open the password form.
  const google = fakeAuth({ exchange: { data: { redirectType: null }, error: null } });
  assert.deepEqual(await openResetLink(google.auth, "code"), { ok: false, message: LINK_INVALID });
  assert.deepEqual(google.calls.at(-1), ["signOut", { scope: "local" }]);
});

test("a saved password ends every session", async () => {
  const { auth, calls } = fakeAuth();
  assert.deepEqual(await saveNewPassword(auth, "new-password"), { ok: true });
  assert.deepEqual(calls, [["update", { password: "new-password" }], ["signOut", { scope: "global" }]]);

  const offline = fakeAuth({ signOut: [{ error: { status: 500 } }] });
  assert.deepEqual(await saveNewPassword(offline.auth, "new-password"), { ok: true });
  assert.deepEqual(offline.calls.at(-1), ["signOut", { scope: "local" }]);
});

test("a refused password is explained without server details", async () => {
  for (const [status, code, text] of [
    [422, "same_password", /current password/],
    [422, "weak_password", /too easy/],
    [429, "over_request_rate_limit", /Too many/],
    [403, "session_not_found", /could not be saved/],
  ] as const) {
    const { auth, calls } = fakeAuth({ update: failed(status, code) });
    const result = await saveNewPassword(auth, "new-password");
    assert.ok(!result.ok && text.test(result.message) && !result.message.includes("secret"), code);
    assert.equal(calls.length, 1);
  }
});

test("the new password is checked before it is sent", () => {
  assert.deepEqual(checkNewPassword("12345678", "12345678"), {});
  assert.ok(checkNewPassword("1234567", "1234567").password);
  assert.ok(checkNewPassword("12345678", "12345679").confirm);
  assert.ok(checkNewPassword("ক".repeat(25), "ক".repeat(25)).password);
  assert.ok(isEmail("a@example.com"));
  assert.ok(!isEmail("a@example"));
});
