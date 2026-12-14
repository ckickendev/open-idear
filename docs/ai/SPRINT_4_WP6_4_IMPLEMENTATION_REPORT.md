# Sprint 4 WP6.4 — AEOOptimizerAgent Implementation Report

**Date**: 2026-12-14  
**Scope**: WP6.4 only (`AEOOptimizerAgent`, deterministic `AEOReport` contract, 7-dimension explainable heuristic scoring, schema & revision recommendations, and opt-in orchestrator/checkpoint integration).  
**Dependencies Added**: None (`0` new packages).  
**LLM / Network Calls Added**: None (`0` LLM calls, `0` outbound requests — fully deterministic).  
**Database / Infrastructure Changes**: None (`CHECKPOINT_SCHEMA_VERSION = 1` and `MAX_CHECKPOINT_BYTES = 256 KB` preserved).

---

## 1. Summary of Changes

### 1.1 Versioned `AEOReport` Contract (`open-trash-tech-be/ai/research/aeo.schema.ts`)
- Defined Zod-validated `AEOReportSchema` (`AEO_REPORT_SCHEMA_VERSION = 1`, `MAX_AEO_REPORT_BYTES = 32 KB`, `MAX_AEO_ISSUES = 40`, `MAX_AEO_REVISIONS = 25`):
  - `overallScore` (`0–100`) and 7-entry `scoreBreakdown` (`AEOScoreEntrySchema`).
  - `strengths`, `issues` (stable application-assigned `aeo_issue_1..N`, `category`, `kind: "missing" | "quality"`, `severity`, `explanation`, optional `location`/`excerpt`, `suggestedImprovement`, optional read-only `relatedClaimId`).
  - `questionCoverage`, `entityClarity`, `answerReadiness`, `citationReadiness`, `schemaRecommendations`, `revisionSuggestions` (stable `aeo_rev_1..N` referencing valid `issueId`), `limitations`, and `disclaimer` (`AEO_SCORE_DISCLAIMER`).
  - `validateAEOReport()`: enforces Zod schema, unique `issueId`s, valid `revision.issueId` links, and the `32 KB` byte ceiling.
  - Field names avoid all `AIJob` checkpoint forbidden keys (`token`, `secret`, `provider`, `db`, `connection`, etc.).

### 1.2 Explainable Heuristic Scoring Formulas (`open-trash-tech-be/ai/research/aeoAnalyzer.service.ts`)
- Documented dimension weights (`AEO_DIMENSION_WEIGHTS`, sum = `100`):
  1. `direct_answer` (**weight 20**): `100` minus filler opener (`-30`), lead `> 90` words (`-25`), lead `< 8` words (`-40`); `0` if no body paragraph exists.
  2. `question_coverage` (**weight 15**): `100 * covered / expected` across questions explicitly requested in `outline.faq`, `?` outline headings, `?` `brief.objective`, or question-style headings actually written in the article. Never fabricates unrequested user intent; marked `assessed: false` when no questions exist.
  3. `structure` (**weight 15**): `100` minus `< 2` H2s in `300+` word article (`-35`), generic headings (`round(30 * genericRatio)`), skipped heading levels (`-10` each, max `-20`), `> 400`-word unbroken sections (`-10` each, max `-20`), duplicate headings (`-10`).
  4. `entity_clarity` (**weight 15**): `100` minus undefined non-common acronyms (`-12` each, max `-36`), ambiguous pronoun section openers (`-10` each, max `-30`), inconsistent product/organization casing (`-15` each, max `-30`), comparisons without stated metric/basis (`-8` each, max `-24`).
  5. `citation_readiness` (**weight 15**):
     - With `FactCheckReport` (`evidenceContext: "full"`): `round(100 * supported / total)` copying FactCheck classifications verbatim (never overriding FactCheck or independently judging truth; distinguishes `insufficient_evidence`/`not_verifiable` as absent evidence rather than wrong claims).
     - With `ResearchReport` only (`evidenceContext: "research_only"`): `(visibleCitationMarkers > 0 ? 60 : 20) + 40 * supportedFindingsRatio`, disclosing missing claim-level fact-check.
     - With neither (`evidenceContext: "none"`): `assessed: false`, disclosed in `limitations`.
  6. `faq_usefulness` (**weight 10**): Assessed **only** if `outline.faq` requested FAQ items or the article contains an FAQ section (never penalizes articles that do not need FAQs). Scores `100 * usefulAnswers(15–150 words) / totalPairs - 10 * duplicateQuestions` (`0` if requested by outline but omitted).
  7. `metadata_readiness` (**weight 10**): Title present (`+25`) + title `20–70` chars (`+20`) + description present (`+25`) + description `70–160` chars (`+20`) + `>= 1` keyword (`+10`).
- **Overall Score Formula**:
  $$\text{overallScore} = \text{round}\left(\frac{\sum_{d \in \text{assessed}} \text{score}_d \cdot \text{weight}_d}{\sum_{d \in \text{assessed}} \text{weight}_d}\right)$$
  No points are awarded for keyword density/stuffing, and `disclaimer` explicitly states the score does not predict search ranking or AI citation probability.

### 1.3 Schema Recommendations & Revision Suggestions
- Recommends mutually exclusive `TechArticle` vs `Article` (preventing duplicate Article blocks), `FAQPage` **only** when `>= 2` genuine visible Q/A pairs exist in the article, and `BreadcrumbList` only when category hierarchy exists.
- Emits **recommendations only** — frontend `getPostStructuredData.ts` remains the single JSON-LD generator, preventing duplicate blocks and guaranteeing zero fabricated author, date, review, rating, or FAQ markup.
- Generates prioritized `revisionSuggestions` (`high` -> `medium` -> `low`) with `affectedSection`, `suggestedChange`, `expectedImprovement`, and `evidenceRequirement` (for citation issues) without mutating the article.

### 1.4 `AEOOptimizerAgent`, Orchestrator & Checkpoint Integration
- Created `open-trash-tech-be/ai/agent/aeoOptimizer.agent.ts` (exported via `ai/agent/index.ts`): validates input via `AEOInputSchema`, honors `AbortSignal`, propagates `CanonicalExecutionContext` (`requestId`), never mutates article content, and performs zero provider calls.
- Extended `open-trash-tech-be/ai/workflow/workflowCheckpoint.schema.ts`: added `"aeo"` stage (`aeo: 88` progress) and optional `stages.aeo: AEOReportSchema.optional()` while keeping `CHECKPOINT_SCHEMA_VERSION = 1` and `MAX_CHECKPOINT_BYTES = 256 KB`.
- Extended `open-trash-tech-be/ai/workflow/contentGeneration.orchestrator.ts`: added opt-in `enableAEO?: boolean` across `TopicGenerationInput`, `BriefGenerationInput`, and `OutlineGenerationInput`, running Stage 4 (`aeo`) after `fact_check` (`research -> outline -> writing -> fact_check -> aeo -> draft_ready`), persisting the `"aeo"` checkpoint before `draft_ready`, skipping completed stages on recovery, preserving `reviewRequired` from `FactCheckReport`, and keeping `published: false` + `requiresHumanApproval: true`.

---

## 2. Modified & Added Files

| File | Action | Purpose |
| :--- | :--- | :--- |
| `open-trash-tech-be/ai/research/aeo.schema.ts` | Created | Versioned Zod `AEOReport` contract, weights, disclaimer, and `32 KB` validator |
| `open-trash-tech-be/ai/research/aeoAnalyzer.service.ts` | Created | Deterministic 7-dimension AEO heuristic analyzer, schema & revision recommender |
| `open-trash-tech-be/ai/research/index.ts` | Modified | Exported WP6.4 AEO schemas, constants, types, and `aeoAnalyzerService` |
| `open-trash-tech-be/ai/agent/aeoOptimizer.agent.ts` | Created | Canonical `AEOOptimizerAgent` with input validation and `AbortSignal` support |
| `open-trash-tech-be/ai/agent/index.ts` | Modified | Exported `FactCheckAgent` and `AEOOptimizerAgent` |
| `open-trash-tech-be/ai/workflow/workflowCheckpoint.schema.ts` | Modified | Added optional `aeo` stage and `stages.aeo` (`v1`, `256 KB` unchanged) |
| `open-trash-tech-be/ai/workflow/contentGeneration.orchestrator.ts` | Modified | Added opt-in `enableAEO` workflow stage and checkpoint recovery |
| `open-trash-tech-be/tests/sprint4Wp64AEOOptimizer.test.js` | Created | Deterministic offline test suite covering all 19 WP6.4 requirements |

---

## 3. Compatibility & Known Limitations

- **Backward Compatibility**: Workflows omitting `enableAEO` and existing `AIJob` v1 checkpoints without `stages.aeo` behave identically with zero migrations.
- **Known Limitations**:
  - Lexical/regex heuristics for acronym expansion, pronoun openers, and question overlap are tuned for English and Vietnamese technical prose and do not perform deep coreference resolution.
  - Although `AEOReport` (`<= 32 KB`), `FactCheckReport` (`<= 64 KB`), and `ResearchReport` (`<= 128 KB`) are individually bounded, simultaneous theoretical maximums across all optional stages plus a very large `writer` payload could approach the `256 KB` `AIJob` checkpoint ceiling (which `validateCheckpointPayload` enforces deterministically without silent limit increases; typical combined checkpoints are `< 45 KB`).
