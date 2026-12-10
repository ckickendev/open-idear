# OpenIdear AI — Sprint 4 WP6.1 Test Report

**Execution Date**: 2026-12-10  
**Mode**: Offline deterministic tests with mocked DNS/HTTP/Search/LLM boundaries (zero live web fetches, zero live Gemini calls, zero MongoDB writes)

---

## 1. Aggregate Results

| Layer | Suites | Passed | Assertions | Failures | Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Backend (`open-trash-tech-be`)** | 23 | **23** | **202** | 0 | Includes new `sprint4Wp61ResearchAgent.test.js` (6/6) + all 22 Sprint 1–3 suites |
| **Frontend (`open-trash-tech`)** | 8 | **8** | **70** | 0 | Zero frontend source changes in WP6.1; all Sprint 2–3 regressions green |
| **Backend TypeScript (WP6.1 files)** | 1 | **1** | 0 WP6.1 errors | 0 | `ai/research/*`, `research.agent.ts`, `workflowCheckpoint.schema.ts`, `contentGeneration.orchestrator.ts` clean |
| **Frontend TypeScript (`tsc`)** | 1 | **1** | 0 errors | 0 | `npx tsc --noEmit --skipLibCheck` exited `0` |
| **Combined Automated Tests** | **31** | **31** | **272** | **0** | All gates green |

---

## 2. WP6.1 New Test Suite (`tests/sprint4Wp61ResearchAgent.test.js` — 6/6 PASSED)

Command:
```bash
cd /Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be
node -r ts-node/register tests/sprint4Wp61ResearchAgent.test.js
```

Verified:
1. `isProhibitedIp` & `validateCandidateUrl`: allows public IPv4/IPv6; blocks loopback (`127.0.0.1`, `::1`), RFC1918 (`10/8`, `172.16/12`, `192.168/16`), link-local & cloud metadata (`169.254.169.254`, `fe80::1`, `metadata.google.internal`), ULA (`fc00::1`, `fd12::1`), multicast (`224.0.0.1`, `ff02::1`), reserved (`240.0.0.1`, `0.0.0.0`), IPv4-mapped IPv6 (`::ffff:127.0.0.1`, `::ffff:169.254.169.254`, `::ffff:10.0.0.5`), credentials-in-URL, unsupported protocols (`file:`, `ftp:`), and internal hostnames.
2. `SafeWebFetcher`: blocks mixed public/private DNS responses, passes exact pre-validated `pinnedIp` to transport (defeating DNS rebinding), strips `<script>` during HTML extraction, blocks redirect-to-localhost/private IP, redirect loops, and `> 3` redirect hops.
3. `SafeWebFetcher`: enforces response byte cap (`RESPONSE_TOO_LARGE`), `Content-Type` allowlist (`UNSUPPORTED_CONTENT_TYPE`), and `AbortSignal` cancellation (`CANCELLED`).
4. `WebSearchProvider`: `UnconfiguredWebSearchProvider` returns `PROVIDER_UNAVAILABLE` without fabricating results; `normalizeSearchResults` deduplicates canonical URLs and drops unsafe URLs; `TavilyWebSearchProvider` retries transient timeout once and succeeds.
5. `ResearchAgent`: enforces deterministic `src_1..src_N` provenance, strips fabricated `src_999_fabricated`, downgrades `"supported"` findings backed only by a failed source to `"unverified"`, preserves `"conflicting"` findings, isolates prompt-injection webpage text inside `<UNTRUSTED_SOURCE_DATA>`, returns `"partial"` when a source times out, and returns `"unavailable"` without calling LLM when search provider is unconfigured.
6. `ContentGenerationOrchestrator` + `WorkflowCheckpointService`: persists `research` checkpoint; after Writer `503` failure, recovery skips both `ResearchAgent` (`researchCalls === 1`) and `OutlineAgent` (`outlineCalls === 1`), injects grounded evidence into Writer, attaches `researchReport`, and keeps `published: false`.

---

## 3. Full Sprint 1–3 Regression Results

- **Backend (`open-trash-tech-be`)**: 22/22 regression suites passed (`196/196` assertions, `0` failed; live MongoDB write blocks in `articleVersioning.test.ts` and `bilingualPost.test.ts` intentionally skipped via empty Mongo env vars).
- **Frontend (`open-trash-tech`)**: 8/8 regression suites passed (`70/70` assertions, `0` failed); `npx tsc --noEmit --skipLibCheck` exited `0`.
