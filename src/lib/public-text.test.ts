import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * The public pages must not claim what the platform does not do: AI matching,
 * matching by distance, or invented results and customers.
 *
 * Run with: npm test
 */

const PAGES = [
  "src/components/home/copy.ts",
  "src/app/(public)/how-it-works/page.tsx",
  "src/app/(public)/about/page.tsx",
  "src/app/(public)/contact/page.tsx",
  "src/components/layout/public-footer.tsx",
  "src/app/layout.tsx",
];

const NOT_TRUE = [
  /AI[- ](match|assisted|powered|driven)/i,
  /(matching|risk) agent/i,
  /\b\d+ ?km\b/i,
  /nearby/i,
  /radisson/i,
  /12,480|48\.2t|320\+|1,150/,
  /24\/7|Message sent|smartfoodexchange\.org|\+880/,
  /এজেন্ট|র‍্যাডিসন|কিমি|কিলোমিটার/,
];

test("public pages make no claim the platform cannot keep", () => {
  for (const page of PAGES) {
    const text = readFileSync(page, "utf8");
    for (const claim of NOT_TRUE) {
      assert.ok(!claim.test(text), `${page} contains ${claim}`);
    }
  }
});
