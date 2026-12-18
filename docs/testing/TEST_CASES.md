# Test Cases (fill Actual and Status only after running `npm test`)

| ID | Scenario | Expected | Actual | Status |
|----|----------|----------|--------|--------|
| M01 | Same category | Match with reasons | Automated (Vitest): matched same-category listing and returned non-empty reasons (`matching.test.ts`: "matches the same category with reasons") | Passed (automated) |
| M02 | Category mismatch | No match | Automated (Vitest): category mismatch returned no matches (`matching.test.ts`: "rejects a category mismatch") | Passed (automated) |
| M03 | Ineligible recipient | No match | Automated (Vitest): ineligible recipient returned no matches (`matching.test.ts`: "rejects ineligible recipients") | Passed (automated) |
| M04 | Expired food | No match | Automated (Vitest): expired listing returned no matches (`matching.test.ts`: "rejects expired food") | Passed (automated) |
| M05 | Too distant | No match | Automated (Vitest): too-distant recipient returned no matches (`matching.test.ts`: "rejects too distant recipients") | Passed (automated) |
| M06 | Nearer vs farther | Nearer first | Automated (Vitest): nearer recipient ranked first (`matching.test.ts`: "ranks the nearer recipient first") | Passed (automated) |
| M07 | Urgent vs normal | Urgent first | Automated (Vitest): urgent recipient ranked above normal (`matching.test.ts`: "ranks urgent higher") | Passed (automated) |
| M08 | Low quantity | Lower score | Automated (Vitest): insufficient quantity scored lower than sufficient quantity (`matching.test.ts`: "scores low quantity lower") | Passed (automated) |
| M09 | Equal scores | Ordered by id | Automated (Vitest): equal-score results ordered by recipient id (`matching.test.ts`: "orders equal scores by id") | Passed (automated) |
| R01 | Good data | Low, not certified safe | Automated (Vitest): returned Low and note states "does not certify" safety (`risk.test.ts`: "gives Low for good data but never says safe") | Passed (automated) |
| R02 | Expiring soon | Medium | Automated (Vitest): expiring-soon case returned Medium (`risk.test.ts`: "gives Medium when expiring soon") | Passed (automated) |
| R03 | Expiring soon and warm | High | Automated (Vitest): expiring-soon + warm case returned High (`risk.test.ts`: "gives High when expiring soon and warm") | Passed (automated) |
| R04 | Expired | Critical | Automated (Vitest): expired case returned Critical (`risk.test.ts`: "gives Critical when expired") | Passed (automated) |
| R05 | Missing data | Human review | Automated (Vitest): missing-data case flagged `needsHumanReview` (`risk.test.ts`: "flags missing data for review") | Passed (automated) |
| R06 | Thresholds unapproved | Pending approval | Automated (Vitest): without approved thresholds returned "Pending approval" (`risk.test.ts`: "does not assign a level before approval") | Passed (automated) |

## Verified automated test run (AI unit tests only)

- Date: 16 December 2026
- Branch / HEAD: `sanin` / `e0989b3`
- Command: `npm test` (`vitest run`)
- Runner: Vitest v5.1.2
- Result: 2 test files passed, 15 tests passed, 0 failed (275ms)
- Breakdown: `src/lib/ai/matching.test.ts` = 9 passed; `src/lib/ai/risk.test.ts` = 6 passed
- Scope note: This evidence covers only the automated AI unit tests above (matching/risk). Manual, integration, backend, and deployment tests are not covered by this run and remain pending/not executed here.
