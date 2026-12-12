# OpenIdear Sprint 3 — WP5.1 Architecture Audit: Agent & Workflow Unification

**Audit Date**: 2026-12-10  
**Mode**: Strict READ-ONLY (zero modifications to source, tests, configs, `.env`, or database)  
**Repositories Inspected**:
- Frontend: `open-trash-tech` (`develop` @ `6715acb`)
- Backend: `open-trash-tech-be` (`develop` @ `a3285c0`)

---

## 1. Executive Summary

OpenIdear already possesses a strong, governed AI execution core established in Sprints 1–2 (`ExecutionFacade`, `PromptRegistry`, `BrandVoiceService`, `AIRetryPolicy`, per-user rate limiters, `AIConcurrencyLimiter`, `ContentStructureService`, `ArticleVersionService`, `AIJob`/`AIWorker`, and centralized HTML sanitization).

However, **agent and workflow orchestration above `ExecutionFacade` is fragmented across 3 planning/outline implementations, 2 writer implementations, and 5 overlapping orchestration layers**. This fragmentation creates contract mismatches (forcing manual outline-to-planner translation in `useContentStudio.ts`), subtle runtime bugs (mutable instance state in `WriterAgent`, dropped `BrandVoice` in `PublisherOrchestrator.createContext()`, dropped `userId`/`BrandVoice` in `PublisherPipelineWorkflow`), and client-only workflow state that cannot resume or deduplicate server-side.

WP5.1 can unify these paths into one coherent, resumable pipeline (`Topic → Ideas → Selection → Brief → Research → Outline → Article → Editor → Review → Publish`) by **reusing existing infrastructure** (`ExecutionFacade`, `PromptRegistry`, `AIJob`, `Post`, `ArticleVersion`) with zero new databases, zero Redis, and zero breaking API changes.

---

## 2. Current-State Architecture

```mermaid
flowchart TD
    subgraph FE["Frontend (open-trash-tech)"]
        CS["useContentStudio.ts (1,166 lines)<br/>Zustand + sessionStorage"]
        PUBUI["PublishByAI / OneClickPublisher Modals"]
        ED["EditorShell (TipTap)<br/>+ AutoSaveQueueController"]
    end

    subgraph API["Express Controllers (open-trash-tech-be)"]
        AIC["AIController (/ai/v1/*)"]
        PUBC["PublishingController"]
        SPC["SmartPublishController"]
        POSTC["PostController"]
    end

    subgraph DUP_PLAN["3 Planning / Outline Paths"]
        CSGEN["Content Studio Services<br/>Idea / Brief / OutlineGeneratorService"]
        PA["PlannerAgent<br/>(prompt: planner)"]
        PPA["PublisherPlannerAgent<br/>(prompt: publisher-planner)"]
    end

    subgraph DUP_WRITE["2 Writer Paths"]
        WA["WriterAgent (mutable headings bug)<br/>(prompt: writer)"]
        PWA["PublisherWriterAgent<br/>(prompt: publisher-writer)"]
    end

    subgraph DUP_ORCH["5 Orchestration Layers"]
        PO["PublisherOrchestrator<br/>(in-memory state machine)"]
        PPW["PublisherPipelineWorkflow<br/>(sync, drops userId/BV)"]
        PE["PublishingEngine<br/>(preflight tasks)"]
        SPW["SmartPublishWorkflow<br/>(metadata + cover)"]
        DEAD["Unused Scaffolds:<br/>OrchestratedWorkflow, ai/pipeline/*.js,<br/>deprecated PublisherAgent"]
    end

    subgraph CORE["Governed AI Core (Sprint 1-2)"]
        EF["ExecutionFacade + ExecutionPipeline<br/>PromptRegistry + BrandVoice + Retry + Concurrency"]
        PROV["ProviderRegistry -> GeminiProvider"]
        DB["MongoDB: Post / PostTranslation / ArticleVersion / AIJob"]
    end

    CS --> AIC
    PUBUI --> AIC
    ED --> POSTC
    ED --> PUBC
    ED --> SPC

    AIC --> CSGEN
    AIC --> PA
    AIC --> WA
    AIC --> PO
    AIC --> PPW
    PUBC --> PE
    SPC --> SPW

    PO --> PPA
    PO --> PWA
    PPW --> PA
    PPW --> WA

    CSGEN --> EF
    PA --> EF
    PPA --> EF
    WA --> EF
    PWA --> EF
    PE --> EF
    SPW --> EF
    EF --> PROV
    POSTC --> DB
```

---

## 3. Existing Agent & Service Inventory

| Agent / Service | File Path | Responsibility | Public Interface | PromptRegistry | Provider Path | Auth / User & BrandVoice | Rate Limit / Concurrency / Retry | Existing Tests | Primary Callers |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **BaseAgent** | `ai/agent/base.agent.ts` | Abstract template for agents (`execute`, `executeStream`, `validate`) | `execute(input, opts)`, `executeStream(input, opts)` | Yes (via `ExecutionFacade`) | `aiExecutionFacade` | Propagates `userId`, explicit `brandVoice`/`brandVoiceId` | Full WP3.2/3.3/3.4 via `ExecutionFacade` | `wp42PromptGovernance`, `wp3*` | All `BaseAgent` subclasses |
| **PlannerAgent** | `ai/agent/planner.agent.ts` | Generates `PlannerOutline` (`title, slug, keywords, outline[]`) | `execute(PlannerInput, opts)` | Yes (`planner`) | `BaseAgent -> ExecutionFacade` | Inherits `BaseAgent` | `aiTextLimiter` + Facade | `wp42PromptGovernance`, `wp3RetryPolicy` | `AIController.planArticle`, `PublisherPipelineWorkflow`, `CreateArticlePlanningWorkflow` |
| **PublisherPlannerAgent** | `ai/agent/publisher/publisherPlanner.agent.ts` | Duplicate planner for `PublisherOrchestrator` (`PublisherPlan`) | `execute(PublisherPlannerInput, opts)` | Yes (`publisher-planner`) | `BaseAgent -> ExecutionFacade` | Inherits `BaseAgent` | `aiTextLimiter` + Facade | `wp2RuntimeCrashFixes` | `PublisherOrchestrator` |
| **IdeaGeneratorService** | `ai/content-studio/idea-generator.ts` | Step 1: Topic + Inventory -> `ContentIdea[]` | `generate(input, opts)` | Yes (`content_studio_ideas`) | `ExecutionFacade` (+ governed fallback) | `userId`, `signal`, explicit `brandVoice` | `aiContentStudioLimiter` + Facade + `executeProviderWithPolicy` | `wp3SecondaryPathHardening`, `wp41bContentInventory` | `AIController.generateContentStudioIdeas` |
| **BriefGeneratorService** | `ai/content-studio/brief-generator.ts` | Step 2: Idea -> `ContentBrief` | `generate(input, opts)` | Yes (`content_studio_brief`) | `ExecutionFacade` (+ governed fallback) | `userId`, `signal`, explicit `brandVoice` | `aiContentStudioLimiter` + Facade + `executeProviderWithPolicy` | `wp3SecondaryPathHardening` | `AIController.generateContentStudioBrief` |
| **OutlineGeneratorService** | `ai/content-studio/outline-generator.ts` | Step 3: Idea + `ContentBrief` -> `ContentOutline` (`introduction, sections[], conclusion, faq`) | `generateOutline(input, opts)` | Yes (`content_studio_outline`) | `ExecutionFacade` (+ governed fallback) | `userId`, `signal`, explicit `brandVoice` | `aiContentStudioLimiter` + Facade + `executeProviderWithPolicy` | `sprint2P1ContentStudioOutlineContract`, `wp3SecondaryPathHardening` | `AIController.generateContentStudioOutline` |
| **WriterAgent** | `ai/agent/writer.agent.ts` | `PlannerOutline` -> Markdown article (`WriterOutput` or SSE stream) | `execute(WriterInput, opts)`, `executeStream(...)` | Yes (`writer`) | `BaseAgent -> ExecutionFacade` | Inherits `BaseAgent` | `aiTextLimiter` + Facade (`ai_text` / `ai_stream`) | `wp3RetryPolicy`, `wp3ConcurrencyLimiter` | `AIController.writeArticle`, `AIController.streamArticle`, `PublisherPipelineWorkflow`, `useContentStudio` |
| **PublisherWriterAgent** | `ai/agent/publisher/publisherWriter.agent.ts` | `PublisherPlan` -> `blocks-v1` + `rawMarkdown` | `execute(PublisherWriterInput, opts)` | Yes (`publisher-writer`) | `BaseAgent -> ExecutionFacade` | Inherits `BaseAgent` | `aiTextLimiter` + Facade | `wp2RuntimeCrashFixes` | `PublisherOrchestrator` |
| **EditorCopilot** | `ai/agent/copilot.agent.ts` | Strategy registry (`continue`, `improve`, `example`, `review`) | `copilotActionRegistry`, `EditorCopilotAgent` | Yes (per action `promptName`) | `BaseAgent -> ExecutionFacade` | Inherits `BaseAgent` | `aiTextLimiter` + Facade | `wp42PromptGovernance` | `AIController.enhanceContent`, editor toolbar |
| **TranslatorAgent** | `ai/agent/translator.agent.ts` | Translates EN <-> VI preserving Markdown/code | `execute(TranslatorInput, opts)` | Yes (`translator`) | `BaseAgent -> ExecutionFacade` | Inherits `BaseAgent` | `aiTextLimiter` + Facade | `wp42PromptGovernance`, `multilingualAI.test.ts` | `AIController.translateArticle` |
| **InternalLinkAgent** | `ai/agent/internalLink.agent.ts` | Injects up to 6 internal links from published DB posts | `execute(InternalLinkInput, opts)` | Yes (`internal-link`) | `BaseAgent -> ExecutionFacade` | Inherits `BaseAgent` | `aiTextLimiter` + Facade | `wp41bContentInventory` | `AIController.processInternalLinks` |
| **PublisherAgent (Deprecated)** | `ai/agent/publisher.agent.ts` | Unimplemented readiness scaffold (`publisher.v1.md` retired) | `execute(...)` (warns deprecated) | Broken/Retired | `BaseAgent` | N/A | N/A | `wp42PromptGovernance` (deprecation check) | Zero production callers |
| **PublisherOrchestrator** | `ai/publisher/publisherOrchestrator.ts` | Resumable in-memory 5-stage pipeline (`PLANNING -> WRITING -> SEO -> COVER_IMAGE -> VALIDATING`) | `createContext()`, `execute(inputOrCtx, signal)` | Via sub-agents | Sub-agents + `PublisherCoverImageService` | **Bug**: `createContext()` drops `brandVoice` & `brandVoiceId` | `aiTextLimiter` + sub-agent Facade | `wp2RuntimeCrashFixes`, `wp43StudioEditorHandoff` | `AIController.publishMultiAgent`, `AIController.oneClickPublish` |
| **PublisherPipelineWorkflow** | `ai/workflow/publisherPipeline.workflow.ts` | Sync 1-call pipeline (`PlannerAgent -> WriterAgent -> ContentStructure`) | `execute(input, signal)` | Via sub-agents | `PlannerAgent` + `WriterAgent` | **Bug**: drops `userId`, `brandVoice`, `brandVoiceId` | `aiTextLimiter` + sub-agent Facade (no per-user concurrency bucket!) | None dedicated | `AIController.publisherGenerate` (`POST /ai/v1/publisher/generate`) |
| **PublishingEngine** | `ai/workflow/publishingEngine.ts` | Runs preflight publish tasks (`metadata`, `review`, `seo`, `category`) | `executeTask()`, `executeAll()` | Yes (via `PublishTaskAgent`) | `BaseAgent -> ExecutionFacade` | `context.userId` not auto-forwarded to `options.userId` | Sub-agent Facade | None dedicated | `PublishingController` |
| **SmartPublishWorkflow** | `ai/workflow/smartPublish.workflow.ts` | Concurrent `description`, `tags`, `category` + deterministic `slug`, `readTime`, `coverImage`, `seoValidation` | `execute(SmartPublishWorkflowInput)` | Via `smartPublish.tasks.ts` | `smartPublish.tasks` + `AssetResolverService` | Propagates `userId`, `signal` | Facade via tasks | None dedicated | `SmartPublishController` |
| **GrowthEngine** | `ai/workflow/growthEngine.ts` | Post-publish value expansion tasks | `executeTask()`, `executeAll()` | Yes (via `GrowthTaskAgent`) | `BaseAgent -> ExecutionFacade` | `options.userId` optional | Sub-agent Facade | None dedicated | Growth workflow endpoints |
| **AIJob / AIJobService / AIWorker** | `models/aiJob.schema.js`, `services/aiJob.services.js`, `services/aiWorker.js` | Persistent MongoDB job queue, SHA-256 `inputFingerprint` idempotency, distributed worker lock & abortable shutdown | `createOrFindJob()`, `completeJob()`, `failJob()`, `AIWorker.start/stop()` | Stores `promptVersion` | Currently executes media analysis; schema already defines `article_planning` & `article_writing` | `user` ObjectId required | Distributed lock + graceful `AbortController` | `productionReadiness.test.js` | `AIWorker`, course/media intelligence |

---

## 4. Duplicate Responsibilities & Concrete Defects Found

1. **Three Divergent Planning / Outline Implementations**:
   - `PlannerAgent` (`PlannerOutline`), `PublisherPlannerAgent` (`PublisherPlan`), and `OutlineGeneratorService` (`ContentOutline`) all produce article outlines with incompatible schemas (`outline: [{ level, title, points }]` vs `sections: [{ id, heading, purpose, keyPoints }] + introduction + conclusion + faq`).
   - **Canonical choice**: Keep `OutlineGeneratorService` / canonical `OutlineAgent` (`ContentOutline`) as the rich primary outline contract, and unify `PlannerAgent` to produce a compatible structure (with an adapter for legacy `/ai/v1/planner` & `PublisherPlannerAgent` callers).
2. **Two Divergent Writer Implementations + Singleton Concurrency Bug**:
   - `WriterAgent` outputs `{ markdown, imageSuggestions?, visualSuggestions? }` while `PublisherWriterAgent` outputs `{ blocks, wordCount, rawMarkdown, contentVersion }`.
   - **Defect in `ai/agent/writer.agent.ts:33,43,77`**: `WriterAgent` stores `private currentOutlineHeadings: string[] = []` on the instance. Concurrent calls to a shared instance overwrite each other's heading list before `validate()` executes.
   - **Canonical choice**: Single stateless `WriterAgent` (accepting normalized `Outline` input, validating headings via execution-scoped context rather than instance fields, and optionally structuring `blocks-v1` + canonical HTML via `ContentStructureService`).
3. **Five Overlapping Orchestration Paths & Context Propagation Leaks**:
   - `PublisherOrchestrator.createContext()` (`ai/publisher/publisherOrchestrator.ts:72-84`) omits `brandVoice` and `brandVoiceId` when constructing `ctx.input`, even though `execute()` reads them on lines 101–102.
   - `PublisherPipelineWorkflow.execute()` (`ai/workflow/publisherPipeline.workflow.ts:88-91`) omits `userId`, `brandVoice`, and `brandVoiceId` when calling `PlannerAgent` and `WriterAgent`, bypassing per-user concurrency bucketing.
   - `PublishingEngine.executeTask()` (`ai/workflow/publishingEngine.ts:58-61`) does not forward `context.userId` unless explicitly passed in `options`.
   - `ai/workflow/orchestratedWorkflows.ts` (`tutorialWorkflow`, `affiliateWorkflow`, `newsWorkflow`, `comparisonWorkflow`), `ai/pipeline/*.js`, and `ai/agent/publisher.agent.ts` have **zero production callers** and should be formally deprecated/archived rather than expanded.

---

## 5. End-to-End Workflow Trace & Failure/Loss Analysis

Tracing the live Content Studio flow (`useContentStudio.ts`):

1. **Step 1 (Ideas + Intelligence)**: Client calls `POST /ai/v1/content-studio/intelligence` and `POST /ai/v1/content-studio/ideas`. State stored only in browser `Zustand` (`contentStudioStore.ts`).
2. **Step 2 (Brief)**: Client calls `POST /ai/v1/content-studio/brief` per selected idea. Stored in `Zustand`.
3. **Step 3 (Outline)**: Client calls `POST /ai/v1/content-studio/outline` (`ContentBrief.targetAudience: string[]`). Stored in `Zustand`.
   - *Failure/Masking risk*: On HTTP `429`/`401`/`503`, `contentStudio.api.ts:601-676` (`S2-INT-08`) silently returns a hardcoded 3-section client outline instead of surfacing the error.
4. **Step 4 (Writing → Editor Handoff)**:
   - Frontend manually translates `ContentOutline` → `PlannerResponse` (`useContentStudio.ts:744-750`), flattening `purpose`, `introduction`, and `faq` into `additionalInstructions`.
   - Frontend streams `POST /ai/v1/writer/stream` (`WriterAgent`).
   - *Failure/Loss risk*: If streaming fails or returns `< 150` chars, `useContentStudio.ts:804-849` silently constructs a boilerplate Markdown draft from the outline; there is **no server-side checkpoint** to resume writing without re-running from scratch.
   - Frontend calls `POST /ai/v1/structure` (blocks-v1), `aiVisualApi.searchImages` (cover), `toEditorHtml()`, `buildStudioDraftPayload()`, and `POST /post/create` (`published: false`).
   - *Duplication risk*: Retrying Step 4 after a network timeout on `POST /post/create` can create duplicate draft `Post` documents because there is no workflow idempotency key (`workflowRunId` / `inputFingerprint`).
5. **Step 5 (Editor → Review → Publish)**:
   - `EditorShell` loads canonical HTML (`resolvePostEditorContent`), autosaves via `AutoSaveQueueController`, snapshots via `ArticleVersionService`, optionally runs `SmartPublishWorkflow` / `PublishingEngine`, and **requires explicit human approval** to call `POST /post/public`.

---

## 6. Deferred Sprint 2 Findings — WP5.1 Dependency Assessment

| ID | Finding | Interferes with WP5.1? | Assessment & Action |
| :--- | :--- | :---: | :--- |
| **S2-INT-06** (P2) | TipTap `@tiptap/extension-table` missing (`src/features/editor/extensions/index.ts`) | **Indirectly (High)** | Unified Writer & Sprint 3 Research/Comparison articles frequently emit Markdown tables; without table extension registration, TipTap flattens tables on editor load/autosave. **Track as mandatory early Sprint 3 cleanup (Phase 0 / parallel with WP5.1).** |
| **S2-INT-07** (P2) | Non-transactional multi-doc writes, `ArticleVersion.html` required non-empty, locale-shared version history | **Low-Medium** | Does not block WP5.1 unification, but workflow checkpointing into `ArticleVersion` must never pass empty `html` (`""`) and should record `locale` metadata when ready. |
| **S2-INT-08** (P2) | Content Studio client-side fake outline fallback (`contentStudio.api.ts:601-676`) & client boilerplate draft fallback (`useContentStudio.ts:804-849`) | **Directly (High)** | Directly interferes with WP5.1 workflow error propagation, retry UX, and checkpoint resume because `429`/`401`/`503` failures are masked as "successful" fake outputs. **Track as mandatory early Sprint 3 cleanup alongside WP5.1.** |
| **S2-INT-09** (P3) | Multi-tab autosave concurrency & parent-only inventory/internal-link queries | **No** | Does not block WP5.1; can remain in P3 backlog. |
| **S2-INT-10** (P3) | Admin authorization parity in `PublishingController`, `SmartPublishController`, `verifyPostOwnership` | **No** | Fail-closed (`403`); does not block WP5.1. Can be aligned cleanly when unifying `PublisherAgent` / publishing controllers. |

---

## 7. Pre-Audit Git Baseline

- **Frontend (`open-trash-tech`)**: `develop` @ `6715acb` (0 tracked modifications; 2 untracked Sprint 2 Post-P1 audit reports in `docs/ai/`).
- **Backend (`open-trash-tech-be`)**: `develop` @ `a3285c0` (pre-existing unstaged diff on `tests/sprint2P1ContentStudioOutlineContract.test.js`: `1 file changed, 9 insertions(+), 5 deletions(-)`).
