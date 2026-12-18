import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Same resolver hook as src/lib/assessment.test.ts.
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

const { isSafeRelativePath, postSignInPath } = await import("./safe-redirect");

/**
 * The `next` parameter after sign-in is attacker-controlled.
 *
 * Run with: node --experimental-strip-types --test src/lib/safe-redirect.test.ts
 */

test("accepts plain same-site paths", () => {
  assert.ok(isSafeRelativePath("/recipient/available-food"));
  assert.ok(isSafeRelativePath("/recipient/food/abc?tab=details"));
});

test("rejects other hosts and tricks", () => {
  for (const bad of [
    null,
    undefined,
    "",
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\\/evil.example",
    "javascript:alert(1)",
    "recipient/dashboard",
    "/ok\nnext",
    "/ok\tx",
    "/a b",
    "/redirect?to=https://evil.example",
  ]) {
    assert.equal(isSafeRelativePath(bad), false, `accepted ${JSON.stringify(bad)}`);
  }
});

test("only follows next inside the user's own area", () => {
  assert.equal(postSignInPath("recipient", "/recipient/available-food"), "/recipient/available-food");
  assert.equal(postSignInPath("recipient", "/donor/dashboard"), "/recipient/dashboard");
  assert.equal(postSignInPath("donor", "/admin/settings"), "/donor/dashboard");
  assert.equal(postSignInPath("donor", "//evil.example/donor/"), "/donor/dashboard");
  assert.equal(postSignInPath("admin", null), "/admin/dashboard");
  // A prefix match must be a whole path segment.
  assert.equal(postSignInPath("donor", "/donorx/steal"), "/donor/dashboard");
});
