# OpenIdear AI Content Engine — Sprint 6 Phase 1 Controlled Pilot Report

**Date**: 2026-12-14  
**Pilot Execution Status**: **NOT STARTED (Blocked on WP6.1–WP6.5 Deployment & Smoke Gate)**

> Per Sprint 6 execution rules: *"Complete deployment readiness before deploying. ... Do not hide failed or incomplete pilot scenarios."*  
> Zero live pilot articles have been generated yet. This report records the pre-execution baseline and the exact 6-scenario controlled pilot plan (5–10 articles, human-approval-only, zero auto-publishing) to be executed immediately once deployment and smoke checks pass.

---

## 1. Pilot Summary Counts (Current State)

| Metric | Count |
|---|---|
| Target Pilot Size | 5–10 articles |
| Articles Executed | **0** (pending deployment) |
| Successful Workflows | **0** |
| Failed Workflows | **0** |
| Resumed Workflows | **0** |
| Human-Approved Publications | **0** |
| Auto-Published Articles (Must Remain 0) | **0** |

---

## 2. Controlled Pilot Scenario Matrix (Ready for Execution)

| Scenario | Scope | Verification Criteria | Status |
|---|---|---|---|
| **A — Basic Generation** | Brief → Outline → Article (Research/FactCheck/AEO off) → Draft → Manual Edit → Human Publish | Rich HTML, Markdown, SEO, hero preserved; remains `published: false` until explicit human publish; public API strips `aiContext` | **PENDING** |
| **B — Research-Enabled Generation** | `enableResearch: true` | Sources retrieved via `SafeWebFetcher`; provenance preserved; unsupported claims never marked `supported` | **PENDING** |
| **C — FactCheck** | `enableResearch: true`, `enableFactCheck: true` | All 5 classifications (`supported`, `contradicted`, `insufficient_evidence`, `conflicting`, `not_verifiable`) visible in Editor; suggestions never auto-mutate HTML | **PENDING** |
| **D — AEO** | `enableResearch: true`, `enableFactCheck: true`, `enableAEO: true` | Score, assessed & unassessed dimensions, and advisory revisions visible; AEO never overrides FactCheck | **PENDING** |
| **E — Workflow Recovery** | Start workflow → controlled interrupt → resume from latest checkpoint | Completed stages not repeated; single worker ownership via `lockToken`/`checkpointSeq`; draft remains `published: false` | **PENDING** |
| **F — Partial Failure** | Provider unavailable, search unavailable, insufficient evidence, invalid FactCheck/AEO, user cancellation, network drop | Accurate error states surfaced in backend & UI; zero fabricated/mock fallback outputs | **PENDING** |

---

## 3. Active Stop Conditions (WP6.8)

Pilot execution must pause immediately if any of the following is observed:
1. More than one active AI control-plane node processing workflows concurrently.
2. Unauthorized access to private AI reports or public API exposing `aiContext`.
3. Duplicate workflow execution or stale worker overwriting a newer checkpoint.
4. Job cancellation overwritten by late completion or persistent lease corruption.
5. Unexpected repeated provider requests / cost amplification.
6. Database instability affecting article persistence.
7. Any generated content published without explicit human approval.
