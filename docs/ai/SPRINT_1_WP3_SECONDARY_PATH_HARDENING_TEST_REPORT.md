# Sprint 1 — WP3.4 Follow-up: Secondary Provider Path Hardening Test Report

## Executed Test Commands & Actual Results

All test suites were executed after completing the secondary-path hardening changes. Zero tests were skipped.

| Test Suite | Command | Actual Result |
| --- | --- | --- |
| WP3.4 Secondary Path Hardening | `node -r ts-node/register tests/wp3SecondaryPathHardening.test.js` | **6 passed, 0 failed** |
| WP3.4 AI Concurrency Limiter | `node -r ts-node/register tests/wp3ConcurrencyLimiter.test.js` | **12 passed, 0 failed** |
| WP3.3 Per-User Rate Limiting | `node -r ts-node/register tests/wp3RateLimit.test.js` | **9 passed, 0 failed** |
| WP3.2 Unified Retry & Streaming | `node -r ts-node/register tests/wp3RetryPolicy.test.js` | **16 passed, 0 failed** |
| WP2 Runtime Crash Fixes | `node -r ts-node/register tests/wp2RuntimeCrashFixes.test.js` | **17 passed, 0 failed** |
| WP1 Security Hardening | `node -r ts-node/register tests/wp1AiSecurityHardening.test.js` | **15 passed, 0 failed** |
| Production Readiness (incl. `AIWorker`) | `node tests/productionReadiness.test.js` | **12 passed, 0 failed** |
| Image Search Foundation | `npx ts-node tests/imageSearchSprint1.test.ts` | **9 passed, 0 failed** |

**Total**: **96 passed, 0 failed, 0 skipped**.

## Secondary-Path Hardening Cases Verified (`tests/wp3SecondaryPathHardening.test.js`)

- `SP1`: Content Studio (`brief`, `outline`, `idea`) does **not** invoke `fallbackDirectGeneration()` on `ConcurrencyLimitError` (0 direct calls; rethrows `429 ConcurrencyLimitError`).
- `SP2`: Content Studio does **not** invoke `fallbackDirectGeneration()` on `quota_exceeded`, `auth_error`, or `cancelled`.
- `SP3`: Content Studio eligible transient failure (503) executes fallback through governed `executeProviderWithPolicy` (enforces retry policy, acquires strictly 1 `ai_text` permit with propagated `userId`, releases cleanly).
- `SP4`: Secondary direct callers (`contentAnalyzer`, `imagePlannerPlugin`, `AIMermaidGeneratorService`, `aiSemanticSearchService`, `aiSuggestionService`) acquire strictly 1 permit with zero double-acquisition, propagate `userId` for user-facing calls, and do not invent `userId` for internal calls.
- `SP5`: `AIImagePlannerService` treats default `"system"` as internal (`byUser` remains `{}` — no fake user bucket) while respecting global concurrency.
- `SP6`: `aiSemanticSearchService.expandQuery` rethrows `ConcurrencyLimitError` (`429`) when concurrency is saturated instead of silently falling back.
