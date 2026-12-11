# Sprint 4 WP6.3 — FactCheckAgent Implementation Roadmap

**Date**: 2026-12-10  
**Scope**: WP6.3 only (`FactCheckAgent` + deterministic claim/evidence contracts + orchestrator/checkpoint integration). WP6.4 (`AEOOptimizerAgent`) is explicitly out of scope.

---

## Step 1 — Claim Extraction & FactCheckReport Contract (`ai/research/factCheck.schema.ts`)
- Define versioned Zod contracts (`FACT_CHECK_REPORT_SCHEMA_VERSION = 1`, `MAX_FACT_CHECK_CLAIMS = 30`, `MAX_FACT_CHECK_REPORT_BYTES = 64 * 1024`):
  - `ClaimCategoryEnum`: `"verifiable_statement" | "quantitative" | "date_timeline" | "named_entity" | "technical_spec" | "comparative_causal"`
  - `ExtractedClaimSchema`: application-assigned `claimId` (`/^clm_\d+$/`), `text`, `category`, optional `sectionHeading`, optional `contextExcerpt`.
  - `FactCheckClassificationEnum`: `"supported" | "contradicted" | "insufficient_evidence" | "conflicting" | "not_verifiable"`
  - `FactCheckClaimResultSchema`: `claimId`, `claimText`, `category`, `classification`, `sourceIds`, `evidenceExplanation`, `uncertaintyNote`, optional `sectionHeading`, optional `contextExcerpt`, optional `revisionSuggestion`.
  - `FactCheckStatusEnum`: `"verified" | "review_required" | "issues_found" | "insufficient_evidence"`
  - `FactCheckReportSchema`: `schemaVersion: 1`, `factCheckId`, `generatedAt`, optional `researchId`, `status`, `reviewRequired`, `additionalResearchRequired`, `counts`, `claims`, `warnings`, `recommendations`.
- Implement deterministic `FactCheckValidationService` (`ai/research/factCheckValidator.service.ts`):
  - Filters out non-factual candidates (opinions, recommendations, clearly labeled hypotheses, creative language, editorial transitions).
  - Assigns deterministic `clm_1..clm_N` IDs in application code.
  - Validates every `sourceId` against `ResearchReport.sources` and `hasUsableEvidenceContent(source)`.
  - Rejects/strips fabricated `sourceIds` with structured warnings.
  - Enforces:
    - `"supported"` requires `>= 1` usable retrieved source (else downgraded to `"insufficient_evidence"`).
    - `"contradicted"` requires `>= 1` usable retrieved source (failed retrieval is NEVER evidence of contradiction — downgraded to `"insufficient_evidence"` with explicit note).
    - `"conflicting"` is preserved explicitly (never collapsed to one side; warns if `< 2` usable retrieved sources).
    - `"not_verifiable"` and `"insufficient_evidence"` preserved cleanly with optional revision suggestions.
  - Computes `counts`, `additionalResearchRequired`, `reviewRequired`, and `status` deterministically (never trusting LLM self-rated status or confidence).
  - Enforces `MAX_FACT_CHECK_REPORT_BYTES = 64 KB`.

## Step 2 — Prompt Template & `FactCheckAgent`
- Add `src/ai/prompts/fact-check.v1.md` with strict `<UNTRUSTED_ARTICLE_CONTENT>` and `<UNTRUSTED_RESEARCH_EVIDENCE>` boundaries, non-factual exclusion rules, 5-way classification rules, and optional revision suggestions.
- Register `"fact-check"` contract in `ai/prompt/contracts.ts`.
- Create `open-trash-tech-be/ai/agent/factCheck.agent.ts`:
  - Validates input (`articleContent`, optional `articleTitle`, optional `researchReport`, optional `locale`, optional `maxClaims`).
  - Sanitizes untrusted evidence snippets via `sanitizeUntrustedSnippetForPrompt()` before prompt interpolation.
  - Executes via `aiExecutionFacade.execute()` (`promptName: "fact-check"`, `promptVersion: "v1"`, `responseFormat: "json"`, `userId`, `signal`).
  - Never calls `WebSearchProvider`, `SafeWebFetcher`, or Gemini SDK directly.
  - Fails safely on malformed LLM output without silently returning a verified report.
  - Applies deterministic `factCheckValidationService` post-LLM validation to produce the final `FactCheckReport`.

## Step 3 — `ContentGenerationOrchestrator` & `AIJob` Checkpoint Integration
- Extend `WorkflowCheckpointPayloadSchema` (`CHECKPOINT_SCHEMA_VERSION = 1`, `MAX_CHECKPOINT_BYTES = 256 KB` unchanged):
  - Add `"fact_check"` to `CONTENT_GENERATION_STAGES` and `STAGE_PROGRESS_MAP` (`fact_check: 85`).
  - Add optional `factCheck: FactCheckReportSchema.optional()` to `stages`.
- Extend `ContentGenerationOrchestrator`:
  - Add opt-in `enableFactCheck?: boolean` to `BriefGenerationInput`, `TopicGenerationInput`, and `OutlineGenerationInput`.
  - Add optional `factCheckReport?: FactCheckReport` and `reviewRequired?: boolean` to `ContentGenerationResult`.
  - In `generateFromBriefWithCheckpoints()`, execute `FactCheckAgent` after `writing` when `enableFactCheck === true` (and `stagesState.factCheck` is not yet persisted), save the `"fact_check"` stage checkpoint before advancing to `"draft_ready"`, skip `research`/`outline`/`writing`/`fact_check` on recovery, preserve original article HTML/Markdown unchanged, and enforce `published: false` + `requiresHumanApproval: true`.

## Step 4 — Deterministic Offline Tests & Full Regression
- Create `open-trash-tech-be/tests/sprint4Wp63FactCheckAgent.test.js` covering all 19 required WP6.3 scenarios.
- Run all 27 backend suites, backend `tsc`, frontend `tsc`, and core frontend suites.
- Produce `SPRINT_4_WP6_3_IMPLEMENTATION_REPORT.md` and `SPRINT_4_WP6_3_TEST_REPORT.md` and stop at the WP6.3 gate.
