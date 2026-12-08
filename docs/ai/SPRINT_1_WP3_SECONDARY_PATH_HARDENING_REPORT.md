# Sprint 1 — WP3.4 Follow-up: Secondary Provider Path Hardening Report

## 1. Summary

Closed both remaining bypass groups identified in the Sprint 1 Final Verification Audit (`SPRINT_1_FINAL_VERIFICATION_REPORT.md`):
1. **High Priority — Content Studio Fallbacks**: `brief-generator.ts`, `outline-generator.ts`, and `idea-generator.ts` now immediately rethrow non-fallback errors (`ConcurrencyLimitError`, `quota_exceeded`, `auth_error`, `invalid_request`, `cancelled`) and route eligible transient fallbacks through `executeProviderWithPolicy` with verified `userId`, `signal`, and `workload: "ai_text"`. `AIController` Content Studio catch blocks now preserve HTTP `429` + `Retry-After` instead of masking concurrency errors as HTTP `500`.
2. **Medium Priority — Secondary Direct Provider Callers**: All 7 remaining user-facing and internal direct callers (`services/aiContentEnhancement/*` × 5, `services/aiSuggestion.services.js`, `services/aiSemanticSearch.services.js`) now execute through `executeProviderWithPolicy` (`workload: "ai_text"`), propagating verified `userId` where available without inventing fake user identity for internal calls.
3. **Gemini Vision Verification**: Verified `ai/vision/gemini.vision.ts` is called exclusively by `AIWorker` under its MongoDB distributed lock (`worker:ai_media_metadata`), which serializes execution to 1 job at a time with full error, timeout (`5m` lease + `15s` axios), and shutdown `AbortSignal` cleanup. Left unchanged per scope rules.

---

## 2. Files Inspected & Changed

### Changed Files (`open-trash-tech-be`)
- `ai/content-studio/brief-generator.ts` — Added `isNonFallbackError()` guard on both `facadeResult.error` and `catch (err)`; routed `fallbackDirectGeneration()` through `executeProviderWithPolicy` with `userId`, `signal`, `workload: "ai_text"`.
- `ai/content-studio/outline-generator.ts` — Same non-fallback guard and governed `executeProviderWithPolicy` fallback.
- `ai/content-studio/idea-generator.ts` — Same non-fallback guard (including inside fallback catch so `ConcurrencyLimitError`/`quota_exceeded` never silently degrades into static fallback ideas) and governed `executeProviderWithPolicy` fallback.
- `controllers/ai.controller.js` — Preserved `error.status` (`429`), `error.code`, and `Retry-After` header in `generateContentStudio{Ideas,Brief,Outline}` catch blocks.
- `services/aiContentEnhancement/contentAnalyzer.js` — Wrapped `_extractContext` provider call with `executeProviderWithPolicy` (`workload: "ai_text"`).
- `services/aiContentEnhancement/plugins/imagePlannerPlugin.js` — Wrapped `_generateVisualQuery` provider call with `executeProviderWithPolicy` (`workload: "ai_text"`).
- `services/aiContentEnhancement/image-planner/AIImagePlannerService.js` — Wrapped `plan()` provider call with `executeProviderWithPolicy` (`workload: "ai_text"`), treating default `"system"` as `userId: undefined` (global cap only, no fake user bucket).
- `services/aiContentEnhancement/diagram/mermaid-planner/AIMermaidPlannerService.ts` — Wrapped `plan()` provider call with `executeProviderWithPolicy` (`workload: "ai_text"`).
- `services/aiContentEnhancement/diagram/mermaid-generator/AIMermaidGeneratorService.ts` — Wrapped `generate()` provider call with `executeProviderWithPolicy` (`workload: "ai_text"`) and fixed broken `provider.complete()` → canonical `provider.generate()`.
- `services/aiSuggestion.services.js` — Wrapped `suggestImages()` provider call with `executeProviderWithPolicy` (`workload: "ai_text"`, verified `userId`).
- `services/aiSemanticSearch.services.js` — Wrapped `expandQuery()` provider call with `executeProviderWithPolicy` (`workload: "ai_text"`), propagated verified `userId` from `search(userId, ...)`, and rethrew `ConcurrencyLimitError` instead of silently falling back to tokenization.
- `tests/wp3SecondaryPathHardening.test.js` *(new)* — 6 deterministic tests covering all secondary paths.

### Inspected & Intentionally Unchanged
- `ai/vision/gemini.vision.ts` — Exclusively invoked by `AIWorker._processJob()` (`services/aiWorker.js:250`) under the single-job MongoDB distributed lock (`worker:ai_media_metadata`) with `AbortController` shutdown cleanup and `15s` download timeout. No competing limiter needed.

---

## 3. Before / After Execution Paths

| Path | Before | After |
| --- | --- | --- |
| Content Studio (`brief`, `outline`, `idea`) on `ConcurrencyLimitError` / `quota_exceeded` / `401` / `400` / `cancelled` | Swallowed facade failure and executed `providerRegistry.getDefault().generateJSON()` directly (bypassing concurrency & retry) | Immediately rethrows original error (`429 ConcurrencyLimitError` + `Retry-After` propagated to HTTP client) |
| Content Studio on eligible transient failure | Direct `provider.generateJSON()` (unbounded, no concurrency permit, no retry policy) | `executeProviderWithPolicy` (`maxAttempts: 2`, `30s`/`45s` timeouts, `ai_text` permit with verified `userId` & `signal`) |
| `services/aiContentEnhancement/*` (5 files) | Direct `provider.generate()` / `generateJSON()` / broken `provider.complete()` | `executeProviderWithPolicy` (`workload: "ai_text"`, `userId` if authenticated else global cap only) |
| `aiSuggestion.services.js` & `aiSemanticSearch.services.js` | Direct `provider.generateJSON()` / `generate()` | `executeProviderWithPolicy` (`workload: "ai_text"`, verified `userId` for user-facing calls, global cap for internal calls) |

---

## 4. Permit Lifecycle & Duplicate-Acquisition Verification

- In Content Studio, `aiExecutionFacade.execute()` always releases its permit in `finally` before returning `{ success: false, error }` or throwing. If an eligible transient fallback executes, `executeProviderWithPolicy` acquires strictly **1** fresh permit and releases it before backoff and in `finally` — zero duplicate acquisition.
- Secondary direct callers invoke `executeProviderWithPolicy` at the provider boundary (not wrapped by `ExecutionFacade`), acquiring strictly **1** permit per attempt and releasing it in `finally`.
- Internal calls without an authenticated user (`contentAnalyzer`, `imagePlannerPlugin`, `AIImagePlannerService` with default `"system"`, `mediaAsset.services.js` calling `expandQuery`) pass `userId: undefined`, enforcing global + workload concurrency without fabricating a user bucket.

---

## 5. Remaining Bypasses & Limitations

- **Zero remaining ungoverned user-facing LLM provider callers** in `open-trash-tech-be`.
- Only `ai/vision/gemini.vision.ts` remains outside `aiConcurrencyLimiter`, intentionally serialized by `AIWorker`'s distributed MongoDB lock (`1` active job at a time).
- All WP3.3 rate-limit quotas/routes, WP3.4 concurrency limits, and process-local in-memory semantics remain unchanged.
