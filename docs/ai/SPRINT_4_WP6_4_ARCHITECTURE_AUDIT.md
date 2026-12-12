# Sprint 4 WP6.4 — AEOOptimizerAgent Architecture Audit

**Date**: 2026-12-12  
**Scope**: Read-only Phase 0 audit (no source modified).

## 1. Existing Capabilities Inspected

| Component | Path | Finding | Decision |
| :--- | :--- | :--- | :--- |
| `SeoAgent` | `open-trash-tech-be/ai/agent/seo.agent.ts` | LLM generates `metaDescription`, `slug`, `primaryKeyword`, `lsiKeywords`, a self-reported `seoScore` (0–100, unexplained), `headingSuggestions`. | **Not reused for scoring**: its score is LLM-opinion, not explainable. AEO is complementary (answer-readiness), no duplicate metadata generation. |
| `getPostStructuredData` / `buildFAQSchema` / `buildBreadcrumbSchema` / `buildTechArticleSchema` | `open-trash-tech/src/features/seo/schemas/*` | Frontend, server-side pure generators emit Article/TechArticle, BreadcrumbList and FAQPage (only if FAQ blocks exist) from canonical post data. | **Sole JSON-LD generators.** AEO backend only *recommends* schema types and never emits JSON-LD (prevents duplicate blocks and fabricated author/date/rating). |
| `ResearchReport` + `hasUsableEvidenceContent` | `ai/research/evidence.schema.ts` | Source/finding contract (WP6.2). | Consumed read-only for evidence context. |
| `FactCheckReport` | `ai/research/factCheck.schema.ts` | Claim classification with application-assigned IDs (WP6.3). | Consumed read-only; AEO never reclassifies or hides claims. |
| `ContentGenerationOrchestrator` | `ai/workflow/contentGeneration.orchestrator.ts` | Opt-in research/fact-check stages with checkpoints; `buildResult` derives description from markdown. | Extend with opt-in `enableAEO` stage after `fact_check`. |
| `WorkflowCheckpointPayloadSchema` | `ai/workflow/workflowCheckpoint.schema.ts` | `version: 1`, `.strict()` stages, 256 KB cap, forbidden-key scan (`token`, `secret`, `provider`, `db`, ...). | Add optional `stages.aeo` + `aeo` stage; AEO field names must avoid forbidden keys. |
| `AIJob` model | `models/aiJob.schema.js` | `currentStage` is a free `String` (no enum). | No model change needed. |
| Prompt registry | `ai/prompt/contracts.ts` | Contracts per template. | **No new template**: see decision below. |

## 2. Key Design Decision — Deterministic, No LLM Call

The requirement is an *explainable heuristic* score with documented weights. An LLM-generated score would be unexplainable and could fabricate entity facts or citations. Therefore `AEOOptimizerAgent` is **fully deterministic**: zero provider calls, zero cost, no rate-limit/concurrency consumption, no prompt-injection surface (article text and evidence are only pattern-matched, never interpolated into a prompt). `AbortSignal` is honored and the canonical context (`userId`, `articleId`, `requestId`) is propagated into result metadata.

## 3. Duplicate-Logic Risks & Mitigations

- **Structured data**: backend produces recommendations only; frontend remains the single JSON-LD source of truth.
- **FAQ**: FAQPage is recommended only when genuine Q/A pairs exist in the article; no FAQ content is generated.
- **Fact verification**: AEO reads `FactCheckReport.claims[*].classification` verbatim; it never judges truth.
- **Metadata**: AEO checks metadata quality; it does not generate slugs/descriptions (SeoAgent/Smart Publish own that).

## 4. Integration Points & Compatibility Constraints

1. `ContentGenerationOrchestrator`: add `enableAEO` (Topic/Brief/Outline inputs), `aeoReport?` on `ContentGenerationResult`; stage `aeo` after `fact_check`, before `draft_ready`.
2. Checkpoint: `CHECKPOINT_SCHEMA_VERSION = 1` unchanged; `stages.aeo` optional; legacy checkpoints validate unchanged. `MAX_AEO_REPORT_BYTES = 32 KB`.
3. `reviewRequired` remains derived from FactCheck only (AEO cannot override fact-check status).
4. Worst-case caps (research 128 KB + factCheck 64 KB + aeo 32 KB + writer) can exceed 256 KB; this is a pre-existing structural property enforced by `validateCheckpointPayload`; typical payloads are far below. Documented as a known limitation, not silently raised.
