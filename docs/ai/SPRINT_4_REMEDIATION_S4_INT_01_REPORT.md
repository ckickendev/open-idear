# OpenIdear AI — Sprint 4 Remediation Report: `S4-INT-01` (End-to-End HTTP Pipeline, `AIJob` Resume Dispatch, `Post.aiContext` Persistence & Editor Review UI)

**Date**: 2026-12-14  
**Severity**: P1 (End-to-End Product Integration across Backend HTTP → `AIJob` → `Post` → Frontend Editor)  
**Status**: **RESOLVED & VERIFIED**

---

## 1. Scope Summary

Remediated all four sub-components of `S4-INT-01` identified in `SPRINT_4_FINAL_INTEGRATION_AUDIT.md` without introducing Redis, Kafka, n8n, new queues, or external dependencies, while preserving all Sprint 1–4 security, retry, rate-limit, concurrency, and human-approval invariants:

1. **`S4-INT-01.1` — Governed Sprint 4 HTTP Pipeline Exposure**
2. **`S4-INT-01.2` — `AIJob` Resume Dispatch & Lease Safety**
3. **`S4-INT-01.3` — `Post` / `PostTranslation` `aiContext` Validation, Persistence & Public Isolation**
4. **`S4-INT-01.4` — Frontend Content Studio Handoff & Advisory Editor Review Drawer**

---

## 2. Architectural Changes by Sub-Package

### 2.1 `S4-INT-01.1` — Sprint 4 HTTP Pipeline (`controllers/ai.controller.js` & `ai/workflow/contentGeneration.orchestrator.ts`)
- Mounted authenticated, rate-limited endpoints:
  - `POST /ai/v1/content-studio/generate`
  - `POST /api/ai/content-studio/generate`
  protected by `AuthMiddleware` and `aiContentStudioLimiter` in [`controllers/ai.controller.js`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/controllers/ai.controller.js).
- **Authoritative Server Identity**: Derives `verifiedUserId` strictly from `req.userInfo._id` (ignoring client-supplied `userId`, `requestId`, or `featureId`); verifies ownership on optional `articleId` (`403` on non-owner) and `brandVoiceId` via `BrandVoiceService.resolveExplicitBrandVoice()`.
- **Strict Input Validation**: Validates `idea`, `contentBrief` (`targetAudience: string[]`), optional Step 3 `outline` (`ContentOutlineSchema`, checkpointed directly when provided in [`contentGeneration.orchestrator.ts`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/workflow/contentGeneration.orchestrator.ts) so approved human outline edits are never overwritten by a redundant LLM call), boolean flags (`enableResearch`, `enableFactCheck`, `enableAEO`, `forceNew`), bounded `researchQuery` / `additionalInstructions`, and `language` / `locale` (`"en" | "vi"`).
- **Lazy Search Provider Resolution**: Updated [`ai/agent/research.agent.ts`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/agent/research.agent.ts) to resolve `webSearchProviderRegistry.getDefault()` lazily at execution time when no explicit provider is injected, ensuring runtime/test provider registration is honored by singleton orchestrators.
- **Response Contract**: Returns `{ status: "success", jobId, job: toSafeJobStatusView(job), isReplayed, data: { ...result, published: false, requiresHumanApproval: true } }` and maps `AIError.statusCode` (`429`, `503`) accurately with `Retry-After` headers.

### 2.2 `S4-INT-01.2` — `AIJob` Resume & Cancel Dispatch (`ai/workflow/workflowJobProcessor.ts` & `models/aiJob.schema.js`)
- Extended [`models/aiJob.schema.js`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/models/aiJob.schema.js) and [`ai/workflow/workflowCheckpoint.service.ts`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/workflow/workflowCheckpoint.service.ts) with optional validated `workflowInput` (checked by `assertNoForbiddenKeysOrLiveObjects` so credentials, tokens, or live `AbortSignal` objects can never be persisted).
- Created [`ai/workflow/workflowJobProcessor.ts`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/workflow/workflowJobProcessor.ts):
  - **Pre-Claim Dispatch Verification**: `resumeAndDispatchJob()` verifies job ownership (`403`), terminal/retry state (`409 JOB_COMPLETED` / `JOB_CANCELLED` / `JOB_NOT_RECOVERABLE` / `RETRY_EXHAUSTED`), AND `canDispatchJob()` (`422 JOB_NOT_DISPATCHABLE`) **before** calling `checkpointService.resumeJob()`. Legacy or malformed jobs without `workflowInput` never acquire a lease and are never left stranded in `processing`.
  - **Stage-Accurate Checkpoint Recovery**: Dispatches `ContentGenerationOrchestrator.generateFromBriefWithCheckpoints()` under `lockToken` and `checkpointSeq` compare-and-set fencing, skipping any already-checkpointed stage (`research`, `outline`, `writing`, `fact_check`, `aeo`, `draft_ready`) and recovering expired worker leases (`lockedAt <= now - leaseTimeoutMs`) while rejecting concurrent active leases (`409 JOB_ALREADY_CLAIMED`).
  - **Live Cooperative Cancellation**: `cancelJob()` aborts any active in-process `AbortController` for `jobId` in addition to persisting terminal `status: "cancelled"`.

### 2.3 `S4-INT-01.3` — `Post.aiContext` Validation, Persistence & Public Stripping (`models/post*.schema.js` & `utils/articleContract.js`)
- Added optional `researchReport`, `factCheckReport`, `aeoReport` (`Schema.Types.Mixed`), and `reviewRequired` (`Boolean`) to the embedded `aiContext` sub-schemas in [`models/post.schema.js`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/models/post.schema.js) and [`models/postTranslation.schema.js`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/models/postTranslation.schema.js) so Mongoose strict mode persists them across `Post.create` and `PostTranslation.findOneAndUpdate`.
- Hardened `sanitizeAiContext()` in [`utils/articleContract.js`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/utils/articleContract.js):
  - Validates each present Sprint 4 report against its authoritative validator (`validateResearchReport`, `factCheckValidationService.validateReport`, `validateAEOReport`) and redacts secret patterns while rejecting forbidden keys inside reports (`400 BadRequestException`).
  - Never silently drops or converts invalid reports into empty objects (`400 BadRequestException`).
  - Enforces `reviewRequired = true` whenever `factCheckReport.reviewRequired === true` (preventing callers from clearing mandatory editorial review flags).
  - Compacts verbose `plannerOutput` and `extractedContent` safely when needed under `MAX_AI_CONTEXT_BYTES` (`64 KB`) while preserving 100% of Sprint 4 reports, and rejects irreducible `> 64 KB` payloads with `400 BadRequestException` rather than silently discarding reports.
  - Preserves `serializePublicPost()` deleting `aiContext` and `translation.aiContext` across all public read endpoints (`getPublicPostById`, `getPostBySlug`, listing feeds).

### 2.4 `S4-INT-01.4` — Frontend Content Studio Handoff & Advisory Editor Review UI
- **1:1 Canonical Frontend Report Contracts**: Added `Sprint4ResearchReport`, `Sprint4FactCheckReport`, and `Sprint4AEOReport` to [`src/features/article/types/article.types.ts`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/src/features/article/types/article.types.ts) and [`src/features/content-studio/types/contentStudio.types.ts`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/src/features/content-studio/types/contentStudio.types.ts) matching backend `evidence.schema.ts`, `factCheck.schema.ts`, and `aeo.schema.ts`.
- **Content Studio API, Store & Hook**:
  - Added `generateArticlePipeline()` in [`src/features/content-studio/api/contentStudioClient.ts`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/src/features/content-studio/api/contentStudioClient.ts) with structured `ContentStudioApiError` classification and zero fabricated fallbacks.
  - Added opt-in `enableResearch`, `enableFactCheck`, and `enableAEO` flags (default `false` for 100% backward compatibility) in [`contentStudioStore.ts`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/src/features/content-studio/store/contentStudioStore.ts), [`useContentStudio.ts`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/src/features/content-studio/hooks/useContentStudio.ts), [`ContentOutlineEditor.tsx`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/src/features/content-studio/components/ContentOutlineEditor.tsx), and [`management/content-studio/page.tsx`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/src/app/(dashboard)/management/content-studio/page.tsx).
  - Extended `buildStudioDraftPayload()` in [`src/features/editor/utils/studioHandoff.ts`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/src/features/editor/utils/studioHandoff.ts) to attach `researchReport`, `factCheckReport`, `aeoReport`, and `reviewRequired` while keeping `published: false`.
- **Advisory Editor Review Drawer**:
  - Created [`src/features/editor/utils/sprint4ReviewModel.ts`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/src/features/editor/utils/sprint4ReviewModel.ts) and [`src/features/editor/components/Sprint4ReviewSidebar.tsx`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/src/features/editor/components/Sprint4ReviewSidebar.tsx) and integrated them into [`EditorShell.tsx`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/src/features/editor/components/EditorShell.tsx).
  - Displays all 5 canonical Fact-Check classifications verbatim (`supported`, `contradicted`, `insufficient_evidence`, `conflicting`, `not_verifiable`), displays a mandatory AEO heuristic disclaimer stating AEO scores never prove factual accuracy, marks unassessed AEO dimensions (`assessed: false`) as `"Not Assessed"`, and keeps all revision suggestions strictly advisory (copyable text only — `autoApplyAllowed: false`, `autoPublishAllowed: false`).
  - Updated `loadPostLocaleData` in [`EditorShell.tsx`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/src/features/editor/components/EditorShell.tsx) to prioritize locale-specific `post.translation?.aiContext` and avoid leaking source-locale reports onto uncreated secondary translation drafts (`post.isNewTranslation`).

---

## 3. Verification Summary

- **Backend `S4-INT-01` E2E Suite** ([`tests/sprint4RemediationS4Int01.test.js`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/tests/sprint4RemediationS4Int01.test.js)): **12 / 12 PASSED (`0` failed)** — verified HTTP auth/rate-limit/concurrency/ownership, independent & combined Sprint 4 flags, non-dispatchable `422 JOB_NOT_DISPATCHABLE` pre-claim guard, resume across all 5 checkpoint stages without repeating completed stages, expired-lease recovery, concurrent-claim `409`, stale `lockToken` & `checkpointSeq` fencing, live `cancel` abort, `Post.aiContext` validation & `64 KB` boundary, draft reopen & autosave preservation, and public `serializePublicPost()` stripping.
- **Frontend Handoff & Review Suite** ([`src/features/editor/__tests__/sprint4EditorHandoffAndReview.test.ts`](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/src/features/editor/__tests__/sprint4EditorHandoffAndReview.test.ts)): **5 / 5 PASSED (`0` failed)** + `npx tsc --noEmit --skipLibCheck` **Exit `0` (`0` errors)**.
