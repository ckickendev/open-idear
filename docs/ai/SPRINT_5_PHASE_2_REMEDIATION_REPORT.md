# OpenIdear AI Content Engine — Sprint 5 Phase 2 Remediation Report

**Date**: 2026-12-14  
**Scope**: Focused remediations applied during Sprint 5 Phase 2 verification for verified defects in Sprint 5 Phase 1 code.

---

## Summary of Remediated Defects

| ID | Severity | Component | Root Cause | Fix Applied | Verification |
|---|---|---|---|---|---|
| **S5-P2-01** | **P1** | `workflowJobProcessor.ts`, `contentGeneration.orchestrator.ts` | `shutdown()` aborted active controllers with a generic `Error("Server shutting down")`. `ContentGenerationOrchestrator` caught the abort and called `svc.cancelJob()`, permanently transitioning the job to terminal `cancelled` (`retryable: false`) before `shutdown()` could release the lease to `pending`. | Tagged shutdown abort reason with `{ code: "INTERRUPTED_BY_SHUTDOWN" }`. Updated both `catch` blocks in `ContentGenerationOrchestrator` to call `svc.releaseLeaseForShutdown()` on shutdown aborts (preserving terminal `cancelJob()` for user/client disconnects). Allowed `shutdown()` to release leases for both real MongoDB (`readyState === 1`) and injected test models. | `sprint5Phase2ProductionReadiness.test.js` Test #2 (PASS) |
| **S5-P2-02** | **P1** | `middlewares/aiRateLimit.middleware.js` | `InMemorySlidingWindowStore._evictIfNeeded()` evicted the oldest inserted active bucket when `size > maxBuckets` (allowing quota-reset bypass via high-cardinality flooding) and pruned all buckets using the incoming request's `windowMs` (allowing 60s `ai_text` requests to prematurely clear 10-minute `ai_image_gen` buckets). | Stored `{ timestamps, windowMs }` per bucket. Updated pruning to expire each bucket strictly against its own `windowMs`. Removed active-bucket eviction entirely; when all `maxBuckets` slots hold active unexpired buckets, new unseen keys fail closed (`allowed: false`, `capacityExhausted: true`, `retryAfterSeconds >= 1`). | `sprint5Phase2ProductionReadiness.test.js` Test #6 + `wp3RateLimit.test.js` (PASS) |
| **S5-P2-03** | **P1** | `workflowJobProcessor.ts`, `services/aiWorker.js` | Both `WorkflowJobProcessor.shutdown()` and `AIWorker.stop()` called `.unref()` on their bounded wait timer. Once the HTTP server closed, the event loop had no remaining ref'd handles and Node.js could exit with code `0` *before* the bounded wait expired and *before* `releaseLeaseForShutdown()` / `releaseJobLease()` executed. | Removed `if (timerHandle.unref) timerHandle.unref()` in `WorkflowJobProcessor.shutdown()` and `if (timeoutHandle.unref) timeoutHandle.unref()` in `AIWorker.stop()`. Both timers are already unconditionally cleared in `finally` blocks, so removing `.unref()` prevents premature exit without risking hung processes. | `sprint5Phase2ProductionReadiness.test.js` Test #2 (PASS) |
| **S5-P2-04** | **P2** | `ai/provider/gemini.provider.ts` | `generate()`, `generateJSON()`, and `stream()` used `options.signal?.throwIfAborted()`, which throws the raw `signal.reason`. When callers abort with a custom `Error` (e.g. `new Error("Client disconnected mid-flight")`), `_normalizeError()` misclassified it as `unknown`/`model_error` instead of non-retryable `AIError("cancelled")`. | Added private `_throwIfAborted(signal)` helper throwing `new AIError("Request cancelled by caller.", "cancelled", false, signal.reason)` and invoked it pre-call, post-await, and in `catch` blocks across `generate()`, `generateJSON()`, and `stream()`. | `sprint5Phase2ProductionReadiness.test.js` Test #7 + `wp3RetryPolicy.test.js` (PASS) |

---

## Modified Files (Phase 2 Remediations Only)

1. `open-trash-tech-be/ai/workflow/workflowJobProcessor.ts` (`S5-P2-01`, `S5-P2-03`)
2. `open-trash-tech-be/ai/workflow/contentGeneration.orchestrator.ts` (`S5-P2-01`)
3. `open-trash-tech-be/services/aiWorker.js` (`S5-P2-03`)
4. `open-trash-tech-be/middlewares/aiRateLimit.middleware.js` (`S5-P2-02`)
5. `open-trash-tech-be/ai/provider/gemini.provider.ts` (`S5-P2-04`)

## New Verification Test Suites Added

1. `open-trash-tech-be/tests/sprint5Phase2ProductionReadiness.test.js` (9 focused backend verification tests covering WP5.1–WP5.6 and `S5-P2-01`..`S5-P2-04`)
2. `open-trash-tech/src/lib/api/__tests__/sprint5Phase2FrontendReliability.test.ts` (4 focused frontend verification tests covering WP5.7 Axios retry/timeout/Retry-After and EditorShell dirty-state guard)
