# OpenIdear AI — Sprint 4 Final Integration Audit

**Audit Date**: 2026-12-14  
**Scope**: Strictly read-only end-to-end integration audit of Sprint 4 (`WP6.1`–`WP6.4`) across `open-trash-tech-be` and `open-trash-tech`.  
**Source Modifications**: **None (`0` application, test, schema, package, `.env`, or infrastructure files modified).**

---

## 1. Executive Summary & Gate Preview

- **Core Sprint 4 Backend Engine (`WP6.1`–`WP6.4` inside `ContentGenerationOrchestrator` + `WorkflowCheckpointService`)**: **VERIFIED SOUND** — contracts, deterministic provenance validation, SSRF socket pinning, prompt-injection boundaries, `lockToken`/`checkpointSeq` fencing, non-override of `FactCheckReport` by `AEOOptimizerAgent`, public API private-data stripping, and human-in-the-loop (`published: false`, `requiresHumanApproval: true`) invariants all hold with zero security or Sprint 1–3 regressions.
- **Pre-Existing Backend Entrypoint Blocker (`S4-INT-00`, P0 — Outside Sprint 4 `ai/` Modules)**: Full unmasked execution of `tests/productionReadiness.test.js` (`11 passed, 1 failed`) and `node --check open-trash-tech-be/index.js` uncovered a JavaScript `SyntaxError` introduced in `HEAD` commit `b56ba00` (`open-trash-tech-be/index.js:27, 32, 94, 96`: unclosed `else {` / `if (geminiApiKey) {` blocks and duplicate `const { providerRegistry, GeminiProvider }`), preventing `node index.js` from booting in production.
- **Cross-Layer HTTP / Database `Post.aiContext` / Frontend Editor Wiring (`S4-INT-01`, P1)**: While existing Content Studio → Editor → Autosave → Publish routes continue passing all unit/integration tests, Sprint 4's `enableResearch`, `enableFactCheck`, and `enableAEO` stages are not yet exposed on HTTP routes in `controllers/ai.controller.js`, `POST /ai/v1/jobs/:jobId/resume` claims the lease without dispatching the orchestrator worker, `utils/articleContract.js:sanitizeAiContext()` strips top-level `researchReport` / `factCheckReport` / `aeoReport` keys not in `ALLOWED_AI_CONTEXT_TOP_KEYS`, and frontend `useContentStudio.ts` / `studioHandoff.ts` / `EditorShell.tsx` do not yet pass or render Sprint 4 reports.
- **Overall Final Gate**: **NO-GO** for immediate production release until `S4-INT-00` (P0 `index.js` syntax fix) and `S4-INT-01` (P1 HTTP/worker/`aiContext`/Editor handoff wiring) are remediated (see `SPRINT_4_FINAL_GO_NO_GO_REPORT.md`).

---

## 2. Files Inspected

### Backend (`open-trash-tech-be`)
- `ai/research/safeWebFetcher.ts` (lines 1–520)
- `ai/research/webSearch.provider.ts` (lines 1–280)
- `ai/research/evidence.schema.ts` (lines 1–328)
- `ai/research/evidenceValidator.service.ts` (lines 1–363)
- `ai/research/factCheck.schema.ts` (lines 1–104)
- `ai/research/factCheckValidator.service.ts` (lines 1–348)
- `ai/research/aeo.schema.ts` (lines 1–169)
- `ai/research/aeoAnalyzer.service.ts` (lines 1–579)
- `ai/research/index.ts` (lines 1–145)
- `ai/agent/canonical/executionContext.ts` & `ai/agent/canonical/contracts.ts`
- `ai/agent/research.agent.ts` (lines 1–370)
- `ai/agent/outline.agent.ts`
- `ai/agent/writer.agent.ts` (lines 1–254)
- `ai/agent/factCheck.agent.ts` (lines 1–244)
- `ai/agent/aeoOptimizer.agent.ts` (lines 1–105)
- `ai/agent/seo.agent.ts` (lines 1–47)
- `ai/agent/index.ts` (lines 1–33)
- `ai/prompt/contracts.ts` (lines 1–525)
- `src/ai/prompts/research.v1.md`, `fact-check.v1.md`, `writer.v1.md`, `writer.v2.md`
- `ai/workflow/contentGeneration.orchestrator.ts` (lines 1–723)
- `ai/workflow/workflowCheckpoint.schema.ts` (lines 1–291)
- `ai/workflow/workflowCheckpoint.service.ts` (lines 1–534)
- `ai/workflow/publishingPipeline.ts` (lines 1–208)
- `models/aiJob.schema.js` (lines 1–188)
- `services/aiWorker.js` (lines 1–180)
- `services/post.services.js` (public serialization & `aiContext` persistence lines)
- `utils/articleContract.js` (lines 1–821)
- `controllers/ai.controller.js` (lines 1–2155)
- `controllers/publishing.controller.js` (lines 1–139)
- `controllers/post.controller.js`

### Frontend (`open-trash-tech`)
- `src/features/content-studio/hooks/useContentStudio.ts` (lines 1–1092)
- `src/features/editor/utils/studioHandoff.ts` (lines 1–581)
- `src/features/editor/components/EditorShell.tsx` (`aiContext` & autosave lines)
- `src/features/seo/schemas/getPostStructuredData.ts` (lines 1–61)
- `src/app/(marketing)/post/[slug]/page.tsx` (lines 120–165)

---

## 3. Contract & Execution Identity Consistency

| Boundary / Object | Identity & Locale Propagation | Audit Status |
| :--- | :--- | :---: |
| `CanonicalExecutionContext` (`ai/agent/canonical/executionContext.ts`) | Constructed per invocation from server-verified `req.userInfo._id` (`verifiedUserId`), validated `locale` (`"en" \| "vi"`), `articleId`, `requestId`, `featureId`, optional validated `BrandVoice`, and non-persisted `AbortSignal`. Zero mutable shared agent instance fields. | **PASS** |
| Untrusted Client Identity Spoofing (`controllers/publishing.controller.js:84-95`, `controllers/ai.controller.js:1793-1875`) | Client-supplied `req.body.context.userId` is explicitly destructured and discarded (`_ignoredUserId`); `AIJob` status/resume/cancel check `job.user.toString() === req.userInfo._id.toString() \|\| isAdminUser(req.userInfo)`. | **PASS** |
| `ContentGenerationOrchestrator.generateFromBriefWithCheckpoints` (`ai/workflow/contentGeneration.orchestrator.ts:329-545`) | Single `ctx` (`requestId`, `locale`, `userId`, `articleId`) and single `WorkerLease` (`jobId`, `workerId`, `lockToken`, `expectedSeq`) govern `research -> outline -> writing -> fact_check -> aeo -> draft_ready`. `factCheckReport.researchId` links directly to `researchReport.researchId`. | **PASS** |
| Cross-Execution / Cross-Locale Isolation (`ai/workflow/workflowCheckpoint.service.ts:64-73, 126-133`) | `computeWorkflowFingerprint` hashes `userId \| workflowType \| key \| locale \| promptVersion` (SHA-256) and scopes lookup by `{ user: params.userId, inputFingerprint }`, preventing cross-user or cross-locale report mixing. | **PASS** |
| Non-Checkpointed Method Parity (`ai/workflow/contentGeneration.orchestrator.ts:157-240`) | `TopicGenerationInput` and `BriefGenerationInput` declare `enableResearch`, `enableFactCheck`, and `enableAEO`, but `generateFromBrief()` ignores `enableResearch` and `generateFromTopic()` / `generateFromTopicWithCheckpoints()` ignore all three flags. | **WARNING (`S4-INT-02`, P2)** |

---

## 4. Evidence Integrity

1. **Application-Owned Stable IDs**:
   - `ResearchAgent` (`ai/agent/research.agent.ts:198`) assigns `sourceId`s (`src_1..src_N`) strictly in application code before calling the LLM.
   - `EvidenceValidationService` (`ai/research/evidence.schema.ts:183`) assigns `findingId`s (`fnd_1..fnd_N`) in application code and rejects duplicate `findingId`s (`evidenceValidator.service.ts:177-189, 250-254`).
   - `FactCheckValidationService` (`ai/research/factCheckValidator.service.ts:159`) assigns `claimId`s (`clm_1..clm_N`) in application code, ignoring any LLM-supplied `claimId`.
   - `AEOAnalyzerService` (`ai/research/aeoAnalyzer.service.ts:218, 495`) assigns `aeo_issue_1..N` and `aeo_rev_1..N` in application code.
2. **Usable Evidence vs. URL/Title Alone**:
   - `hasUsableEvidenceContent(source)` (`ai/research/evidence.schema.ts:132-138`) requires `retrievalStatus === "retrieved"` **and** `>= 10` non-whitespace characters in `extractedContent` or `snippet`. Sources with only a URL/title or `retrievalStatus === "failed"` cannot support or contradict claims.
3. **Failed Retrieval & Unsupported Claim Handling**:
   - Failed source fetches never count as contradiction (`factCheckValidator.service.ts:190-198`); `"supported"` or `"contradicted"` claims citing only failed or fabricated `sourceId`s are deterministically downgraded (`"unverified"` in WP6.2; `"insufficient_evidence"` in WP6.3).
4. **Non-Override Between `FactCheckAgent` and `AEOOptimizerAgent`**:
   - `AEOAnalyzerService` (`ai/research/aeoAnalyzer.service.ts:384-420`) copies `FactCheckReport` claim classifications verbatim, attaches `relatedClaimId`, records `FactCheck status "<status>" is preserved unchanged` in `limitations`, and `ContentGenerationOrchestrator.buildResult` (`lines 714-717`) derives `reviewRequired` exclusively from `factCheckReport.reviewRequired`.
5. **Conflicting & Degraded Evidence Visibility**:
   - `"conflicting"` findings and claims are preserved with `conflictExplanation` and surfaced into `WriterAgent` grounding directives (`evidenceValidator.service.ts:329-331`) and `AEOReport` issues (`severity: "high"`).
   - Missing or unavailable search providers return `status: "unavailable"` (`sources: [], findings: []`) without fabricating URLs.

---

## 5. Workflow & Checkpoint Recovery

- **Stage Progression**: `research` -> `outline` -> `writing` -> `fact_check` -> `aeo` -> `draft_ready` -> `completeJob()`.
- **Skip-on-Resume**: Verified in `contentGeneration.orchestrator.ts:355, 382, 409, 449, 473` and confirmed by tests — once a stage commits via `saveStageCheckpoint()`, recovery restores `stagesState.<stage>` and never re-invokes completed agents.
- **Fencing & Stale-Worker Protection**: `saveStageCheckpoint()` (`workflowCheckpoint.service.ts:253-267`), `completeJob()` (`lines 301-326`), and `failJob()` (`lines 357-382`) perform atomic `findOneAndUpdate` matching `{ _id: lease.jobId, status: "processing", lockedBy: lease.workerId, lockToken: lease.lockToken, checkpointSeq: lease.expectedSeq }`. Stale workers lose the CAS race and receive `StaleWorkerError` (`409 STALE_WORKER_LEASE`) without overwriting newer checkpoints.
- **Schema Version & 256 KB Budget**: `CHECKPOINT_SCHEMA_VERSION = 1` and `MAX_CHECKPOINT_BYTES = 256 * 1024` remain unchanged (`workflowCheckpoint.schema.ts:22-23`). Legacy checkpoints without `research`, `factCheck`, or `aeo` validate and resume cleanly because all three stage keys are `.optional()`.
- **Terminal State Enforcement**: `VALID_JOB_TRANSITIONS` (`workflowCheckpoint.schema.ts:67-74`) and `resumeJob()` (`workflowCheckpoint.service.ts:450-464`) forbid resuming `completed`, `cancelled`, `retryable: false`, or `attempts >= maxAttempts` jobs.

---

## 6. Failure & Degraded Modes Matrix

| Failure / Degraded Scenario | Observed Behavior | Safe State? |
| :--- | :--- | :---: |
| Search provider unconfigured (`UnconfiguredWebSearchProvider`) | Throws `WebSearchError("PROVIDER_UNAVAILABLE", ..., 503)`, caught in `ResearchAgent` (`research.agent.ts:132-156`) -> returns validated `ResearchReport` with `status: "unavailable", sources: [], findings: []` (zero LLM calls, zero fabricated sources). *(See `S4-INT-04` when `enableFactCheck` is false.)* | **PASS** (with `S4-INT-04` P2 note) |
| Single source fetch timeout / HTTP error | `SafeWebFetcher` aborts stream and throws `SafeWebFetchError("TIMEOUT")`; `ResearchAgent` marks that source `retrievalStatus: "failed"` and continues with remaining retrieved sources (`status: "partial"`), or `"insufficient_evidence"` if `0` succeed. | **PASS** |
| Invalid / tampered `ResearchReport` | `validateResearchReport()` & `validateCheckpointPayload()` reject unknown `sourceId`s, duplicate IDs, unsupported `"supported"` findings, or `> 128 KB` payloads. | **PASS** |
| Malformed `FactCheckAgent` LLM output | `FactCheckAgent` (`factCheck.agent.ts:204-210`) throws `FactCheckError("FACT_CHECK_OUTPUT_INVALID", ..., 502)` after `ExecutionFacade`'s bounded JSON repair policy; never returns a silent `"verified"` report. | **PASS** |
| `AEOOptimizerAgent` execution error | Propagates to orchestrator `catch` block -> `failJob()` transitions job to `pending` (if transient & attempts remain) or `failed` (if permanent `400 VALIDATION_ERROR`), preserving completed `research`/`outline`/`writer`/`factCheck` checkpoints. | **PASS** |
| Gemini quota (`429`) or `ConcurrencyLimitError` (`429/503`) | Governed by Sprint 1 `ExecutionFacade` + `AIRetryPolicy` + `AIConcurrencyLimiter`; never falls back to ungoverned direct SDK calls; `failJob()` marks job `pending` with backoff (`retryable: true`) up to `maxAttempts`. | **PASS** |
| Request cancellation (`AbortSignal`) | `ctx.signal?.throwIfAborted()` checked before and after every stage and before `draft_ready` / `completeJob()`; orchestrator `catch` calls `svc.cancelJob(lease.jobId)` (`status: "cancelled", retryable: false`). | **PASS** |
| Worker crash mid-workflow | Per-job lease expires after `DEFAULT_JOB_LEASE_MS` (`5 min`); subsequent `claimJobForExecution()` or `resumeJob()` issues a new `lockToken`, validates restored checkpoint, and resumes from the first incomplete stage. | **PASS** (in-process; see `S4-INT-01` for HTTP `/resume` trigger) |

---

## 7. Human-in-the-Loop, Authorization & Public Data Isolation

- **Draft Publication Invariant**:
  - `ContentGenerationOrchestrator.buildResult()` (`line 720`): `published: false`.
  - `CanonicalPublishingPipeline` (`publishingPipeline.ts:44, 184, 202`): `published: false, requiresHumanApproval: true`.
  - `WorkflowCheckpointPayloadSchema` (`workflowCheckpoint.schema.ts:176-177`): `published: z.literal(false), requiresHumanApproval: z.literal(true)`.
  - `AIController.oneClickPublish` (`controllers/ai.controller.js:1161, 1193`): `published: false` on both `Post` and `PostTranslation`.
  - `buildStudioDraftPayload` (`studioHandoff.ts:321`): `published: false as const`.
  - Neither `FactCheckAgent` nor `AEOOptimizerAgent` imports Mongoose models or mutates article `markdown` / `html`.
- **Public API Private-Field Stripping (`S2-INT-02` Verification)**:
  - `serializePublicPost()` and `serializePublicPostList()` (`utils/articleContract.js:755-792`) unconditionally delete `aiContext`, `translation.aiContext`, `del_flag`, `__v`, and strip `author.email` and `author.role` across all public article endpoints (`services/post.services.js` & `controllers/post.controller.js`).
  - `GET /ai/v1/jobs/:jobId` (`controllers/ai.controller.js:1793-1811`) requires `AuthMiddleware`, verifies owner or `isAdminUser(req.userInfo)`, and projects through `toSafeJobStatusView()` (`workflowCheckpoint.schema.ts:236-286`), which omits `checkpoint`, `lockToken`, `stageIdempotencyKeys`, and BrandVoice metadata.

---

## 8. Security Regression Verification

- **SSRF & Transport Pinning (`ai/research/safeWebFetcher.ts`)**:
  - `validateCandidateUrl()` allows only `http:` / `https:`, blocks embedded credentials, `localhost`, `.internal`, and prohibited IPv4/IPv6/IPv4-mapped-IPv6 literals (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `100.64.0.0/10`, `::1`, `fc00::/7`, `fe80::/10`, `::ffff:...`).
  - `resolveAndValidateHost()` inspects **all** returned DNS records (rejecting mixed public+private answers).
  - `createPinnedLookup()` pins the exact pre-validated IP across `(host, cb)`, `(host, opts, cb)`, and Node 20+/23 `opts.all === true` without re-querying DNS.
  - `defaultPinnedHttpRequest()` sets `servername: url.hostname` and `rejectUnauthorized: true`, rejects non-`identity` `Content-Encoding`, short-circuits `3xx` responses without buffering redirect bodies, revalidates every redirect hop up to `MAX_REDIRECT_HOPS = 3`, enforces streaming `MAX_RESPONSE_BYTES = 1 MB`, and caps concurrent external fetches (`DEFAULT_MAX_CONCURRENT_FETCHES = 4`).
  - *Documented WP6.1 proxy caveat remains unchanged*: `axios` uses `proxy: false`; outbound HTTP proxies are bypassed rather than proxy-routed.
- **Prompt Injection Isolation**:
  - `research.v1.md` and `fact-check.v1.md` isolate external/article content inside `<UNTRUSTED_SOURCE_DATA>`, `<UNTRUSTED_ARTICLE_CONTENT>`, and `<UNTRUSTED_RESEARCH_EVIDENCE>`.
  - `sanitizeUntrustedSnippetForPrompt()` (`evidenceValidator.service.ts:68-75`) redacts role-override tags and directive phrases before interpolating snippets into `WriterAgent` or `FactCheckAgent` prompts.
  - `AEOOptimizerAgent` makes **zero** LLM calls, eliminating prompt injection entirely at the AEO stage.
- **HTML Sanitization (`S2-INT-01`)**:
  - Backend `sanitizeArticleHtml()` (`utils/articleContract.js:703`) and frontend centralized HTML sanitizer remain active and unmodified (`12/12` `s2P0HtmlSanitization` tests green).

---

## 9. Integration Findings & Classification

| ID | Severity | Area | Description & Exact Source Reference |
| :--- | :---: | :--- | :--- |
| `S4-INT-00` | **P0** (Pre-Existing Entrypoint Syntax Error in `b56ba00`) | Backend Server Bootstrap (`open-trash-tech-be/index.js`) | `node --check open-trash-tech-be/index.js` fails at line 94 with `SyntaxError: Identifier 'providerRegistry' has already been declared` due to duplicate provider-bootstrap blocks and unclosed `else {` (line 27) and `if (geminiApiKey) {` (line 96) blocks in commit `b56ba00`. Surfaced by `tests/productionReadiness.test.js` subtest #12 (`11 passed, 1 failed`). Blocks `node index.js` startup until fixed. |
| `S4-INT-01` | **P1** | HTTP Routes, `Post.aiContext` Allowlist & Frontend Editor Handoff | 1. **HTTP exposure**: `controllers/ai.controller.js` has no endpoint accepting `enableResearch`/`enableFactCheck`/`enableAEO` or returning `researchReport`/`factCheckReport`/`aeoReport`/`reviewRequired`.<br>2. **HTTP job resume worker trigger**: `POST /ai/v1/jobs/:jobId/resume` (`controllers/ai.controller.js:1818-1834`) claims the lease in MongoDB (`status: "processing"`) and returns `toSafeJobStatusView(job)` without invoking `contentGenerationOrchestrator` (`services/aiWorker.js` only polls `ai_media_metadata` jobs).<br>3. **`Post.aiContext` allowlist**: `utils/articleContract.js:46-51` (`ALLOWED_AI_CONTEXT_TOP_KEYS = Set(["plannerOutput", "writerOutput", "growthResults", "generation"])`) strips top-level `researchReport`, `factCheckReport`, `aeoReport`, or `reviewRequired` fields when saving `Post` / `PostTranslation` (verified empirically during audit).<br>4. **Frontend Content Studio & Editor**: `useContentStudio.ts:706-865` streams via `/ai/v1/writer/stream` and `buildStudioDraftPayload` (`studioHandoff.ts:209-324`) populates `{ plannerOutput, writerOutput, generation }` only; `EditorShell.tsx` preserves allowed `aiContext` keys across autosave but has no UI state/panel for FactCheck/AEO warnings or revision suggestions yet. |
| `S4-INT-02` | **P2** | Orchestrator Method Parity | `TopicGenerationInput` and `BriefGenerationInput` (`ai/workflow/contentGeneration.orchestrator.ts:39-68`) declare `enableResearch`, `enableFactCheck`, and `enableAEO`, but non-checkpointed `generateFromBrief()` ignores `enableResearch`, and `generateFromTopic()` / `generateFromTopicWithCheckpoints()` do not invoke `ResearchAgent`, `FactCheckAgent`, or `AEOOptimizerAgent`. (`generateFromBriefWithCheckpoints()` runs all stages.) |
| `S4-INT-03` | **P2** | Checkpoint Budget Headroom | Individual caps (`ResearchReport <= 128 KB` + `FactCheckReport <= 64 KB` + `AEOReport <= 32 KB` + `outline` + `writer`) can theoretically sum above `MAX_CHECKPOINT_BYTES = 256 KB` on extreme inputs. `validateCheckpointPayload()` fails closed with `422 CHECKPOINT_INTEGRITY_ERROR` (never corrupting data), though compacting `research.sources[*].extractedContent` after `fact_check` would provide extra headroom. |
| `S4-INT-04` | **P2** | Degraded Search Visibility Without FactCheck | When `TAVILY_API_KEY` is unset (`UnconfiguredWebSearchProvider`), `ResearchAgent` returns `status: "unavailable"`. If `enableResearch: true` is run **without** `enableFactCheck: true`, generation completes with `researchReport.status === "unavailable"` and `reviewRequired === undefined`. (When `enableFactCheck: true` is also enabled, `reviewRequired: true` and `additionalResearchRequired: true` are properly set.) |
