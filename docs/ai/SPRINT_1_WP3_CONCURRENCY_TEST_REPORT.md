# Sprint 1 — WP3.4: AI Concurrency Limiter Test Report

## Executed Test Commands & Actual Results

All test suites below were executed after completing WP3.4 implementation. Zero tests were skipped.

| Test Suite | Command | Actual Result |
| --- | --- | --- |
| WP3.4 AI Concurrency Limiter | `node -r ts-node/register tests/wp3ConcurrencyLimiter.test.js` | **12 passed, 0 failed** |
| WP3.3 Per-User Rate Limiting | `node -r ts-node/register tests/wp3RateLimit.test.js` | **9 passed, 0 failed** |
| WP3.2 Unified Retry & Streaming | `node -r ts-node/register tests/wp3RetryPolicy.test.js` | **16 passed, 0 failed** |
| WP2 Runtime Crash Fixes | `node -r ts-node/register tests/wp2RuntimeCrashFixes.test.js` | **17 passed, 0 failed** |
| WP1 Security Hardening | `node -r ts-node/register tests/wp1AiSecurityHardening.test.js` | **15 passed, 0 failed** |
| Production Readiness (incl. `AIWorker`) | `node tests/productionReadiness.test.js` | **12 passed, 0 failed** |
| Image Search Foundation | `npx ts-node tests/imageSearchSprint1.test.ts` | **9 passed, 0 failed** |

**Total**: **90 passed, 0 failed, 0 skipped**.

## WP3.4 Test Cases Verified (`tests/wp3ConcurrencyLimiter.test.js`)

- `C1`: Global concurrency cap enforced; immediate `429 ConcurrencyLimitError` on exhaustion; idempotent double-release never decrements below zero.
- `C2`: Per-user cap prevents one user from monopolizing global slots while other users succeed independently.
- `C3`: Workload-specific caps (`ai_image_gen` vs `ai_text`) enforced independently.
- `C4`: Permits reliably released after success, permanent provider error, timeout, and `AbortSignal` cancellation (`globalActive === 0` after each).
- `C5`: Retry attempts do not leak permits, and retry backoff does **not** hold concurrency permits idle (`activeDuringBackoff === 0`, reacquired on attempt 2).
- `C6`: Streaming holds its `ai_stream` permit until stream completion and does not double-acquire during pre-first-token retry (`globalActive === 1`).
- `C7`: Streaming client disconnect (`AbortSignal`) cancels upstream and releases the permit cleanly (`globalActive === 0`).
- `C8`: Normal `ExecutionPipeline` acquires strictly 1 permit (zero double-acquisition) and releases on completion.
- `C9`: `POST /ai/v1/writer/stream` rejects with HTTP `429` JSON (`CONCURRENCY_LIMIT_EXCEEDED`) + `Retry-After` header **before** flushing `text/event-stream` headers when concurrency slots are saturated.
- `C10`: Already-aborted `AbortSignal` throws `cancelled` without acquiring or leaking any concurrency permit.
- `C11`: Prompt-loading failure in `executeStream()` never leaks a concurrency permit (`globalActive === 0`).
- `C12`: `aiImageGenerationOrchestratorService` enforces `ai_image_gen` concurrency and releases permits cleanly on provider error.
