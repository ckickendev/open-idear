# OpenIdear Sprint 3 — WP5.1 Implementation Plan: Agent & Workflow Unification

**Plan Date**: 2026-12-10  
**Scope**: WP5.1 — Agent & Workflow Unification (+ tracked early Sprint 3 cleanup for `S2-INT-06` and `S2-INT-08`)  
**Status**: Planning only — awaiting review and approval before implementation.

---

## 1. Proposed Target-State Architecture

Unify all article generation and publishing assistance behind **4 canonical agents** and **1 thin server-side `ContentWorkflowCoordinator`** backed by existing `ExecutionFacade`, `PromptRegistry`, `AIJob`, `Post` (`published: false`), and `ArticleVersion` — with **zero new databases, zero Redis, and zero breaking route changes**.

```mermaid
flowchart LR
    subgraph WORKFLOW["Unified Content Workflow (ContentWorkflowCoordinator)"]
        S1["1. Ideas + Inventory<br/>(PlannerAgent.ideas)"]
        S2["2. Brief<br/>(PlannerAgent.brief)"]
        S3["3. Research Hook<br/>(WP5.2 extension slot)"]
        S4["4. Outline<br/>(OutlineAgent)"]
        S5["5. Article Draft<br/>(WriterAgent)"]
        S6["6. Editor Handoff<br/>(Post draft, published:false)"]
        S7["7. Preflight Review<br/>(PublisherAgent)"]
        S8["8. Human Approval<br/>(POST /post/public)"]
    end

    subgraph STATE["Existing Persistence (Zero New Infra)"]
        JOB["AIJob (workflowRunId, stepStatus,<br/>inputFingerprint, stepOutputs)"]
        POST["Post + PostTranslation<br/>(canonical HTML, blocks, seo, aiContext)"]
        VER["ArticleVersion<br/>(immutable checkpoints)"]
    end

    subgraph GOV["Existing Sprint 1-2 Governance"]
        FAC["ExecutionFacade + PromptRegistry<br/>BrandVoice + Retry + RateLimit + Concurrency"]
    end

    S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> S8
    S1 -.-> FAC
    S2 -.-> FAC
    S4 -.-> FAC
    S5 -.-> FAC
    S7 -.-> FAC

    WORKFLOW <--> JOB
    S6 --> POST
    S6 --> VER
    S8 --> POST
```

### Component Ownership

| Component | Canonical Owner | Legacy Callers Preserved via Thin Adapter |
| :--- | :--- | :--- |
| **Ideation & Brief** | `PlannerAgent` (wrapping `IdeaGeneratorService` + `BriefGeneratorService` + `ContentInventoryService`) | `POST /ai/v1/content-studio/ideas`, `POST /ai/v1/content-studio/brief`, `POST /ai/v1/planner` |
| **Outline Generation** | `OutlineAgent` (canonical `OutlineGeneratorService` + `ContentOutline` schema) | `POST /ai/v1/content-studio/outline`, `PublisherPlannerAgent` (adapter to `PublisherPlan`) |
| **Article Drafting** | `WriterAgent` (stateless heading validation, accepts `ContentOutline` or legacy `PlannerOutline`, supports JSON + SSE stream + `ContentStructureService`) | `POST /ai/v1/writer`, `POST /ai/v1/writer/stream`, `PublisherWriterAgent` (adapter), `PublisherPipelineWorkflow` |
| **Preflight & Metadata Review** | `PublisherAgent` (canonical facade over `PublishingEngine` + `SmartPublishWorkflow`, strictly non-publishing) | `PublishingController`, `SmartPublishController`, `POST /ai/v1/publisher/*` (retires dead `ai/agent/publisher.agent.ts`) |
| **Workflow Checkpointing** | `ContentWorkflowCoordinator` using existing `AIJob` + `Post` (`published: false`) + `ArticleVersion` | `useContentStudio` (incremental adoption), `PublisherOrchestrator`, `PublisherPipelineWorkflow` |

---

## 2. Canonical Agent Contracts

All four canonical agents share a common execution envelope (`CanonicalAgentContext` and `CanonicalAgentResult<T>`), keeping the abstraction minimal and directly aligned with `ExecutionFacade`.

### Shared Envelope (`ai/agent/canonical.types.ts`)

```ts
export interface CanonicalAgentContext {
  readonly userId: string;                     // Verified req.userInfo._id (never from payload)
  readonly articleId?: string;                 // Existing Post._id if editing/resuming
  readonly workflowRunId?: string;             // AIJob._id for checkpointing & tracing
  readonly locale: "en" | "vi";
  readonly brandVoice?: Partial<BrandVoiceProfile>; // Explicit only; never auto-defaulted
  readonly brandVoiceId?: string;
  readonly promptVersionOverride?: string;
  readonly signal?: AbortSignal;               // HTTP disconnect / AIWorker shutdown
}

export interface CanonicalExecutionMetadata {
  readonly promptName: string;
  readonly promptVersion: string;
  readonly provider: string;
  readonly model: string;
  readonly executionTimeMs: number;
  readonly tokenUsage?: TokenUsage;
  readonly estimatedCost?: number;
  readonly workflowRunId?: string;
}

export interface CanonicalAgentError {
  readonly code:
    | "VALIDATION_ERROR"
    | "UNAUTHORIZED"
    | "FORBIDDEN"
    | "RATE_LIMITED"
    | "CONCURRENCY_LIMIT_EXCEEDED"
    | "PROVIDER_ERROR"
    | "CANCELLED";
  readonly status: number;
  readonly message: string;                    // Secret-redacted
  readonly retryable: boolean;
}

export interface CanonicalAgentResult<T> {
  readonly success: boolean;
  readonly data?: T;
  readonly error?: CanonicalAgentError;
  readonly meta: CanonicalExecutionMetadata;
}
```

### Agent-Specific Contracts

1. **`PlannerAgent` (Canonical Ideation & Brief)**
   - **Inputs**:
     - `generateIdeas(input: { topic: string; contentGoal: ContentGoal; numberOfIdeas: number; inventory?: InventoryInspectionResult }, ctx: CanonicalAgentContext)`
     - `generateBrief(input: { idea: ContentIdea; existingCategories?: string[] }, ctx: CanonicalAgentContext)`
   - **Outputs**: `ContentIdea[]` (Zod-validated `ContentIdeaSchema`) and `ContentBrief` (`targetAudience: string[]`, `tone`, `length`, `category`, `objective`).
   - **Cancellation**: Propagates `ctx.signal` to `ExecutionFacade`; aborts cleanly before/during provider call with `code: "CANCELLED"` and releases concurrency permit.

2. **`OutlineAgent` (Canonical Outline)**
   - **Input**: `{ idea: ContentIdea; contentBrief: ContentBrief; researchFindings?: ResearchContext }` (`researchFindings` is optional, providing the clean WP5.2 extension slot).
   - **Output**: `ContentOutline` (`title`, `introduction`, `sections: [{ id, heading, purpose, keyPoints }]`, `conclusion`, `faq`).
   - **Compatibility Adapter**: `toLegacyPlannerOutline(outline: ContentOutline): PlannerOutline` and `toPublisherPlan(outline: ContentOutline): PublisherPlan` so `/ai/v1/planner` and `PublisherOrchestrator` remain 100% backward-compatible.

3. **`WriterAgent` (Canonical Stateless Article Writer)**
   - **Input**: `{ outline: ContentOutline | PlannerOutline; brief?: ContentBrief; additionalInstructions?: string; includeBlocks?: boolean }`.
   - **Output (non-stream)**: `{ html: string; markdown: string; blocks?: ArticleBlock[]; wordCount: number; imageSuggestions?: ImageSuggestion[]; visualSuggestions?: VisualSuggestion[] }` where `html` is sanitized via centralized `sanitizeArticleHtml`.
   - **Output (stream)**: `AsyncGenerator<string, TokenUsage, undefined>` preserving pre-token retry and post-first-token abort semantics.
   - **Bug Fix**: Eliminate `private currentOutlineHeadings` mutable instance state; validate heading preservation using per-call local variables.

4. **`PublisherAgent` (Canonical Preflight & Metadata Coordinator — Non-Publishing)**
   - **Input**: `{ postId: string; title: string; html: string; markdown?: string; locale: "en" | "vi"; tasks?: ("metadata" | "seo" | "review" | "category" | "coverImage" | "smartPublish")[] }`.
   - **Output**: `{ isReady: boolean; checks: Record<string, PublishTaskResult>; suggestions?: SmartPublishResult; warnings: string[] }`.
   - **Invariant**: **Never flips `published: true`**. Publishing remains exclusively behind explicit human approval (`POST /post/public`).

---

## 3. Workflow State & Checkpointing (Zero New Infrastructure)

Reuse existing MongoDB models without destructive migrations:

1. **`AIJob` (`models/aiJob.schema.js`) — Workflow Run & Step State**:
   - Already has `type` (`article_planning`, `article_writing`, `custom`), `status` (`queued | pending | processing | completed | failed | cancelled`), `user`, `inputFingerprint` (SHA-256 idempotency), `outputReference: { refType, refId }`, `promptVersion`, `attempts`, `error`, `errorCode`.
   - Add **purely optional, backward-compatible** fields (no migration needed):
     - `workflowStep?: "ideas" | "brief" | "research" | "outline" | "writing" | "editor_handoff" | "review"`
     - `checkpoints?: Schema.Types.Mixed` (bounded JSON snapshot of approved step outputs: `idea`, `brief`, `outline`, `postId` — excludes secrets and raw provider configs)
     - `articleId?: ObjectId` (ref `"post"`, indexed sparse)
   - **Idempotency**: Compute `inputFingerprint = sha256(userId + topic + selectedIdeaId + step + promptVersion + locale)`. Re-submitting an identical in-flight or completed step returns the existing checkpoint instead of duplicating LLM calls or creating duplicate `Post` drafts.
   - **Resume & Cancellation**: If Step 5 (`writing`) fails mid-stream, `AIJob` retains `status: "failed"` and `checkpoints.outline`; retrying resumes directly at `writing` without re-running `ideas`/`brief`/`outline`. Setting `status: "cancelled"` aborts via `AbortSignal`.
2. **`Post` (`models/post.schema.js`) — Canonical Draft & Human Approval Gate**:
   - Created at `editor_handoff` with `published: false`, `del_flag: 0`, sanitized `content` (authoritative HTML), auxiliary `markdown`, `blocks`, `hero`, `seo`, and sanitized `aiContext` containing `workflowRunId`.
3. **`ArticleVersion` (`models/articleVersion.schema.js`) — Immutable Checkpoints**:
   - Captures initial AI-generated draft (`v1.0`) and subsequent user-saved revisions; never accepts empty `html` (guarding against `S2-INT-07`), never auto-publishes on restore.

---

## 4. Phased Migration Sequence & File-Level Estimates

### Phase 0 — Early Sprint 3 Cleanup (`S2-INT-06` & `S2-INT-08`)
1. **Fix `S2-INT-06` (TipTap Table Support)**:
   - `open-trash-tech/src/features/editor/extensions/index.ts`: Register `@tiptap/extension-table`, `TableRow`, `TableHeader`, `TableCell` (check existing `package.json` first; only add if absent).
   - Add editor round-trip test verifying `<table>` survives TipTap load → edit → autosave → public render.
2. **Fix `S2-INT-08` (Remove Silent Fake Fallbacks in Content Studio)**:
   - `open-trash-tech/src/features/content-studio/api/contentStudio.api.ts`: Remove the hardcoded 3-section client outline fallback on `4xx`/`429`/`503`; propagate typed error (`status`, `retryAfter`, `message`) so UI shows actionable retry/rate-limit banners.
   - `open-trash-tech/src/features/content-studio/hooks/useContentStudio.ts`: Replace silent outline-boilerplate draft substitution on stream failure with an explicit retryable error state preserving the outline checkpoint.

### Phase 1 — Canonical Types & Bug Fixes in Existing Agents (Backend)
- `open-trash-tech-be/ai/agent/canonical.types.ts` *(new)*: Shared `CanonicalAgentContext`, `CanonicalAgentResult`, `CanonicalAgentError`, `CanonicalExecutionMetadata`.
- `open-trash-tech-be/ai/agent/writer.agent.ts` *(edit)*: Remove mutable `currentOutlineHeadings` instance property; accept both `ContentOutline` and `PlannerOutline`; ensure per-call heading validation is concurrency-safe.
- `open-trash-tech-be/ai/publisher/publisherOrchestrator.ts` *(edit)*: Fix `createContext()` to preserve `brandVoice` and `brandVoiceId`.
- `open-trash-tech-be/ai/workflow/publisherPipeline.workflow.ts` *(edit)*: Forward verified `userId`, `brandVoice`, `brandVoiceId`, and `signal` to `PlannerAgent` and `WriterAgent`.
- `open-trash-tech-be/ai/workflow/publishingEngine.ts` *(edit)*: Forward `context.userId` to `PublishTaskAgent.execute()`.

### Phase 2 — Canonical Agents & Adapters (Backend)
- `open-trash-tech-be/ai/agent/outline.agent.ts` *(new)*: Canonical `OutlineAgent` delegating to `OutlineGeneratorService` + `toLegacyPlannerOutline` / `toPublisherPlan` adapters.
- `open-trash-tech-be/ai/agent/planner.agent.ts` *(edit)*: Unify ideation/brief/legacy planning interfaces while keeping `POST /ai/v1/planner` response unchanged.
- `open-trash-tech-be/ai/agent/publisher.agent.ts` *(edit)*: Replace dead scaffold with canonical non-publishing `PublisherAgent` facade delegating to `PublishingEngine` + `SmartPublishWorkflow`.
- `open-trash-tech-be/ai/agent/publisher/publisherPlanner.agent.ts` & `publisherWriter.agent.ts` *(edit)*: Thin adapters delegating to canonical `OutlineAgent` and `WriterAgent`.
- Mark `ai/workflow/orchestratedWorkflows.ts` and `ai/pipeline/*.js` with `@deprecated` notices (do not delete without verifying zero external scripts).

### Phase 3 — Workflow State & Checkpoints via `AIJob` (Backend)
- `open-trash-tech-be/models/aiJob.schema.js` *(edit — additive optional fields only)*: Add `workflowStep`, `checkpoints`, `articleId`.
- `open-trash-tech-be/ai/workflow/contentWorkflow.coordinator.ts` *(new)*: Thin coordinator managing `workflowRunId`, SHA-256 step idempotency, checkpoint persistence on `AIJob`, resume-from-step, and cancellation.
- `open-trash-tech-be/controllers/ai.controller.js` *(edit)*: Wire optional `workflowRunId` through Content Studio & Writer endpoints; expose read-only `GET /ai/v1/workflow/:runId` (authenticated owner/admin only) for resume status.

### Phase 4 — Frontend Alignment (Minimal, Backward-Compatible)
- `open-trash-tech/src/features/content-studio/hooks/useContentStudio.ts` & `contentStudioStore.ts` *(edit)*: Pass `ContentOutline` directly to unified Writer contract (eliminating lossy `PlannerResponse` flattening), track `workflowRunId` for duplicate-draft prevention and resume after transient failure.

**Estimated Scope**: ~14 files touched across backend (10) and frontend (4); 3 new focused backend files; 0 database migrations; 0 new infrastructure services.

---

## 5. Backward Compatibility & Rollback Strategy

### Backward Compatibility
- All existing REST endpoints (`/ai/v1/planner`, `/ai/v1/writer`, `/ai/v1/writer/stream`, `/ai/v1/content-studio/*`, `/ai/v1/publisher*`, `/post/*`) retain identical URLs, HTTP methods, auth/rate-limit middleware, and response JSON shapes.
- `workflowRunId` is strictly optional on existing endpoints; clients that omit it continue working identically.
- `AIJob` schema additions are optional fields with `default: null` — zero migration required and safe for rolling restarts.

### Rollback Strategy
- Each phase (Phase 0 → 1 → 2 → 3 → 4) is independently revertible via `git revert` without database rollbacks because no destructive schema or data migrations are introduced.
- Legacy adapters (`PublisherPlannerAgent`, `PublisherWriterAgent`, `PublisherPipelineWorkflow`) preserve existing call signatures so callers can be switched back cleanly if any regression appears.

---

## 6. Test Strategy

All tests deterministic, offline, mocked provider boundary (zero live Gemini API calls):

1. **Early Cleanup Tests**:
   - `S2-INT-06`: TipTap table round-trip (`<table>` preserved through load → edit → save → `ArticleRenderer`).
   - `S2-INT-08`: Content Studio API surfaces `400`, `401`, `429`, `503` errors without substituting hardcoded mock outlines or boilerplate drafts.
2. **Concurrency & Context Propagation Tests**:
   - `WriterAgent` concurrent calls with different outlines validate their own headings independently (proving mutable-state race is fixed).
   - `PublisherOrchestrator.createContext()` preserves explicit `brandVoice` & `brandVoiceId` (and never injects `DEFAULT_BRAND_VOICE`).
   - `PublisherPipelineWorkflow` and `PublishingEngine` propagate verified `userId` to `AIConcurrencyLimiter` and `BrandVoiceService`.
3. **Canonical Agent & Adapter Contract Tests**:
   - `OutlineAgent` output adapts cleanly to `PlannerOutline` and `PublisherPlan`.
   - `WriterAgent` accepts `ContentOutline` directly without losing `introduction`, `purpose`, or `faq`.
   - `PublisherAgent` aggregates preflight checks and **never** sets `published: true`.
4. **Workflow Checkpoint & Idempotency Tests**:
   - `ContentWorkflowCoordinator` creates `AIJob` checkpoint per step, deduplicates identical in-flight/completed step requests via `inputFingerprint`, resumes at `writing` after a simulated mid-stream failure without re-running `outline`, and stops cleanly on `AbortSignal`.
   - Cross-user access to `GET /ai/v1/workflow/:runId` returns `403`.
5. **Full Regression Gate**:
   - All 17 Sprint 1 + Sprint 2 backend suites (`166+` assertions) and all 7 frontend suites (`62+` assertions) + `tsc --noEmit --skipLibCheck` + targeted ESLint must remain green.

---

## 7. Explicit Acceptance Criteria for WP5.1

WP5.1 is complete only when all of the following are verified:

1. `S2-INT-06` (TipTap table extension) and `S2-INT-08` (removal of silent fake outline/draft fallbacks) are resolved and covered by regression tests.
2. `WriterAgent` is concurrency-safe (zero mutable instance heading state) and accepts canonical `ContentOutline` directly.
3. `PublisherOrchestrator`, `PublisherPipelineWorkflow`, and `PublishingEngine` propagate verified `userId`, explicit `brandVoice`/`brandVoiceId`, and `AbortSignal` end-to-end with zero duplicate concurrency permits.
4. Canonical `PlannerAgent`, `OutlineAgent`, `WriterAgent`, and non-publishing `PublisherAgent` are wired through `ExecutionFacade` and `PromptRegistry` with backward-compatible adapters for legacy routes.
5. `ContentWorkflowCoordinator` persists workflow step checkpoints and SHA-256 idempotency keys in existing `AIJob` records linked to `Post` (`published: false`) and `ArticleVersion`, supporting resume-after-failure and cancellation with zero new infrastructure.
6. Human approval remains mandatory (`published: false` until explicit `POST /post/public`); centralized HTML sanitization, canonical rendering precedence, and all Sprint 1–2 security/governance tests remain green.
