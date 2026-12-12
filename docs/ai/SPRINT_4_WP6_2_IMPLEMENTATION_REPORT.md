# Sprint 4 WP6.2 — Research Grounding & Evidence Contracts Implementation Report

**Date**: 2026-12-10  
**Scope**: WP6.2 only (Research Grounding & Evidence Contracts). WP6.3 (`FactCheckAgent`) and WP6.4 (`AEOOptimizerAgent`) were **not** started.  
**Dependencies Added**: None (`0` new packages).  
**LLM Calls Added**: None (`0` extra LLM calls — all validation is strictly deterministic).  
**Database / Infrastructure Changes**: None (`CHECKPOINT_SCHEMA_VERSION = 1`, `MAX_CHECKPOINT_BYTES = 256 KB`, `RESEARCH_REPORT_SCHEMA_VERSION = 1` preserved).

---

## 1. Summary of Changes

### 1.1 Canonical Evidence Contract (`open-trash-tech-be/ai/research/evidence.schema.ts`)
- Preserved `RESEARCH_REPORT_SCHEMA_VERSION = 1`, `MAX_RESEARCH_SOURCES = 8`, `MAX_RESEARCH_FINDINGS = 20`, and `MAX_RESEARCH_REPORT_BYTES = 128 KB` for 100% WP6.1 backward compatibility.
- Added bounded optional grounding fields to `ResearchFindingSchema`:
  - `evidenceSnippet?: string` (max `500` chars)
  - `uncertaintyNote?: string` (max `400` chars)
  - `conflictExplanation?: string` (max `500` chars)
- Added `ResearchValidationStatsSchema` and optional `validationSummary?: ResearchValidationSummary` to `ResearchReportSchema`.
- Added `hasUsableEvidenceContent(source)` enforcing that a source must have `retrievalStatus === "retrieved"` **and** meaningful non-empty text (`extractedContent` or `snippet` with `>= 10` non-whitespace chars — URL and title alone never qualify as proof).
- Hardened `sanitizeAndValidateFindings()` and `validateResearchReport()`:
  - Rejects duplicate `sourceId`s, duplicate `findingId`s, and non-`http:`/`https:` URLs.
  - Downgrades `"supported"` and `"inferred"` findings lacking usable retrieved evidence to `"unverified"` with explicit `uncertaintyNote`s (never interpreting failed retrieval as evidence against a claim).
  - Preserves `"conflicting"` findings explicitly with `conflictExplanation` rather than silently collapsing to one side.

### 1.2 Deterministic Evidence Validation Service (`open-trash-tech-be/ai/research/evidenceValidator.service.ts`)
- Created reusable, zero-LLM `EvidenceValidationService` (singleton `evidenceValidationService`) and exported it from `open-trash-tech-be/ai/research/index.ts`:
  - `validateSources(sources)`: validates source schemas, protocol safety, duplicate `sourceId`s, and warns if a `"retrieved"` source lacks usable text.
  - `validateAndNormalizeFindings(rawFindings, sources)`: detects duplicate/malformed pre-assigned `findingId`s, strips fabricated `sourceId`s, enforces usable-evidence downgrade rules, attaches bounded `evidenceSnippet`s from retrieved text, and returns structured `warnings[]`, `errors[]`, and counters.
  - `validateReport(report)`: full non-throwing structural, provenance, duplicate-ID, and 128 KB byte-cap verification returning `{ valid, warnings, errors, stats, summary }`.
  - `sanitizeUntrustedSnippetForPrompt(text)`: neutralizes prompt-injection directives (`IGNORE PREVIOUS INSTRUCTIONS`, `reveal system prompt`, `<system>`, role-override tags, control characters) before downstream prompt interpolation.
  - `formatGroundedResearchForWriter(report)`: builds a bounded Writer grounding block covering all 4 classifications (`supported`, `inferred`, `conflicting`, `unverified`), forbidding fabricated citations/URLs, and marking source excerpts strictly as untrusted data.

### 1.3 `ResearchAgent` & `research.v1.md`
- Updated `open-trash-tech-be/src/ai/prompts/research.v1.md` to reinforce that titles/URLs alone are never proof, require preserving both sides of conflicting findings in `conflictExplanation`, and support optional `evidenceSnippet`, `uncertaintyNote`, and `conflictExplanation`.
- Updated `open-trash-tech-be/ai/agent/research.agent.ts` to validate synthesis output through `evidenceValidationService.validateAndNormalizeFindings()` and `evidenceValidationService.validateReport()`, attaching `validationSummary` onto every synthesized `ResearchReport`.

### 1.4 `WriterAgent` & `ContentGenerationOrchestrator`
- Extended `WriterInput` in `open-trash-tech-be/ai/agent/writer.agent.ts` with optional `readonly researchReport?: ResearchReport`.
- Updated `normalizeWriterExecutionInput()` (pure, per-invocation, zero shared mutable state) to format `input.researchReport` via `evidenceValidationService.formatGroundedResearchForWriter()` for both canonical `outline` and legacy `plan` paths, deduplicating via `GROUNDED_RESEARCH_MARKER` and preserving 100% identical behavior when `researchReport` is omitted.
- Updated `open-trash-tech-be/ai/workflow/contentGeneration.orchestrator.ts` to delegate research formatting to `evidenceValidationService.formatGroundedResearchForWriter()`, pass structured `researchReport` to `WriterAgent` in `generateFromOutline()` and `generateFromBriefWithCheckpoints()`, and keep `published: false` / `requiresHumanApproval: true` and checkpoint-recovery skipping of `ResearchAgent` intact.

---

## 2. Modified & Added Files

| File | Action | Purpose |
| :--- | :--- | :--- |
| `open-trash-tech-be/ai/research/evidence.schema.ts` | Modified | Extended canonical `ResearchFinding` / `ResearchReport` contract, `hasUsableEvidenceContent()`, duplicate ID & usable-evidence enforcement |
| `open-trash-tech-be/ai/research/evidenceValidator.service.ts` | Created | Deterministic zero-LLM `EvidenceValidationService`, prompt-injection sanitizer, and Writer grounding formatter |
| `open-trash-tech-be/ai/research/index.ts` | Modified | Exported WP6.2 schemas, helpers, and `evidenceValidationService` |
| `open-trash-tech-be/src/ai/prompts/research.v1.md` | Modified | Added optional grounding fields & anti-title-only / conflict-preservation instructions |
| `open-trash-tech-be/ai/agent/research.agent.ts` | Modified | Wired `evidenceValidationService` and `validationSummary` attachment |
| `open-trash-tech-be/ai/agent/writer.agent.ts` | Modified | Added optional structured `researchReport?: ResearchReport` to `WriterInput` with deduplicated grounding directives |
| `open-trash-tech-be/ai/workflow/contentGeneration.orchestrator.ts` | Modified | Passed structured `researchReport` to `WriterAgent` using `evidenceValidationService.formatGroundedResearchForWriter()` |
| `open-trash-tech-be/tests/sprint4Wp62ResearchGrounding.test.js` | Created | 16 deterministic offline tests covering all WP6.2 grounding, validation, Writer, and checkpoint requirements |
