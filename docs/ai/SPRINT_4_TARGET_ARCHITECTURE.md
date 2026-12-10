# OpenIdear AI — Sprint 4 Target Architecture

**Date**: 2026-12-10  
**Design Principle**: Extend Sprint 3's `ContentGenerationOrchestrator`, `CanonicalPublishingPipeline`, `WorkflowCheckpointService`, and `ExecutionFacade` with zero new databases, zero Redis, zero Kafka, and zero vector DBs.

---

## 1. Target Workflow Architecture

```mermaid
flowchart TD
    BRIEF["ContentBrief + Topic / Idea<br/>(CanonicalExecutionContext)"]
    RES["WP6.1 ResearchAgent (Optional / Mode-Driven)<br/>Query Gen -> WebSearchProvider -> SafeWebFetcher (SSRF Guard)<br/>-> ResearchReport (WP6.2 Evidence Contract)"]
    PLAN["PlannerAgent / OutlineAgent<br/>(grounded in ResearchReport when present)"]
    WRITE["WriterAgent<br/>(canonical HTML + Markdown + inline citations)"]
    FC["WP6.3 FactCheckAgent (Optional / Mode-Driven)<br/>Claim Extraction -> Evidence Matching -> FactCheckReport"]
    AEO["WP6.4 AEOOptimizerAgent (Optional)<br/>Direct Answers, Question Headings, Entities, FAQ"]
    LINK["WP6.5 Locale-Aware InternalLinkAgent<br/>(published Post + PostTranslation only)"]
    PUB["CanonicalPublishingPipeline<br/>(Preflight + SmartPublish, published: false)"]
    HUMAN["Human Review in TipTap Editor<br/>-> Explicit POST /post/public"]

    JOB[("Existing MongoDB AIJob<br/>Checkpoints: research | plan | outline | writer | factCheck | aeo")]

    BRIEF --> RES --> PLAN --> WRITE --> FC --> AEO --> LINK --> PUB --> HUMAN
    RES -.-> JOB
    PLAN -.-> JOB
    WRITE -.-> JOB
    FC -.-> JOB
    AEO -.-> JOB
```

### Stage Optionality Policy
- **`ResearchAgent` & `FactCheckAgent`**:
  - **Recommended/Default ON** for `comparison`, `guide`, `news`, `product`, and technical tutorials when an external search provider is configured.
  - **Optional / Skippable** for opinion essays, internal announcements, or when no external search API key is configured (degrades explicitly with `researchStatus: "skipped_unconfigured"`, never fabricating fake sources).
- **`AEOOptimizerAgent` & `InternalLinkAgent`**:
  - **Optional** post-draft enhancement stages invoked inside `ContentGenerationOrchestrator` or on demand from the Editor.

---

## 2. Recommended Canonical Contracts

### A. Research Evidence Contract (`ai/research/evidence.schema.ts`)
```ts
export type EpistemicStatus =
  | "directly_supported"
  | "reasonable_inference"
  | "unverified"
  | "conflicting";

export interface ResearchSource {
  readonly sourceId: string;           // e.g. "src_1"
  readonly url: string;                // SSRF-validated https/http URL
  readonly canonicalUrl: string;       // Normalized for deduplication
  readonly title: string;
  readonly publisher: string;
  readonly publishedAt?: string;       // ISO date if extractable
  readonly retrievedAt: string;        // ISO timestamp
  readonly credibilityTier: "primary_docs" | "reputable_media" | "community" | "unknown";
  readonly excerpt: string;            // Sanitized plain text, <= 1,500 chars
}

export interface ResearchFact {
  readonly factId: string;
  readonly statement: string;
  readonly status: EpistemicStatus;
  readonly sourceIds: string[];        // Must reference valid ResearchSource.sourceId
  readonly asOfDate?: string;          // Date-sensitive claims
}

export interface ResearchReport {
  readonly topic: string;
  readonly locale: "en" | "vi";
  readonly queriesExecuted: string[];
  readonly sources: ResearchSource[];  // Bounded (max 10 sources)
  readonly facts: ResearchFact[];      // Bounded (max 30 facts)
  readonly gaps: string[];             // Explicit unanswered questions
  readonly generatedAt: string;
}
```

### B. FactCheckAgent Contract (`ai/agent/factCheck.agent.ts`)
- **Input**: `{ title, html?, markdown, researchReport, locale }` + `CanonicalExecutionContext`.
- **Output (`FactCheckReport`)**:
  - `overallRisk: "low" | "medium" | "high"`
  - `claims: Array<{ claimText, status: "verified" | "partially_supported" | "unverified" | "contradicted" | "outdated", evidenceIds: string[], severity: "low" | "medium" | "high" | "critical", confidence: number, note: string }>`
  - `unsupportedCount`, `contradictedCount`, `verifiedCount`.
- **Deterministic Guard (`validate()`)**: Rejects or downgrades any claim marked `"verified"` whose `evidenceIds` is empty or references a `sourceId` absent from `researchReport.sources`.

### C. AEOOptimizerAgent Contract (`ai/agent/aeo.agent.ts`)
- **Input**: `{ title, html?, markdown, targetAudience: string[], searchIntent, locale, existingFaq? }` + `CanonicalExecutionContext`.
- **Output (`AEOOptimizationReport`)**:
  - `aeoScore: number` (0–100)
  - `directAnswerSummary: string` (40–60 word featured-snippet answer)
  - `questionHeadings: Array<{ suggestedHeading: string; conciseAnswer: string }>`
  - `missingEntities: string[]`
  - `faqSuggestions: Array<{ question: string; answer: string }>`
  - `citationReadinessIssues: string[]`

---

## 3. Infrastructure & Checkpoint Integration

- **Zero New Infrastructure**: Reuse MongoDB (`AIJob`), `axios`, `sanitize-html`, `zod`, `ExecutionFacade`, `PromptRegistry`, `aiRateLimit`, and `AIConcurrencyLimiter`.
- **External Search Provider**: Introduce a single thin `WebSearchProvider` interface (e.g., Tavily or Serper via `axios`, configured via optional env var — never modifying `.env` during implementation; deterministic mock provider for all offline tests).
- **Checkpoint Survival**: Extend `WorkflowCheckpointPayloadSchema.stages` with optional `research`, `factCheck`, and `aeo` (compact bounded summaries keeping total checkpoint well under `256 KB`). On resume after a Writer/FactCheck failure, `ContentGenerationOrchestrator` reuses `checkpoint.stages.research` without repeating external web fetches or search API calls.
- **Human Approval Invariant**: Research, FactCheck, and AEO outputs are advisory/draft-enrichment only and **never** set `published: true`.
