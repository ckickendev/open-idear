# OpenIdear Sprint 3 — WP5.1C Implementation Report: Publishing Pipeline Unification

**Date**: 2026-12-10  
**Scope**: WP5.1C only — Publishing pipeline unification, controller & workflow context propagation, verified legacy adapter/scaffold disposition, and human-approval safety invariants.  
**WP5.1D Status**: **NOT STARTED** (`AIJob` workflow checkpoints remain out of scope for WP5.1C).

---

## 1. Pre-Implementation Audit

Audited every publishing entry point across backend and frontend:

| Entry Point | Route / Caller | Previous Implementation | Audit Finding |
| :--- | :--- | :--- | :--- |
| **Preflight Tasks** | `POST /api/publishing/task` (`PublishingController`, FE `publishing.api.ts`) | `PublishingEngine.executeTask()` | Enforced strict owner-only auth (missing verified admin parity); called `PublishingEngine` directly rather than a unified publishing boundary. |
| **Smart Publish Fill** | `POST /api/smart-publish/fill` (`SmartPublishController`, FE `smart-publish.service.ts`) | `SmartPublishWorkflow.execute()` → `smartPublish.tasks.ts` | Missing `AbortController`, missing `locale`, missing `articleId`, missing explicit `brandVoice`/`brandVoiceId` validation & propagation, missing verified admin parity. |
| **Publish-by-AI** | `POST /ai/v1/publisher/generate` (`AIController.publisherGenerate`, FE `publisher.api.ts`) | `PublisherPipelineWorkflow` → `ContentGenerationOrchestrator` (WP5.1B) | Already delegates to canonical `PlannerAgent` + `WriterAgent` with `CanonicalExecutionContext`. |
| **Multi-Agent & One-Click** | `POST /ai/v1/publisher`, `POST /ai/v1/publisher/one-click` (`AIController`, FE `AIPublisherCard.tsx`, `publisher.api.ts`) | `PublisherOrchestrator` → thin adapters (`PublisherPlannerAgent`, `PublisherWriterAgent`) | Adapters already delegate to canonical `PlannerAgent` and `WriterAgent` (zero duplicate LLM paths); `oneClickPublish` persists `Post` (`published: false`) + `PostTranslation` (`published: false`) + `ArticleVersion` with rollback. |
| **Growth Engine** | `POST /api/growth/task` (`GrowthController`) | `GrowthEngine.executeTask()` | Distinct post-publish value-expansion responsibility (justified separate from pre-publish pipeline); already forwards verified `userId`/`postId`/`signal` (WP5.1A). |

---

## 2. Canonical Publishing Architecture (`ai/workflow/publishingPipeline.ts`)

Established **`CanonicalPublishingPipeline`** (`canonicalPublishingPipeline`) as the single canonical publishing preparation boundary:

- **`runPreflightTask(taskId, post, ctx, overrides)`**: Validates authenticated `ctx.userId`, checks `ctx.signal?.throwIfAborted()`, delegates to `PublishingEngine.executeTask()` via `toAgentOptions(ctx)`, never modifies `post.published`.
- **`runPreflightChecklist(post, ctx, overrides)`**: Runs all preflight checks and wraps into `CanonicalPublisherOutput` (`requiresHumanApproval: true`, `published: false`, explicit `missingFields` & `warnings`).
- **`runSmartFill(post, ctx)`**: Validates authenticated `ctx.userId` and non-empty content (`400`), forwards `userId`, `articleId`, `locale`, explicit `brandVoice`/`brandVoiceId`, `requestId`, and `AbortSignal` through `SmartPublishWorkflow` → `smartPublish.tasks.ts` (`generateDescription`, `suggestTags`, `detectCategory`) → `ExecutionFacade`, returning `published: false`, `requiresHumanApproval: true`, and explicit `taskErrors`.
- **`prepareDraftFromTopic(input, ctx)`**: Delegates to `ContentGenerationOrchestrator.generateFromTopic()` (1 Planner + 1 Writer, zero duplicate calls) returning sanitized HTML + auxiliary Markdown + `blocks-v1` + `published: false`, `requiresHumanApproval: true`.

---

## 3. Migrated Entry Points & Context Propagation

- **`controllers/publishing.controller.js`**: Migrated `executePublishingTask` to `canonicalPublishingPipeline.runPreflightTask(...)` with `createExecutionContext()`, upfront `BrandVoiceService.resolveExplicitBrandVoice()`, verified owner/admin authorization (`isAdminUser`), `AbortController`, and stripping of spoofed `req.body.context.userId`.
- **`controllers/smartPublish.controller.js`**: Migrated `smartFill` to `canonicalPublishingPipeline.runSmartFill(...)` with `createExecutionContext()`, upfront `BrandVoiceService.resolveExplicitBrandVoice()`, verified owner/admin authorization (`isAdminUser`), `AbortController` (`req.on("close")`), and `locale` propagation.
- **`ai/workflow/smartPublish.tasks.ts` & `smartPublish.workflow.ts`**: Upgraded all 3 AI tasks (`generateDescription`, `suggestTags`, `detectCategory`) and `SmartPublishWorkflow.execute()` to accept and forward `locale`, explicit `brandVoice`/`brandVoiceId`, `featureId: "smart_publish_fill"`, and `AbortSignal` to `ExecutionFacade`.

---

## 4. Human Approval, Publication Safety & Persistence

- **Human Approval Invariant**: Every AI publishing preparation path (`CanonicalPublishingPipeline`, `PublishingController`, `SmartPublishController`, `PublisherOrchestrator`, `AIController.oneClickPublish`, `ContentGenerationOrchestrator`) enforces `published: false` and `requiresHumanApproval: true`. Only explicit authorized human calls to `POST /post/public` may publish.
- **Persistence & Failure Handling**: `AIController.oneClickPublish` preserves existing `Post` + `PostTranslation` (`published: false`) + `ArticleVersion` rollback behavior; `runSmartFill` surfaces partial task failures via `taskErrors[]` without fabricating missing tags/categories; `runPreflightChecklist` surfaces failures via `missingFields[]` and `warnings[]`.

---

## 5. Legacy Adapter & Scaffold Disposition Table

| Item | Caller Verification | Disposition | Retirement Condition |
| :--- | :--- | :--- | :--- |
| `PublisherPlannerAgent` | Called by `PublisherOrchestrator` + `wp2RuntimeCrashFixes.test.js` | **Retained as thin `@deprecated` adapter** over canonical `PlannerAgent` | Retire when `PublisherOrchestrator` moves off `PublisherPlan` schema |
| `PublisherWriterAgent` | Called by `PublisherOrchestrator` + `wp2RuntimeCrashFixes.test.js` | **Retained as thin `@deprecated` adapter** over canonical `WriterAgent` | Retire when `PublisherOrchestrator` moves off `PublisherWriterOutput` |
| `adaptContentOutlineToLegacyPlannerOutline` / `adaptContentOutlineToPublisherPlan` | Tested in `sprint3Wp51aCanonicalContracts.test.js` | **Retained `@deprecated`** | Retire once all legacy `plan` callers are retired |
| Legacy `plan` input on `/ai/v1/writer*` | Non-Studio `/ai/v1/writer` callers & Sprint 1–2 tests | **Retained for API backward compatibility** | Retire on next major API version (`/ai/v2`) |
| `ai/agent/publisher.agent.ts` | Explicitly asserted as `@deprecated` by `wp42PromptGovernance.test.js` (AG1) | **Retained `@deprecated`** (not deleted to preserve WP4.2 contract) | Retire only if WP4.2 AG1 assertion is updated |
| `ai/workflow/orchestratedWorkflows.ts` | Zero production callers (barrel-exported in `ai/workflow/index.ts`) | **Marked `@deprecated`** (non-destructive) | Remove after external script audit |
| `ai/pipeline/*.js` | Zero production callers | **Marked `@deprecated`** in `ai/pipeline/index.js` | Remove after external script audit |

---

## 6. Files Changed

### Backend (`open-trash-tech-be`)
- `ai/workflow/publishingPipeline.ts` *(created)*: Canonical `CanonicalPublishingPipeline` & `canonicalPublishingPipeline`.
- `ai/workflow/smartPublish.tasks.ts` *(modified)*: Added `SmartPublishTaskContextOptions` (`locale`, `brandVoice`, `brandVoiceId`, `featureId`) forwarded to `ExecutionFacade`.
- `ai/workflow/smartPublish.workflow.ts` *(modified)*: Propagated `locale`, `brandVoice`, `brandVoiceId`, `articleId`, `requestId`, and upfront `signal.throwIfAborted()`.
- `ai/workflow/index.ts` *(modified)*: Exported `ContentGenerationOrchestrator` and `CanonicalPublishingPipeline`.
- `ai/pipeline/index.js` *(modified)*: Added `@deprecated` notice.
- `controllers/publishing.controller.js` *(modified)*: Routed through `canonicalPublishingPipeline.runPreflightTask` with owner/admin parity and upfront BrandVoice validation.
- `controllers/smartPublish.controller.js` *(modified)*: Routed through `canonicalPublishingPipeline.runSmartFill` with `AbortController`, `locale`, BrandVoice validation, and owner/admin parity.
- `tests/sprint3Wp51cPublishingPipeline.test.js` *(created)*: 5 deterministic WP5.1C tests.

### Deferred Issues
- WP5.1D (`AIJob` persistent workflow checkpoints & resume) intentionally not started.
- `S2-INT-07` (MongoDB multi-document transactions / locale-partitioned `ArticleVersion`) and `S2-INT-09` (multi-tab optimistic concurrency) remain deferred outside WP5.1C.
