# OpenIdear Sprint 3 — WP5.1B Implementation Report: Agent & Orchestration Unification

**Date**: 2026-12-10  
**Scope**: WP5.1B only — Canonical Planner, Outline, and Writer consolidation + canonical backend `ContentGenerationOrchestrator` + removal of lossy frontend outline-to-planner flattening.  
**WP5.1C & WP5.1D Status**: **NOT STARTED** (PublishingEngine unification deferred to WP5.1C; persistent `AIJob` workflow checkpoints deferred to WP5.1D).

---

## 1. Status Summary

| Objective | Status | Canonical Owner & Outcome |
| :--- | :--- | :--- |
| **Phase A — Planning & Outline Unification** | **RESOLVED** | **`PlannerAgent`** (canonical topic planner) + **`OutlineAgent`** (`ai/agent/outline.agent.ts`, canonical Content Studio outline agent preserving `ContentBrief.targetAudience: string[]`, `introduction`, `sections`, `conclusion`, `faq`). `PublisherPlannerAgent` migrated to a thin compatibility adapter delegating to canonical `PlannerAgent` (zero duplicate `publisher-planner` LLM calls). |
| **Phase B — Writer Unification** | **RESOLVED** | **`WriterAgent`** (`ai/agent/writer.agent.ts`) upgraded as the single canonical writer supporting both JSON & SSE streaming, accepting canonical `ContentOutline` (+ `ContentBrief`) or legacy `PlannerOutline`, preserving Phase 0 concurrency safety, and optionally emitting sanitized authoritative `html` + `blocks-v1`. `PublisherWriterAgent` migrated to a thin adapter delegating to canonical `WriterAgent` (zero duplicate `publisher-writer` LLM calls). |
| **Phase C — Content Generation Orchestration** | **RESOLVED** | Created canonical **`ContentGenerationOrchestrator`** (`ai/workflow/contentGeneration.orchestrator.ts`) coordinating `PlannerAgent / OutlineAgent → WriterAgent → Sanitized HTML + Markdown + blocks-v1`. Migrated `PublisherPipelineWorkflow`, `AIController` (`generateContentStudioOutline`, `writeArticle`, `streamArticle`), and frontend `useContentStudio.ts` Step 4 (removed 40-line lossy `ContentOutline → PlannerResponse` conversion). |

---

## 2. Canonical Selection Rationale

1. **Canonical Planner (`PlannerAgent`) & Canonical Outline (`OutlineAgent`)**:
   - Kept **separate** because they serve distinct domain stages: `PlannerAgent` turns a raw topic into a `PlannerOutline` (`POST /ai/v1/planner`, `PublisherPipelineWorkflow`, `PublisherOrchestrator`), whereas `OutlineAgent` (wrapping `OutlineGeneratorService`) consumes a validated `ContentIdea` + `ContentBrief` (`targetAudience: string[]`) to produce a rich `ContentOutline` (`introduction`, `sections[]` with `purpose` & `keyPoints`, `conclusion`, `faq`).
   - `PublisherPlannerAgent` was the true duplicate — now refactored into a thin `@deprecated` adapter over `PlannerAgent`.
2. **Canonical Writer (`WriterAgent`)**:
   - Chosen over `PublisherWriterAgent` because `WriterAgent` already owned SSE streaming (`executeStream`), JSON structured output (`WriterSchema`), visual/image suggestions, Phase 0 concurrency-safe per-execution heading validation, and full `BaseAgent → ExecutionFacade` governance.
   - `PublisherWriterAgent`'s `blocks-v1` capability was folded into `WriterAgent` via opt-in `includeBlocks: true` (+ `includeHtml: true` with centralized `sanitizeArticleHtml`), reducing `PublisherWriterAgent` to a thin `@deprecated` adapter.
3. **Canonical Orchestration (`ContentGenerationOrchestrator`)**:
   - Owns backend sequencing (`generateFromTopic`, `generateFromBrief`, `generateFromOutline`), `CanonicalExecutionContext` propagation, `AbortSignal` enforcement, and `published: false` invariant.
   - Frontend (`useContentStudio.ts`) now focuses on UI state/interactions and sends canonical `{ outline, brief }` directly to `/ai/v1/writer/stream`.

---

## 3. Before / After Architecture

- **Before**: 3 independent planning/outline LLM callers (`PlannerAgent`, `PublisherPlannerAgent`, `OutlineGeneratorService`), 2 independent writer LLM callers (`WriterAgent`, `PublisherWriterAgent`), duplicated orchestration in `PublisherPipelineWorkflow` and `PublisherOrchestrator`, and a 40-line lossy `ContentOutline → PlannerResponse` conversion in `useContentStudio.ts`.
- **After**:
  - `Topic → PlannerAgent → WriterAgent` (via `ContentGenerationOrchestrator` ← `PublisherPipelineWorkflow`; and via thin adapters ← `PublisherOrchestrator`).
  - `Selected Idea + ContentBrief (targetAudience: string[]) → OutlineAgent → WriterAgent` (both `ContentGenerationOrchestrator.generateFromBrief` and Content Studio Step 3 → Step 4 streaming directly with `{ outline, brief }`).
  - Every active generation path runs through `ExecutionFacade`, `PromptRegistry`, explicit-only `BrandVoiceService`, and Sprint 1–2 retry/rate-limit/concurrency governance.

---

## 4. Files Changed

### Backend (`open-trash-tech-be`)
- `ai/agent/outline.agent.ts` *(created)*: Canonical `OutlineAgent` + `outlineAgent` singleton.
- `ai/agent/publisher/publisherPlanner.agent.ts` *(modified)*: Thin `@deprecated` adapter delegating to canonical `PlannerAgent`.
- `ai/agent/writer.agent.ts` *(modified)*: Canonical `WriterAgent` with pure `normalizeWriterExecutionInput()`, native `ContentOutline` + `ContentBrief` support in `execute()` and `executeStream()`, and optional `includeBlocks` / sanitized `includeHtml`.
- `ai/agent/publisher/publisherWriter.agent.ts` *(modified)*: Thin `@deprecated` adapter delegating to canonical `WriterAgent`.
- `ai/agent/index.ts` *(modified)*: Exports `OutlineAgent`, `outlineAgent`, `normalizeWriterExecutionInput`, `ExtendedWriterOutput`.
- `ai/workflow/contentGeneration.orchestrator.ts` *(created)*: Canonical `ContentGenerationOrchestrator`.
- `ai/workflow/publisherPipeline.workflow.ts` *(modified)*: Delegates to `ContentGenerationOrchestrator` preserving `PublisherPipelineResult`.
- `ai/workflow/orchestratedWorkflows.ts` *(modified)*: Marked `@deprecated` with verified zero-caller audit evidence.
- `controllers/ai.controller.js` *(modified)*: Wired `generateContentStudioOutline` to `outlineAgent` + `createExecutionContext` + `AbortController`; upgraded `writeArticle` and `streamArticle` to accept canonical `outline` + `brief` directly alongside legacy `plan`.
- `tests/sprint3Wp51bAgentUnification.test.js` *(created)*: 6 deterministic tests for WP5.1B unification.

### Frontend (`open-trash-tech`)
- `src/features/ai/api/ai.api.ts` *(modified)*: Extended `aiApi.runWriterStream` payload type to accept canonical `outline` + `brief` alongside legacy `plan`.
- `src/features/content-studio/hooks/useContentStudio.ts` *(modified)*: Removed 40-line lossy `ContentOutline → PlannerResponse` conversion; Step 4 now sends `{ outline: currentOutline, brief: currentBrief }` directly to `/ai/v1/writer/stream`.

---

## 5. Remaining Compatibility Adapters & Deferred Scope

- **Retained `@deprecated` adapters** (until WP5.1C / legacy route retirement):
  - `PublisherPlannerAgent`, `PublisherWriterAgent` (for `PublisherOrchestrator` until WP5.1C).
  - `adaptContentOutlineToLegacyPlannerOutline`, `adaptContentOutlineToPublisherPlan` (from WP5.1A).
  - Legacy `plan` input support on `POST /ai/v1/writer` and `POST /ai/v1/writer/stream` (for non-Studio callers).
  - Legacy scaffolds (`ai/workflow/orchestratedWorkflows.ts`, `ai/pipeline/*.js`, `ai/agent/publisher.agent.ts`): deprecated with zero production callers; not speculatively deleted.
- **Deferred to WP5.1C**: Consolidating `PublisherOrchestrator`, `PublishingEngine`, and `SmartPublishWorkflow` behind a unified non-publishing `PublisherAgent`.
- **Deferred to WP5.1D**: Adding persistent `AIJob` workflow checkpoints, step resume, and idempotency keys.
