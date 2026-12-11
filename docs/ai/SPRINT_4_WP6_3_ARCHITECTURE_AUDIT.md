# Sprint 4 WP6.3 — FactCheckAgent Architecture Audit

**Date**: 2026-12-10  
**Scope**: Read-only Phase 0 audit of WP6.1/WP6.2 research & evidence contracts, `WriterAgent`, `ContentGenerationOrchestrator`, `WorkflowCheckpointService`, and `PromptRegistry` prior to implementing `FactCheckAgent`.  
**Status**: Complete (zero source files modified during Phase 0).

---

## 1. Existing Capabilities & Reusable Components

| Component | Path | Reuse Strategy for WP6.3 |
| :--- | :--- | :--- |
| `ResearchReport` & `hasUsableEvidenceContent` | `open-trash-tech-be/ai/research/evidence.schema.ts` | Reuse directly as the authoritative source/evidence input to `FactCheckAgent`. |
| `EvidenceValidationService` & `sanitizeUntrustedSnippetForPrompt` | `open-trash-tech-be/ai/research/evidenceValidator.service.ts` | Reuse directly to validate `ResearchReport` sources, verify usable retrieved text, and neutralize prompt-injection directives in evidence snippets before prompt interpolation. |
| `ExecutionFacade` & `PromptRegistry` | `open-trash-tech-be/ai/execution/`, `ai/prompt/contracts.ts`, `src/ai/prompts/` | Register `fact-check.v1.md` and `"fact-check"` variable contract; execute all LLM calls exclusively through `aiExecutionFacade.execute()` (inheriting retry policy, per-user rate limiting, concurrency limiting, and `AbortSignal`). |
| `CanonicalExecutionContext` | `open-trash-tech-be/ai/agent/canonical/` | Reuse for `userId`, `articleId`, `locale`, `requestId`, `featureId`, `workflowId`, and `signal`. |
| `WriterAgent` | `open-trash-tech-be/ai/agent/writer.agent.ts` | Unchanged output contract (`markdown`, `html`, `blocks`, `wordCount`, `estimatedReadingTime`); `FactCheckAgent` evaluates the generated article without mutating it. |
| `ContentGenerationOrchestrator` | `open-trash-tech-be/ai/workflow/contentGeneration.orchestrator.ts` | Extend with opt-in `enableFactCheck?: boolean` stage after `writing` (`research -> outline -> writing -> fact_check -> draft_ready`), returning `factCheckReport?: FactCheckReport` and `reviewRequired?: boolean` on `ContentGenerationResult`. |
| `WorkflowCheckpointService` & `WorkflowCheckpointPayloadSchema` | `open-trash-tech-be/ai/workflow/workflowCheckpoint.schema.ts`, `workflowCheckpoint.service.ts` | Preserve `CHECKPOINT_SCHEMA_VERSION = 1`, `MAX_CHECKPOINT_BYTES = 256 KB`, `lockToken`, `checkpointSeq` fencing, and terminal-only cleanup; add optional `fact_check` stage and optional `stages.factCheck`. |
| Existing review agent | `open-trash-tech-be/ai/agent/review.agent.ts` (`review.v1.md`) | General editorial quality review only — does **not** perform claim extraction or evidence-grounded verification against `ResearchReport`. Keep unchanged and separate. |

---

## 2. Exact Integration Points & Backward Compatibility Constraints

1. **Zero Breaking Changes to Legacy Workflows**:
   - `enableFactCheck` MUST default to `false`/omitted so existing topic/brief/outline workflows and all 26 existing backend test suites behave identically.
   - `WorkflowCheckpointPayloadSchema` MUST retain `CHECKPOINT_SCHEMA_VERSION = 1` and `MAX_CHECKPOINT_BYTES = 256 * 1024`; `stages.factCheck` is strictly optional so legacy checkpoints without `factCheck` validate and restore unchanged.
2. **Checkpoint Size Budget (`256 KB`)**:
   - `ResearchReport` is capped at `128 KB`.
   - `FactCheckReport` should be capped at `MAX_FACT_CHECK_REPORT_BYTES = 64 * 1024` (64 KB), with deterministic bounded counts (`MAX_FACT_CHECK_CLAIMS = 30`) and bounded text fields so `research + outline + writer + factCheck` fits safely under `256 KB`.
3. **No Web Search Inside `FactCheckAgent`**:
   - `FactCheckAgent` MUST NOT call `WebSearchProvider` or `SafeWebFetcher`.
   - When claims lack sufficient evidence in the provided `ResearchReport` (or no `ResearchReport` / zero usable sources exist), it marks those claims `insufficient_evidence` (or `not_verifiable`) and sets `additionalResearchRequired: true` with explicit recommendations.
4. **Deterministic Post-LLM Validation**:
   - Application code assigns stable `claimId`s (`clm_1..clm_N`) — never trusting LLM-assigned IDs.
   - Deterministic validator strips fabricated `sourceIds`, verifies every supporting source exists in `ResearchReport` and passes `hasUsableEvidenceContent(source)`, ensures failed retrieval is never treated as contradiction, preserves `conflicting` claims, and downgrades unsupported `"supported"` claims to `"insufficient_evidence"`.
5. **Human-in-the-Loop Invariants**:
   - `FactCheckAgent` never mutates the article, never sets `published: true`, and never removes conflicting evidence.
   - All revision suggestions are returned as separate structured data (`revisionSuggestion?: string`) for human editor review.
   - If critical unsupported/contradicted/conflicting claims exist, `ContentGenerationOrchestrator` sets `reviewRequired: true` and `FactCheckReport.status` reflects `"review_required"` / `"issues_found"` rather than `"verified"`.
