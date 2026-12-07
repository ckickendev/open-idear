# Sprint 1 — WP2: Runtime Crash Fixes Report

## 1. Summary

WP2 resolved all 5 verified runtime crash and broken service-contract defects identified in the Sprint 0 AI Architecture Audit, plus 2 additional related call-site bugs discovered during source verification (`transcript.provider.ts` calling nonexistent provider methods, and `ai.controller.js` dropping `userId`/`coverSource` on publisher endpoints). All WP1 security hardening changes were preserved, no new provider abstractions were introduced, and 17 new regression tests were added and executed alongside existing backend and frontend verification suites.

---

## 2. Verified Issues vs. False Positives

| Task | Reported Issue | Verification Result | Additional Findings |
| --- | --- | --- | --- |
| Task 1 | `generateImage` and `editImage` in `ai.controller.js` access `req.user._id` instead of `req.userInfo._id` | **Verified** (lines 393 & 512) | Other handlers in `ai.controller.js` already used `req.userInfo?._id`; only these two crashed with `TypeError`. |
| Task 2 | `courseIntelligence.services.js`, `knowledgeCheck.services.js`, `tutor.services.js` call nonexistent `providerRegistry.getProvider()` & `provider.completeJSON()`; `courseIntelligence.controller.js` missing `tutorService` import | **Verified** (all 4 files) | **Extra bug found**: `ai/course-intelligence/transcript.provider.ts:183,218` also called nonexistent `providerRegistry.getProvider()` and `provider.completeJSON()`. Fixed in Task 2. |
| Task 3 | `publisherOrchestrator.ts` drops `userId` & `coverSource`; `publisherCoverImage.service.ts` passes an object to `imageSearchService.search()` | **Verified** | **Extra bug found**: `ai.controller.js` `publishMultiAgent` did not pass `userId`, and `oneClickPublish` did not pass `coverSource`. Fixed in Task 3. |
| Task 4 | `ocr.services.ts` sends `{ type: "image", image: { mimeType, data } }` instead of `{ type: "image", mimeType, base64Data }` | **Verified** (masked by `as any`) | Also added MIME normalization (`image/jpg` -> `image/jpeg`), supported MIME validation, and empty-buffer checks. |
| Task 5 | `diagram.agent.ts` prompt emits `sequenceDiagram`/`erDiagram`/`classDiagram` while Zod enum expects `sequence`/`er`/`class` | **Verified** (line 107 vs line 29) | Added `z.preprocess` alias normalization for backward compatibility and validated `request.diagramType` at entry. |

No false positives were found; every reported defect was confirmed in current source code.

---

## 3. Root Cause & Fix per Issue

### Task 1 — Image Generation & Editing Auth Context
- **Root Cause**: `AuthMiddleware` populates `req.userInfo = { _id }`, not `req.user`. `generateImage` and `editImage` dereferenced `req.user._id`, throwing `TypeError: Cannot read properties of undefined (reading '_id')`.
- **Fix**: Extracted `const userId = req.userInfo?._id`, added explicit `401 Authentication required` guard when user context is absent, and passed `userId` to `aiImageGenerationOrchestratorService.generateAndSave` and `aiImageEditingOrchestratorService.editAndSave`.

### Task 2 — Provider Interface Compatibility
- **Root Cause**: Course Intelligence services (`courseIntelligence.services.js`, `knowledgeCheck.services.js`, `tutor.services.js`, `transcript.provider.ts`) were written against a non-existent provider API (`providerRegistry.getProvider()` and `provider.completeJSON()`), whereas the canonical contract in `ai/provider/registry.ts` and `ai/provider/types.ts` is `providerRegistry.getDefault()` and `provider.generateJSON(messages, options)`. Additionally, `courseIntelligence.controller.js` called `tutorService.*` without importing it.
- **Fix**: Imported `tutorService` in `courseIntelligence.controller.js`; updated all 4 services to resolve the provider via `providerRegistry.getDefault()` and invoke `provider.generateJSON(messages, options)`; validated that `completion.data` is a non-null plain object before downstream normalization.

### Task 3 — Publisher Cover Image Pipeline
- **Root Cause**:
  1. `PublisherOrchestrator.createContext()` omitted `userId` and `coverSource`, causing `coverSource: "none"` and `coverSource: "ai"` to be ignored and `MediaModel` to save orphan random ObjectIds.
  2. `PublisherCoverImageService.generateAndSaveCoverImage()` called `imageSearchService.search({ query, limit, orientation, userId })`, whereas `ImageSearchService.search()` takes positional `(query: string, limit?, userId?, page?, orientation?)`. Passing an object caused `query.trim()` to throw inside `searchImages`, silently caught and falling back to Pollinations on every request.
  3. `ai.controller.js` omitted `userId` in `publishMultiAgent` and `coverSource` in `oneClickPublish`.
- **Fix**: Preserved `userId` and `coverSource` in `createContext()` and controller call sites; switched `PublisherCoverImageService` to call the canonical structured `imageSearchService.searchImages({ query, limit: 4, orientation: "landscape", userId })`.

### Task 4 — OCR Payload Contract
- **Root Cause**: `ocr.services.ts` built `{ type: "image", image: { mimeType, data } } as any`, while `GeminiProvider` reads `part.mimeType` and `part.base64Data` (`AIImagePart`), sending `undefined` to Gemini's `inlineData`.
- **Fix**: Replaced the malformed nested object with the typed canonical `AIImagePart` (`{ type: "image", mimeType, base64Data }`), removed `as any`, normalized `image/jpg` and MIME parameters (`; charset=...`), and added explicit validation for empty URLs, unsupported MIME types, and empty image buffers.

### Task 5 — Diagram Agent Schema Compatibility
- **Root Cause**: The canonical contract across `DiagramType`, `ai.controller.js`, `DiagramResultSchema`, and frontend `AIDiagramView.tsx` is `"flowchart" | "sequence" | "er" | "class" | "architecture" | "auto"`. However, the user prompt in `diagram.agent.ts` instructed the LLM to output `"flowchart|sequenceDiagram|erDiagram|classDiagram"`, causing Zod validation failures on sequence/ER/class diagrams.
- **Fix**: Aligned the prompt JSON schema instruction to the canonical enum (`flowchart | sequence | er | class | architecture`), added `normalizeDiagramType` + `z.preprocess` on `DiagramResultSchema` to backward-compatibly map legacy directive names (`sequenceDiagram` -> `sequence`, `erDiagram` -> `er`, `classDiagram` -> `class`) while still rejecting invalid values, and validated `request.diagramType` before execution.

---

## 4. Files Changed

**Backend (`open-trash-tech-be`)**
- `controllers/ai.controller.js` — Fixed `generateImage`/`editImage` user context (`req.userInfo._id`), propagated `userId`/`coverSource` in `publishMultiAgent` and `oneClickPublish`.
- `controllers/courseIntelligence.controller.js` — Added missing `tutorService` import.
- `services/courseIntelligence.services.js` — Migrated to `providerRegistry.getDefault()` + `provider.generateJSON()` + structured output check.
- `services/knowledgeCheck.services.js` — Migrated to `providerRegistry.getDefault()` + `provider.generateJSON()` + structured output check.
- `services/tutor.services.js` — Migrated to `providerRegistry.getDefault()` + `provider.generateJSON()` + structured output check.
- `ai/course-intelligence/transcript.provider.ts` — Migrated fallback synthesis to `providerRegistry.getDefault()` + `provider.generateJSON()`.
- `ai/publisher/publisherOrchestrator.ts` — Preserved `userId` and `coverSource` in `createContext()`.
- `ai/publisher/publisherCoverImage.service.ts` — Switched to `imageSearchService.searchImages({ query, limit, orientation, userId })`.
- `services/ocr.services.ts` — Fixed canonical `AIImagePart` payload and added MIME/empty-buffer validation.
- `ai/agent/diagram.agent.ts` — Aligned prompt enum with canonical `DiagramType`, added backward-compatible alias preprocessing, and validated input `diagramType`.
- `tests/wp2RuntimeCrashFixes.test.js` *(new)* — 17 regression tests covering Tasks 1–5.

**Frontend (`open-trash-tech`)**
- No frontend source changes required (existing `AIDiagramView.tsx` already uses the canonical `DiagramType` enum).

---

## 5. Implementation Decisions

- **No duplicate provider methods**: Instead of adding alias methods (`getProvider`, `completeJSON`) to `ProviderRegistry`/`GeminiProvider`, all broken callers were updated to the existing canonical `AIProvider` and `ProviderRegistry` contracts.
- **Structured `searchImages()` over positional `search()`**: `PublisherCoverImageService` now calls `imageSearchService.searchImages(...)` directly so `orientation: "landscape"` and `userId` are passed cleanly without positional argument confusion.
- **Backward-compatible diagram normalization**: Normalizing `sequenceDiagram`/`erDiagram`/`classDiagram` via `z.preprocess` ensures both older stored payloads and occasional LLM directive slips succeed without loosening validation for invalid types.

---

## 6. Tests Executed & Actual Results

| Command | Result |
| --- | --- |
| `node -r ts-node/register tests/wp2RuntimeCrashFixes.test.js` | **17 passed, 0 failed** |
| `node -r ts-node/register tests/wp1AiSecurityHardening.test.js` | **15 passed, 0 failed** |
| `node tests/adminAuthorization.test.js` | **9 passed, 0 failed** |
| `node tests/productionReadiness.test.js` | **12 passed, 0 failed** |
| `npx ts-node tests/imageSearchSprint1.test.ts` | **9 passed, 0 failed** |
| `npx tsc --noEmit --skipLibCheck` (frontend `open-trash-tech`) | **Exit code 0 (0 errors)** |
| `npx tsc --noEmit --skipLibCheck` (backend `open-trash-tech-be`) | **Exit code 2 (187 pre-existing errors across 58 files; 0 errors in `ai/agent/diagram.agent.ts`; backend runs via `ts-node/register` transpile)** |

---

## 7. API Compatibility Impact

- **Zero breaking API changes**. All endpoints retain their existing routes, request/response shapes, and status codes.
- `POST /ai/v1/image/generate` and `POST /ai/v1/image/edit` now return `200` (instead of crashing `500`) for authenticated requests and `401` if user context is missing.
- `POST /ai/v1/publisher` and `POST /ai/v1/publisher/one-click` now honor `coverSource` (`"internet" | "ai" | "none"`) and attach the real authenticated `userId`.
- `POST /ai/v1/diagram/generate` now reliably returns canonical `diagramType` values matching `AIDiagramView.tsx`.

---

## 8. Remaining Runtime Risks

1. **Nested retry amplification**: Services using `GeminiProvider` / `aiExecutionFacade` / orchestrators still contain multi-layer retry logic (scheduled for **WP3**).
2. **Backend strict `tsc` errors**: `open-trash-tech-be` has 187 pre-existing TypeScript errors under strict `exactOptionalPropertyTypes` / missing JS model declarations (unrelated to WP2; runtime uses `ts-node/register`).
3. **Pollinations fallback reliability**: When both stock image search and Cloudinary upload fail in `PublisherCoverImageService`, the service falls back to a static Unsplash banner URL rather than failing the entire publish run.

---

## 9. Deferred Issues

- **WP3**: Retry & rate-limit consolidation (eliminating nested retry amplification).
- **WP4**: AI usage telemetry accuracy (tracking actual token/cost usage across all AI entry points).
- **WP5**: End-to-end regression and security verification + final Sprint 1 reports.
