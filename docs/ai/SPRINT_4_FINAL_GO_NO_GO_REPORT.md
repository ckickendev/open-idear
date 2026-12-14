# OpenIdear AI — Sprint 4 Final GO / NO-GO Report

**Audit Date**: 2026-12-14  
**Evaluated Scope**: Sprint 4 (`WP6.1` Safe Web Retrieval & ResearchAgent, `WP6.2` Research Grounding & Evidence Contracts, `WP6.3` FactCheckAgent, `WP6.4` AEOOptimizerAgent) + Full Sprint 1–4 Production Integration Boundary.

---

## 1. Final Gate Decision: **NO-GO** *(Pending Focused Remediation of `S4-INT-00` and `S4-INT-01`)*

### Why `NO-GO` Is Selected Under the Gate Rubric
Per Section 11 of the audit specification, **GO** and **CONDITIONAL GO** require that no critical production startup, recovery, or end-to-end Editor Handoff persistence blockers remain. While all four Sprint 4 core AI packages (`WP6.1`–`WP6.4`) passed **100% of their unit, real-socket transport, and in-process 6-stage integration tests (`63/63` assertions passed, `0` failed, `0` TypeScript errors in Sprint 4 modules)**, our unmasked full-repository integration audit uncovered two blockers outside the Sprint 4 `ai/research` modules:

1. **`S4-INT-00` (P0 — Backend Entrypoint `SyntaxError` in `open-trash-tech-be/index.js`)**:
   - Introduced in pre-existing commit `b56ba00` (`open-trash-tech-be/index.js:27, 32, 94, 96`): duplicated provider-bootstrap blocks with unclosed `else {` and `if (geminiApiKey) {` braces cause `node --check index.js` and `node index.js` to fail immediately at parse time with `SyntaxError: Identifier 'providerRegistry' has already been declared` (caught by `tests/productionReadiness.test.js` subtest #12: `11 passed, 1 failed`).
2. **`S4-INT-01` (P1 — End-to-End HTTP, `/jobs/:jobId/resume` Dispatch, `Post.aiContext` Allowlist & Editor Handoff Wiring)**:
   - **HTTP API**: `controllers/ai.controller.js` does not yet expose an HTTP route to invoke `contentGenerationOrchestrator` with `enableResearch`, `enableFactCheck`, or `enableAEO`.
   - **HTTP Job Recovery Dispatch**: `POST /ai/v1/jobs/:jobId/resume` (`controllers/ai.controller.js:1818-1834`) atomically claims the `AIJob` lease (`status: "processing"`) but does not invoke `contentGenerationOrchestrator` to execute the remaining stages (`services/aiWorker.js` only polls `ai_media_metadata` jobs).
   - **`Post.aiContext` Persistence Allowlist**: `utils/articleContract.js:46-51` (`ALLOWED_AI_CONTEXT_TOP_KEYS`) allows only `plannerOutput`, `writerOutput`, `growthResults`, and `generation`, silently stripping `researchReport`, `factCheckReport`, `aeoReport`, and `reviewRequired` if passed during draft creation or Editor autosave.
   - **Frontend Content Studio → Editor Handoff**: `useContentStudio.ts` and `studioHandoff.ts` do not yet pass or display `ResearchReport`, `FactCheckReport`, `AEOReport`, or revision suggestions in `EditorShell.tsx`.

---

## 2. What Is Verified Ready (No Rework Needed)

- **WP6.1 `SafeWebFetcher` & `ResearchAgent`**: Socket-level `createPinnedLookup` IP pinning, TLS SNI hostname verification (`rejectUnauthorized: true`), 3-hop redirect revalidation, `Content-Encoding: identity` enforcement, streaming 1 MB cap, and URL canonicalization (`12/12` tests green).
- **WP6.2 `EvidenceValidationService` & `WriterAgent` Grounding**: Application-assigned `src_N` / `fnd_N` IDs, `hasUsableEvidenceContent()` rejecting URL/title-only or failed fetches, prompt-injection neutralization (`sanitizeUntrustedSnippetForPrompt`), and 4-classification Writer directives (`16/16` tests green).
- **WP6.3 `FactCheckAgent`**: Application-assigned `clm_N` IDs, non-factual exclusion, failed retrieval never treated as contradiction, fail-closed `FACT_CHECK_OUTPUT_INVALID` on malformed LLM output, and non-mutating revision suggestions (`18/18` tests green).
- **WP6.4 `AEOOptimizerAgent`**: Zero-LLM explainable 7-dimension scoring, weight renormalization, verbatim preservation of `FactCheckReport` classifications and `reviewRequired`, non-duplicative schema recommendations (zero fabricated JSON-LD), and checkpoint compatibility (`17/17` tests green).
- **Security & Human Approval Invariants**: `published: false` and `requiresHumanApproval: true` enforced at every stage; `serializePublicPost()` strips all `aiContext` and private author fields from public responses; `toSafeJobStatusView()` strips internal checkpoint payloads and `lockToken`s.

---

## 3. Required Remediation Before Re-Running Gate for `GO`

### Must-Fix (P0 / P1)
1. **Fix `S4-INT-00` (P0 — `open-trash-tech-be/index.js`)**:
   - Remove the duplicated provider-bootstrap block and close the `if / else` blocks cleanly in `open-trash-tech-be/index.js` so `node --check index.js` exits `0` and `tests/productionReadiness.test.js` passes `12/12`.
2. **Fix `S4-INT-01` (P1 — End-to-End HTTP / `aiContext` / Editor Handoff Integration)**:
   - Extend `ALLOWED_AI_CONTEXT_TOP_KEYS` (and compact-fallback logic) in `open-trash-tech-be/utils/articleContract.js` to permit bounded `researchReport`, `factCheckReport`, `aeoReport`, and `reviewRequired` metadata while keeping `serializePublicPost()` stripping `aiContext` on all public APIs.
   - Expose an authenticated, rate-limited HTTP endpoint in `controllers/ai.controller.js` for checkpoint-backed Content Studio generation with opt-in `enableResearch`, `enableFactCheck`, and `enableAEO`, and wire `POST /ai/v1/jobs/:jobId/resume` to actually dispatch remaining stage execution under the claimed lease.
   - Extend `BuildStudioDraftPayloadInput` (`studioHandoff.ts`), `useContentStudio.ts`, and `EditorShell.tsx` so `researchReport` provenance, `factCheckReport`, `aeoReport`, and `reviewRequired` warnings/revision suggestions reach the Editor and survive autosave.

### Optional Polish (P2 — Non-Blocking)
- **`S4-INT-02`**: Wire `enableResearch` / `enableFactCheck` / `enableAEO` in non-checkpointed `generateFromBrief()` and `generateFromTopic()` (or remove unused optional flags from `TopicGenerationInput`).
- **`S4-INT-03`**: Compact `stages.research.sources[*].extractedContent` in checkpoints once `fact_check` completes to maximize headroom under `MAX_CHECKPOINT_BYTES = 256 KB`.
- **`S4-INT-04`**: Surface an explicit `researchUnavailableWarning` on `ContentGenerationResult` when `enableResearch: true` and `researchReport.status === "unavailable"` even if `enableFactCheck` is `false`.
- **Test Hygiene**: Set `process.env.GEMINI_API_KEY = ""` at the top of `tests/sprint2P1ContentStudioOutlineContract.test.js` before requiring `../models` so local `.env` keys cannot override its mock provider.

---

## 4. Production Deployment Constraints (Once Remediated)

1. **External Search Provider**: `TAVILY_API_KEY` is optional; when unset, `UnconfiguredWebSearchProvider` returns `status: "unavailable"` without crashing or fabricating sources.
2. **Outbound Egress**: `SafeWebFetcher` sets `proxy: false` to guarantee socket-level IP pinning; environments requiring a corporate outbound HTTP proxy would need proxy-level SSRF egress filtering.
3. **Process-Local Concurrency**: `AIConcurrencyLimiter` and `defaultRateLimitStore` are process-local per Sprint 1 design (single active primary Windows Home Server + standby Render backup coordinated via MongoDB `distributedLockService`).
