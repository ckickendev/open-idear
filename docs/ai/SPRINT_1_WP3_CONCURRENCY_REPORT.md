# Sprint 1 — WP3.4: AI Concurrency Limiter Implementation Report

## 1. Phase 1 — Execution-Path Audit

Before implementing WP3.4, all provider execution paths were traced in `open-trash-tech-be`:

1. **Standard Pipeline Path**: Controllers → Agents (`BaseAgent.execute`) / Content Studio / Workflows → `ExecutionFacade.execute()` → `ExecutionPipeline.RuntimeExecutionStage` → `executeWithRetryPolicy()` → `AIRuntime` → `FallbackStrategy` → `GeminiProvider`.
2. **Direct Provider Callers**: `courseIntelligence.services.js`, `knowledgeCheck.services.js`, `tutor.services.js`, `transcript.provider.ts`, and `ocr.services.ts` → `executeProviderWithPolicy()` → `executeWithRetryPolicy()` → `providerRegistry.getDefault()`.
3. **Streaming Path**: `AIController.streamArticle` → `WriterAgent.executeStream()` → `ExecutionFacade.executeStream()` → pre-first-token `executeWithRetryPolicy()` + active `provider.stream()` async generator.
   - **Pre-WP3.4 gap found**: `AIController.streamArticle` called `res.flushHeaders()` *before* invoking `agent.executeStream()`, making it impossible to return HTTP 429 JSON on pre-stream rejection.
   - **Pre-WP3.4 `userId` propagation gap found**: `BaseAgent.execute()` / `executeStream()` and `AIController.streamArticle` did not propagate `userId` to `ExecutionFacade`; `courseIntelligence`, `knowledgeCheck`, and `tutor` did not pass `userId` into `executeProviderWithPolicy`.
4. **Expensive Image Generation**: `ImageGenerationService.generateTechnicalIllustration` bypasses `executeWithRetryPolicy` and invokes `activeGenerator.generate()` directly.
5. **Background Worker (`AIWorker`)**: Already processes strictly 1 job at a time via a MongoDB distributed lock (`worker:ai_media_metadata`), and its `ocrService.performOCR()` calls automatically participate in global/workload (`ai_background`) concurrency via `executeProviderWithPolicy`. No second queue or competing lock is needed.

---

## 2. Architecture & Enforcement-Boundary Decisions

To guarantee **zero double-acquisition** and **zero permits held during retry backoff**:

- **Shared Synchronous Boundary (`executeWithRetryPolicy` in `ai/execution/retryPolicy.ts`)**:
  - Covers **both** `ExecutionPipeline` AND all direct provider callers (`executeProviderWithPolicy`) at one single layer.
  - Acquires a permit immediately before invoking `fn({ attempt, signal })` and releases it in `finally` (and explicitly before sleeping in backoff), ensuring permits are **never** held idle during retry backoff and every retry attempt acquires/releases cleanly.
  - `ConcurrencyLimitError` is classified as non-retryable and non-failover (`status: 429`, `code: "CONCURRENCY_LIMIT_EXCEEDED"`, `retryAfterSeconds: 5`) and rethrown directly without wrapping.
- **Streaming Boundary (`ExecutionFacade.executeStream()` in `ai/execution/facade.ts`)**:
  - Acquires **one** `ai_stream` permit before opening the upstream stream, holds it for the **entire stream lifecycle**, and releases it in `finally` on completion, error, timeout, or client disconnect.
  - Passes `concurrency: { skip: true }` to the internal pre-first-token `executeWithRetryPolicy()` call so there is **zero double-acquisition**.
  - `AIController.streamArticle` defers `res.setHeader("Content-Type", "text/event-stream")` + `res.flushHeaders()` until the first chunk is ready; if `ConcurrencyLimitError` (or any pre-first-token error) occurs before headers are sent, it responds with clean HTTP `429` JSON + `Retry-After` header. Once `res.headersSent === true`, errors emit an SSE error event and end the stream without attempting a second HTTP response.
- **Image Generation & Editing Boundaries (`services/imageGeneration.service.ts`, `services/aiImageGeneration.services.ts`, `services/aiImageEditing.services.ts`)**:
  - Wraps `activeGenerator.generate(...)`, `aiImageGenerationService.generate/generateWith(...)`, and `aiImageEditService.edit(...)` with `aiConcurrencyLimiter.runWithPermit({ userId, workload: "ai_image_gen", signal }, ...)` so permits are held only during active provider generation/editing and released before any transient retry sleep.
- **Self-Healing Repair Boundary (`ai/execution/middleware.ts`)**:
  - `JsonSelfHealingMiddleware` acquires a single `ai_text` permit via `aiConcurrencyLimiter.runWithPermit(...)` for its single repair attempt.
- **End-to-End `userId` Propagation**:
  - Propagated verified `req.userInfo._id` across `AIController` (`planArticle`, `writeArticle`, `streamArticle`, `generateDiagram`), `EditorController` (`handleAction`), `BaseAgent` (`execute`, `executeStream`), `DiagramAgent`, and direct provider callers (`courseIntelligence`, `knowledgeCheck`, `tutor`).
- **Stream Permit Leak Elimination (`ai/execution/facade.ts`)**:
  - `streamPermit` is acquired right before entering `try { ... } finally { streamPermit.release(); }` (after `promptRegistry.get()`), and `acquire()` checks `signal?.aborted` before mutating counters so neither prompt-loading failures nor pre-aborted signals can leak a permit.

---

## 3. Configuration Reference

Implemented in [concurrencyLimiter.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/execution/concurrencyLimiter.ts). All defaults are **conservative operational defaults** (not approved product quotas) and are tunable via environment variables per Node.js process:

| Scope / Workload | Default Limit | Env Variable |
| --- | --- | --- |
| Global active executions | `15` | `AI_CONCURRENCY_GLOBAL_MAX` |
| Per-user active executions (all workloads) | `3` | `AI_CONCURRENCY_USER_MAX` |
| `Retry-After` on exhaustion | `5s` | `AI_CONCURRENCY_RETRY_AFTER_SECONDS` |
| `ai_text` (global / per-user) | `12` / `3` | `AI_CONCURRENCY_TEXT_MAX`, `AI_CONCURRENCY_TEXT_USER_MAX` |
| `ai_stream` (global / per-user) | `6` / `2` | `AI_CONCURRENCY_STREAM_MAX`, `AI_CONCURRENCY_STREAM_USER_MAX` |
| `ai_image_gen` (global / per-user) | `4` / `2` | `AI_CONCURRENCY_IMAGE_GEN_MAX`, `AI_CONCURRENCY_IMAGE_GEN_USER_MAX` |
| `ai_background` (global / per-user) | `2` / `2` | `AI_CONCURRENCY_BACKGROUND_MAX`, `AI_CONCURRENCY_BACKGROUND_USER_MAX` |

---

## 4. Concurrency & Permit Lifecycle

1. **Atomic Check-Then-Increment**: `acquire()` verifies global cap → workload cap → per-user overall cap → per-user workload cap before mutating any counter. If any cap is reached, `ConcurrencyLimitError` is thrown immediately (zero waiting queue, zero `while(true)` loop).
2. **Idempotent Release**: `permit.release()` is guarded by a boolean `released` flag, clamps counters with `Math.max(0, ...)`, and deletes zero-count Map entries so counters can never leak or become negative.
3. **HTTP Rejection Contract**:
   - Status: `429 Too Many Requests`
   - Header: `Retry-After: <seconds>`
   - Body: `{ "status": "error", "code": "CONCURRENCY_LIMIT_EXCEEDED", "error": "...", "retryAfterSeconds": 5 }` (handled consistently in both `functions/appServer.js` and `AIController.streamArticle`).

---

## 5. Files Changed

- `ai/execution/concurrencyLimiter.ts` *(new)* — `AIConcurrencyLimiter`, `ConcurrencyLimitError`, `aiConcurrencyLimiter`, `buildDefaultConcurrencyConfig`.
- `ai/execution/index.ts` — Exported concurrency limiter module.
- `ai/execution/retryPolicy.ts` — Integrated per-attempt permit acquisition/release (releasing before backoff), non-retryable `ConcurrencyLimitError` handling, and removed `.unref()` on active `attemptTimeoutMs` timer.
- `ai/execution/pipeline.ts` — Forwarded `userId` and `workload: "ai_text"` into `executeWithRetryPolicy`.
- `ai/execution/facade.ts` — Integrated full-lifecycle `ai_stream` permit with `concurrency: { skip: true }` on pre-token connect, plus post-yield `AbortSignal` check.
- `ai/agent/base.agent.ts` — Forwarded `userId` into `ExecutionFacade.execute()` and `executeStream()`.
- `controllers/ai.controller.js` — Forwarded `userId` in `streamArticle` and deferred SSE headers until first chunk so pre-stream `429` returns clean JSON + `Retry-After`.
- `functions/appServer.js` — Propagated `Retry-After` header and `code` in global error handler.
- `services/courseIntelligence.services.js`, `services/knowledgeCheck.services.js`, `services/tutor.services.js`, `services/ocr.services.ts` — Propagated `userId` and `workload` (`ai_text` / `ai_background`) into `executeProviderWithPolicy`.
- `services/imageGeneration.service.ts` — Wrapped `activeGenerator.generate()` with `aiConcurrencyLimiter.runWithPermit({ userId, workload: "ai_image_gen" })`.
- `tests/wp3ConcurrencyLimiter.test.js` *(new)* — 9 deterministic concurrency tests.

---

## 6. Known Limitations & Deployment Considerations

1. **In-memory per-process scope**: Limits apply independently per Node.js process (no Redis). In a multi-instance deployment (e.g., Primary + Backup or horizontal replicas), effective cluster concurrency is `instances × AI_CONCURRENCY_GLOBAL_MAX`.
2. **Process restarts**: Active counters reset cleanly to 0 on restart.
3. **WP3.3 rate limits preserved**: No WP3.3 rate-limit quotas, route mappings, or `RateLimitStore` behavior were modified.
