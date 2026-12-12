# OpenIdear AI — Sprint 4 Implementation Roadmap

**Date**: 2026-12-10  
**Sequence**: Security & Data Contracts first (`WP6.1 + WP6.2`) → Verification (`WP6.3`) → AEO (`WP6.4`) → Locale-Aware Linking (`WP6.5`) → End-to-End Orchestrator & Checkpoint Integration (`WP6.6`).

---

## 1. Ordered Work Packages

### WP6.1 — Safe Web Retrieval & ResearchAgent *(Priority 1 — Complexity: Medium-High)*
- **Action**: **Create new** `ai/research/safeWebFetcher.ts` (SSRF DNS/IP blocklist, 3-hop redirect re-validation, 1 MB cap, 10s timeout, `sanitize-html` plain-text extraction), `ai/research/webSearch.provider.ts` (pluggable `WebSearchProvider` interface + mock + optional HTTP search adapter), `ai/agent/research.agent.ts`, and `research.v1.md` prompt.
- **Governance**: Propagates `CanonicalExecutionContext`, `AbortSignal`, per-user rate/concurrency limits (`ai_research` or `ai_text`), and treats all fetched text as untrusted data.
- **Dependencies**: None (foundational).

### WP6.2 — Research Grounding & Evidence Contracts *(Priority 1 — Complexity: Medium)*
- **Action**: **Create new** `ai/research/evidence.schema.ts` (`ResearchSource`, `ResearchFact`, `ResearchReport`, 4 epistemic statuses) and `ai/research/sourceNormalizer.ts` (canonical URL deduplication & credibility tiering). **Extend** `OutlineAgent` and `WriterAgent` optional inputs to accept `researchReport?: ResearchReport` so inline citations reference verified `sourceId`s only.
- **Dependencies**: WP6.1.

### WP6.3 — FactCheckAgent *(Priority 2 — Complexity: Medium)*
- **Action**: **Create new** `ai/agent/factCheck.agent.ts` + `fact-check.v1.md` prompt via `ExecutionFacade`.
- **Key Guard**: Deterministic post-LLM validation ensuring zero claims are marked `verified` without matching `sourceId`s from `ResearchReport`; detects numeric mismatches, date-sensitive staleness, and contradictions.
- **Dependencies**: WP6.2.

### WP6.4 — AEO Optimizer *(Priority 3 — Complexity: Medium)*
- **Action**: **Create new** `ai/agent/aeo.agent.ts` + `aeo-optimizer.v1.md` prompt; **Extend** frontend `src/features/seo/schemas/buildFAQSchema.ts` to also support canonical HTML / structured AEO FAQ items; **Reuse** `SeoAgent`, `GrowthEngine`, and `getPostStructuredData.ts`.
- **Dependencies**: None (can run in parallel with WP6.3).

### WP6.5 — Locale-Aware Internal Linking & Content Intelligence *(Priority 3 — Complexity: Medium)*
- **Action**: **Extend** `ai/content-studio/content-inventory.service.ts` and `ai/agent/internalLink.agent.ts` to query `PostTranslation` for the target locale (`published: true` strictly enforced on both `Post` and `PostTranslation`), pre-rank candidates by tag/category/keyword overlap, and support canonical HTML link recommendations alongside `blocks[]`.
- **Security**: Preserves all WP4.1A/WP4.1B/S2-INT-02/S2-INT-05 draft & bilingual visibility rules.
- **Dependencies**: None (independent of WP6.1–WP6.4).

### WP6.6 — End-to-End Integration & Checkpoint Recovery *(Priority 4 — Complexity: Medium)*
- **Action**: **Extend** `ContentGenerationOrchestrator` and `WorkflowCheckpointPayloadSchema` to optionally chain `ResearchAgent → OutlineAgent → WriterAgent → FactCheckAgent → AEOOptimizerAgent → InternalLinkAgent` with durable `AIJob` checkpoints so recovered workflows never repeat completed research/fact-check calls. Expose opt-in API parameters without breaking Sprint 1–3 contracts.
- **Dependencies**: WP6.1–WP6.5.

---

## 2. Dependency Graph

```mermaid
flowchart LR
    WP61["WP6.1 SafeWebFetcher + ResearchAgent"] --> WP62["WP6.2 Evidence Grounding"]
    WP62 --> WP63["WP6.3 FactCheckAgent"]
    WP63 --> WP66["WP6.6 E2E Integration + Checkpoints"]
    WP64["WP6.4 AEO Optimizer"] --> WP66
    WP65["WP6.5 Locale-Aware Internal Linking"] --> WP66
```

---

## 3. Test Strategy & Scope Boundaries

- **Deterministic Offline Tests**: Mock `WebSearchProvider`, `SafeWebFetcher` (plus dedicated SSRF unit tests blocking `127.0.0.1`, `169.254.169.254`, `10.0.0.1`, `::1`, redirect-to-localhost, `>1MB` responses, and prompt-injection webpages), and `ExecutionFacade` — zero live network or Gemini calls in automated suites.
- **Explicit Out-of-Scope**: Redis, Kafka, vector databases, separate AI microservice, n8n, automatic publishing, or breaking changes to Sprint 1–3 REST contracts.
