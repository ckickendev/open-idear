# Sprint 4 WP6.2 — Research Grounding & Evidence Contracts Architecture Audit

**Date**: 2026-12-10  
**Scope**: Read-only Phase 0 contract audit of WP6.1 research artifacts, `ResearchAgent`, `WriterAgent`, `ContentGenerationOrchestrator`, and `AIJob` checkpoint schemas prior to WP6.2 implementation.  
**Status**: Complete (zero source files modified during Phase 0).

---

## 1. Audited Files & Current Baseline

| File | Role | Current WP6.1 State |
| :--- | :--- | :--- |
| `open-trash-tech-be/ai/research/evidence.schema.ts` | Canonical `ResearchSource`, `ResearchFinding`, `ResearchReport` Zod contracts & basic provenance helpers | Defines `schemaVersion: 1`, `MAX_RESEARCH_SOURCES = 8`, `MAX_RESEARCH_FINDINGS = 20`, `MAX_RESEARCH_REPORT_BYTES = 128 KB`, `sanitizeAndValidateFindings()`, `validateResearchReport()`. |
| `open-trash-tech-be/ai/agent/research.agent.ts` | Canonical `ResearchAgent` | Searches via `WebSearchProvider`, fetches via SSRF-hardened `SafeWebFetcher`, assigns deterministic `src_1..src_N`, calls `ExecutionFacade` with `research.v1.md`, runs `sanitizeAndValidateFindings()` + `validateResearchReport()`. |
| `open-trash-tech-be/src/ai/prompts/research.v1.md` | PromptRegistry template for synthesis | Wraps retrieved excerpts in `<UNTRUSTED_SOURCE_DATA>`, instructs strict 4-way classification (`supported`, `inferred`, `unverified`, `conflicting`). |
| `open-trash-tech-be/ai/agent/writer.agent.ts` | Canonical `WriterAgent` | Accepts `outline`, `brief`, `plan`, `additionalInstructions`, `includeBlocks`, `includeHtml`. Does **not** accept structured `researchReport?: ResearchReport`. |
| `open-trash-tech-be/src/ai/prompts/writer.v1.md` & `writer.v2.md` | Writer prompt templates | Uses `{plan}` and `{additionalInstructions}` with rule 3 (`INFORMATION TRUTH`: do not generate fake references/URLs). |
| `open-trash-tech-be/ai/workflow/contentGeneration.orchestrator.ts` | Canonical content generation orchestrator | Has local `formatResearchContextForWriter()` that filters only `supported`/`inferred` findings into a plain string and appends to `additionalInstructions` in `generateFromBriefWithCheckpoints()`. Ignores `unverified` and `conflicting` findings. |
| `open-trash-tech-be/ai/workflow/workflowCheckpoint.schema.ts` | `AIJob` checkpoint contract | `CHECKPOINT_SCHEMA_VERSION = 1`, `MAX_CHECKPOINT_BYTES = 256 KB`, `stages.research: ResearchReportSchema.optional()`, `published: false`, `requiresHumanApproval: true`. |
| `open-trash-tech-be/tests/sprint4Wp61ResearchAgent.test.js` | WP6.1 unit & recovery suite | 6 passing tests including `mockWriter` assertion checking `input.additionalInstructions` includes grounded finding text. |

---

## 2. Identified Grounding & Contract Gaps

### Gap 1: Usable Evidence Verification (Title/URL Alone Is Insufficient)
- In `evidence.schema.ts` (`sanitizeAndValidateFindings` and `validateResearchReport`), a source is considered eligible for `"supported"` purely on `retrievalStatus === "retrieved"`.
- **Risk**: A `"retrieved"` source whose `extractedContent` and `snippet` are empty or whitespace-only (e.g., empty HTML shell or boilerplate-only page) currently passes validation as supporting evidence, treating URL/title alone as proof.
- **Required Fix**: Require `"retrieved"` status **and** non-empty usable evidence text (`extractedContent.trim().length >= MIN_USABLE_EVIDENCE_CHARS` or fallback `snippet.trim().length >= MIN_USABLE_EVIDENCE_CHARS`).

### Gap 2: Missing Dedicated Deterministic Evidence Validation Service
- Validation logic is currently split across two minimal helpers in `evidence.schema.ts` and throws on first error without producing structured `warnings[]`, `errors[]`, or normalization statistics.
- Missing deterministic checks:
  - Duplicate or malformed `findingId` detection/rejection.
  - Duplicate or malformed `sourceId` detection.
  - Invalid source metadata checks (invalid URL protocol, empty title/domain, inconsistent `retrievalStatus`).
  - Explicit handling of `"inferred"` findings with zero usable retrieved sources (must downgrade to `"unverified"`).
  - Explicit preservation of `"conflicting"` findings with `conflictExplanation` (never silently resolving to one side).
  - Ensuring failed retrieval (`retrievalStatus === "failed"`) is never interpreted as evidence *against* a claim, only as missing retrieval coverage.

### Gap 3: Missing Optional Grounding Fields on `ResearchFinding` & `ResearchReport`
- `ResearchFindingSchema` currently lacks:
  - `evidenceSnippet?: string` (bounded excerpt from retrieved source text for traceability).
  - `uncertaintyNote?: string` (explicit explanation when a finding is downgraded, inferred, or lacks full retrieval).
  - `conflictExplanation?: string` (explicit summary of opposing source positions when `classification === "conflicting"`).
- `ResearchReportSchema` lacks optional `validationSummary?: { valid: boolean; warningCount: number; errorCount: number; warnings: string[]; errors: string[]; stats: ... }` for downstream observability without breaking WP6.1 consumers.

### Gap 4: WriterAgent Lacks Structured `researchReport` Support & Full 4-Classification Guidance
- `WriterInput` does not accept `researchReport?: ResearchReport`.
- `ContentGenerationOrchestrator.formatResearchContextForWriter()` drops `"unverified"` and `"conflicting"` findings entirely, giving `WriterAgent` no guidance to disclose conflicts or avoid asserting unverified claims as established fact.
- Retrieved evidence snippets are not defensively neutralized against prompt-injection directives (e.g., `IGNORE PREVIOUS INSTRUCTIONS`, role-override tags) before being formatted into Writer context.

### Gap 5: Checkpoint Size & Compatibility Constraints
- `WorkflowCheckpointPayloadSchema` enforces `CHECKPOINT_SCHEMA_VERSION = 1` and `MAX_CHECKPOINT_BYTES = 256 KB`.
- `ResearchReportSchema` enforces `RESEARCH_REPORT_SCHEMA_VERSION = 1` and `MAX_RESEARCH_REPORT_BYTES = 128 KB`.
- **Constraint**: All WP6.2 schema additions MUST be optional fields on `schemaVersion: 1` so existing WP6.1 checkpoints and consumers remain 100% backward-compatible with zero migrations.

---

## 3. Compatibility & Safety Invariants to Preserve

1. **Zero breaking changes** to `ResearchReportSchema` (`schemaVersion: 1`), `WorkflowCheckpointPayloadSchema` (`CHECKPOINT_SCHEMA_VERSION = 1`), or legacy `WriterAgent` calls without `researchReport`.
2. **WP6.1 test compatibility**: `tests/sprint4Wp61ResearchAgent.test.js` Test 6 asserts `seenWriterInstructions.includes("Use fencing tokens for lease safety.")` on a `mockWriter`; `ContentGenerationOrchestrator` must preserve grounded instructions in `additionalInstructions` while also passing structured `researchReport` (with deduplication in `WriterAgent` so real runs never double-inject).
3. **Human approval invariant**: `published: false` and `requiresHumanApproval: true` remain enforced everywhere.
4. **Zero new dependencies, zero extra LLM calls**: All WP6.2 evidence validation is strictly deterministic in TypeScript.
