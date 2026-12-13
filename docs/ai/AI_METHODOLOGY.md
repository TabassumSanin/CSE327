# AI Methodology (Member 3)

## Matching (src/lib/ai/matching.ts)
Rule-based weighted scoring, not a trained model.
1. Filter: expired/invalid listing, ineligible, wrong category, over 20 km.
2. Score (0-100): quantity 35 + distance 35 + urgency 30.
3. Return ranked suggestions with reasons. Nothing is reserved automatically.

## Risk assessment (src/lib/ai/risk.ts)
Points: missing expiry 40, expired 90, expires within 6 h 35, unknown temperature 20,
temperature between 5 and 60 C 35, spoilage signs 90. Maximum 100.

## Status and limitations
- Weights, distance limit, risk points and D2 thresholds are proposed, pending team approval.
- No image analysis. No smell or contamination detection.
- Advisory only; never certifies food as safe.
- Not yet connected to the backend or UI.
