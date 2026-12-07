# OpenIdear AI Architecture Audit (Sprint 0)

> **Audit Scope**: Express Backend (`open-trash-tech-be`) & Next.js 15 Frontend AI Touchpoints (`open-trash-tech`)
> **Sprint Type**: Strictly Read-Only Inspection, Verification & Architecture Assessment (Zero Source Code Modifications)
> **Date**: 2026-12-04

---

## 1. Executive Audit Overview

OpenIdear already possesses a **substantial, multi-layered TypeScript/JavaScript AI subsystem** inside its Express + Mongoose monolith (`open-trash-tech-be/ai/` and `open-trash-tech-be/services/`), paired with rich frontend workflows in `open-trash-tech/src/features/{content-studio,ai,ai-visual,editor,publish}/`.

Contrary to greenfield assumptions, **roughly 70–75% of an AI Content Engine's foundational building blocks already exist in code**. However, rapid multi-sprint feature additions have created **architectural fragmentation, silent runtime bugs, parallel duplicate pipelines, and disconnected subsystems** that prevent the platform from operating as a cohesive, reliable AI Content Engine.

### High-Level Verdict

1. **Strong Reusable Core**: `GeminiProvider`, `ProviderRegistry`, `PromptLoader`/`PromptRegistry`/`PromptVersionManager`, `AIConfigCenter`, `ExecutionFacade`/`ExecutionPipeline`, `BaseAgent`, `ContentStructureService` (`blocks-v1`), `VisualClassifierService`, `ImageSearchService`, `ArticleVersionService`, `PostTranslation` bilingual storage, and the fenced `AIWorker` + `AIQueueService` MongoDB daemon are well-structured and immediately reusable.
2. **Critical Silent Bugs Verified in Source**:
   - **Broken Content Inventory Query**: `ContentInventoryService.inspectInventory()` (`open-trash-tech-be/ai/content-studio/content-inventory.service.ts:49-52`) queries `Post.find({ isDeleted: { $ne: true }, $or: [{ isPublished: true }, { status: "published" }] })`. None of those three fields exist on `models/post.schema.js` (which uses `published: Boolean` and `del_flag: Number`). Consequently, **Content Intelligence always matches 0 database articles** and falls back to hardcoded PC Hardware demo data or generic string templates.
   - **Broken Course Intelligence / Quiz / Tutor Provider Calls**: `courseIntelligence.services.js:158-170`, `knowledgeCheck.services.js:85-101`, and `tutor.services.js:225-239` call `providerRegistry.getProvider()` and `provider.completeJSON(...)`. Neither method exists on `ProviderRegistry` (`.getDefault()` / `.get()`) or `GeminiProvider` (`.generateJSON()`), causing runtime `TypeError` failures outside mocked tests. And `controllers/courseIntelligence.controller.js:165-196` references `tutorService` without importing it.
   - **Broken Auth Context References (`req.user._id`)**: `AuthMiddleware` (`middlewares/auth.middleware.js:50`) sets `req.userInfo = { _id }`, never `req.user`. Yet `AIController.generateImage` (`controllers/ai.controller.js:387`) and `AIController.editImage` (`controllers/ai.controller.js:506`) read `req.user._id`, throwing `TypeError: Cannot read properties of undefined (reading '_id')`.
   - **Unauthenticated Paid LLM Endpoints**: `POST /api/editor/action` (`controllers/editor.controller.js:96`) and `POST /ai/v1/content-studio/{ideas,brief,outline,intelligence}` (`controllers/ai.controller.js:1512-1519`) use `OptionalAuthMiddleware`, exposing LLM execution to unauthenticated callers. Additionally, 6 Next.js API routes (`open-trash-tech/src/app/api/ai/**` and `src/app/api/generate/route.ts`) instantiate `GoogleGenerativeAI` directly on the frontend server with no auth guard.
   - **Broken `PublisherOrchestrator` Context & Stock Cover Search**: `PublisherOrchestrator.createContext()` (`ai/publisher/publisherOrchestrator.ts:70-80`) strips `userId` and `coverSource` from `PublisherInput`. Downstream `PublisherCoverImageService` (`ai/publisher/publisherCoverImage.service.ts:47`) calls `imageSearchService.search({ query: title, ... })` passing an object where `search(query: string)` expects a string, throwing `(input.query || "").trim is not a function` and forcing Pollinations fallback.
   - **Broken OCR Multimodal Payload**: `OCRService.performOCR()` (`services/ocr.services.ts:76-81`) passes `{ type: "image", image: { mimeType, data } } as any`, whereas `GeminiProvider._prepareRequest()` (`ai/provider/gemini.provider.ts:359-365`) reads `part.mimeType` and `part.base64Data`, sending `undefined` image data to Gemini and silently returning empty OCR text.
   - **Broken Diagram Schema vs Prompt Enum**: `DiagramAgent` (`ai/agent/diagram.agent.ts:29,107`) validates `diagramType` against `["flowchart", "sequence", "er", "class", "architecture", "auto"]`, while its prompt instructs Gemini to output `"sequenceDiagram"`, `"erDiagram"`, or `"classDiagram"`, triggering Zod validation failures.
   - **Broken `AIUsage` Token & User Tracking**: `MongoAIUsageSink` (`ai/usage/sink/mongoAIUsage.sink.ts:36-37`) reads `entry.tokenUsage?.promptTokens` and `completionTokens`, whereas `GeminiProvider` emits `inputTokens` and `outputTokens`. Every `AIUsage` document records `inputTokens: 0` and `outputTokens: 0`. Furthermore, `BaseAgent` (`ai/agent/base.agent.ts:58-69`) never forwards `userId` or top-level `featureId` to `aiExecutionFacade.execute()`, leaving `userId: null` on nearly all agent runs.
3. **Architectural Duplication**:
   - **2 Parallel Planning/Writing Stacks**: Core `PlannerAgent` + `WriterAgent` vs Publisher-specific `PublisherPlannerAgent` + `PublisherWriterAgent` vs Content Studio `OutlineGeneratorService`.
   - **3 Parallel Media/Asset Collections**: `media` (`models/media.schema.js`), `media_assets` (`models/mediaAsset.schema.js`), and `assets` (`models/asset.schema.js`), plus **2 parallel AI image generation registries** (`ai/image/` vs `ai/image-generation/`).
   - **3 Disconnected Workflow Systems**: Active `ai/workflow/*.workflow.ts`, unwired enterprise DAG engine `ai/orchestration/*`, and dead legacy JS `ai/pipeline/*`.

---

## 2. Repository Exploration Findings (13 Audited Domains)

### 2.1 AI Modules & Directory Topology (`open-trash-tech-be`)

The backend loads TypeScript in-place at runtime via `require("ts-node/register")` in `index.js:1`. AI code spans four locations:

| Location | Purpose | Status |
| :--- | :--- | :--- |
| `ai/` (27 subfolders, TypeScript) | Core AI platform: providers, runtime, execution pipeline, prompts, config, agents, tools, workflows, orchestration, content studio, publisher, visual classifier, telemetry, usage analytics | **Primary active AI core** (except `ai/pipeline/` dead JS & `ai/orchestration/` unwired) |
| `src/ai/prompts/` (30 `.md`/`.json` files) | Versioned prompt definitions with YAML frontmatter (`planner.v1.md`, `writer.v1.md`, `writer.v2.md`, etc.) | **Active prompt store** (3 `content-studio-*.v1.md` files exist on disk but are bypassed by inline strings) |
| `services/ai*.js|.ts`, `services/image*.ts`, `services/batchVisual.service.ts`, `services/ocr.services.ts` | Background `AIWorker`/`AIQueueService`, `EnhancementPipeline`, stock/library image search & import, technical illustration generation, image editing, semantic media search, course intelligence | **Active service layer** (contains duplicate image generation orchestrators) |
| `open-trash-tech/src/app/api/ai/*` & `src/app/api/generate/route.ts` | Next.js App Router server routes calling `@google/generative-ai` directly | **Redundant / Security risk** (bypass Express auth, rate limits, and telemetry) |

### 2.2 AI Writer

- **Core Implementation**: `WriterAgent` (`ai/agent/writer.agent.ts:26-79`) + `WriterSchema` (`ai/agent/writer.schema.ts:79-139`) + `CreateArticleWorkflow` (`ai/workflow/createArticle.workflow.ts`).
- **Dual Modes**:
  1. **Blocking Structured JSON (`POST /ai/v1/writer`)**: Uses `src/ai/prompts/writer.v1.md` (`responseFormat: "json"`), returning `{ markdown, wordCount, estimatedReadingTime, visualSuggestions, imageSuggestions }` and verifying via `WriterAgent.verifyHeadingPreservation()` that every planned heading appears in the generated Markdown.
  2. **SSE Raw Markdown Stream (`POST /ai/v1/writer/stream`)**: Uses `src/ai/prompts/writer.v2.md` via `agent.executeStream()` (`controllers/ai.controller.js:174-245`), streaming `{ chunk }` events with client disconnect cancellation (`AbortController` bound to `req.on("close")`).
- **Parallel Duplicate**: `PublisherWriterAgent` (`ai/agent/publisher/publisherWriter.agent.ts:18-63`) uses `src/ai/prompts/publisher-writer.v1.md` (`responseFormat: "text"`) and converts Markdown via `ContentStructureService` into `blocks-v1`.
- **Limitations**:
  - Single-shot generation (up to 8,192 output tokens) rather than section-by-section orchestration (`src/ai/prompts/writer/section/v1.json` and `v2.md` exist on disk in `src/ai/prompts/writer/section/` but are **never called** by any agent).
  - Streaming mode (`writer.v2.md`) omits `visualSuggestions`, so Content Studio drafts enter TipTap without inline `image-placeholder` suggestions unless classified afterward.
  - `WriterAgent` stores `private currentOutlineHeadings: string[]` as mutable instance state (`ai/agent/writer.agent.ts:33`), which is only safe today because controllers instantiate `new WriterAgent()` per request.

### 2.3 AI Planner / AI Article Planner & Content Studio

OpenIdear has **three distinct planning implementations**:

1. **In-Editor Article Planner (`POST /ai/v1/planner`)**:
   - `PlannerAgent` (`ai/agent/planner.agent.ts`) -> `PlannerSchema` (`{ title, difficulty, estimatedReadingTime, keywords, outline: [{ title, description, level }] }`).
   - Enforces semantic validation: `outline.length >= 3` and no `H3` (`level === 3`) before an `H2` (`level === 2`).
2. **AI Content Studio (`POST /ai/v1/content-studio/{intelligence,ideas,brief,outline}`)**:
   - `ContentInventoryService` (`ai/content-studio/content-inventory.service.ts`): Intended to inspect published `Post` inventory, detect Jaccard title duplicates (`>= 65%`), and synthesize clusters/gaps. **Broken DB filter** (`isPublished`/`status`/`isDeleted` mismatch with `Post` schema) + hardcoded PC Hardware cluster data (`lines 112-290`).
   - `IdeaGeneratorService` (`ai/content-studio/idea-generator.ts`): Generates 1–20 `ContentIdea` items with `contentRole` (`pillar` | `supporting`), `searchIntent`, `duplicateRisk`, and `internalLinkingSuggestions`. Hardcodes inline prompts instead of loading `src/ai/prompts/content-studio-ideas.v1.md`.
   - `BriefGeneratorService` (`ai/content-studio/brief-generator.ts`): Generates `ContentBrief` (`targetAudience[]`, `tone`, `length`, `category`, `objective`). Hardcodes inline prompts instead of `content-studio-brief.v1.md`.
   - `OutlineGeneratorService` (`ai/content-studio/outline-generator.ts`): Generates `ContentOutline` (`title`, `introduction`, `sections[{ id, heading, purpose, keyPoints }]`, `conclusion`, `faq[{ question, answerDirection }]`). Hardcodes inline prompts instead of `content-studio-outline.v1.md`.
3. **Publisher Planner (`PublisherPlannerAgent` in `ai/agent/publisher/publisherPlanner.agent.ts`)**:
   - Third outline schema (`PublisherPlan`) used only inside `PublisherOrchestrator`.

### 2.4 AI Publish

OpenIdear has **four overlapping AI publishing mechanisms**:

1. **`PublisherPipelineWorkflow` (`POST /ai/v1/publisher/generate`)**: Runs `PlannerAgent` -> `WriterAgent` -> `ContentStructureService` -> deterministic slug/description/tags (`ai/workflow/publisherPipeline.workflow.ts`). Returns payload to frontend without DB writes.
2. **`PublisherOrchestrator` (`POST /ai/v1/publisher` and `POST /ai/v1/publisher/one-click`)**: State machine (`IDLE -> PLANNING -> WRITING -> SEO -> COVER_IMAGE -> VALIDATING -> DONE`) in `ai/publisher/publisherOrchestrator.ts`. `one-click` (`controllers/ai.controller.js:901-1007`) creates an initial `ArticleVersion` (`source: "ai"`, `version: "1.0"`) and saves a **Draft** `Post` (`published: false`, `contentVersion: "blocks-v1"`). **Preserves human approval** before publishing, but drops `userId` and `coverSource` in `createContext()` and fails `PolicyRegistry.get("publisher")` if `scope: "publisher"` is ever used directly (`PublisherPlannerAgent` resolves to `"planner"` scope via `BaseAgent.getScope()`).
3. **`SmartPublishWorkflow` (`POST /api/smart-publish/fill`)**: Given an existing draft `articleId`, runs `Promise.allSettled([generateDescription, suggestTags, detectCategory])` + deterministic `generateSlug`, `calculateReadTime`, `AssetResolverService.resolve` cover image, and `validateSEO` (`ai/workflow/smartPublish.workflow.ts`).
4. **`PublishingEngine` (`POST /api/publishing/task`)**: Runs preflight tasks registered in `publishTaskRegistry` (`metadata` deterministic 11-point audit, `review` LLM peer review, `seo` LLM audit, `category` LLM classifier) via `PublishingController` (`controllers/publishing.controller.js`). Note: `ai/workflow/publishChecklist.ts`, `publishingScheduler.ts`, `postInsights.ts`, `publishValidator.ts`, and `versionHistory.ts` are exported in `ai/index.ts` as standalone in-memory helpers, **not wired to HTTP endpoints**.

### 2.5 AI Provider & Runtime Abstractions

- **Provider Contract (`ai/provider/types.ts` & `ai/provider/gemini.provider.ts`)**:
  - `AIProvider` interface defines `id`, `generate()`, `generateJSON<T>()`, and `stream()`.
  - `GeminiProvider` is the sole text LLM implementation, wrapping `@google/generative-ai` (`^0.24.1`), registered at startup in `index.js:88-92` when `GEMINI_API_KEY` is present.
  - Normalizes Gemini SDK errors into typed `AIError` (`rate_limited`, `quota_exceeded`, `service_unavailable`, `model_error`, `network`, `timeout`, `parse_error`, `cancelled`).
- **Model Aliases & Failover (`ai/config/models.ts`)**:
  - Maps `fast` / `default` -> `gemini-3.5-flash-lite`, `quality` / `vision` -> `gemini-3.5-flash`, with `MODEL_FALLBACK_CHAIN` (`gemini-3.5-flash-lite`, `gemini-3-flash-preview`, `gemini-3.5-flash`, `gemini-2.5-flash`).
  - **Issue**: Speculative/preview model IDs (`gemini-3.5-flash-lite`, `gemini-3.5-flash`, `gemini-3.7-flash`, `gemini-3.8-flash` in `policy.ts`) cause unnecessary 404 model-error hops before hitting valid Gemini models if unavailable on the configured API tier.
- **Execution Stack (`ExecutionFacade` -> `ExecutionPipeline` -> `AIRuntime` -> `FallbackStrategy` -> `GeminiProvider`)**:
  - **Triple-Nested Retry Amplification**: `ExecutionPipeline` retries `policy.maxAttempts` (2–3x) AND tries a fallback provider; `AIRuntime` calls `FallbackStrategy.executeWithFallback()` across providers; `GeminiProvider` loops across 4 `candidateModels` AND retries each model up to 3x (`RETRY_CONFIG.maxAttempts = 3`). Under provider degradation, a single request can trigger up to `2 × 4 × 3 = 24` upstream attempts.

### 2.6 Prompt Management & Configuration

- **Implemented System (`ai/prompt/`)**:
  - `FilePromptSource` (`ai/prompt/loader.ts`) loads `.json` or `.md` with custom zero-dependency YAML frontmatter parsing from `src/ai/prompts/`, cached in `PromptLoader` by `name:version`.
  - `PromptRegistry` (`ai/prompt/registry.ts`) tracks active versions per prompt name (default `"v1"`) and scans flat (`planner.v2.md`) and nested (`writer/section/v2.md`) files.
  - `PromptVersionManager` (`ai/prompt/manager.ts`) adds rollback history stacks and automatic fallback to `"v1"` on missing versions.
  - `PromptBuilder` (`ai/prompt/builder.ts`) structures `# ROLE`, `# GOAL`, `# CONTEXT`, `# CONSTRAINTS`, `# OUTPUT FORMAT` into `system` and interpolates `{variableName}` placeholders.
- **Fragmentation Found**:
  1. `ExecutionFacade.execute()` (`ai/execution/facade.ts:115-121`) ignores `promptDef.metadata.temperature` and `promptDef.metadata.maxTokens` from YAML frontmatter (only `executeStream` reads them!).
  2. `ai/content-studio/*.ts`, `ai/agent/diagram.agent.ts`, `ai/workflow/smartPublish.tasks.ts`, `services/ocr.services.ts`, `services/aiSemanticSearch.services.js`, and `ai/course-intelligence/prompts.ts` bypass `PromptRegistry` with hardcoded inline prompt strings.
  3. `ai/prompt/templates/*.js` (5 JS files) are **dead legacy files** with zero imports.
  4. `BrandVoiceService` (`ai/brand-voice/brandVoice.service.ts`) computes `brandVoiceInstructions` inside `BaseAgent`, but **zero prompt files** include `{brandVoiceInstructions}`.

### 2.7 Structured Output & Validation

- **Three Validation Layers**:
  1. **Provider MIME Enforcement**: `GeminiProvider.generateJSON()` sets `responseMimeType: "application/json"` (`temperature: 0.2` default) with markdown-fence stripping + `JSON.parse`.
  2. **Runtime Zod Validation + Self-Healing**: `AIRuntime.executeRequest()` runs `options.schema.safeParse(res.data)` and throws `AIError("parse_error")` on mismatch. `JsonSelfHealingMiddleware` (`ai/execution/middleware.ts:156-219`) catches `parse_error` and re-prompts once with the Zod error message — **Bug**: because `AIRuntime.executeRequest` throws before returning `res.text`, `context.rawResponse` is `undefined`, so `JsonSelfHealingMiddleware` sends `"{}"` as the prior assistant output instead of the malformed JSON.
  3. **Semantic Post-Validation**: `BaseAgent.validate()` hooks enforce domain invariants (e.g., `PlannerAgent` H2/H3 nesting and `>= 3` sections; `WriterAgent.verifyHeadingPreservation`; `InternalLinkAgent` max 6 unique links).

### 2.8 AI Visual Assistant

- **Fully Implemented (Sprint 3/4)**:
  - `VisualClassifierService` (`ai/visual-intelligence/visualClassifier.service.ts`): Deterministic regex/keyword/heading-level scorer classifying sections into the 7 canonical types (`SEARCH_IMAGE`, `GENERATE_IMAGE`, `DIAGRAM`, `SCREENSHOT`, `CHART`, `CODE_VISUAL`, `NO_VISUAL`) with `0.70` minimum confidence threshold and strict anti-clutter filtering on conclusions/FAQs.
  - `BatchVisualService` (`services/batchVisual.service.ts`): Analyzes full Markdown, skips completed/`NO_VISUAL`/`CODE_VISUAL` sections, searches stock/library for `SEARCH_IMAGE`, generates technical illustrations (`isometric`, `blueprint`, `flat_vector`, `3d_technical`) for `GENERATE_IMAGE`/`DIAGRAM` with cross-section (`>= 0.75`) and DB (`>= 0.85`) fuzzy prompt deduplication (`isReused: true`), and returns preview Markdown + items without silently publishing.
  - `VisualAnalyticsService` (`services/visualAnalytics.service.ts` + `models/visualAnalytics.schema.js`): Persists lifecycle events (`visual_analytics` collection) and aggregates acceptance/regeneration stats (`GET /ai/v1/visuals/analytics/stats`).
  - **Limitation**: `BatchVisualService` treats `DIAGRAM`, `CHART`, and `SCREENSHOT` recommendations that fall through `SEARCH_IMAGE` as raster `imageGenerationService.generateTechnicalIllustration()` calls rather than delegating `DIAGRAM` to `DiagramAgent` (Mermaid).

### 2.9 Content Management, Article CRUD & Versioning

- **Models**:
  - `Post` (`models/post.schema.js`): Supports both legacy `"html-v1"` (`content` HTML + `text`) and structured `"blocks-v1"` (`blocks[]`, `markdown`, `hero`, `aiContext`, `seo`), plus `currentVersionId`/`latestVersion` and bilingual `defaultLocale`/`availableLocales`.
  - `PostTranslation` (`models/postTranslation.schema.js`): Authoritative per-locale (`en` | `vi`) storage with compound unique `{ postId: 1, locale: 1 }` and `{ locale: 1, slug: 1 }` indexes and independent `published` flags.
  - `ArticleVersion` (`models/articleVersion.schema.js`): Append-only immutable snapshots (`version` `"1.0"`, `"1.1"`, `"2.0"`, `source: "manual" | "ai"`) managed by `ArticleVersionService` (`services/articleVersion.services.js`) and exposed at `/articles/:slug/history`, `/articles/:slug/version/:version`, `POST /articles/:id/version`, `PATCH /articles/:id/rollback/:version`.
- **Gaps**:
  - `PostController.create` (`controllers/post.controller.js:186-212`) ignores `req.body.image` and `req.body.background`, so cover image URLs resolved during Content Studio draft creation (`useContentStudio.ts:927`) are dropped on initial DB save unless passed inside `hero.image.src`.
  - `PostService.addPost` does not create an initial `ArticleVersion` (unlike `oneClickPublish`), relying on lazy `ensureInitialVersion()` (`source: "manual"`) later.
  - Frontend `src/features/editor/api/publishing.api.ts:29` calls `PUT /api/posts/${id}`, a route that **does not exist** on the Express backend (live publishing uses `POST /post/public`).

### 2.10 TipTap Integration & Content Processing

- **Frontend (`open-trash-tech/src/features/editor/`)**:
  - TipTap v3 (`usePostEditor.ts`) acts as the single source of truth on the canvas with custom extensions: `imagePlaceholder` (`ImagePlaceholderView.tsx`), `productEmbed` (`ProductEmbedNodeView.tsx`), `rawHtml`, `hardBreak`, and `selection`.
  - `contentTransformer.ts` (`toEditorHtml` + `injectImagePlaceholders`) parses Markdown to HTML and injects `<div data-type="image-placeholder" ...>` nodes after matching `H1–H3` headings.
- **Backend (`open-trash-tech-be/ai/content/contentStructure.service.ts`)**:
  - Deterministic `marked.lexer()` converter transforming Markdown + optional Growth results (`faq`, `comparisonTable`) into typed `ArticleBlock[]` (`paragraph`, `heading`, `list`, `image`, `code`, `callout`, `quote`, `comparison`, `faq`, `cta`) with `contentVersion: "blocks-v1"`.
  - Also has `services/aiContentEnhancement/enhancementPipeline.js` (`POST /ai/v1/enhance`, `/ai/v1/enhance-images`) and `services/aiContentEnhancement/diagram/MermaidDiagramEnhancementPass.ts` (Mermaid pass exists in `services/aiContentEnhancement/diagram/` with unit tests, **not registered** in `EnhancementPipeline.plugins`!).

### 2.11 Asset Library & Cloudinary

- **Cloudinary (`utils/cloudinary.js`)**: Configured globally via `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
- **Three Coexisting Asset Subsystems**:
  1. **Legacy `Media` (`models/media.schema.js`, `/media`)**: Used for `Post.image` ObjectId ref, Bunny Stream course videos, and `PublisherCoverImageService`.
  2. **Media Library v2 (`models/mediaAsset.schema.js`, `/media/v2` via `MediaAssetController`)**: Sharp multi-variant WebP/thumbnail pipeline, folders (`media_folder`), SHA-256 + perceptual hash duplicate detection (`duplicateDetection.services.ts`), usage tracking, AI semantic search (`aiSemanticSearch.services.js`), and background `AIWorker` vision/OCR enrichment. Used by `/ai/v1/image/generate` and `/ai/v1/image/edit`.
  3. **Asset Library (`models/asset.schema.js`, `/assets` via `AssetController`)**: Used by `AssetUploadWorkflow`, stock import (`imageImportService` `/ai/v1/images/import`), multi-provider image search (`imageSearchService`: Asset Library + Unsplash + Pexels + Wikimedia + curated fallback), and technical illustration generation (`imageGenerationService` `/ai/v1/images/generate`, which dual-writes to `Asset` and `MediaAsset`).

### 2.12 Authentication & Authorization

- **Middleware (`middlewares/auth.middleware.js`)**:
  - HS256 JWT extracted from `Authorization: Bearer <token>` or `access_token`/`token` cookies, verified against `process.env.SECRET_KEY` and looked up in `User`.
  - `AuthMiddleware` attaches **only** `req.userInfo = { _id: user._id }` (note: `role` is NOT attached by `AuthMiddleware`, even though `PostController.deletePost` at `controllers/post.controller.js:223` reads `const { _id, role } = req.userInfo` — so admin override `role !== 1` in `deletePost`/`getPostToEdit` fails unless `LoginMiddleware`/`AdminMiddleware` is used!).
  - `AdminMiddleware` checks `role === 1 || role === "1" || role === "admin"` and `activate !== false`.
  - **AI Auth Gaps**:
    1. `OptionalAuthMiddleware` on `/api/editor/action` and `/ai/v1/content-studio/*` allows unauthenticated LLM consumption.
    2. `req.user._id` bug in `AIController.generateImage` and `AIController.editImage`.
    3. `ProactiveRateLimiter` (`ai/execution/rateLimiter.ts`) is a **global process-wide** limit of `5 runs/minute` (`RATE_LIMITS.maxRunsPerMinute = 5`), NOT per-user — meaning 2 concurrent authors running Smart Publish or Content Studio throttle the entire server!

### 2.13 Logging, Telemetry, Retry & Error Handling

- **Telemetry (`ai/telemetry/` & `ai/usage/`)**:
  - `aiLogger` fans out to `ConsoleAILogSink`, `FileAILogSink` (`logs/ai.log` with 10 MB single-file rotation and credential redaction), and `MongoAIUsageSink` (`ai_usages` collection).
  - Admin log tail endpoint `GET /ai/v1/telemetry` (reads last 1 MB of `logs/ai.log`) and MongoDB analytics endpoints `GET /api/ai/usage/me` + `GET /api/ai/usage/admin`.
  - **Defects**: `MongoAIUsageSink` records `0` input/output tokens due to `promptTokens`/`completionTokens` property mismatch; `BaseAgent` omits `userId` and `featureId`; `providerId` is hardcoded to `"default"` in `TelemetryLoggingMiddleware`.
- **Background Worker & Distributed Locking (`services/aiWorker.js`, `services/aiQueue.services.js`, `services/distributedLock.services.js`)**:
  - Production-hardened primary/backup design (`config/instanceConfig.js`, `docs/DUAL_BACKEND_DEPLOYMENT.md`): `AIWorker` acquires an exclusive MongoDB lease (`worker:ai_media_metadata`), uses per-job `lockToken` fencing with MongoDB transactions, recovers stuck jobs after 5 minutes, and drains gracefully on `SIGTERM`/`SIGINT`. Currently processes **only** `type: "media_metadata"` jobs, even though `models/aiJob.schema.js:8` already defines enum values `"article_planning"`, `"article_writing"`, and `"custom"`.

---

## 3. Architecture Assessment (Section 5 Decisions)

Each architectural component is evaluated strictly against verified codebase evidence and classified as **`Reuse`**, **`Extend`**, **`Build`**, **`Defer`**, or **`Not needed`**.

| Architectural Component | Classification | Current State in Codebase | Assessment & Rationale |
| :--- | :---: | :--- | :--- |
| **1. Modular AI Agent Architecture** | **Extend** | `BaseAgent` (`ai/agent/base.agent.ts`) + 14 agent classes across `ai/agent/` and `ai/agent/publisher/`. | Strong template-method foundation, but `BaseAgent` drops `userId`, `featureId`, `maxTokensOverride`, and `temperatureOverride`, and Publisher duplicates Planner/Writer/SEO agents. Extend `BaseAgent` context propagation and consolidate duplicate agents. |
| **2. Existing AI Provider Abstraction** | **Extend** | `AIProvider` interface + `GeminiProvider` + `ProviderRegistry` (`ai/provider/`). | Clean text/JSON/stream contract. Extend to: (a) add an OpenAI-compatible HTTP provider (`OpenAICompatibleProvider` supporting Ollama/vLLM local models and OpenAI/OpenRouter cloud models with `fetch` — zero new npm packages), and (b) unify image provider registries (`ai/image/` vs `ai/image-generation/`). |
| **3. Model Router** | **Extend** | `AIConfigCenter` (`ai/config/index.ts`) + `MODEL_ALIASES` / `MODEL_FALLBACK_CHAIN` (`ai/config/models.ts`) + `PolicyRegistry` (`ai/execution/policy.ts`). | Capability-tier routing (`fast`, `quality`, `vision`) already exists! Fix invalid/speculative Gemini model IDs, add missing `"publisher"` policy scope, and route `(providerId, modelId)` pairs by task tier (`fast`, `reasoning`, `local`) without building a separate router service. |
| **4. Prompt Versioning** | **Reuse** | `PromptLoader`, `FilePromptSource`, `PromptRegistry`, `PromptVersionManager`, `PromptBuilder` (`ai/prompt/`) + `src/ai/prompts/*.md`. | Already supports `.md`/`.json` loading, YAML frontmatter, version listing, runtime hot-swap, and `"v1"` fallback. Reuse as-is; fix `ExecutionFacade.execute()` to honor frontmatter `temperature`/`maxTokens`, migrate inline prompts in Content Studio/SmartPublish/Diagram into `src/ai/prompts/`, wire `{brandVoiceInstructions}`, and delete dead `ai/prompt/templates/*.js`. |
| **5. Execution Tracking** | **Extend** | `TelemetryLogger` (`logs/ai.log`), `MongoAIUsageSink` (`ai_usages`), `VisualAnalytics`, and `AIJob` (`ai_jobs`). | Storage, indexes, and dashboards already exist. Fix `inputTokens`/`outputTokens` mapping in `MongoAIUsageSink`, propagate `userId`, `featureId`, `providerId`, and add `workflowRunId` correlation across multi-step Content Engine runs. |
| **6. Retry and Resume** | **Extend** | Retries exist in 3 nested layers (`ExecutionPipeline`, `FallbackStrategy`, `GeminiProvider`); in-memory `PublisherOrchestrator.resume()` and DB-backed `AIQueueService` (`ai_jobs`) exist separately. | Collapse retries to **one** layer (provider-level transient retry + pipeline-level JSON self-healing with actual `rawResponse` preserved), make `ProactiveRateLimiter` per-user instead of global-5-RPM, and persist multi-stage Content Engine state checkpoints in `AIJob` / `Post.aiContext` for true crash-safe resume. |
| **7. Shared Internal Tools** | **Extend** | `ai/tool/` (`ToolRegistry`, `ToolExecutor`, `PermissionChecker`, and 6 built-in tools in `ai/tool/builtin/index.ts`). | Designed and implemented, but completely unwired! Extend `SearchPostTool` (fix `published: true` filter) and add `InspectInventoryTool` / `ClassifyVisualsTool` so deterministic services (`ContentInventoryService`, `InternalLinkAgent`, `SmartPublish`) invoke shared tools directly as reusable domain capabilities. |
| **8. Context Management** | **Extend** | `AIContextCollector`, `EditorContextBuilder`, `PublishingContextBuilder`, `GrowthContextBuilder` (`ai/context/`), `BrandVoiceService` (`ai/brand-voice/`), `Post.aiContext`. | Good builders exist, but context is lost across transitions (Content Studio `ContentBrief` and `ContentIdea` are not saved into `Post.aiContext`, and `BrandVoice` is never injected into prompts). Extend `Post.aiContext` to persist `{ idea, brief, outline, brandVoiceId, runId }` end-to-end from Topic to Publish. |
| **9. RAG Integration** | **Defer** | MongoDB weighted `$text` indexes exist on `Post`, `Asset`, and `MediaAsset`; `aiSemanticSearch.services.js:316` has an empty `vectorSearch()` stub. | OpenIdear's internal knowledge needs (inventory deduplication, topic cluster awareness, internal linking, media matching) operate over bounded MongoDB collections where fixed `$text` + tag/category/slug indexes + LLM re-ranking are fast and zero-cost. Defer vector DB / embedding pipelines until published article volume exceeds ~2,000+ posts or external document ingestion is required. |
| **10. n8n Workflow Orchestration** | **Not needed** | Zero n8n integration in codebase (`ai/workflow/` + `AIWorker` handle sync & async flows in-process). | Introducing n8n would split business logic, schemas, auth, and error handling across an external stateful system while violating the Express-integrated requirement. Existing TypeScript workflows + `AIJob` MongoDB worker queue handle both interactive SSE streams and background jobs cleanly. |
| **11. Internal MCP Integration** | **Not needed** | Zero MCP servers/clients in codebase; `ai/tool/` already provides typed Zod `AITool` contracts inside the Express process. | Wrapping internal Mongoose services in JSON-RPC MCP transport inside the same Node.js monolith adds serialization latency and protocol complexity with zero benefit. Keep `ai/tool/` as clean in-process TypeScript interfaces (which can trivially be exposed via REST or MCP in the future if external IDE agents ever need access). |

---

## 4. Summary of Verified Risks & Immediate Priorities

| Priority | Issue | Exact Location | Impact |
| :---: | :--- | :--- | :--- |
| **P0** | `ContentInventoryService` queries non-existent `Post` fields (`isPublished`, `status`, `isDeleted`) | `open-trash-tech-be/ai/content-studio/content-inventory.service.ts:49-52` | Content Studio intelligence & duplicate detection never see real published articles. |
| **P0** | Unauthenticated LLM routes (`OptionalAuthMiddleware` + Next.js `/api/ai/*` routes) | `controllers/editor.controller.js:96`, `controllers/ai.controller.js:1512-1519`, `open-trash-tech/src/app/api/**` | Anyone can burn `GEMINI_API_KEY` quota without logging in. |
| **P0** | `req.user._id` crash on `/ai/v1/image/generate` and `/ai/v1/image/edit` | `controllers/ai.controller.js:387,506` | Image generation & editing endpoints throw 500 `TypeError`. |
| **P0** | `providerRegistry.getProvider()` & `provider.completeJSON()` + missing `tutorService` import | `services/courseIntelligence.services.js:158,170`, `knowledgeCheck.services.js:85,99`, `tutor.services.js:225,237`, `controllers/courseIntelligence.controller.js:165` | Course Intelligence, Knowledge Check generation, and AI Tutor fail at runtime. |
| **P1** | `MongoAIUsageSink` reads `promptTokens`/`completionTokens` instead of `inputTokens`/`outputTokens`; `BaseAgent` drops `userId`/`featureId` | `ai/usage/sink/mongoAIUsage.sink.ts:36-37`, `ai/agent/base.agent.ts:58-69` | Token analytics are always `0` and user usage dashboard misses agent executions. |
| **P1** | Triple-nested retries + global 5 RPM `ProactiveRateLimiter` + speculative model aliases | `ai/execution/pipeline.ts:139`, `ai/execution/rateLimiter.ts:16`, `ai/config/models.ts:13-26` | Request amplification (up to 24x) and cross-user throttling bottlenecks. |
| **P1** | `PublisherOrchestrator.createContext` drops `userId` & `coverSource`; `PublisherCoverImageService` passes object to `imageSearchService.search(string)` | `ai/publisher/publisherOrchestrator.ts:70-80`, `ai/publisher/publisherCoverImage.service.ts:47` | Cover source selection (`internet`/`none`/`ai`) and stock cover search silently fail. |
| **P1** | `OCRService` multimodal part shape mismatch & `DiagramAgent` schema vs prompt enum mismatch | `services/ocr.services.ts:76-81`, `ai/agent/diagram.agent.ts:29,107` | Background OCR always returns empty text; sequence/ER/class diagrams fail Zod validation. |
| **P2** | Fragmented schemas & duplicate subsystems (`Media` vs `MediaAsset` vs `Asset`; 3 Planner/Outline schemas; 2 Writer agents) | `models/{media,mediaAsset,asset}.schema.js`, `ai/{agent,content-studio,publisher}/` | Maintenance overhead, dropped cover images on `POST /post/create`, inconsistent UX. |
