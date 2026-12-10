# OpenIdear Sprint 3 — WP5.1A Test Report

**Execution Date**: 2026-12-10  
**Mode**: Offline deterministic tests with mocked providers (zero live Gemini API calls, zero MongoDB writes)

---

## 1. Aggregate Results

| Layer | Suites | Passed | Assertions | Failures | Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Backend (`open-trash-tech-be`)** | 19 | **19** | **180** | 0 | Includes new `sprint3Wp51aCanonicalContracts.test.js` (9/9) + all 18 Sprint 1–3 suites |
| **Frontend (`open-trash-tech`)** | 8 | **8** | **70** | 0 | Zero frontend source changes in WP5.1A; all Sprint 2–3 regressions green |
| **Backend TypeScript (WP5.1A files)** | 1 | **1** | 0 WP5.1A errors | 0 | `ai/agent/canonical/*`, `types.ts`, `base.agent.ts`, `publishingEngine.ts`, `growthEngine.ts` clean under `exactOptionalPropertyTypes: true` |
| **Frontend TypeScript (`tsc`)** | 1 | **1** | 0 errors | 0 | `npx tsc --noEmit --skipLibCheck` exited `0` |
| **Combined Automated Tests** | **27** | **27** | **250** | **0** | All gates green |

---

## 2. WP5.1A New Test Suite (`tests/sprint3Wp51aCanonicalContracts.test.js` — 9/9 PASSED)

Command:
```bash
cd /Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be
node -r ts-node/register tests/sprint3Wp51aCanonicalContracts.test.js
```

Verified:
1. `createExecutionContext` builds frozen context, normalizes locale (`VI` → `vi`), maps to `AgentOptions`, and strips `AbortSignal` and raw `brandVoice` in `toSerializableExecutionContext()`.
2. `createExecutionContext` rejects malformed `userId`, `articleId`, array `brandVoice`, numeric `brandVoiceId`, and treats `{}` as unselected.
3. Canonical Planner, Outline (`targetAudience: string[]`), Writer (rich `html` + `markdown`), and Publisher (`requiresHumanApproval: true`, `published: false`) schemas validate valid payloads and reject invalid ones (including rejecting `published: true` on `CanonicalPublisherOutputSchema` and empty `targetAudience: []`).
4. Compatibility adapters (`adaptContentOutlineToLegacyPlannerOutline`, `adaptContentOutlineToPublisherPlan`, `adaptWriterOutputToCanonical`, `buildCanonicalPublisherOutput`) preserve all fields without silent loss and never overwrite authoritative rich HTML.
5. `PublisherOrchestrator.createContext()` and `execute()` preserve explicit `brandVoice`, `brandVoiceId`, verified `userId`, `articleId`, `locale`, and `AbortSignal` across Planner, Writer, and SEO stages.
6. `PublisherPipelineWorkflow.execute()` forwards verified `userId`, explicit `brandVoice`, `brandVoiceId`, `locale`, `articleId`, `featureId`, and `AbortSignal` to both `PlannerAgent` and `WriterAgent`.
7. `PublishingEngine` and `GrowthEngine` forward `context.userId`, `context.postId`, and `context.signal` to `PublishTaskAgent`/`GrowthTaskAgent` → `ExecutionFacade` with zero implicit default BrandVoice.
8. Cross-user `brandVoiceId` and unauthenticated `brandVoiceId` access remain rejected (`403`) via `BrandVoiceService.resolveExplicitBrandVoice`.
9. Interleaved concurrent executions on a shared `PublisherPipelineWorkflow` isolate `userId`, `brandVoice`, `locale`, and `requestId` with zero cross-contamination.

---

## 3. Regression Suites

### Backend (`open-trash-tech-be`) — 18/18 Regressions Passed (171/171 Assertions)
- `sprint3Phase0WriterConcurrency.test.js`: 5/5
- `sprint2P1ContentStudioOutlineContract.test.js`: 8/8
- `sprint2P0SecurityRemediation.test.js`: 8/8
- `wp41aSecurityHotfix.test.js`: 10/10
- `wp41bContentInventory.test.js`: 8/8
- `wp42PromptGovernance.test.js`: 11/11
- `wp43StudioEditorHandoff.test.js`: 11/11
- `wp1AiSecurityHardening.test.js`: 15/15
- `wp2RuntimeCrashFixes.test.js`: 17/17
- `wp3RetryPolicy.test.js`: 16/16
- `wp3RateLimit.test.js`: 9/9
- `wp3ConcurrencyLimiter.test.js`: 12/12
- `wp3SecondaryPathHardening.test.js`: 6/6
- `adminAuthorization.test.js`: 9/9
- `productionReadiness.test.js`: 12/12
- `collections.test.ts`: 4/4
- `articleVersioning.test.ts` (offline unit block, `MONGO_URL= MONGO_URI= MONGODB_URI=`): 3/3
- `bilingualPost.test.ts` (offline unit block, `MONGO_URL= MONGO_URI= MONGODB_URI=`): 7/7

### Frontend (`open-trash-tech`) — 8/8 Regressions Passed (70/70 Assertions)
- `sprint3Phase0Cleanup.test.ts`: 8/8
- `s2P1CanonicalArticleRendering.test.ts`: 8/8
- `s2P0HtmlSanitization.test.ts`: 12/12
- `wp43StudioEditorHandoff.test.ts`: 6/6
- `npm run test:editor`: 7/7
- `npm run test:sprint5`: 14/14
- `npm run test:bilingual`: 6/6
- `npm run test:multilingual-ai`: 9/9

---

## 4. Skipped Tests & Reasons

- Live MongoDB write blocks in `tests/articleVersioning.test.ts` and `tests/bilingualPost.test.ts` were intentionally skipped via empty Mongo env vars (`MONGO_URL= MONGO_URI= MONGODB_URI=`) so no database records were modified.
- Zero live Gemini or external AI provider calls were executed.
