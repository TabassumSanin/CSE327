import { test } from "vitest";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { CATEGORY_LABELS, categoryLabel } from "./api/listings";
import { categoryImageSrc } from "./utils";

/**
 * Every food category must have a picture that really exists in `public/`.
 *
 * Run with: npm test
 */

const fileExists = (src: string) => existsSync(`public${src}`);

test("every live category has its own picture", () => {
  for (const label of Object.values(CATEGORY_LABELS)) {
    const src = categoryImageSrc(label);
    assert.ok(src.endsWith(".jpg"), `${label} uses ${src}`);
    assert.ok(fileExists(src), `${label} points to a missing file: ${src}`);
  }
});

test("the sample data categories still have pictures", () => {
  for (const name of ["Prepared Food", "Packaged Food", "Produce", "Bakery", "Refrigerated", "Frozen"]) {
    assert.ok(fileExists(categoryImageSrc(name)), name);
  }
});

test("an unknown or missing category gets a drawing, not a broken picture", () => {
  assert.ok(fileExists(categoryImageSrc(categoryLabel(null))));
  assert.ok(fileExists(categoryImageSrc("something_new")));
});
