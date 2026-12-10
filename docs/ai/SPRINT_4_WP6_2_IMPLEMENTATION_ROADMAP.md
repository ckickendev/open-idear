# Sprint 4 WP6.2 — Research Grounding & Evidence Contracts Implementation Roadmap

**Date**: 2026-12-10  
**Scope**: WP6.2 only (does NOT include WP6.3 `FactCheckAgent`, WP6.4 `AEOOptimizerAgent`, or WP6.5 `InternalLinkAgent`).

---

## Step 1 — Backward-Compatible Canonical Evidence Contract (`ai/research/evidence.schema.ts`)
- Preserve `RESEARCH_REPORT_SCHEMA_VERSION = 1`, `MAX_RESEARCH_SOURCES = 8`, `MAX_RESEARCH_FINDINGS = 20`, `MAX_RESEARCH_REPORT_BYTES = 128 * 1024`.
- Add optional bounded fields to `ResearchFindingSchema`:
  - `evidenceSnippet?: string` (max 500 chars)
  - `uncertaintyNote?: string` (max 400 chars)
  - `conflictExplanation?: string` (max 500 chars)
- Add optional `ResearchValidationSummarySchema` to `ResearchReportSchema` (`validationSummary?: ...`) with bounded warning/error lists.
- Keep `sanitizeAndValidateFindings()` and `validateResearchReport()` exported and backed by the new deterministic validator service.

## Step 2 — Deterministic Evidence Validation Service (`ai/research/evidenceValidator.service.ts`)
- Implement pure, zero-LLM `EvidenceValidationService` (and singleton `evidenceValidationService`):
  - `hasUsableEvidenceContent(source: ResearchSource): boolean`: requires `retrievalStatus === "retrieved"` AND meaningful non-empty `extractedContent` or `snippet` (`>= 20` non-whitespace chars — never accepts title/URL alone).
  - `validateSources(sources)`: checks duplicate `sourceId`s, valid `http:`/`https:` URLs, non-empty title/domain, retrieval status consistency.
  - `validateAndNormalizeFindings(rawFindings, sources, options)`:
    - Rejects/reports duplicate or malformed `findingId`s when pre-assigned.
    - Strips fabricated or unknown `sourceId`s with structured warnings.
    - Enforces deterministic classification rules:
      - `"supported"` requires `>= 1` referenced source with `hasUsableEvidenceContent(source) === true`; otherwise downgrades to `"unverified"` and records an explicit `uncertaintyNote` + warning.
      - `"inferred"` requires `>= 1` referenced source with `hasUsableEvidenceContent(source) === true`; otherwise downgrades to `"unverified"` with `uncertaintyNote` + warning.
      - `"conflicting"` is preserved explicitly (never collapsed to one side) with `conflictExplanation` (or default conflict note if omitted); warns if `< 2` retrieved sources are cited.
      - Failed retrieval (`retrievalStatus === "failed"`) is never treated as refutation/contradiction — only as missing retrieval coverage.
    - Extracts bounded `evidenceSnippet` from the first usable retrieved source when not already supplied.
  - `validateReport(report)`: full structural + provenance + duplicate ID + 128 KB byte-cap verification returning `{ valid, warnings, errors, stats }`.
  - `sanitizeEvidenceSnippetForPrompt(text)` & `formatGroundedResearchForWriter(report)`:
    - Defensively neutralizes prompt-injection markers / control directives in untrusted snippets.
    - Formats all 4 classifications (`supported`, `inferred`, `unverified`, `conflicting`) into explicit, bounded Writer directives that forbid fabricating URLs/citations.
- Export from `ai/research/index.ts`.

## Step 3 — Update `ResearchAgent` & `research.v1.md`
- Extend `RawResearchSynthesisSchema` in `ai/agent/research.agent.ts` to accept optional `evidenceSnippet`, `uncertaintyNote`, `conflictExplanation`.
- Update `src/ai/prompts/research.v1.md` to request `conflictExplanation` for `"conflicting"` findings and `uncertaintyNote` where evidence is partial or indirect.
- Wire `evidenceValidationService` into `ResearchAgent.execute()` and attach `validationSummary` to the resulting `ResearchReport`.

## Step 4 — Integrate Structured Research Grounding into `WriterAgent` & `ContentGenerationOrchestrator`
- Extend `WriterInput` in `ai/agent/writer.agent.ts` with `readonly researchReport?: ResearchReport`.
- In `normalizeWriterExecutionInput()`:
  - When `input.researchReport` is provided, deterministically validate & format it via `formatGroundedResearchForWriter(input.researchReport)` and append to `additionalInstructions` (avoiding duplication if already present).
  - Work identically for both canonical `outline` and legacy `plan` paths.
  - Preserve 100% identical behavior when `researchReport` is omitted.
- Update `ContentGenerationOrchestrator`:
  - Pass `researchReport` on `OutlineGenerationInput` and into `writerAgent.execute()` alongside grounded instructions (preserving WP6.1 mock-writer compatibility and zero duplication in real `WriterAgent`).
  - Preserve `CHECKPOINT_SCHEMA_VERSION = 1`, `MAX_CHECKPOINT_BYTES = 256 KB`, and skip `ResearchAgent` on checkpoint recovery.

## Step 5 — Deterministic Offline Test Suite & Full Regression
- Create `open-trash-tech-be/tests/sprint4Wp62ResearchGrounding.test.js` covering all 16 required WP6.2 scenarios (valid refs, fabricated sourceIds, missing refs, failed retrieval ref, supported without evidence, inferred with valid sources, unverified, conflicting evidence, duplicate findingIds, invalid source metadata, prompt injection in evidence snippets, Writer handling of all 4 classifications, legacy Writer without research, checkpoint persistence & recovery, 256 KB checkpoint size boundary, no duplicate research execution after recovery).
- Run all 25 backend suites, backend `tsc`, all 8 frontend suites, and frontend `tsc`.
- Produce `SPRINT_4_WP6_2_IMPLEMENTATION_REPORT.md` and `SPRINT_4_WP6_2_TEST_REPORT.md` and stop at the WP6.2 gate.
