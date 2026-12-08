# Phase 1: Project Audit & AI Requirements (Member 3 - Shajuti)

## 1. Repository & Branch Audit
- **Active Working Branch:** `shajuti` (synced with `main`)
- **Existing Codebase:** Next.js 15 + TypeScript frontend (`src/app`, `src/components`, `src/data`, `src/lib`, `src/types`).
- **Existing Documentation:** `docs/`, `tech_arcitechture.md`, `todo.md`, `uml-diagrams.html`, `visualmap.md`.
- **Current Implementation Status:** Frontend UI and mock data are present; FastAPI backend and AI services are yet to be integrated.

## 2. Assigned Responsibilities (AI, QA & Deployment Lead)
1. **Donor-Recipient Matching Engine:** Match surplus food listings with eligible recipients based on food category, available vs. required quantity, distance, expiry time, and urgency level.
2. **Compatibility Scoring & Explanations:** Generate a configurable compatibility score for candidate recipients along with clear, factual explanations (without automatically reserving food).
3. **Food Perishability & Quality-Risk Assessment:** Assess risk levels (`Low`, `Medium`, `High`, `Critical`) using configurable thresholds, flag uncertain cases for human review, and never auto-certify food as safe.
4. **Testing & CI/CD:** Write unit/integration tests for matching and risk assessment, maintain GitHub Actions workflows, and prepare deployment documentation.

## 3. Next Steps (Phase 2 Preparation)
- Inspect `docs/srs/` and `docs/database/` files to confirm approved data schemas.
- Review `src/data` and `src/types` to align AI input/output contracts with existing frontend structures.