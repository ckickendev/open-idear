# OpenIdear AI — Sprint 4 Capability Inventory

**Date**: 2026-12-10  
**Classification Legend**: **Reuse existing** | **Extend existing** | **Create new** | **Defer**

---

## 1. Research & External Retrieval (WP6.1)

| Capability | Existing Source File(s) | Current Status | Recommendation |
| :--- | :--- | :--- | :--- |
| LLM Provider Abstraction | `ai/provider/gemini.provider.ts`, `ai/provider/registry.ts` | Text, JSON, streaming via `@google/generative-ai`; no web search grounding | **Reuse existing** for query generation & synthesis |
| External Web Search Client | *(none — only `external-media/` for stock photos)* | Missing | **Create new** pluggable `WebSearchProvider` interface (Tavily/Serper/Brave adapter + deterministic mock) |
| SSRF-Safe Webpage Fetcher & Extractor | *(only protocol check in `utils/articleContract.js`)* | Missing DNS/IP/redirect/size guard | **Create new** `SafeWebFetcher` (`ai/research/safeWebFetcher.ts`) using existing `axios` + `sanitize-html` |
| Research Query Generation & Synthesis | *(none)* | Missing | **Create new** canonical `ResearchAgent` (`ai/agent/research.agent.ts`) via `ExecutionFacade` + `PromptRegistry` |
| Document / PDF Ingestion | *(none for articles)* | Missing | **Defer** (out of scope for initial Sprint 4 web research) |

---

## 2. Research Grounding & Evidence (WP6.2)

| Capability | Existing Source File(s) | Current Status | Recommendation |
| :--- | :--- | :--- | :--- |
| Canonical Evidence & Claim-Source Contract | *(none; prompt-only text in `ai/course-intelligence/prompts.ts:160`)* | Missing | **Create new** `ai/research/evidence.schema.ts` (`ResearchSource`, `ResearchEvidence`, `ResearchReport`, 4 epistemic statuses) |
| Source URL Normalization & Deduplication | Partial pattern in `services/aiSemanticSearch.services.js` | Media-only | **Create new** URL canonicalizer & source deduplicator in `ai/research/sourceNormalizer.ts` |
| Citation Rendering & Sanitization | `src/lib/security/sanitizeHtml.ts`, `utils/articleContract.js` | Safe `<a>` / `rel="noopener noreferrer"` already enforced | **Reuse existing** HTML sanitization boundary for citation links |
| Persistent Research Checkpoints | `ai/workflow/workflowCheckpoint.schema.ts`, `workflowCheckpoint.service.ts` | Supports `plan`, `outline`, `writer`, `preflight`, `smartPublish` | **Extend existing** with optional `research`, `factCheck`, `aeo` stage payloads (within 256 KB bound) |

---

## 3. Factual Verification (WP6.3)

| Capability | Existing Source File(s) | Current Status | Recommendation |
| :--- | :--- | :--- | :--- |
| Grammar & Readability Review | `ai/agent/review.agent.ts`, `ai/agent/copilot.agent.ts` | Grammar/style only; zero factual grounding | **Reuse existing** for style review; do not overload |
| Claim Extraction, Evidence Matching & Contradiction Detection | *(none)* | Missing | **Create new** `FactCheckAgent` (`ai/agent/factCheck.agent.ts`) + `fact-check.v1.md` prompt with deterministic `evidenceId` enforcement |
| Automated External Live Fact-Check Databases | *(none)* | Missing | **Defer** (rely on WP6.1 retrieved evidence first) |

---

## 4. AEO & Traditional SEO (WP6.4)

| Capability | Existing Source File(s) | Current Status | Recommendation |
| :--- | :--- | :--- | :--- |
| Traditional SEO Metadata & Score | `ai/agent/seo.agent.ts`, `ai/workflow/smartPublish.tasks.ts`, `smartPublish.workflow.ts` | Meta description, slug, keywords, basic SEO validation | **Reuse existing** |
| FAQ & Comparison Table Generation | `ai/workflow/growthTask.registry.ts` (`faq`, `comparison-table`) | Registered tasks exist via `GrowthEngine` | **Reuse existing** |
| Schema.org JSON-LD (`Article`, `TechArticle`, `BreadcrumbList`, `FAQPage`) | `open-trash-tech/src/features/seo/schemas/getPostStructuredData.ts`, `buildFAQSchema.ts`, `JsonLd.tsx` | Server-side JSON-LD works; `buildFAQSchema.ts` reads `post.faqItems` / `blocks` only | **Extend existing** `buildFAQSchema.ts` to also extract FAQ pairs from canonical HTML or AEO metadata |
| AEO Optimizer (Direct Answers, Question Headings, Entity Coverage, Snippet Score) | *(none)* | Missing | **Create new** `AEOOptimizerAgent` (`ai/agent/aeo.agent.ts`) + `aeo-optimizer.v1.md` |

---

## 5. Internal Linking & Content Intelligence (WP6.5)

| Capability | Existing Source File(s) | Current Status | Recommendation |
| :--- | :--- | :--- | :--- |
| Published Content Inventory | `ai/content-studio/content-inventory.service.ts` | Enforces `{ published: true, del_flag: 0 }`; parent `Post` only (`S2-INT-09`) | **Extend existing** with locale-aware `PostTranslation` overlay (`published: true` for target locale) |
| Internal Link Insertion | `ai/agent/internalLink.agent.ts` | Enforces `{ published: true, del_flag: 0 }`, max 6 links; `blocks[]`-only, latest 30 chronologically, parent `Post` only | **Extend existing** for locale-aware `PostTranslation` slugs/titles, tag/keyword pre-ranking, and canonical HTML link recommendations |
| Public Search Tool | `ai/tool/builtin/index.ts` (`SearchPostTool`) | Hardened in WP4.1A (escaped literal regex, bounded limit, published-only) | **Reuse existing** |
| Vector Database / Embeddings Search | *(none)* | Not installed | **Defer** (tag/category/token relevance over MongoDB is sufficient without adding a vector DB) |
