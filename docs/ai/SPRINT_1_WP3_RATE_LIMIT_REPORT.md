# Sprint 1 — WP3.3: Per-User AI Rate Limiting Report

## 1. Previous Rate-Limit Behavior

Prior to WP3.3:
- `ProactiveRateLimiter` (`ai/execution/rateLimiter.ts`), wired into `ExecutionFacade.defaultPipeline` via `RateLimiterMiddleware`, enforced a **single global 5 RPM cap shared across all users** (`RATE_LIMITS.maxRunsPerMinute = 5`).
- When exhausted, it held HTTP connections open in an unbounded `while (true)` sleep loop without `AbortSignal` support — one user issuing 6 requests stalled every other user across the platform.
- Streaming (`POST /ai/v1/writer/stream`) bypassed `ExecutionPipeline` and had zero per-user rate limiting.
- Only `mediaSearchLimiter` (`60 req / 1 min` per user) and `ImageGenerationService.checkRateLimit()` (`20 req / 10 min` per user, covering `/images/generate` only) enforced per-user limits.

---

## 2. New Rate-Limit Architecture

Implemented in [aiRateLimit.middleware.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/middlewares/aiRateLimit.middleware.js):

- **Non-blocking sliding-window rejection**: Requests exceeding a workload bucket are rejected immediately with HTTP `429` and a `Retry-After` header (zero `while (true)` waiting loops).
- **Pluggable `RateLimitStore` interface**: Minimal 2-method store contract (`consume(key, windowMs, max, now?)`, `reset(key?)`) backed by `InMemorySlidingWindowStore`, allowing a shared/Redis store to be swapped in later without changing any route wiring.
- **Strict Identity Derivation**:
  - Protected routes derive identity strictly from verified `req.userInfo._id` (mounted **after** `AuthMiddleware`).
  - Request body, query params, and arbitrary headers are never trusted for identity.
  - Missing `req.userInfo._id` on protected workloads fails closed with HTTP `401`.
  - Intentionally public learner route (`GET /ai/course/lesson/:lessonId/knowledge-check/learner`) uses a separate IP-keyed anonymous bucket (`ai_public_anon:anon:<ip>`) when unauthenticated, and `ai_public_anon:user:<id>` when authenticated.
- **Shared Workload Buckets (Anti-Alias-Bypass)**:
  - Buckets are keyed by `${workload}:user:${userId}` (not URL path), so equivalent route aliases consume from the same quota.

---

## 3. Workload Categories & Default Configuration

All limits are centralized in `AI_WORKLOAD_LIMITS` and configurable via environment variables without modifying route logic:

| Workload | Default Quota | Env Overrides | Rationale / Source |
| --- | --- | --- | --- |
| `ai_text` | `20 req / 1 min` / user | `AI_RATE_LIMIT_TEXT_MAX`, `AI_RATE_LIMIT_TEXT_WINDOW_MS` | Configurable default for interactive LLM editing, planning, writing, streaming, publishing, and course tutoring |
| `ai_content_studio` | `15 req / 1 min` / user | `AI_RATE_LIMIT_CONTENT_STUDIO_MAX`, `AI_RATE_LIMIT_CONTENT_STUDIO_WINDOW_MS` | Configurable default for Content Studio multi-step ideation/brief/outline/intelligence workflows |
| `ai_image_gen` | `20 req / 10 min` / user | `AI_RATE_LIMIT_IMAGE_GEN_MAX`, `AI_RATE_LIMIT_IMAGE_GEN_WINDOW_MS` | Aligned with existing `ImageGenerationService` product quota (`20 / 10 min`) |
| `ai_public_anon` | `15 req / 1 min` / IP (or user) | `AI_RATE_LIMIT_PUBLIC_ANON_MAX`, `AI_RATE_LIMIT_PUBLIC_ANON_WINDOW_MS` | Conservative anonymous bucket for intentionally public learner quiz endpoint |
| `mediaSearchLimiter` *(existing)* | `60 req / 1 min` / user | N/A (`middlewares/mediaRateLimit.middleware.js`) | Preserved unchanged for debounced search-as-you-type image search |

---

## 4. Route-to-Workload Mapping

| Workload Bucket | Protected Routes (Mounted After `AuthMiddleware` / `OptionalAuthMiddleware`) |
| --- | --- |
| `ai_text` | `POST /ai/v1/planner`, `POST /ai/v1/writer`, `POST /ai/v1/writer/stream`, `POST /ai/v1/translate`, `POST /ai/v1/enhance`, `POST /ai/v1/enhance-images`, `POST /ai/v1/publisher/generate`, `POST /ai/v1/publisher`, `POST /ai/v1/publisher/one-click`, `POST /ai/v1/internal-link`, `POST /ai/v1/diagram/generate`, `POST /api/editor/action`, `POST /api/publishing/task`, `POST /api/smart-publish/fill`, `POST /api/growth/task`, `POST /ai/course/lesson/:lessonId/analyze`, `POST /ai/course/lesson/:lessonId/knowledge-check/generate`, `POST /ai/course/lesson/:lessonId/tutor/message` |
| `ai_content_studio` | `POST /ai/v1/content-studio/{ideas,brief,outline,intelligence}` + aliases `POST /api/ai/content-studio/{ideas,brief,outline,intelligence}` (all 8 routes share one bucket) |
| `ai_image_gen` | `POST /ai/v1/image/generate`, `POST /ai/v1/image/edit`, `POST /ai/v1/images/generate`, `POST /ai/images/generate`, `POST /ai/v1/publisher/cover-image`, `POST /ai/v1/visuals/batch-generate`, `POST /ai/visuals/batch-generate` |
| `mediaSearchLimiter` *(existing)* | `POST /ai/v1/images/search`, `POST /ai/images/search`, `POST /ai/v1/images/batch-search`, `POST /ai/images/batch-search` |
| `ai_public_anon` | `GET /ai/course/lesson/:lessonId/knowledge-check/learner` |

---

## 5. HTTP 429 Response Contract

When a bucket is exhausted, the middleware immediately responds with:
- **HTTP Status**: `429 Too Many Requests`
- **Headers**: `Retry-After: <seconds>`, `X-RateLimit-Limit`, `X-RateLimit-Remaining: 0`, `X-RateLimit-Reset`
- **Body**:
```json
{
  "status": "error",
  "code": "RATE_LIMIT_EXCEEDED",
  "error": "Too many AI requests for this workload. Please try again shortly.",
  "retryAfterSeconds": 42
}
```
No user IDs, internal bucket keys, or other users' limiter state are exposed.

---

## 6. Reconciliation with Existing Limiters

- **`ProactiveRateLimiter`**: Removed `RateLimiterMiddleware` from `ExecutionFacade.defaultPipeline` (`ai/execution/facade.ts`) and converted `ProactiveRateLimiter.throttle()` (`ai/execution/rateLimiter.ts`) into a non-blocking no-op so legacy imports can never re-introduce the global 5 RPM blocking loop.
- **`ImageGenerationService.checkRateLimit()`**: Retained for direct service callers and existing tests, while `AIController.generateTechnicalIllustration` passes `skipServiceRateLimit: true` after `aiImageGenLimiter` has already counted the HTTP request — preventing double-counting.
- **`mediaSearchLimiter` & global Express IP limiter**: Preserved unchanged.

---

## 7. In-Memory Limitations

Because no Redis or external store is used in the current deployment:
1. **Process restarts reset all counters** (burst window resets on deploy/restart).
2. **Multiple backend processes do not share counters** (effective aggregate allowance scales with instance count, e.g., primary + backup instances each track their own buckets).
3. **Not a distributed rate limiter**: If horizontal scaling is added later, swap `defaultRateLimitStore` with a Redis-backed `RateLimitStore` implementation without modifying controller route definitions.

---

## 8. Files Changed

- `middlewares/aiRateLimit.middleware.js` *(new)* — `AI_WORKLOAD_LIMITS`, `InMemorySlidingWindowStore`, `createAIWorkloadRateLimiter`, `aiTextLimiter`, `aiContentStudioLimiter`, `aiImageGenLimiter`, `aiPublicAnonLimiter`.
- `ai/execution/rateLimiter.ts` — Replaced global blocking `while (true)` loop with non-blocking no-op compatibility export.
- `ai/execution/facade.ts` — Removed `RateLimiterMiddleware` from `defaultPipeline`.
- `controllers/ai.controller.js` — Wired `aiTextLimiter`, `aiContentStudioLimiter`, `aiImageGenLimiter`; passed `skipServiceRateLimit: true` to prevent double-counting.
- `controllers/editor.controller.js`, `controllers/publishing.controller.js`, `controllers/smartPublish.controller.js`, `controllers/growth.controller.js`, `controllers/courseIntelligence.controller.js` — Wired `aiTextLimiter` and `aiPublicAnonLimiter` after auth middleware.
- `services/imageGeneration.service.ts` — Added `skipServiceRateLimit?: boolean` option to prevent HTTP double-counting while preserving direct service protection.
- `tests/wp3RateLimit.test.js` *(new)* — 9 WP3.3 rate-limit tests.

---

## 9. Remaining Risks

1. **In-memory multi-instance drift** (documented in §7).
2. **Concurrent in-flight AI saturation**: Rate limiting bounds requests per window, not simultaneous in-flight executions (addressed in **WP3.4 — AI Concurrency Limiter**).
3. **Next.js `/api/generate` & `/api/ai/media-metadata` routes**: Verified by Express JWT (`GET /ai/v1/features`), but do not yet consume the Express `ai_text` bucket directly until migrated into Express.
