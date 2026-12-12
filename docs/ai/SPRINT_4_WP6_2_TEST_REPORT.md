# Sprint 4 WP6.2 — Research Grounding & Evidence Contracts Test Report

**Date**: 2026-12-10  
**Runtime**: Node.js `v23.6.1` (macOS)  
**Test Mode**: Strictly offline deterministic tests (`0` live websites, `0` live Gemini API calls, `0` MongoDB writes).

---

## 1. WP6.2 Dedicated Test Suite (`tests/sprint4Wp62ResearchGrounding.test.js`)

Command:
```bash
cd open-trash-tech-be && node -r ts-node/register tests/sprint4Wp62ResearchGrounding.test.js
```

Result: **16 PASSED, 0 FAILED**

| # | Scenario | Result |
| :---: | :--- | :---: |
| 1 | Valid source references pass deterministic validation with usable evidence snippet | PASS |
| 2 | Fabricated `sourceIds` are stripped on normalization and rejected by report validation | PASS |
| 3 | Missing source references downgrade `"supported"` claims to `"unverified"` and fail direct `"supported"` validation | PASS |
| 4 | Failed retrieval reference downgrades `"supported"` to `"unverified"` without treating failure as refutation | PASS |
| 5 | Title and URL alone (empty `extractedContent` & `snippet`) cannot support a claim | PASS |
| 6 | `"inferred"` findings with valid usable sources are preserved; `"inferred"` without usable sources downgrade to `"unverified"` | PASS |
| 7 | `"unverified"` claims are preserved cleanly with optional `uncertaintyNote` | PASS |
| 8 | `"conflicting"` evidence is preserved explicitly without collapsing to one side | PASS |
| 9 | Duplicate or malformed `findingIds` are rejected deterministically | PASS |
| 10 | Invalid source metadata (duplicate `sourceId`, unsafe protocol `file://`, missing fields) is rejected | PASS |
| 11 | Prompt injection directives inside evidence snippets are neutralized before Writer prompt interpolation | PASS |
| 12 | `WriterAgent` formats all 4 finding classifications into grounded directives without duplicating when already injected | PASS |
| 13 | Legacy `WriterAgent` calls without `researchReport` preserve exact backward compatibility | PASS |
| 14 | Extended WP6.2 `ResearchReport` (snippets, notes, `validationSummary`) persists and restores cleanly in `AIJob` checkpoint `v1` | PASS |
| 15 | `128 KB` `ResearchReport` cap and `256 KB` `AIJob` checkpoint size boundary are strictly enforced | PASS |
| 16 | End-to-end `ResearchAgent` `validationSummary` + `ContentGenerationOrchestrator` checkpoint recovery skips duplicate research (`published: false`) | PASS |

---

## 2. Full Sprint 1–4 Regression Matrix

### 2.1 Backend Suites (`open-trash-tech-be`) — **26 / 26 PASSED (`0` failed)**

| Suite | Status |
| :--- | :---: |
| `tests/wp1AiSecurityHardening.test.js` | PASS (15/15) |
| `tests/wp2RuntimeCrashFixes.test.js` | PASS |
| `tests/wp3RetryPolicy.test.js` | PASS |
| `tests/wp3RateLimit.test.js` | PASS |
| `tests/wp3ConcurrencyLimiter.test.js` | PASS |
| `tests/wp3SecondaryPathHardening.test.js` | PASS |
| `tests/adminAuthorization.test.js` | PASS |
| `tests/productionReadiness.test.js` | PASS |
| `tests/imageSearchSprint1.test.js` | PASS |
| `tests/deletePostForever.test.js` | PASS |
| `tests/wp41aSecurityHotfix.test.js` | PASS |
| `tests/wp41bContentInventory.test.js` | PASS |
| `tests/wp42PromptGovernance.test.js` | PASS |
| `tests/wp43StudioEditorBackend.test.js` | PASS |
| `tests/p0SecurityRemediation.test.js` | PASS |
| `tests/p1RemediationBackend.test.js` | PASS |
| `tests/sprint3Phase0WriterConcurrency.test.js` | PASS |
| `tests/sprint3Wp51aCanonicalContracts.test.js` | PASS |
| `tests/sprint3Wp51bAgentUnification.test.js` | PASS |
| `tests/sprint3Wp51cPublishingUnification.test.js` | PASS |
| `tests/sprint3Wp51dCheckpoints.test.js` | PASS |
| `tests/sprint4Wp61ResearchAgent.test.js` | PASS (6/6) |
| `tests/sprint4Wp61TransportSocket.test.js` | PASS (6/6) |
| `tests/sprint4Wp62ResearchGrounding.test.js` | PASS (16/16) |
| `tests/articleVersioning.test.ts` (offline, `MONGO_URL=`) | PASS (3/3) |
| `tests/bilingualPost.test.ts` (offline, `MONGO_URL=`) | PASS (7/7) |

### 2.2 TypeScript & Frontend Regression (`open-trash-tech`)
- Backend `npx tsc --noEmit --skipLibCheck`: **0 errors** across all WP6.2 files (`ai/research/*`, `ai/agent/research.agent.ts`, `ai/agent/writer.agent.ts`, `ai/workflow/contentGeneration.orchestrator.ts`, `ai/workflow/workflowCheckpoint.schema.ts`).
- Frontend `npx tsc --noEmit --skipLibCheck`: **Exit 0** (zero errors).
- Core Frontend Suites: **5 / 5 PASSED (45/45 assertions, 0 failed)**:
  - `s2P0HtmlSanitization.test.ts`: 12/12 PASSED
  - `s2P1CanonicalArticleRendering.test.ts`: 8/8 PASSED
  - `wp43StudioEditorHandoff.test.ts`: 6/6 PASSED
  - `sprint3Phase0Cleanup.test.ts`: 8/8 PASSED
  - `schemaBuilders.test.ts`: 11/11 PASSED

---

## 3. Final WP6.2 Gate Decision

**Gate Decision: GO**

All WP6.2 canonical evidence contracts, deterministic zero-LLM validation rules, prompt-injection mitigations, `WriterAgent` 4-classification grounding integration, and `AIJob` checkpoint compatibility requirements are implemented and verified green with zero regressions. Stopped at the WP6.2 gate — WP6.3 (`FactCheckAgent`) has **not** started.
