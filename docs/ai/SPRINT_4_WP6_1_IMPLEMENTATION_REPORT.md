# OpenIdear AI — Sprint 4 WP6.1 Implementation Report: Safe Web Retrieval & ResearchAgent

**Date**: 2026-12-10  
**Scope**: WP6.1 only — `SafeWebFetcher`, `WebSearchProvider`, initial `ResearchEvidenceContract`, `ResearchAgent`, `AIJob` research checkpoint, and opt-in `ContentGenerationOrchestrator` integration.  
**WP6.2 Status**: **NOT STARTED** (deeper claim-to-evidence grounding, citation validation, and `FactCheckAgent` belong to WP6.2/WP6.3).

---

## 1. Existing Architecture Reused

- `ExecutionFacade` + `PromptRegistry` (`src/ai/prompts/research.v1.md` + `ai/prompt/contracts.ts`) — zero direct Gemini SDK calls.
- `CanonicalExecutionContext` (verified `userId`, `locale`, `articleId`, `requestId`, `featureId`, `AbortSignal`).
- `WorkflowCheckpointService` & `AIJob` (`MAX_CHECKPOINT_BYTES = 256 KB`, fencing `lockToken`, compare-and-set `checkpointSeq`).
- `ContentGenerationOrchestrator` (extended with opt-in `enableResearch`, preserving existing non-research workflows and `published: false`).
- Existing dependencies only (`axios`, `sanitize-html`, `zod`, Node.js `http`/`https`/`dns`/`net`) — **zero new packages, zero Redis, zero `.env` modifications**.

---

## 2. SafeWebFetcher & SSRF Threat Model (`ai/research/safeWebFetcher.ts`)

- **URL & Host Policy**: Only `http:`/`https:`; rejects embedded credentials (`user:pass@`), internal hostnames (`localhost`, `*.localhost`, `*.local`, `*.internal`, `metadata.google.internal`, `metadata.goog`), and malformed URLs (`> 2048` chars).
- **IPv4 + IPv6 + IPv4-Mapped IPv6 Blocklist**: Resolves ALL DNS A/AAAA records (`dns.promises.lookup(host, { all: true, verbatim: true })`) and rejects the request if **any** resolved IP is non-public (blocks loopback `127/8` & `::1`, RFC1918 `10/8`, `172.16/12`, `192.168/16`, CGNAT `100.64/10`, link-local & cloud metadata `169.254/16` & `fe80::/10`, IPv6 ULA `fc00::/7`, multicast `224/4` & `ff00::/8`, reserved `240/4`, documentation, NAT64, and `::ffff:a.b.c.d` IPv4-mapped IPv6). Mixed public + private DNS responses are rejected fail-closed.
- **Connection-Level DNS Rebinding Defense**: Uses a custom per-request `http.Agent`/`https.Agent` `lookup` callback returning strictly the pre-validated `pinnedIp` and `family`, while preserving the original `Host` header and TLS SNI (`servername: url.hostname`).
- **Manual Redirect Validation**: Disables automatic redirects; manually follows `3xx` up to `MAX_REDIRECT_HOPS = 3` with loop detection (`visited` Set) and full URL + DNS + IP re-validation on every hop.
- **Resource & Content Limits**: Streaming `1 MB` byte cap (`MAX_RESPONSE_BYTES`), connect (`5s`) and total (`10s`) timeouts, `AbortSignal`, concurrent fetch semaphore (`4`), `Content-Type` allowlist (`text/html`, `application/xhtml+xml`, `text/plain`), and `sanitize-html` plain-text extraction (zero JS execution).

---

## 3. WebSearchProvider (`ai/research/webSearch.provider.ts`)

- Provider-neutral `WebSearchProvider` interface + `WebSearchProviderRegistry`.
- `normalizeCanonicalUrl` & `normalizeSearchResults` strip tracking params (`utm_*`, `fbclid`, `gclid`, fragments), deduplicate results, and drop any invalid/SSRF-prohibited URLs.
- `UnconfiguredWebSearchProvider`: default when no search API key is set; throws `WebSearchError("PROVIDER_UNAVAILABLE", 503)` — **never fabricates results or falls back to LLM-generated URLs**.
- `TavilyWebSearchProvider`: optional HTTP adapter activated only when `TAVILY_API_KEY` env var is present (documented requirement; `.env` not modified), with `8s` timeout and max 1 retry on transient 5xx/timeout.

---

## 4. ResearchEvidenceContract & ResearchAgent (`ai/research/evidence.schema.ts`, `ai/agent/research.agent.ts`)

- Versioned (`schemaVersion: 1`), Zod-validated `ResearchReport` bounded to `MAX_RESEARCH_SOURCES = 8`, `MAX_RESEARCH_FINDINGS = 20`, and `MAX_RESEARCH_REPORT_BYTES = 128 KB` (fitting safely inside the `256 KB` `AIJob` checkpoint budget).
- `ResearchAgent` assigns deterministic `sourceId`s (`src_1..src_N`) in application code, encloses untrusted webpage text strictly inside `<UNTRUSTED_SOURCE_DATA>` JSON blocks in `research.v1.md`, strips any fabricated `sourceId`s via `sanitizeAndValidateFindings()`, and deterministically downgrades any `"supported"` finding lacking a `"retrieved"` source to `"unverified"`.
- Distinguishes `"completed"`, `"partial"`, `"insufficient_evidence"`, and `"unavailable"` statuses explicitly.

---

## 5. AIJob Checkpoint & Orchestrator Integration

- Extended `CONTENT_GENERATION_STAGES` and `WorkflowCheckpointPayloadSchema.stages` with optional `research: ResearchReportSchema` (backward-compatible `CHECKPOINT_SCHEMA_VERSION = 1`, `MAX_CHECKPOINT_BYTES = 256 KB` unchanged).
- Extended `ContentGenerationOrchestrator.generateFromBriefWithCheckpoints()` with opt-in `enableResearch?: boolean`: persists `stage: "research"` checkpoint before Outline/Writing, skips `ResearchAgent` on recovery when `checkpoint.stages.research` exists (zero duplicate searches), passes grounded evidence into Writer, and preserves `published: false` & `requiresHumanApproval: true`.

---

## 6. Security Limitations & Deferred WP6.2 Scope

- **SSRF Limitation**: Node.js custom `lookup` pinning protects against DNS rebinding for direct TCP/TLS connections in standard environments; if deployed behind an outbound HTTP proxy, proxy-level egress firewalling is also required.
- **Deferred to WP6.2**: Sentence/claim-level citation verification, inline anchor/footnote formatting, broken-link re-verification, and deeper evidence grounding semantics.

---

## 7. Exact Files Changed

### Backend (`open-trash-tech-be`)
- `ai/research/safeWebFetcher.ts` *(created)*
- `ai/research/webSearch.provider.ts` *(created)*
- `ai/research/evidence.schema.ts` *(created)*
- `ai/research/index.ts` *(created)*
- `ai/agent/research.agent.ts` *(created)*
- `src/ai/prompts/research.v1.md` *(created)*
- `ai/prompt/contracts.ts` *(modified)*: registered `"research"` prompt contract.
- `ai/agent/index.ts` *(modified)*: exported `ResearchAgent`, `researchAgent`, `ResearchInputSchema`.
- `ai/workflow/workflowCheckpoint.schema.ts` *(modified)*: added optional `research` stage to checkpoint schema & progress map.
- `ai/workflow/contentGeneration.orchestrator.ts` *(modified)*: integrated opt-in `ResearchAgent` & `research` checkpoint recovery.
- `tests/sprint4Wp61ResearchAgent.test.js` *(created)*: 6 comprehensive WP6.1 test blocks.
