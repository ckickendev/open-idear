# OpenIdear AI — Sprint 4 Architecture Audit (Phase 0, Read-Only)

**Audit Date**: 2026-12-10  
**Mode**: Strict READ-ONLY (zero modifications to source, schemas, packages, `.env`, or deployment config)  
**Baseline**: Sprint 1–3 complete (`22/22` backend suites = `196/196`, `8/8` frontend suites = `70/70`, `0` failures).

---

## 1. Executive Summary

OpenIdear's Sprint 1–3 foundation (`CanonicalExecutionContext`, `PlannerAgent`, `OutlineAgent`, `WriterAgent`, `ContentGenerationOrchestrator`, `CanonicalPublishingPipeline`, `WorkflowCheckpointService`, `PromptRegistry`, `ExecutionFacade`, `InternalLinkAgent`, `ContentInventoryService`, `GrowthEngine`, and frontend Schema.org JSON-LD builders) is solid and directly extensible for Sprint 4.

The audit confirms **three major capability gaps** that Sprint 4 must build from scratch, and **two existing subsystems** that should be extended rather than rebuilt:

1. **Missing — External Web Research & Safe Extraction (WP6.1)**: Zero web search providers, zero URL fetchers/HTML extractors, and zero SSRF guards exist today. `GeminiProvider` (`ai/provider/gemini.provider.ts`) runs standard text/JSON/streaming only and cannot serve as a verified web-retrieval engine on its own.
2. **Missing — Claim-Level Research Grounding & Fact Verification (WP6.2 & WP6.3)**: Zero evidence/citation contracts exist. `ReviewAgent` (`ai/agent/review.agent.ts`) only checks grammar/readability via `EditorCopilot` and performs zero claim extraction, evidence matching, or contradiction detection.
3. **Partial — AEO Optimization (WP6.4)**: Strong traditional SEO and JSON-LD foundations exist (`SeoAgent`, `SmartPublishWorkflow`, `GrowthEngine` FAQ/comparison tasks, and frontend `getPostStructuredData.ts` / `buildFAQSchema.ts`), but Answer Engine Optimization (direct-answer blocks, question-heading coverage, entity completeness, citation blocks, and HTML-based FAQ extraction) is missing.
4. **Partial — Locale-Aware Internal Linking (WP6.5)**: `InternalLinkAgent`, `ContentInventoryService`, and `SearchPostTool` enforce `{ published: true, del_flag: 0 }` securely, but `InternalLinkAgent` and `ContentInventoryService` still query parent `Post` only (`S2-INT-09`) without locale-aware `PostTranslation` filtering or topic-ranked candidate selection.

---

## 2. Security & Reliability Risk Audit

Introducing external web research creates a new untrusted-input boundary that must be hardened **before** `ResearchAgent` goes live:

| Risk Area | Current Posture | Required Sprint 4 Control |
| :--- | :--- | :--- |
| **SSRF / Private IP / Localhost Access** | `utils/articleContract.js` validates URL protocol (`http`/`https`) and length only — **no DNS/IP validation**. | Dedicated `SafeWebFetcher` resolving DNS via `dns.lookup` before connect, blocking RFC1918 (`10/8`, `172.16/12`, `192.168/16`), loopback (`127/8`, `::1`), link-local/cloud metadata (`169.254.169.254`, `fe80::/10`), and multicast/reserved ranges. |
| **Unsafe Redirects** | No controlled fetcher exists. | Disable automatic Axios redirects (`maxRedirects: 0`); manually follow up to 3 hops, re-running full URL + DNS/IP SSRF validation on every `Location` header. |
| **Response Size & Timeout DoS** | No web fetch limits. | Enforce `maxContentLength` / streaming byte cap (`1 MB`), `timeout: 10_000ms`, `AbortSignal` propagation, and `Content-Type` allowlist (`text/html`, `text/plain`, `application/xhtml+xml`). |
| **Prompt Injection via Malicious Webpages** | `PromptBuilder` (WP4.2) neutralizes `{var}` expansion and forged headings, but external webpage text is far more adversarial. | Strip all scripts/styles/hidden elements via existing `sanitize-html` (`allowedTags: []`), wrap extracted excerpts in explicit untrusted-data delimiters, and **never** allow webpage content to enter system instructions. |
| **API Key Exposure, Quotas & Concurrency** | Sprint 1–3 governance covers LLM & media search. | Route external search API keys through env config (never logged/persisted), add per-user `ai_research` rate/concurrency caps using existing `aiRateLimit` + `AIConcurrencyLimiter`, and cache/deduplicate normalized URLs per workflow run. |
| **LLM Hallucinated Verification** | No FactCheckAgent exists yet. | Enforce deterministic programmatic rule in `FactCheckAgent.validate()`: a claim **cannot** be marked `verified` unless backed by ≥1 valid `evidenceId` present in the run's `ResearchReport`. |

---

## 3. Duplicate / Overlapping Implementations Audit

- **SEO Overlap**: `SeoAgent` (`ai/agent/seo.agent.ts`), `PublishingEngine` (`seo` task), and `SmartPublishWorkflow` (`validateSEO`) already cover meta description, slug, keywords, and basic SEO checks. **Decision**: Do NOT build a 4th SEO agent; **create** a focused `AEOOptimizerAgent` specifically for answer-engine structure (direct answers, question headings, entity coverage, FAQ/citation readiness) and **reuse** existing SEO/JSON-LD builders.
- **Orchestration**: Do NOT create a new research orchestrator; **extend** `ContentGenerationOrchestrator` (`ai/workflow/contentGeneration.orchestrator.ts`) and `WorkflowCheckpointService` (`AIJob` checkpoints) so research, fact-check, and AEO stages reuse existing leasing, cancellation, and recovery.

---

## 4. Sprint 4 Implementation Readiness — **GO**

- **Decision**: **GO** for Sprint 4 implementation.
- **Recommended First Work Package**: **WP6.1 + WP6.2 Foundation (Security-First)**: Establish `ResearchEvidenceContract` (`ai/research/evidence.schema.ts`), `SafeWebFetcher` (SSRF-hardened), pluggable `WebSearchProvider`, and `ResearchAgent` before building `FactCheckAgent` (WP6.3) or `AEOOptimizerAgent` (WP6.4).
