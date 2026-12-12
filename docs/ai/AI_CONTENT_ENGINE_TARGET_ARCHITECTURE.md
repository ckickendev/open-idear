# OpenIdear AI Content Engine — Target Architecture (Sprint 0)

> **Design Principle**: Integrate directly inside the existing OpenIdear Express + Mongoose backend (`open-trash-tech-be`), reusing verified providers, prompts, agents, tools, models, and routes while preserving 100% backward API and database compatibility.

---

## 1. Architectural Goals & Non-Negotiable Invariants

1. **Single Backend Process (Express-Integrated)**: No separate Python/microservice backend, no n8n server, and no internal MCP JSON-RPC bus. All AI Content Engine capabilities live under `open-trash-tech-be/ai/` and `open-trash-tech-be/services/`, exposed via versioned Express controllers (`/ai/v1/*`) so future external API clients or webhooks can consume the exact same service layer.
2. **Preserve Existing APIs & Mongoose Schemas**: Keep all existing routes (`/ai/v1/planner`, `/ai/v1/writer`, `/ai/v1/writer/stream`, `/ai/v1/content-studio/*`, `/ai/v1/publisher/*`, `/api/editor/action`, `/api/smart-publish/fill`, `/api/publishing/task`, `/api/growth/task`, `/ai/v1/visuals/*`) backward-compatible while additive fields extend `Post.aiContext` and `AIJob`.
3. **Zero Duplicate Providers, Prompts, or Agents**:
   - **One Provider Registry** (`ai/provider/registry.ts`) supporting Cloud (`GeminiProvider` + optional OpenAI/Anthropic HTTP adapter) and Local (`OllamaCompatibleProvider` via native Node `fetch` — zero new npm dependencies).
   - **One Prompt System** (`ai/prompt/` + `src/ai/prompts/*.md`) with frontmatter metadata honored across both blocking and streaming calls.
   - **One Canonical Agent Set** (consolidating `PublisherPlannerAgent`, `PublisherWriterAgent`, and `PublisherSEOAgent` onto `PlannerAgent`/`OutlineGeneratorService`, `WriterAgent`, and `SmartPublish` tasks).
4. **Human-in-the-Loop Approval Invariant**: AI workflows **never** set `Post.published = true` or `PostTranslation.published = true`. Every generated or enhanced artifact lands as a reviewable Draft (`published: false`) or immutable `ArticleVersion` (`source: "ai"`), requiring explicit author confirmation via `POST /post/public` or editor approval modals.

---

## 2. Layered Target Architecture Diagram

```mermaid
flowchart TB
    subgraph Clients["Clients & Entry Points"]
        FE_CS["Content Studio UI (/management/content-studio)"]
        FE_ED["TipTap v3 Editor (/create + Copilot + Visual Assistant)"]
        FE_PUB["Publish Drawer (Smart Fill + Preflight)"]
        EXT["Future External API / CLI Consumers (API Key / JWT)"]
    end

    subgraph API["Express API Gateway Layer (open-trash-tech-be/controllers)"]
        AUTH["AuthMiddleware + Per-User RateLimiter + Feature Gate"]
        AIC["AIController (/ai/v1/*)"]
        EDC["EditorController (/api/editor/*)"]
        SPC["SmartPublish & Publishing & Growth Controllers"]
    end

    subgraph Engine["OpenIdear AI Content Engine (open-trash-tech-be/ai/)"]
        WF["Canonical Workflow & Checkpoint Coordinator\n(ContentStudio -> Plan -> Write -> Enrich -> Preflight)"]

        subgraph Agents["Consolidated Domain Agents & Services"]
            AG_INT["ContentInventoryService + ResearchAgent"]
            AG_ID["IdeaGeneratorService + BriefGeneratorService"]
            AG_OUT["OutlineGeneratorService + PlannerAgent + OutlineAdapter"]
            AG_WR["WriterAgent (Single-Shot Stream & Section-Chunked Modes)"]
            AG_ED["EditorCopilot + TranslatorAgent"]
            AG_VIS["VisualClassifierService + BatchVisualService + DiagramAgent"]
            AG_OPT["InternalLinkAgent + SmartPublish SEO/AEO + FactCheckTask"]
        end

        subgraph Tools["Shared Deterministic Tool Layer (ai/tool/)"]
            TL["SearchPostTool | ReadPostTool | SearchMediaTool\nSuggestTagsTool | GenerateSlugTool | SearchCategoryTool\nClassifyVisualsTool | ValidateMermaidTool"]
        end

        subgraph Exec["Execution & Governance Spine (ai/execution + ai/prompt + ai/config)"]
            FAC["ExecutionFacade & ExecutionPipeline\n(Per-User Budget, Zod Self-Healing w/ rawResponse, BrandVoice)"]
            PRM["PromptRegistry & PromptVersionManager (src/ai/prompts/*.md)"]
            RTR["Capability Model Router (AIConfigCenter + PolicyRegistry)\nTiers: fast | quality | vision | local"]
        end

        subgraph Prov["Unified Provider Layer (ai/provider + ai/image-generation)"]
            GEM["GeminiProvider (@google/generative-ai)"]
            LOC["OpenAICompatibleProvider (Native fetch)\nOllama / vLLM / LM Studio (Local) & OpenAI / OpenRouter (Cloud)"]
            IMG["Unified Image Provider Registry\nGemini Imagen 3 | Pollinations | Sharp | Stock (Unsplash/Pexels)"]
        end
    end

    subgraph Data["Persistence & Async Worker Layer (MongoDB + Cloudinary)"]
        POST["Post + PostTranslation + ArticleVersion\n(blocks-v1, aiContext, seo.schemaOrg, published:false)"]
        MEDIA["MediaAsset + Asset + Cloudinary CDN"]
        JOBS["AIJob + AIWorker (Fenced Leases for Async Runs & Media OCR/Vision)"]
        USAGE["AIUsage (mongoAIUsageSink) + VisualAnalytics + logs/ai.log"]
    end

    Clients --> AUTH
    AUTH --> AIC & EDC & SPC
    AIC & EDC & SPC --> WF
    WF --> Agents
    Agents --> Tools
    Agents --> FAC
    FAC --> PRM & RTR
    RTR --> GEM & LOC & IMG
    Tools --> POST & MEDIA
    WF --> POST & JOBS
    FAC --> USAGE
```

---

## 3. Core Subsystem Specifications

### 3.1 Unified Provider & Local/Cloud Model Routing (`ai/provider/` & `ai/config/`)

OpenIdear runs in a dual-backend topology (Home Windows Server Primary + Cloud Secondary per `docs/DUAL_BACKEND_DEPLOYMENT.md`). Supporting both cloud APIs and local self-hosted models (e.g., Ollama / vLLM on the Home Server GPU) requires **zero new npm dependencies** because Node.js 20+ includes native `fetch` and `ReadableStream`:

1. **`AIProvider` Contract (`ai/provider/types.ts`)**: Keep unchanged (`id`, `generate`, `generateJSON`, `stream`).
2. **`GeminiProvider` (`ai/provider/gemini.provider.ts`)**: Keep as primary cloud provider. Fix `MODEL_ALIASES` (`ai/config/models.ts`) to resolve to verified production Gemini models (e.g., `gemini-2.5-flash-lite` / `gemini-2.0-flash` for `fast`, `gemini-2.5-flash` / `gemini-2.5-pro` for `quality`, configurable via env `AI_MODEL_FAST`, `AI_MODEL_QUALITY`, `AI_MODEL_VISION`).
3. **`OpenAICompatibleProvider` (`ai/provider/openaiCompatible.provider.ts`)**: Lightweight ~180-line adapter using native `fetch` against `${baseUrl}/v1/chat/completions` (supporting SSE streaming and `response_format: { type: "json_object" }`).
   - **Local AI**: Point `LOCAL_AI_BASE_URL=http://127.0.0.1:11434/v1` (Ollama / LM Studio / vLLM) -> registered as `providerRegistry.register(new OpenAICompatibleProvider({ id: "local", ... }))`.
   - **Secondary Cloud Failover**: Optionally point `OPENAI_BASE_URL` + `OPENAI_API_KEY` -> registered as `"openai"` so `FallbackStrategy` genuinely fails over across independent providers when Gemini hits daily quota (`quota_exceeded`).
4. **Single-Layer Retry Discipline**:
   - **Provider layer (`GeminiProvider` / `OpenAICompatibleProvider`)**: Owns transient network/429/503 retries (`maxAttempts: 2` with jitter) and within-provider model fallback.
   - **Pipeline layer (`ExecutionPipeline`)**: Removes duplicate outer retry loop; owns **provider failover** (`primary -> secondary`) and **`JsonSelfHealingMiddleware`** (1 schema-repair retry with `context.rawResponse` properly captured before Zod `safeParse` throws).

### 3.2 Unified Prompt & Context Spine (`ai/prompt/` & `ai/context/`)

1. **Single Prompt Source of Truth (`src/ai/prompts/`)**:
   - Migrate hardcoded inline prompts from `IdeaGeneratorService`, `BriefGeneratorService`, `OutlineGeneratorService`, `DiagramAgent`, `smartPublish.tasks.ts`, and `OCRService` into versioned `.md` files in `src/ai/prompts/`.
   - Update `ExecutionFacade.execute()` (`ai/execution/facade.ts:115-121`) to respect `promptDef.metadata.temperature` and `promptDef.metadata.maxTokens` (matching `executeStream`), with explicit runtime overrides taking precedence.
   - Remove unused legacy `ai/prompt/templates/*.js` and `ai/pipeline/*.js`.
2. **End-to-End Context & Brand Voice Propagation**:
   - Add `{brandVoiceInstructions}` section support in `AIContextCollector.formatToMarkdown()` so **every** prompt built via `ExecutionFacade` automatically receives the user's selected `BrandVoiceProfile` (or locale-appropriate default) without editing 30 template files individually.
   - Extend `BaseAgent.execute()` and `BaseAgent.executeStream()` to forward `userId`, `featureId`, `maxTokensOverride`, and `temperatureOverride` cleanly into `aiExecutionFacade`.

### 3.3 Canonical Content Pipeline Contracts (`Topic → Publish`)

Instead of 3 incompatible plan/outline schemas, introduce deterministic adapters around a canonical progression stored in `Post.aiContext`:

```typescript
// Stored additively inside Post.aiContext (Mixed field in models/post.schema.js — zero DB migration required)
export interface PersistedAIContentContext {
  workflowRunId?: string;
  brandVoiceId?: string;
  idea?: ContentIdea;                  // Stage 1-2: Selected idea & search intent
  brief?: ContentBrief;                // Stage 3: Audience, tone, length, category, objective
  outline?: ContentOutline;            // Stage 4: Canonical rich outline (intro, sections, keyPoints, FAQ)
  plannerOutput?: PlannerOutline;      // Backward-compatible adapter view for WriterAgent
  writerOutput?: {
    wordCount: number;
    estimatedReadingTime: number;
    mode: "single" | "sectioned" | "stream";
    visualSuggestions?: VisualSuggestion[];
  };
  reviewReport?: {
    seoScore?: number;
    aeoScore?: number;
    factCheckWarnings?: Array<{ claim: string; status: "verified_internal" | "needs_citation" | "warning"; note: string }>;
  };
  generation?: {
    provider: string;
    model: string;
    promptVersion: string;
    generatedAt: Date;
  };
}
```

#### Key Pipeline Enhancements:
1. **Inventory-Grounded Discovery (`ContentInventoryService` + `ResearchAgent`)**:
   - Query `{ published: true, del_flag: 0 }` on `Post` + `PostTranslation` so topic coverage, Jaccard duplicate risk, and internal link candidates reflect real OpenIdear articles.
2. **Unified `WriterAgent` with Long-Form Section Mode**:
   - Short/Medium articles (`<= 2,500` words): Fast single-shot SSE stream (`writer.v2.md`) followed automatically by deterministic `VisualClassifierService.analyzeArticle()` + `ContentStructureService.buildArticleStructure()` so streamed drafts receive both `blocks-v1` AND `visualSuggestions`!
   - Long/Deep-Dive articles (`> 2,500` words): Iterative section-by-section generation using `src/ai/prompts/writer/section/v2.md` with rolling section summaries to prevent context drift and 8K token truncation.
3. **Server-Side Resumable Draft Assembly (`AIJob` Checkpointing)**:
   - Reuse existing `models/aiJob.schema.js` (`type: "article_writing"`, which is **already in the Mongoose enum** at `aiJob.schema.js:8`!) to store stage checkpoints (`PLANNING -> WRITING -> VISUAL_CLASSIFY -> INTERNAL_LINK -> SEO_AEO -> DRAFT_SAVED`) for One-Click Publisher and long-form Content Studio runs so browser refreshes never lose generated articles or fall back to fake filler prose.
4. **Unified Review & Preflight (`SmartPublish` + `AEO` + `FactCheck`)**:
   - Merge SEO metadata auto-fill (`description`, `tags`, `category`, `slug`, `coverImage`), AEO optimization (`FAQPage` + `TechArticle` JSON-LD into `Post.seo.schemaOrg` + direct-answer snippet check), internal link insertion (`InternalLinkAgent` backed by `SearchPostTool`), and `FactCheckTask` warnings into one cohesive preflight step before human `POST /post/public`.

### 3.4 Asset & Media Compatibility Strategy (Zero Destructive Migration)

Rather than a risky database migration merging `media`, `media_assets`, and `assets`:
- Keep `PostService.addPost` / `PostService.updatePost` accepting cover images in `hero.image.src` / `background` (and optionally resolving `Media` ref when an ObjectId is present) — fixing `PostController.create` to forward `background` and `hero` when Content Studio saves a draft.
- Unify the **AI image generation provider adapter** (`GeminiImagen` -> `Pollinations` -> `SVG/Stub`) behind one shared internal service while preserving existing `/ai/v1/image/generate` (`MediaAsset`) and `/ai/v1/images/generate` (`Asset` + `MediaAsset` dual-write) response shapes.

### 3.5 Security, Rate Limiting & Future API Readiness

1. **Mandatory Authentication**: Enforce `AuthMiddleware` on `/api/editor/action` and `/ai/v1/content-studio/*`. Retire or proxy-lock the 6 Next.js `src/app/api/**` Gemini routes so `GEMINI_API_KEY` only lives on the Express backend.
2. **Per-User Sliding-Window Rate Limiter & Daily Budget**: Replace global `ProactiveRateLimiter` (5 RPM across all users) with a **per-user** limiter (`userId`-keyed token/request window) + `AIUsage` daily cost/token guard (`RATE_LIMITS.maxTokensPerDay`, `maxCostPerDay`).
3. **Future Public/Partner API Exposure**: Because all workflows execute behind stateless/job-backed `/ai/v1/*` Express controllers with typed Zod contracts and `AIUsage` attribution, exposing `/ai/v1/*` to external API keys later requires only adding an `ApiKeyOrJwtMiddleware` in `middlewares/auth.middleware.js` — **no separate backend required**.
