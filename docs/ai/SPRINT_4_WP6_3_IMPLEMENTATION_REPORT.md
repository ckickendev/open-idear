# Sprint 4 WP6.3 — FactCheckAgent Implementation Report

**Date**: 2026-12-11  
**Scope**: WP6.3 only (`FactCheckAgent`, claim extraction & evidence-matching contracts, deterministic post-LLM validation, and opt-in orchestrator/checkpoint integration). WP6.4 (`AEOOptimizerAgent`) was **not** started.  
**Dependencies Added**: None (`0` new packages).  
**Direct Web Searches in `FactCheckAgent`**: None (`FactCheckAgent` evaluates strictly against the existing WP6.2 `ResearchReport` and returns `additionalResearchRequired: true` when more evidence is needed).  
**Database / Infrastructure Changes**: None (`CHECKPOINT_SCHEMA_VERSION = 1` and `MAX_CHECKPOINT_BYTES = 256 KB` preserved).

---

## 1. Summary of Changes

### 1.1 Claim Extraction & `FactCheckReport` Contracts (`open-trash-tech-be/ai/research/factCheck.schema.ts`)
- Defined versioned Zod schemas (`FACT_CHECK_REPORT_SCHEMA_VERSION = 1`, `MAX_FACT_CHECK_CLAIMS = 30`, `MAX_FACT_CHECK_REPORT_BYTES = 64 KB`):
  - `ClaimCategoryEnum`: `"verifiable_statement" | "quantitative" | "date_timeline" | "named_entity" | "technical_spec" | "comparative_causal"`
  - `ExtractedClaimSchema`: deterministic application-assigned `claimId` (`/^clm_\d+$/`), `claimText`, `category`, optional `sectionHeading`, optional `contextExcerpt`.
  - `FactCheckClassificationEnum`: `"supported" | "contradicted" | "insufficient_evidence" | "conflicting" | "not_verifiable"`
  - `FactCheckClaimResultSchema`: `claimId`, `claimText`, `category`, `classification`, `sourceIds`, `evidenceExplanation`, `uncertaintyNote`, optional `sectionHeading`, optional `contextExcerpt`, optional `revisionSuggestion`.
  - `FactCheckReportSchema`: `schemaVersion: 1`, `factCheckId`, `generatedAt`, optional `researchId`, `status` (`"verified" | "review_required" | "issues_found" | "insufficient_evidence"`), `reviewRequired`, `additionalResearchRequired`, `counts`, `claims`, `warnings`, `recommendations`.

### 1.2 Deterministic Validation Service (`open-trash-tech-be/ai/research/factCheckValidator.service.ts`)
- Implemented pure, zero-LLM `FactCheckValidationService` (`factCheckValidationService`, exported via `open-trash-tech-be/ai/research/index.ts`):
  - `isNonFactualStatement(text)`: excludes opinions, recommendations, clearly labeled hypotheses, and editorial transitions from factual claim verification.
  - Assigns stable application-owned `clm_1..clm_N` IDs — never trusting LLM-supplied IDs.
  - Strips fabricated/unknown `sourceIds` with structured warnings.
  - Reuses WP6.2 `hasUsableEvidenceContent(source)` so URL/title alone and `retrievalStatus === "failed"` NEVER qualify as supporting or contradicting evidence:
    - `"supported"` without usable retrieved evidence -> downgraded to `"insufficient_evidence"`.
    - `"contradicted"` without usable retrieved evidence -> downgraded to `"insufficient_evidence"` (with explicit note that failed retrieval is not evidence of contradiction).
    - `"conflicting"` is preserved explicitly without collapsing to one side.
  - Provides separate structured `revisionSuggestion` entries for non-supported claims without mutating the original article.
  - Deterministically computes `counts`, `additionalResearchRequired`, `reviewRequired`, and `status` (never equating LLM confidence with factual certainty).
  - `validateReport(raw, researchReport?)`: enforces Zod schema, unique `claimId`s, valid `sourceId`s, usable-evidence invariants, and the `64 KB` ceiling.

### 1.3 Prompt Template & `FactCheckAgent`
- Added `open-trash-tech-be/src/ai/prompts/fact-check.v1.md` (`temperature: 0.1`, `maxTokens: 3072`) with strict `<UNTRUSTED_ARTICLE_CONTENT>` and `<UNTRUSTED_RESEARCH_EVIDENCE>` boundaries, non-factual exclusion rules, 5-way classification rules, and optional revision suggestions.
- Registered `"fact-check"` variable contract in `open-trash-tech-be/ai/prompt/contracts.ts`.
- Created `open-trash-tech-be/ai/agent/factCheck.agent.ts`:
  - Uses `aiExecutionFacade.execute()` (`scope: "editor"`, `promptName: "fact-check"`, `promptVersion: "v1"`, `responseFormat: "json"`, `defaultModel: "fast"`, propagating `userId` and `AbortSignal`).
  - Sanitizes untrusted evidence snippets via `sanitizeUntrustedSnippetForPrompt()` before prompt interpolation.
  - Fails safely with `FactCheckError("FACT_CHECK_OUTPUT_INVALID", ..., 502)` on malformed LLM output (never silently returning `"verified"`).
  - Never calls Gemini SDK, `WebSearchProvider`, or `SafeWebFetcher` directly.

### 1.4 `ContentGenerationOrchestrator` & `AIJob` Checkpoint Integration
- Extended `open-trash-tech-be/ai/workflow/workflowCheckpoint.schema.ts` while preserving `CHECKPOINT_SCHEMA_VERSION = 1` and `MAX_CHECKPOINT_BYTES = 256 KB`:
  - Added `"fact_check"` to `CONTENT_GENERATION_STAGES` and `STAGE_PROGRESS_MAP` (`fact_check: 85`).
  - Added optional `factCheck: FactCheckReportSchema.optional()` on `stages`.
- Extended `open-trash-tech-be/ai/workflow/contentGeneration.orchestrator.ts`:
  - Added opt-in `enableFactCheck?: boolean` to `TopicGenerationInput`, `BriefGenerationInput`, and `OutlineGenerationInput`.
  - Added optional `factCheckReport?: FactCheckReport` and `reviewRequired?: boolean` to `ContentGenerationResult`.
  - Wired opt-in Stage 3 (`fact_check`) after `writing` in `generateFromBriefWithCheckpoints()` and `generateFromOutline()`.
  - Persists `fact_check` checkpoint before advancing to `draft_ready`; recovery skips completed `research`, `outline`, `writing`, and `fact_check` stages with zero duplicate work.
  - Preserves original article `html` and `markdown` unmodified and enforces `published: false` and `requiresHumanApproval: true`.

---

## 2. Modified & Added Files

| File | Action | Purpose |
| :--- | :--- | :--- |
| `open-trash-tech-be/ai/research/factCheck.schema.ts` | Created | Versioned Zod contracts for claim extraction and `FactCheckReport` (`64 KB` cap) |
| `open-trash-tech-be/ai/research/factCheckValidator.service.ts` | Created | Pure zero-LLM `FactCheckValidationService` & `isNonFactualStatement()` |
| `open-trash-tech-be/ai/research/index.ts` | Modified | Exported WP6.3 schemas, types, and `factCheckValidationService` |
| `open-trash-tech-be/src/ai/prompts/fact-check.v1.md` | Created | Versioned `fact-check` prompt template with untrusted data boundaries |
| `open-trash-tech-be/ai/prompt/contracts.ts` | Modified | Registered `"fact-check"` prompt variable contract |
| `open-trash-tech-be/ai/agent/factCheck.agent.ts` | Created | Canonical `FactCheckAgent` using `ExecutionFacade` + `PromptRegistry` |
| `open-trash-tech-be/ai/workflow/workflowCheckpoint.schema.ts` | Modified | Added optional `fact_check` stage and `stages.factCheck` (`v1`, `256 KB` unchanged) |
| `open-trash-tech-be/ai/workflow/contentGeneration.orchestrator.ts` | Modified | Added opt-in `enableFactCheck` stage, checkpoint recovery, and `reviewRequired` propagation |
| `open-trash-tech-be/tests/sprint4Wp63FactCheckAgent.test.js` | Created | 19-scenario deterministic offline test suite |

---

## 3. Compatibility, Security & Known Limitations

- **Backward Compatibility**: Legacy workflows omitting `enableFactCheck` and legacy `AIJob` checkpoints without `stages.factCheck` behave identically with zero migrations.
- **Security**: Prompt injection payloads inside retrieved evidence snippets are neutralized via `sanitizeUntrustedSnippetForPrompt()` before prompt interpolation; `FactCheckAgent` inherits per-user rate limits, concurrency limits, retry budgets, and `AbortSignal` from `ExecutionFacade`; zero outbound network requests occur during fact-checking.
- **Known Limitations**:
  - Structural evidence validation confirms that cited `sourceIds` exist in `ResearchReport` and contain usable retrieved text, but does not independently perform external web fact verification beyond the provided `ResearchReport` (when coverage is missing, `additionalResearchRequired: true` is returned for workflow/human decision).
  - Non-factual filtering uses deterministic editorial-marker heuristics combined with prompt instructions; nuanced rhetorical statements may still surface as `not_verifiable` for human editorial review.
