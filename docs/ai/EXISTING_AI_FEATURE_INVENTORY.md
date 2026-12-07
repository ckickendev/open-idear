# Existing AI Feature Inventory (Sprint 0)

> **Verification Rule**: Every feature below was verified directly against source files in `open-trash-tech-be` and `open-trash-tech`. No feature is assumed implemented without verified route, service, prompt, and database wiring.

---

## Classification Summary

| Status | Count | Features |
| :--- | :---: | :--- |
| **Implemented** | 12 | AI Article Planner, AI Article Writer (Sync & Stream), Editor Copilot (8 inline actions), Article Translator (EN/VI), Content Structure Pass (`blocks-v1`), Smart Publish Auto-Fill, Publishing Preflight Engine, Growth Tasks Engine, AI Visual Classifier & Batch Visual Pipeline, Unified Image Search & Stock Import, Technical Illustration Generator, AI Usage & Telemetry Analytics |
| **Partially implemented** | 10 | AI Content Studio (Ideas/Brief/Outline/Intelligence), Autonomous Multi-Agent Publisher & One-Click Draft, Internal Link Agent, Brand Voice Profiles, Mermaid Diagram Studio, AI Image Generation & Editing (Media v2), Background Media Vision & OCR Worker, AI Content/Image Enhancement Pipeline, Media Semantic Search & Image Suggestions, Course Intelligence / Quiz / AI Tutor |
| **Designed but not implemented** | 4 | Deep Topic Research (`research_topic`), Section-by-Section Long-Form Writer (`writer/section`), DAG Orchestration Engine (`ai/orchestration/` + `orchestratedWorkflows.ts`), Shared Agent Tool Execution (`ai/tool/*` + vector search stub) |
| **Not found** | 2 | Fact-Checking / Claim Verification Agent, Dedicated AEO (Answer Engine Optimization) Optimizer (beyond basic FAQ blocks & JSON-LD) |

---

## Detailed Feature Inventory

### 1. AI Content Studio — Topic Intelligence, Ideas, Brief & Outline
- **Status**: **Partially implemented** *(UI + endpoints + LLM calls work, but DB inventory query is broken, prompts bypass `PromptRegistry`, and auth is optional)*
- **Source Code Locations**:
  - Backend: `open-trash-tech-be/ai/content-studio/{content-inventory.service.ts, idea-generator.ts, brief-generator.ts, outline-generator.ts, schemas.ts, prompts.ts}`
  - Controller: `open-trash-tech-be/controllers/ai.controller.js:1329-1477, 1511-1520`
  - Frontend: `open-trash-tech/src/features/content-studio/{api/contentStudio.api.ts, hooks/useContentStudio.ts, store/contentStudioStore.ts}`
  - Duplicate Next.js API Routes: `open-trash-tech/src/app/api/ai/content-studio/{intelligence,ideas,brief,outline}/route.ts`
- **API Endpoints**:
  - `POST /ai/v1/content-studio/intelligence` (alias `POST /api/ai/content-studio/intelligence`) — `OptionalAuthMiddleware`
  - `POST /ai/v1/content-studio/ideas` (alias `POST /api/ai/content-studio/ideas`) — `OptionalAuthMiddleware`
  - `POST /ai/v1/content-studio/brief` (alias `POST /api/ai/content-studio/brief`) — `OptionalAuthMiddleware`
  - `POST /ai/v1/content-studio/outline` (alias `POST /api/ai/content-studio/outline`) — `OptionalAuthMiddleware`
- **Service & Controller Dependencies**: `AIController` -> `contentInventoryService`, `ideaGeneratorService`, `briefGeneratorService`, `outlineGeneratorService` -> `aiExecutionFacade` (with direct `providerRegistry.getDefault()` and hardcoded template fallbacks).
- **Input/Output Schemas**: `GenerateIdeasInputSchema` -> `{ ideas: ContentIdea[], intelligence: ContentIntelligence }`; `GenerateBriefInputSchema` -> `ContentBrief`; `OutlineGeneratorInputSchema` -> `ContentOutline` (`ai/content-studio/schemas.ts`).
- **AI Provider Dependencies**: `GeminiProvider` (`model: "fast"`) for Ideas, Brief, and Outline; `ContentInventoryService` uses **no LLM** (rule/token synthesis).
- **Prompt Locations**: `src/ai/prompts/content-studio-{ideas,brief,outline}.v1.md` exist on disk and are referenced in `ai/content-studio/prompts.ts`, **but are unused** — all three generators inline hardcoded prompt strings.
- **Database Models**: Reads `Post` (`models/post.schema.js`) and `Category`. No dedicated persistence model for Studio sessions (stored in browser `Zustand` + `localStorage`/`sessionStorage`).
- **Known Limitations**:
  1. `ContentInventoryService.inspectInventory()` queries `isDeleted`, `isPublished`, `status: "published"` — fields absent on `Post` (`published`, `del_flag`), so **0 existing articles are ever matched**.
  2. Hardcoded PC Hardware cluster fixtures (`What is VRAM?`, `What is DLSS?`, `RTX 3060 vs 4060 vs 5060`) pollute hardware-related topics (`content-inventory.service.ts:112-290`, `idea-generator.ts:323-455`).
  3. Output Zod schemas (`ContentIdeaSchema`, `ContentBriefSchema`, `ContentOutlineSchema`) are **not passed** to `aiExecutionFacade.execute()`, bypassing output validation and `JsonSelfHealingMiddleware`.
  4. Protected only by `OptionalAuthMiddleware`, and duplicated by unauthenticated Next.js server routes.

---

### 2. AI Article Planner (`seo_outline`)
- **Status**: **Implemented**
- **Source Code Locations**:
  - Backend: `open-trash-tech-be/ai/agent/{planner.agent.ts, planner.schema.ts}`, `ai/workflow/articlePlanning.workflow.ts`, `controllers/ai.controller.js:57-115, 1482`
  - Frontend: `open-trash-tech/src/features/ai/{api/ai.api.ts, hooks/useAIPlanner.ts, components/AIPlannerView.tsx}`
- **API Endpoints**: `POST /ai/v1/planner` (`AuthMiddleware`)
- **Service & Controller Dependencies**: `AIController.planArticle` -> `CreateArticlePlanningWorkflow` -> `PlannerAgent` -> `BaseAgent` -> `aiExecutionFacade`.
- **Input/Output Schemas**: Input `{ topic, audience, goal, tone, length, category, language }` -> Output `PlannerSchema` (`{ title, difficulty, estimatedReadingTime, keywords, outline: [{ title, description, level }] }`).
- **AI Provider Dependencies**: `GeminiProvider` (`scope: "planner"`, `model: "fast"`, `temperature: 0.2`).
- **Prompt Locations**: `open-trash-tech-be/src/ai/prompts/planner.v1.md` (active; `planner.v2.md` also available on disk).
- **Database Models**: Writes execution telemetry to `AIUsage` (`models/aiUsage.schema.js`).
- **Known Limitations**:
  - Uses a different outline schema (`PlannerOutline`) than Content Studio (`ContentOutline`), requiring client-side conversion in `useContentStudio.ts:676-714`.
  - Has zero awareness of OpenIdear's existing published article inventory or internal link targets.

---

### 3. AI Article Writer — Blocking & SSE Streaming (`article_writer`, `article_writer_stream`)
- **Status**: **Implemented**
- **Source Code Locations**:
  - Backend: `open-trash-tech-be/ai/agent/{writer.agent.ts, writer.schema.ts}`, `ai/workflow/createArticle.workflow.ts`, `controllers/ai.controller.js:121-245, 1483-1484`
  - Frontend: `open-trash-tech/src/features/ai/{api/ai.api.ts, hooks/useAIGeneratorPipeline.ts}` and `src/features/content-studio/hooks/useContentStudio.ts:738-789`
- **API Endpoints**:
  - `POST /ai/v1/writer` (`AuthMiddleware`, blocking JSON)
  - `POST /ai/v1/writer/stream` (`AuthMiddleware`, SSE `text/event-stream`)
- **Service & Controller Dependencies**: `AIController` -> `CreateArticleWorkflow` / `WriterAgent` -> `aiExecutionFacade`.
- **Input/Output Schemas**: Input `WriterInput` (`{ plan: PlannerOutline, additionalInstructions, language }`); Blocking output `WriterSchema` (`{ markdown, wordCount, estimatedReadingTime, visualSuggestions, imageSuggestions }`); Stream output SSE `{ chunk: string }` + `[DONE]`.
- **AI Provider Dependencies**: `GeminiProvider` (`scope: "writer"`, `model: "quality"`, `temperature: 0.7` / frontmatter `0.5`).
- **Prompt Locations**: `src/ai/prompts/writer.v1.md` (blocking JSON with `visualSuggestions`) and `src/ai/prompts/writer.v2.md` (streaming raw Markdown).
- **Database Models**: `AIUsage` (via `aiLogger`). Does not persist `Post` directly.
- **Known Limitations**:
  - Generates the entire article in a single LLM completion (capped at 8,192 tokens), risking truncation on deep 12–15 section guides (`writer/section/v1.json` and `v2.md` are unimplemented).
  - Streaming endpoint (`writer.v2.md`) does not emit `visualSuggestions`.
  - `WriterAgent` stores `currentOutlineHeadings` on `this` (`writer.agent.ts:33`).

---

### 4. Inline Editor Copilot (`continue`, `improve`, `example`, `review`, `rewrite`, `improve_tone`, `summarize`, `shorten`, `expand`)
- **Status**: **Implemented** *(with auth middleware security gap)*
- **Source Code Locations**:
  - Backend: `open-trash-tech-be/ai/agent/{copilot.agent.ts, copilot.schema.ts, improve.agent.ts, example.agent.ts, review.agent.ts}`, `ai/workflow/editing.workflow.ts`, `controllers/editor.controller.js`
  - Frontend: `open-trash-tech/src/features/editor/hooks/useBlockActions.ts`, `src/features/ai/hooks/useAIImprove.ts`, `src/app/(editor)/create/FloatingToolbar.tsx`
- **API Endpoints**: `POST /api/editor/action` (`OptionalAuthMiddleware`)
- **Service & Controller Dependencies**: `EditorController.handleAction` -> `aiFeatureRegistry.resolve` -> `EditingWorkflow` -> `EditorCopilot` -> `copilotActionRegistry` -> transient `CopilotActionAgent` (`BaseAgent`).
- **Input/Output Schemas**: Per-action Zod input/output schemas (`ContinueSchema`, `ImproveSchema`, `ExampleSchema`, `ReviewSchema` in `ai/agent/copilot.schema.ts`).
- **AI Provider Dependencies**: `GeminiProvider` (`fast` for inline edits, `quality` for `review`).
- **Prompt Locations**: `src/ai/prompts/{continue.v1.md, improve.v1.md, example.v1.md, review.v1.md}`. (`rewrite`, `improve_tone`, `summarize`, `shorten`, `expand` reuse `improve.v1.md` with custom `instruction` defaults).
- **Database Models**: `AIUsage` (`userId` currently `null`).
- **Known Limitations**:
  - Mounted with `OptionalAuthMiddleware` (`controllers/editor.controller.js:96`) instead of `AuthMiddleware`.
  - Standalone `improve.agent.ts`, `example.agent.ts`, and `review.agent.ts` duplicate the transient `CopilotActionAgent` inside `copilot.agent.ts`.

---

### 5. Bilingual Article Translator (`article_translate`)
- **Status**: **Implemented**
- **Source Code Locations**:
  - Backend: `open-trash-tech-be/ai/agent/{translator.agent.ts, translator.schema.ts}`, `ai/workflow/translation.workflow.ts`, `controllers/ai.controller.js:252-325, 1485`
  - Frontend: `open-trash-tech/src/features/ai/api/ai.api.ts:159-170`, `src/features/editor/components/TranslationLoadingEffect.tsx`
- **API Endpoints**: `POST /ai/v1/translate` (`AuthMiddleware`)
- **Service & Controller Dependencies**: `AIController.translateArticle` -> `ArticleTranslationWorkflow` -> `TranslatorAgent`.
- **Input/Output Schemas**: Input `{ sourceLocale, targetLocale, sourceTitle, sourceContent, sourceDescription }` (`en` <-> `vi`) -> `TranslatorSchema` (`{ title, description, content, slug, seo }`).
- **AI Provider Dependencies**: `GeminiProvider` (`model: "quality"`).
- **Prompt Locations**: `src/ai/prompts/translator.v1.md`.
- **Database Models**: Caller persists translated fields into `PostTranslation` (`models/postTranslation.schema.js`) via `PostController.update` / `PostService`.
- **Known Limitations**: Single-pass full-article JSON translation can hit output token ceilings on very long articles (> 4,000 words) and resolves to `"editor"` config scope (`timeout: 45s`) in `BaseAgent.getScope()` because `"translator"` is not matched in `base.agent.ts:138-154`!

---

### 6. Content Structure Pass (`content_structure` / `blocks-v1`)
- **Status**: **Implemented** *(Deterministic — Zero LLM)*
- **Source Code Locations**: `open-trash-tech-be/ai/content/contentStructure.service.ts`, `controllers/ai.controller.js:727-747`
- **API Endpoints**: `POST /ai/v1/structure` (`AuthMiddleware`)
- **Service & Controller Dependencies**: `AIController.structureArticle` & `PostService.addPost` -> `ContentStructureService.buildArticleStructure`.
- **Input/Output Schemas**: `{ markdown, growthResults }` -> `{ blocks: ArticleBlock[], contentVersion: "blocks-v1" }`.
- **AI Provider Dependencies**: None (uses `marked.lexer`).
- **Prompt Locations**: None.
- **Database Models**: Output stored in `Post.blocks`, `PostTranslation.blocks`, and `ArticleVersion.blocks`.
- **Known Limitations**: Normalizes all headings to `level: 2 | 3` (`H1` becomes `H2`, `H4+` becomes `H3`); skips Mermaid fenced code special block typing (treated as `code` block with `language: "mermaid"`).

---

### 7. Publish-by-AI Pipeline (`publish_by_ai` — Stateless Generator)
- **Status**: **Implemented** *(Overlaps with Feature #8)*
- **Source Code Locations**: `open-trash-tech-be/ai/workflow/publisherPipeline.workflow.ts`, `controllers/ai.controller.js:755-799`, `open-trash-tech/src/features/ai/api/publisher.api.ts:86-96`
- **API Endpoints**: `POST /ai/v1/publisher/generate` (`AuthMiddleware`)
- **Service & Controller Dependencies**: `AIController.publisherGenerate` -> `PublisherPipelineWorkflow` -> `PlannerAgent` + `WriterAgent` + `ContentStructureService`.
- **Input/Output Schemas**: `PublisherPipelineInput` -> `PublisherPipelineResult` (`title`, `slug`, `description`, `category`, `tags`, `blocks`, `markdown`, `keywords`, `estimatedReadingTime`, `imageSuggestions`, `visualSuggestions`).
- **AI Provider Dependencies**: `GeminiProvider` (`fast` for Planner, `quality` for Writer).
- **Prompt Locations**: `src/ai/prompts/planner.v1.md`, `src/ai/prompts/writer.v1.md`.
- **Database Models**: None (stateless preview response).
- **Known Limitations**: `AIController.publisherGenerate` (`controllers/ai.controller.js:775-785`) forgets to forward `req.body.language` / `x-locale` to `workflow.execute()`, so it always defaults to English (`"en"`).

---

### 8. Multi-Agent Publisher Orchestrator & One-Click Draft (`PublisherOrchestrator`)
- **Status**: **Partially implemented** *(Works end-to-end as draft creator, but context bug breaks `coverSource` & `userId`, and stock cover search throws a type error)*
- **Source Code Locations**:
  - Backend: `open-trash-tech-be/ai/publisher/{publisherOrchestrator.ts, publisherCoverImage.service.ts}`, `ai/agent/publisher/{publisherPlanner.agent.ts, publisherWriter.agent.ts, publisherSEO.agent.ts, publisherImage.agent.ts, publisherValidator.ts}`, `controllers/ai.controller.js:807-1007`
  - Frontend: `open-trash-tech/src/features/ai/components/{OneClickPublisherModal.tsx, PublishByAIModal.tsx, publisher/AIPublisherCard.tsx}`
- **API Endpoints**:
  - `POST /ai/v1/publisher` (`AuthMiddleware` — returns payload without DB save)
  - `POST /ai/v1/publisher/one-click` (`AuthMiddleware` — saves `Post` draft + `ArticleVersion` v1.0)
  - `POST /ai/v1/publisher/cover-image` (`AuthMiddleware` — regenerates cover image)
- **Service & Controller Dependencies**: `AIController` -> `PublisherOrchestrator` -> `PublisherPlannerAgent`, `PublisherWriterAgent`, `PublisherSEOAgent`, `PublisherCoverImageService`, `PublisherValidatorAgent`, `Post`, `ArticleVersion`, `Media`.
- **Input/Output Schemas**: `PublisherPlannerSchema`, `PublisherSEOSchema`, `PublisherImageSchema`, `ValidationResult`.
- **AI Provider Dependencies**: `GeminiProvider` + Pollinations URL (`https://image.pollinations.ai/prompt/...`) uploaded to Cloudinary.
- **Prompt Locations**: `src/ai/prompts/publisher-{planner,writer,seo,image}.v1.md`.
- **Database Models**: `Post` (`published: false`), `ArticleVersion` (`source: "ai"`), `Media` (`models/media.schema.js`).
- **Known Limitations**:
  1. `PublisherOrchestrator.createContext()` (`publisherOrchestrator.ts:70-80`) drops `userId` and `coverSource`, so `coverSource: "none"` or `"ai"` is ignored and `Media.user` gets a random `new ObjectId()` orphan owner (`publisherCoverImage.service.ts:139`).
  2. `PublisherCoverImageService` (`line 47`) calls `imageSearchService.search({ query: title, ... })` with an object instead of a string, throwing a `TypeError` every time `source === "internet"`.
  3. `oneClickPublish` does not resolve `category` or `tags` into `Post` (`controllers/ai.controller.js:975-990` omits `category`, `tags`, and `PostTranslation` creation!).
  4. Validation failure (`PublisherValidatorAgent`, e.g. `< 1200` words) sets `ctx.validation.passed = false` (`publisherOrchestrator.ts:197`) without halting or retrying.

---

### 9. Smart Publish Auto-Fill (`SmartPublishWorkflow`)
- **Status**: **Implemented**
- **Source Code Locations**:
  - Backend: `open-trash-tech-be/ai/workflow/{smartPublish.workflow.ts, smartPublish.tasks.ts, smartPublish.schema.ts}`, `controllers/smartPublish.controller.js`
  - Frontend: `open-trash-tech/src/features/publish/{services/smart-publish.service.ts, hooks/useSmartPublish.ts, components/SmartFillButton.tsx, components/SmartPublishResult.tsx}`
- **API Endpoints**: `POST /api/smart-publish/fill` (`AuthMiddleware`)
- **Service & Controller Dependencies**: `SmartPublishController.smartFill` -> `Post.findById` (author ownership check) -> `smartPublishWorkflow.execute` -> `aiExecutionFacade`, `Tag`, `Category`, `AssetResolverService`.
- **Input/Output Schemas**: `{ articleId }` -> `SmartPublishResult` (`description`, `tags`, `suggestedCategory`, `slug`, `readTimeMinutes`, `coverImage`, `seoValidation`, `taskErrors`).
- **AI Provider Dependencies**: `GeminiProvider` (`scope: "publishing"`, `model: "fast"`) for 3 concurrent tasks (`generateDescription`, `suggestTags`, `detectCategory`).
- **Prompt Locations**: Inline hardcoded messages in `ai/workflow/smartPublish.tasks.ts:36-151`.
- **Database Models**: Reads `Post`, `Tag`, `Category`, `MediaAsset`.
- **Known Limitations**: Inline prompts are English-only (no `locale` parameter passed for Vietnamese drafts); `SmartPublishWorkflow` logs a synthetic `"smart-publish-workflow"` entry to `aiLogger` in addition to the 3 child task logs.

---

### 10. Publishing Preflight Engine (`publish_metadata`, `publish_review`, `publish_seo`, `publish_category`)
- **Status**: **Implemented**
- **Source Code Locations**:
  - Backend: `open-trash-tech-be/ai/workflow/{publishingEngine.ts, publishTask.registry.ts, publishTask.schema.ts, publishing.workflow.ts}`, `controllers/publishing.controller.js`
  - Frontend: `open-trash-tech/src/features/editor/{api/publishing.api.ts, hooks/usePublishing.ts, components/PublishingPanel.tsx}`
- **API Endpoints**: `POST /api/publishing/task` (`AuthMiddleware`)
- **Service & Controller Dependencies**: `PublishingController.executePublishingTask` -> `Post.findById` (ownership check) -> `publishingEngine.executeTask` -> `publishTaskRegistry` + transient `PublishTaskAgent`.
- **Input/Output Schemas**: `MetadataResultSchema`, `ReviewResultSchema`, `SEOResultSchema`, `CategoryResultSchema`.
- **AI Provider Dependencies**: `metadata` is deterministic; `review`, `seo`, `category` use `GeminiProvider` (`model: "quality"`).
- **Prompt Locations**: `src/ai/prompts/{review.v1.md, seo.v1.md, category.v1.md}` (`metadata.v1.md` also exists on disk).
- **Database Models**: Reads `Post`.
- **Known Limitations**: Overlaps heavily with `SmartPublishWorkflow`; frontend `publishing.api.ts:29` contains broken `PUT /api/posts/${id}` helper.

---

### 11. Content Growth Engine (`faq_generation`, `internal_links`, `comparison_generation`, `social_post`, `affiliate`, `content_gap`)
- **Status**: **Implemented**
- **Source Code Locations**:
  - Backend: `open-trash-tech-be/ai/workflow/{growthEngine.ts, growthTask.registry.ts, growthTask.schema.ts, growth.workflow.ts}`, `controllers/growth.controller.js`
- **API Endpoints**: `POST /api/growth/task` (`AuthMiddleware`)
- **Service & Controller Dependencies**: `GrowthController.executeGrowthTask` -> `Post.findById` (ownership check) -> `growthEngine.executeTask` -> `growthTaskRegistry` + transient `GrowthTaskAgent`.
- **Input/Output Schemas**: `FAQResultSchema`, `InternalLinkResultSchema`, `ComparisonTableResultSchema`, `SocialPostResultSchema`, `AffiliateResultSchema`, `ContentGapResultSchema`.
- **AI Provider Dependencies**: `GeminiProvider` (`scope: "growth"`, `temperature: 0.3`).
- **Prompt Locations**: `src/ai/prompts/{faq.v1.md, internal-links.v1.md, comparison-table.v1.md, social-post.v1.md, affiliate.v1.md, content-gap.v1.md}`.
- **Database Models**: Reads `Post`.
- **Known Limitations**: The `internal-links` growth task only analyzes `post.content` in isolation without querying published `Post` slugs from MongoDB (unlike `InternalLinkAgent` in Feature #12), so it invents hypothetical anchor topics rather than verified URLs.

---

### 12. Contextual Internal Link Agent (`internal_links` Block Linker)
- **Status**: **Partially implemented**
- **Source Code Locations**:
  - Backend: `open-trash-tech-be/ai/agent/{internalLink.agent.ts, internalLink.schema.ts}`, `controllers/ai.controller.js:1072-1097, 1493`
  - Frontend: `open-trash-tech/src/features/ai/api/internalLink.api.ts`
- **API Endpoints**: `POST /ai/v1/internal-link` (`AuthMiddleware`)
- **Service & Controller Dependencies**: `AIController.processInternalLinks` -> `InternalLinkAgent` -> `Post.find({ published: true }).limit(30)` -> `BaseAgent`.
- **Input/Output Schemas**: `{ blocks, currentPostId }` -> `InternalLinkSchema` (`{ blocks, insertedLinksCount, insertedSlugs }`, max 6 unique slugs).
- **AI Provider Dependencies**: `GeminiProvider` (`model: "fast"`).
- **Prompt Locations**: `src/ai/prompts/internal-link.v1.md`.
- **Database Models**: Reads `Post` (`published: true`).
- **Known Limitations**:
  1. Queries an **unsorted, unindexed `.limit(30)`** slice of `Post.find({ published: true })` without filtering by `del_flag: 0`, locale (`PostTranslation`), category, or keyword relevance — once >30 posts exist, relevant articles are missed.
  2. Sends the entire `blocks[]` array through the LLM to be echoed back as JSON, which is slow, token-expensive, and risks subtle block mutation.

---

### 13. Brand Voice Profiles (`BrandVoiceService`)
- **Status**: **Partially implemented** *(CRUD works; prompt injection is disconnected)*
- **Source Code Locations**:
  - Backend: `open-trash-tech-be/ai/brand-voice/{brandVoice.service.ts, types.ts}`, `models/brandVoice.schema.js`, `controllers/ai.controller.js:1013-1066, 1494-1496`
  - Frontend: `open-trash-tech/src/features/ai/{api/brandVoice.api.ts, components/BrandVoiceSelector.tsx}`
- **API Endpoints**: `GET /ai/v1/brand-voice`, `POST /ai/v1/brand-voice`, `DELETE /ai/v1/brand-voice/:id` (`AuthMiddleware`)
- **Service & Controller Dependencies**: `AIController` -> `BrandVoiceService` -> `BrandVoiceModel`.
- **Input/Output Schemas**: `BrandVoiceProfile` (`{ _id, name, tone, emoji, language, codeStyle, isDefault }`).
- **AI Provider Dependencies**: None directly; intended to inject into `BaseAgent`.
- **Prompt Locations**: Disconnected — `BaseAgent` sets `input.brandVoiceInstructions`, **but zero `.md` prompts in `src/ai/prompts/` contain `{brandVoiceInstructions}`**, and `AIController` planner/writer/publisher routes do not accept `brandVoice` / `brandVoiceId`.
- **Database Models**: `brand_voice` (`models/brandVoice.schema.js`).

---

### 14. AI Visual Assistant — Classifier, Batch Visuals & Visual Telemetry
- **Status**: **Implemented**
- **Source Code Locations**:
  - Backend: `open-trash-tech-be/ai/visual-intelligence/visualClassifier.service.ts`, `services/batchVisual.service.ts`, `services/visualAnalytics.service.ts`, `models/visualAnalytics.schema.js`, `controllers/ai.controller.js:1522-1530, 1605-1725`
  - Frontend: `open-trash-tech/src/features/ai-visual/api/aiVisual.api.ts`, `src/features/editor/components/{ImagePlaceholderView.tsx, BatchVisualsModal.tsx, AssetPickerDrawer.tsx}`
- **API Endpoints**:
  - `POST /ai/v1/visuals/classify` (alias `/ai/visuals/classify`) — `AuthMiddleware`
  - `POST /ai/v1/visuals/batch-generate` (alias `/ai/visuals/batch-generate`) — `AuthMiddleware`
  - `POST /ai/v1/visuals/analytics` (alias `/ai/visuals/analytics`) — `AuthMiddleware`
  - `GET /ai/v1/visuals/analytics/stats` (alias `/ai/visuals/analytics/stats`) — `AuthMiddleware`
- **Service & Controller Dependencies**: `visualClassifierService` (deterministic), `batchVisualService` -> `imageSearchService` + `imageGenerationService` + `visualAnalyticsService`.
- **Input/Output Schemas**: `VisualRecommendation` (7 canonical decision types: `SEARCH_IMAGE`, `GENERATE_IMAGE`, `DIAGRAM`, `SCREENSHOT`, `CHART`, `CODE_VISUAL`, `NO_VISUAL`), `BatchVisualResult`.
- **AI Provider Dependencies**: Classifier is rule-based; batch generation delegates to `imageGenerationService` (Gemini Imagen / Pollinations / SVG stub).
- **Prompt Locations**: Style preset modifiers in `services/imageGeneration.service.ts:76-92`.
- **Database Models**: `VisualAnalytics` (`visual_analytics`), `Asset` (`assets`), `MediaAsset` (`media_assets`).
- **Known Limitations**: `DIAGRAM` sections inside `BatchVisualService` generate raster isometric illustrations instead of Mermaid diagrams.

---

### 15. Unified Image Search & External Stock Import
- **Status**: **Implemented**
- **Source Code Locations**: `open-trash-tech-be/services/imageSearch.service.ts`, `services/imageSearch/{unsplash,pexels,wikimedia}.provider.ts`, `services/imageSearch/{searchQueryBuilder,relevanceRanker}.ts`, `services/imageImport.service.ts`, `controllers/ai.controller.js:1139-1326, 1502-1507`
- **API Endpoints**:
  - `POST /ai/v1/images/search` (alias `/ai/images/search`) — `AuthMiddleware` + `mediaSearchLimiter`
  - `POST /ai/v1/images/batch-search` (alias `/ai/images/batch-search`) — `AuthMiddleware` + `mediaSearchLimiter`
  - `POST /ai/v1/images/import` (alias `/ai/images/import`) — `AuthMiddleware`
- **Service & Controller Dependencies**: `imageSearchService` (Asset Library + Unsplash + Pexels + Wikimedia + Curated fallback + deterministic `rankCandidates`), `imageImportService` (URL allowlist validation, download, SHA-256 + `sourceUrl` dedup, Cloudinary upload, `Asset` persistence).
- **AI Provider Dependencies**: Deterministic search/ranking (no LLM required).
- **Database Models**: `Asset` (`models/asset.schema.js`).
- **Known Limitations**: Parallel to older `external-media/` + `services/unifiedSearch.services.js` (`GET /media/v2/search/images`).

---

### 16. Technical Illustration Generator (`generateTechnicalIllustration`)
- **Status**: **Implemented**
- **Source Code Locations**: `open-trash-tech-be/services/imageGeneration.service.ts`, `ai/image/{imageGenerator.registry.ts, providers/gemini.generator.ts, providers/pollinations.generator.ts, providers/stubs.generator.ts}`, `controllers/ai.controller.js:1499-1500, 1544-1598`
- **API Endpoints**: `POST /ai/v1/images/generate` (alias `POST /ai/images/generate`) — `AuthMiddleware`
- **Service & Controller Dependencies**: `AIController.generateTechnicalIllustration` -> `imageGenerationService` -> `imageGeneratorRegistry` -> Cloudinary -> `Asset` + `MediaAsset`.
- **Input/Output Schemas**: `{ prompt (3-1000 chars), style (isometric|blueprint|flat_vector|3d_technical), aspectRatio, seed, force, suggestionId }` -> `Asset`.
- **AI Provider Dependencies**: Gemini Imagen 3 REST (`imagen-3.0-generate-002` / `gemini-2.0-flash-exp-image-generation`) -> Pollinations -> deterministic SVG fallback.
- **Database Models**: Dual-writes `Asset` and `MediaAsset`.
- **Known Limitations**: In-memory rate limit (`20/10min` per user) and telemetry ring buffer (`500` events) reset on server restart; duplicates `services/aiImageGeneration.services.ts`.

---

### 17. Media Library AI Image Generation & Editing (`image_generation`, `image_editing`)
- **Status**: **Partially implemented** *(Broken in controller due to `req.user._id`)*
- **Source Code Locations**: `open-trash-tech-be/services/{aiImageGeneration.services.ts, aiImageEditing.services.ts}`, `ai/image-generation/*`, `ai/image-editing/*`, `controllers/ai.controller.js:335-519, 1497-1498, 1501`
- **API Endpoints**:
  - `GET /ai/v1/image/providers` (`AuthMiddleware`)
  - `POST /ai/v1/image/generate` (`AuthMiddleware`)
  - `POST /ai/v1/image/edit` (`AuthMiddleware`)
- **AI Provider Dependencies**: Gemini REST (`generativelanguage.googleapis.com`) + `sharp` local crop/upscale/extend + OpenAI/Stability stubs.
- **Database Models**: `MediaAsset` + enqueues `AIJob` (`media_metadata`).
- **Known Limitations**: **Runtime crash**: `controllers/ai.controller.js:387` and `:506` read `req.user._id` (`undefined` under `AuthMiddleware`, which sets `req.userInfo._id`).

---

### 18. Mermaid Diagram Studio (`diagram_generation`)
- **Status**: **Partially implemented** *(Schema/prompt mismatch on 3 diagram types)*
- **Source Code Locations**: `open-trash-tech-be/ai/agent/diagram.agent.ts`, `controllers/ai.controller.js:530-554, 1508`, `open-trash-tech/src/features/ai/components/AIDiagramView.tsx`
- **API Endpoints**: `POST /ai/v1/diagram/generate` (`AuthMiddleware`)
- **Input/Output Schemas**: `{ editorContent, diagramType, additionalInstructions }` -> `DiagramResultSchema` (`{ mermaidCode, diagramType, title, description }`).
- **AI Provider Dependencies**: `GeminiProvider` (`model: "fast"`).
- **Prompt Locations**: Hardcoded inline prompt in `ai/agent/diagram.agent.ts:80-110`.
- **Known Limitations**: Prompt instructs LLM to return `"sequenceDiagram" | "erDiagram" | "classDiagram"`, whereas `DiagramResultSchema` requires `"sequence" | "er" | "class"`, causing Zod parse failures; also lacks Mermaid syntax validation (even though `AIMermaidValidatorService.ts` exists unused in `services/aiContentEnhancement/diagram/mermaid-validator/`!).

---

### 19. AI Content & Image Enhancement Pipeline (`content_enhancement`, `image_enhancement`)
- **Status**: **Partially implemented**
- **Source Code Locations**: `open-trash-tech-be/services/aiContentEnhancement/{enhancementPipeline.js, contentAnalyzer.js, assetResolver.js, markdownEnhancer.js, plugins/imagePlannerPlugin.js, diagram/*}`, `controllers/ai.controller.js:658-721, 1487-1488`
- **API Endpoints**: `POST /ai/v1/enhance`, `POST /ai/v1/enhance-images` (`AuthMiddleware`)
- **AI Provider Dependencies**: `GeminiProvider` via `AIImagePlannerService`.
- **Prompt Locations**: `services/aiContentEnhancement/image-planner/imagePlanner.prompt.js`.
- **Database Models**: Reads `MediaAsset`, records `mediaAssetService.addUsage`.
- **Known Limitations**: Only `imagePlannerPlugin` is registered in `EnhancementPipeline` (`enhancementPipeline.js:9`); `MermaidDiagramEnhancementPass.ts` was built in `services/aiContentEnhancement/diagram/` with tests but never wired into `EnhancementPipeline`. Superseded in the editor UX by Sprint 3/4 AI Visual Assistant (`BatchVisualService`).

---

### 20. Background Media Vision & OCR Worker (`AIWorker` + `AIVisionService` + `OCRService`)
- **Status**: **Partially implemented** *(Vision works; OCR payload bug returns empty text)*
- **Source Code Locations**: `open-trash-tech-be/services/{aiWorker.js, aiQueue.services.js, aiAnalysis.services.js, ocr.services.ts, distributedLock.services.js}`, `ai/vision/{index.ts, gemini.vision.ts, openai.vision.ts, claude.vision.ts, azure.vision.ts}`, `controllers/mediaAsset.controller.js:167-195`
- **API Endpoints**: Enqueued automatically on `POST /media/v2/upload`; manual retry/regenerate via `POST /media/v2/:id/analyze/retry` and `POST /media/v2/:id/analyze/regenerate` (`AuthMiddleware`). Also duplicated by Next.js route `open-trash-tech/src/app/api/ai/media-metadata/route.ts`.
- **AI Provider Dependencies**: `GeminiVisionProvider` (`model: "vision"`) via `providerRegistry.getDefault()`. (`OpenAIVisionProvider`, `ClaudeVisionProvider`, `AzureVisionProvider` are non-Gemini HTTP/stub implementations in `ai/vision/`).
- **Prompt Locations**: `src/ai/prompts/image.v1.md` (Vision); hardcoded prompt in `services/ocr.services.ts:47-68` (OCR).
- **Database Models**: `AIJob` (`ai_jobs`), `DistributedLock` (`distributed_locks`), `MediaAsset` (`media_assets`).
- **Known Limitations**: `OCRService.performOCR()` passes `{ type: "image", image: { mimeType, data } }` instead of `{ type: "image", mimeType, base64Data }`, causing Gemini 400 errors that are caught and converted into empty `{ ocrText: "" }`.

---

### 21. Media Library AI Semantic Search & Image Suggestions
- **Status**: **Partially implemented** *(Keyword expansion works; vector embeddings are a stub)*
- **Source Code Locations**: `open-trash-tech-be/services/{aiSemanticSearch.services.js, aiSuggestion.services.js}`, `controllers/mediaAsset.controller.js:198-210, 246-263`
- **API Endpoints**: `GET /media/v2/search/semantic` (`AuthMiddleware` + `mediaSearchLimiter`), `POST /media/v2/suggest-images` (`AuthMiddleware`).
- **AI Provider Dependencies**: `GeminiProvider` directly via `providerRegistry.getDefault()` (bypasses `aiExecutionFacade` and `aiLogger`).
- **Prompt Locations**: `src/ai/prompts/suggest.v1.md` (Suggestions); inline prompt in `aiSemanticSearch.services.js:153-160`.
- **Database Models**: `MediaAsset`.
- **Known Limitations**: Bypasses telemetry/usage tracking; `vectorSearch()` (`aiSemanticSearch.services.js:316`) returns `[]`.

---

### 22. AI Usage & Telemetry Analytics
- **Status**: **Implemented** *(with token-count mapping defect)*
- **Source Code Locations**: `open-trash-tech-be/ai/telemetry/*`, `ai/usage/*`, `models/aiUsage.schema.js`, `controllers/aiUsage.controller.js`, `controllers/ai.controller.js:560-652`
- **API Endpoints**: `GET /api/ai/usage/me` (alias `/ai/usage/me`), `GET /api/ai/usage/admin` (alias `/ai/usage/admin`), `GET /ai/v1/telemetry` (`AdminMiddleware`).
- **Database Models**: `AIUsage` (`ai_usages`) + `logs/ai.log`.
- **Known Limitations**: `MongoAIUsageSink` records `inputTokens: 0, outputTokens: 0` due to property name mismatch (`promptTokens` vs `inputTokens`); `BaseAgent` does not pass `userId` or `featureId`.

---

### 23. Course Intelligence, Knowledge Check & AI Learning Tutor *(Non-Article Domain)*
- **Status**: **Partially implemented** *(Broken provider method calls in production)*
- **Source Code Locations**: `open-trash-tech-be/controllers/courseIntelligence.controller.js`, `services/{courseIntelligence.services.js, knowledgeCheck.services.js, tutor.services.js}`, `ai/course-intelligence/*`, `models/{lessonIntelligence,knowledgeCheck,knowledgeCheckAttempt,tutorSession,tutorMessage}.schema.js`
- **API Endpoints**: `/ai/course/lesson/:lessonId/{analyze,analysis,accept,transcript,knowledge-check/*,tutor/*}`
- **Known Limitations**: Calls non-existent `providerRegistry.getProvider()` and `provider.completeJSON()`, and `courseIntelligence.controller.js` omits `const tutorService = require("../services/tutor.services")`.

---

### 24. Designed-Only & Missing Capabilities
1. **Deep Topic Research (`research_topic`)** — **Designed but not implemented**: Registered in `ai/feature/ai-feature.registry.ts:199-207` (`estimatedCreditCost: 20`), with **no agent, no prompt, and no endpoint**.
2. **Section-by-Section Article Writer (`writer/section`)** — **Designed but not implemented**: Prompt files `src/ai/prompts/writer/section/v1.json` and `v2.md` and `TOKEN_LIMITS.articleSectionMaxOutput` (`ai/config/limits.ts:16`) exist, with **no agent or workflow executing them**.
3. **Declarative DAG Orchestration (`ai/orchestration/` & `ai/workflow/orchestratedWorkflows.ts`)** — **Designed but not implemented (unwired)**: Full `OrchestrationPipeline`, `ConditionEvaluator`, `TaskRegistry`, `WorkflowRegistry`, and 4 workflows (`tutorialWorkflow`, `affiliateWorkflow`, `newsWorkflow`, `comparisonWorkflow`) are implemented in TypeScript and exported from `ai/index.ts`, **with zero controller routes or callers**.
4. **Shared Agent Tools (`ai/tool/`)** — **Designed but not implemented (unwired)**: 6 Zod-validated tools (`ReadPostTool`, `SearchPostTool`, `SearchMediaTool`, `SuggestTagsTool`, `GenerateSlugTool`, `SearchCategoryTool`) + `ToolExecutor` + `PermissionChecker` exist, **never invoked by any agent or runtime**.
5. **Fact Checking Agent** — **Not found**: Only static prompt rules (`writer.v1.md:17-20` "Do not hallucinate...") exist; no claim extraction or verification capability exists.
6. **Dedicated AEO Optimizer** — **Not found**: Basic FAQ generation (`faq.v1.md`, `ContentOutline.faq`, `Post.seo.schemaOrg.faqPage`) and `TechArticle` JSON-LD (`buildTechArticleSchema.ts`) exist, but there is no Answer Engine Optimization analyzer (concise answer blocks, entity/citation readiness, conversational query targeting, `Speakable`/summary snippets).
