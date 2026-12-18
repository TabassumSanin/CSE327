import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Node's ESM resolver requires a file extension, but the TypeScript compiler
// rejects a ".ts" extension on an import path (TS5097) unless
// allowImportingTsExtensions is enabled, which it is not in this project.
// Teach the resolver to append ".ts" to extensionless relative specifiers so
// the same import works for both the compiler and the Node test runner.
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

const { CRITICAL_LEVEL, RISK_BANDS, levelForScore } = await import("./assessment");

/**
 * Focused classification-boundary tests for the Perishability Agent bands.
 *
 * The four bands are approved provisional project policy (Stage 4B.1 D2):
 * Low 0–33, Medium 34–66, High 67–84, Critical 85–100. Each score must map to
 * exactly one level.
 *
 * Run with: node --experimental-strip-types --test src/lib/assessment.test.ts
 */

const BOUNDARIES = [
  { score: 0, level: "low" },
  { score: 33, level: "low" },
  { score: 34, level: "medium" },
  { score: 66, level: "medium" },
  { score: 67, level: "high" },
  { score: 84, level: "high" },
  { score: 85, level: "critical" },
  { score: 100, level: "critical" },
] as const;

test("score boundaries map to the approved D2 band", () => {
  for (const { score, level } of BOUNDARIES) {
    assert.equal(levelForScore(score), level, `score ${score} should map to ${level}`);
  }
});

test("representative values inside each band map correctly", () => {
  assert.equal(levelForScore(16), "low");
  assert.equal(levelForScore(50), "medium");
  assert.equal(levelForScore(75), "high");
  assert.equal(levelForScore(92), "critical");
});

test("84 is the highest High score and 85 is the lowest Critical score", () => {
  assert.equal(levelForScore(84), "high");
  assert.equal(levelForScore(85), "critical");
});

test("every score from 0 to 100 maps to exactly one approved level", () => {
  const approved = new Set(["low", "medium", "high", "critical"]);
  for (let score = 0; score <= 100; score += 1) {
    const level = levelForScore(score);
    assert.ok(approved.has(level), `score ${score} produced unapproved level ${level}`);
  }
});

test("the band table exposes the four approved levels with their ranges", () => {
  assert.equal(RISK_BANDS.length, 4);
  assert.deepEqual(
    RISK_BANDS.map((band) => band.level),
    ["low", "medium", "high", "critical"]
  );
  assert.deepEqual(
    RISK_BANDS.map((band) => band.range),
    ["0 – 33", "34 – 66", "67 – 84", "85 – 100"]
  );
});

test("the Critical band matches the approved range and is part of the table", () => {
  assert.equal(CRITICAL_LEVEL.level, "critical");
  assert.equal(CRITICAL_LEVEL.label, "Critical");
  assert.equal(CRITICAL_LEVEL.range, "85 – 100");
  assert.equal(RISK_BANDS[3], CRITICAL_LEVEL);
});
