# Sprint 1 — WP3.1: Retry, Rate-Limit, and Concurrency Architecture Audit

> **Scope**: Inspection and documentation only. Zero application source files were modified during WP3.1. All findings are verified directly against current source code in `open-trash-tech-be`.

---

## 1. Executive Summary

OpenIdear's AI backend currently suffers from **multi-layer nested retry amplification**, **unscoped global throttling**, and **missing concurrency bounds** on expensive AI endpoints:

1. **Severe Retry Amplification (24× to 48× per single HTTP request)**:
   - A single call to `aiExecutionFacade.execute()` loops in `ExecutionPipeline` (2–3 attempts) → `AIRuntime` → `FallbackStrategy` (1..N registered providers) → `GeminiProvider` model-fallback chain (**4 candidate models**) → `GeminiProvider.withRetry()` (**3 attempts per model**).
   - For `planner`/`writer`/`editor`/`content_studio` (`maxAttempts = 2`): **2 × 4 × 3 = 24** Gemini SDK calls (+12 = **36** if `JsonSelfHealingMiddleware` runs).
   - For `publishing`/`growth` (`maxAttempts = 3`): **3 × 4 × 3 = 36** Gemini SDK calls (+12 = **48** if `JsonSelfHealingMiddleware` runs).
2. **Broken Non-Retryable Short-Circuiting in `GeminiProvider`**:
   - In `GeminiProvider.generate()` and `generateJSON()`, the candidate-model fallback loop catches *all* non-cancellation errors (including `400`, `parse_error`, `quota_exceeded`), meaning even permanent client/schema errors still try all 4 models.
   - `GeminiProvider._normalizeError()` does not parse or propagate `Retry-After` headers.
3. **Unscoped Global `ProactiveRateLimiter` (5 RPM across ALL users)**:
   - `ai/execution/rateLimiter.ts` enforces a single global `5` requests/minute sliding window (`RATE_LIMITS.maxRunsPerMinute = 5`) across *all* users combined, and suspends callers in a `while (true)` sleep loop without `AbortSignal` support or queue bounds (one user sending 6 requests stalls every other user in the entire system).
4. **Streaming & Direct Provider Gaps**:
   - `aiExecutionFacade.executeStream()` bypasses `ExecutionPipeline`, `RateLimiterMiddleware`, and timeouts completely. `GeminiProvider.stream()` fails over across 4 candidate models on connect errors (safe before first token), and properly stops after iteration begins, though it has no `AbortSignal`-aware connect timeout or per-user rate/concurrency guard.
5. **Inconsistent Per-User Rate Limiting & Missing Concurrency Limits**:
   - Only `mediaSearchLimiter` (60/min/user) and `ImageGenerationService` (20/10min/user in-memory) enforce per-user limits.
   - General LLM routes (`/ai/v1/planner`, `/ai/v1/writer`, `/ai/v1/writer/stream`, `/ai/v1/publisher*`, `/ai/v1/content-studio/*`, `/api/editor/action`) rely solely on the global Express IP limiter (1,000 req / 15 min in prod) + the broken global 5 RPM `ProactiveRateLimiter`.
   - No global or per-user concurrency caps exist for synchronous LLM HTTP requests, streaming, or Publisher pipelines (only `ImageSearchService.batchSearchImages` bounds concurrency to 2, and `AIWorker` processes 1 background job at a time via a MongoDB distributed lock).

---

## 2. Complete Retry Inventory

| Component | Source Location | Retry Implementation | Max Attempts | Nested Retry? | Retryable Errors | Timeout | Recommendation |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **ExecutionPipeline** (`RuntimeExecutionStage`) | `ai/execution/pipeline.ts:88-193` | `while (attempt < maxAttempts)` loop with exponential backoff (no jitter, no `Retry-After`), plus secondary provider loop (note: does not actually pass `providerId` into `aiRuntime`) | `2` (`planner`, `writer`, `editor`, `content_studio`) or `3` (`publishing`, `growth`) per provider | **Yes** — wraps `AIRuntime` → `FallbackStrategy` → `GeminiProvider` | `AIError.retryable`, timeout message, `status === 429`, `status >= 500` | `policy.timeoutMs` (`45s` or `120s` per attempt) | **Consolidate** — make `ExecutionPipeline` (via shared retry policy) the single authoritative retry layer for facade calls; disable/remove inner `GeminiProvider.withRetry()` when invoked by pipeline (or vice versa, see §4) |
| **GeminiProvider** (`generate`, `generateJSON`) | `ai/provider/gemini.provider.ts:101-221, 472-508` | Outer loop over 4 candidate models (`MODEL_FALLBACK_CHAIN`) × inner `withRetry()` with exponential backoff + 200ms jitter | `4 models × 3 attempts = 12` per single call | **Yes** — called inside `ExecutionPipeline` & `FallbackStrategy` | `rate_limited`, `service_unavailable`, `network`, `timeout` (but outer model loop retries *everything* except `cancelled`) | None natively (relies on caller `AbortSignal`) | **Consolidate** — stop looping all 4 models on permanent 4xx/`parse_error`; accept `maxAttempts` / `disableRetry` option or delegate retry authority to one unified policy; parse `Retry-After` |
| **GeminiProvider** (`stream`) | `ai/provider/gemini.provider.ts:237-308` | Outer loop over 4 candidate models on initial `generateContentStream()` connect failure only; does **not** retry after first chunk | `4 models × 1 connect attempt` (0 mid-stream retries) | No (bypasses `ExecutionPipeline`) | Any non-cancelled connect error (even 400) | None natively | **Keep pre-first-token safety, refine** — only fail over on retryable/model-unavailable connect errors; never retry after first token yielded; enforce connect timeout & `AbortSignal` |
| **FallbackStrategy** | `ai/provider/fallback.strategy.ts:22-48` | Loops over all `providerRegistry.list()` IDs sequentially | `N` registered providers (currently `1`: `"gemini"`) | **Yes** — duplicates `ExecutionPipeline`'s own fallback provider check (`pipeline.ts:156-165`) | Catches *all* errors (including `cancelled` and `400`!) | None | **Consolidate** — stop failing over on `cancelled` or non-retryable 4xx; remove duplicate fallback loop in `ExecutionPipeline` |
| **JsonSelfHealingMiddleware** | `ai/execution/middleware.ts:156-219` | `onError` hook calls `aiRuntime.executeRequest()` once with repair prompt | `1` self-healing call | **Yes** — invokes `aiRuntime` which triggers 12× `GeminiProvider` attempts | `AIError` with `code === "parse_error"` when `schema` is present | `context.policy.timeoutMs` | **Keep (semantic repair)** — valid distinct concern (schema repair), but must run through single-attempt provider call so 1 repair = 1 call, not 12 |
| **RetryMiddleware** | `ai/execution/middleware.ts:225-274` | `onError` hook sleeps `2s * 2^attempt` and calls `aiRuntime.executeRequest()` | `2` attempts | **Yes** (if attached; currently NOT attached in `ExecutionFacade.defaultPipeline`) | Error message contains `"429"` or `"rate limit"` | `context.policy.timeoutMs` | **Remove / Deprecate** — redundant with unified retry layer; risks re-introducing nested retries if ever attached |
| **BaseAgent & Subclasses** (`PlannerAgent`, `WriterAgent`, `CopilotAgent`, `DiagramAgent`, `Publisher*Agent`, `ContentStudio*`) | `ai/agent/base.agent.ts`, `ai/content-studio/*` | None of their own — delegate to `aiExecutionFacade.execute()` / `executeStream()` | Delegates to facade | Indirectly via facade | Delegates to facade | Delegates to facade | **Keep** — clean delegation |
| **CourseIntelligence / KnowledgeCheck / Tutor / Transcript / OCR** | `services/courseIntelligence.services.js`, `knowledgeCheck.services.js`, `tutor.services.js`, `ai/course-intelligence/transcript.provider.ts`, `services/ocr.services.ts` | Call `providerRegistry.getDefault().generateJSON()` or `.generate()` directly (bypassing `ExecutionFacade`) | `4 models × 3 attempts = 12` (via `GeminiProvider`) | No outer retry | Same as `GeminiProvider` | `15s` on OCR image download (`axios`); none on LLM call | **Consolidate** — route through unified retry policy & timeout wrapper so direct provider callers get bounded attempts and timeouts |
| **ImageGenerationService** (`generateTechnicalIllustration`) | `services/imageGeneration.service.ts:370-405` | `while (attempts < 2)` transient retry loop | `2` (initial + 1 retry) | No (image providers don't retry internally) | Transient network/5xx errors | Provider-dependent | **Keep / align** — bounded at 2 attempts; align transient classification & `Retry-After` |
| **ImageSearch Providers** (`Unsplash`, `Pexels`, `Wikimedia`) | `services/imageSearch/*.provider.ts` | No HTTP retry; Wikimedia does 1 simplified-query fallback on 0 results | `1` HTTP attempt | No | N/A | `8s` (Unsplash/Pexels), `6s` (Wikimedia) via `AbortSignal.timeout` | **Keep** — already well-bounded with explicit timeouts |
| **AIWorker & AIQueueService** | `services/aiWorker.js`, `services/aiQueue.services.js` | Job-level DB retry with exponential backoff via `aiQueueService` when job fails; single-job sequential polling (`pollIntervalMs = 5000`) | Job-level `maxAttempts` (default 3 in schema) | **Yes** — if job calls `OCRService` / `GeminiProvider`, each job attempt runs up to 12 provider calls (`3 × 12 = 36`) | Any uncaught job failure | `5m` job lease timeout | **Keep job-level durability, bound inner provider retries** |
| **PublisherOrchestrator** | `ai/publisher/publisherOrchestrator.ts:217-224` | Explicit `resume()` re-enters failed state on manual caller request | Manual only | No automatic loop | N/A | Delegates to agents | **Keep** |

---

## 3. Identified Retry Amplification Paths

### Path A: Standard Agent / Content Studio / Copilot Request (`aiExecutionFacade.execute`)
```
Controller → Agent / Service → ExecutionFacade.execute()
  └─ ExecutionPipeline.RuntimeExecutionStage  (2–3 attempts)
       └─ AIRuntime.executeRequest()
            └─ FallbackStrategy.executeWithFallback()  (N providers)
                 └─ GeminiProvider.generate / generateJSON
                      ├─ Candidate model loop (4 models: 3.5-flash-lite → 3-flash-preview → 3.5-flash → 2.5-flash)
                      └─ withRetry() (3 attempts per model)
  └─ [On parse_error] JsonSelfHealingMiddleware.onError()  (+1 call → another 12 provider attempts)
```
- **Worst-case attempts (single provider registered)**:
  - `planner`, `writer`, `editor`, `content_studio`: `2 × 4 × 3 = 24` (+12 on self-heal = **36**)
  - `publishing`, `growth`: `3 × 4 × 3 = 36` (+12 on self-heal = **48**)
- **Worst-case wall-clock latency**: Each `ExecutionPipeline` attempt has `timeoutMs = 45s` (`120s` for `writer`), so 3 attempts + backoffs can stall an HTTP request for **2–6 minutes** while hammering Gemini with 24–48 requests on a single 429!

### Path B: Direct Provider Services (`CourseIntelligence`, `KnowledgeCheck`, `Tutor`, `OCR`)
```
Service → providerRegistry.getDefault().generate / generateJSON
  └─ GeminiProvider
       ├─ Candidate model loop (4 models)
       └─ withRetry() (3 attempts per model)
```
- **Worst-case attempts**: `4 × 3 = 12` calls, with **no total timeout** and **no rate-limit or concurrency guard**.

### Path C: Streaming (`POST /ai/v1/writer/stream`)
```
AIController.streamArticle → WriterAgent.executeStream() → ExecutionFacade.executeStream()
  └─ GeminiProvider.stream()
       └─ Candidate model loop (4 models on connect failure only)
```
- **Findings**:
  - Safe against mid-stream token duplication (inner `for await` throws immediately without continuing model loop).
  - **Gaps**: Bypasses `RateLimiterMiddleware`, has no per-user rate limit or concurrency cap, has no connect timeout, and falls over across all 4 models even on permanent `400` errors.

---

## 4. Current Rate-Limiting & Concurrency Audit

| Limiter | Location | Scope / Key | Current Quota | Behavior on Limit | Gaps |
| --- | --- | --- | --- | --- | --- |
| Global Express Limiter | `functions/appServer.js:133-155` | IP (`req.ip`) | `1000 req / 15 min` (prod), skipped on localhost in dev | HTTP 429 (plain string) | Too coarse for expensive AI endpoints; IP-based, not user-based |
| `ProactiveRateLimiter` | `ai/execution/rateLimiter.ts:14-56` | **Global singleton (all users shared!)** | `5 req / 1 min` (`RATE_LIMITS.maxRunsPerMinute`) | Infinite `while (true)` sleep loop (never rejects, ignores `AbortSignal`) | **Critical bottleneck**: one user blocks all other users; no queue cap; leaks waiting connections |
| `mediaSearchLimiter` | `middlewares/mediaRateLimit.middleware.js:25-35` | `req.userInfo._id \|\| req.ip` | `60 req / 1 min` | HTTP 429 JSON | Good pattern; only wired on image search routes |
| `ImageGenerationService` limiter | `services/imageGeneration.service.ts:96-98` | `userId` (in-memory Map) | `20 req / 10 min` | Throws 429 (`RATE_LIMIT_EXCEEDED`) | Only covers `/ai/v1/images/generate`; does NOT cover `/ai/v1/image/generate` or `/ai/v1/image/edit` |
| `ImageSearchService.batchSearchImages` | `services/imageSearch.service.ts:632,749` | Per-request pool | `concurrency = 2` | Bounded worker pool | Good pattern; isolated to batch image search |
| `AIWorker` | `services/aiWorker.js` | Distributed MongoDB lock | `1` active job at a time | Sequential poll (`5s` / `15s`) | Well-bounded; preserve as-is |

---

## 5. Proposed Architecture for WP3.2–WP3.4 (For Review)

1. **Single Authoritative Retry Policy (`WP3.2`)**:
   - Create a centralized `ai/execution/retryPolicy.ts` (exponential backoff + jitter, `Retry-After` parsing, configurable `maxAttempts`, `initialDelayMs`, `maxDelayMs`, `maxTotalDurationMs`, strict retryable vs non-retryable classification, `AbortSignal` awareness, and structured safe observability logs with `attempt`, `reason`, `provider`, `model`, `featureId`, `executionId`, `status` — never logging prompts/content/secrets).
   - **Eliminate nesting**:
     - `GeminiProvider` performs **single attempt per call** when called by `ExecutionPipeline` (or remove `GeminiProvider.withRetry()` entirely and use `retryPolicy` as the single retry layer for both `ExecutionPipeline` and direct provider callers).
     - Bound `GeminiProvider` model failover to **only** retryable/model-unavailable errors (`rate_limited`, `service_unavailable`, `model_not_found`) with a strict cap (e.g., max 1 fallback model) — **never** fail over on `400`, `401`, `403`, `parse_error`, `quota_exceeded`, or `cancelled`.
     - Remove duplicate provider-fallback loop in `ExecutionPipeline` (let `FallbackStrategy` own provider failover, and stop `FallbackStrategy` on `cancelled` / permanent 4xx).
     - Deprecate/remove unused `RetryMiddleware`.
   - **Streaming**: Keep zero mid-stream retries (never duplicate delivered tokens); allow bounded pre-first-token retry/failover only on transient connect errors; propagate `AbortSignal` cleanly on client disconnect.
2. **Per-User Rate Limiting (`WP3.3`)**:
   - Replace the global 5 RPM blocking `ProactiveRateLimiter` with a **per-user** Express middleware & execution guard (`middlewares/aiRateLimit.middleware.js`) keyed by `user:${req.userInfo._id}` (with separate `anon:${req.ip}` bucket for anonymous traffic).
   - Group equivalent route aliases (`/ai/v1/content-studio/*` & `/api/ai/content-studio/*`, `/ai/v1/images/generate` & `/ai/images/generate` & `/ai/v1/image/generate`, `/ai/v1/visuals/*` & `/ai/visuals/*`) into **shared workload buckets** so aliases cannot bypass limits:
     - `ai_text` (planner, writer, writer/stream, editor/action, translate, diagram, enhance, publisher, growth, course AI): configurable default e.g. `20 req / min` per user
     - `ai_content_studio` (ideas, brief, outline, intelligence): configurable default e.g. `15 req / min` per user
     - `ai_image_gen` (image/generate, image/edit, images/generate, visuals/batch-generate): configurable default e.g. `10 req / 10 min` per user (configurable via env)
     - `ai_image_search`: keep existing `mediaSearchLimiter` (`60 req / min` per user)
   - Return consistent HTTP `429` JSON (`{ status: "error", code: "RATE_LIMIT_EXCEEDED", error: "...", retryAfterSeconds }`) with standard `Retry-After` header and zero leaked user IDs or internal limiter state.
   - Explicitly document in-memory single-process / multi-instance / restart limitations (no Redis added).
3. **Concurrency & Resource Protection (`WP3.4`)**:
   - Add a lightweight in-memory `AIConcurrencyLimiter` (`ai/execution/concurrencyLimiter.ts`) enforcing both **per-user** (e.g., max 2–3 concurrent expensive AI executions) and **global** (e.g., max 15 concurrent provider executions) caps with immediate `429`/`503` rejection (or bounded wait queue with `AbortSignal` cancellation) and `try/finally` slot release so failed or disconnected requests never leak slots.
   - Wire concurrency protection into `ExecutionFacade.execute()`, `ExecutionFacade.executeStream()`, and expensive image/publisher routes while preserving `AIWorker` / `AIJob` behavior.

---

**WP3.1 Audit is complete. Awaiting your review and approval before implementing WP3.2–WP3.4.**
