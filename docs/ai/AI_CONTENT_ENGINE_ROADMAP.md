# OpenIdear AI Content Engine — Phased Implementation Roadmap (Sprint 0)

> **Prioritization Philosophy**: Fix silent runtime bugs, security exposures, and broken telemetry **first** (Sprint 1), repair Content Intelligence & Content Studio handoffs **second** (Sprint 2), consolidate duplicate Writer/Planner/Publisher pipelines **third** (Sprint 3), and only then add net-new capabilities (Research, AEO, Fact-Checking, Local AI Provider) in Sprints 4–5.

---

## Roadmap Overview

```mermaid
flowchart LR
    S0["Sprint 0 (Done)\nArchitecture Audit"] --> S1["Sprint 1\nSecurity, Runtime Fixes\n& Telemetry Integrity"]
    S1 --> S2["Sprint 2\nContent Intelligence\n& Studio->Editor Continuity"]
    S2 --> S3["Sprint 3\nUnified Writer, Publisher\n& Checkpoint Resume"]
    S3 --> S4["Sprint 4\nInternal Linking, AEO,\nFact-Check & Research"]
    S4 --> S5["Sprint 5\nLocal/Multi-Provider AI\n& Visual/Diagram Polish"]
```

---

## Sprint 1 — Security Hardening, Critical Runtime Fixes & Telemetry Integrity
*(Recommended First Implementation Sprint)*

### Objectives
Eliminate all P0 runtime crashes, close unauthenticated LLM endpoints, collapse triple-nested retry amplification, and restore accurate token/user attribution in `AIUsage`.

### Scope
- Authentication enforcement on AI endpoints & removal/proxying of direct Next.js Gemini routes.
- Controller/service runtime bug fixes (`req.user._id`, `providerRegistry.getProvider()`, `OCRService` image payload, `DiagramAgent` enum, `PolicyRegistry` `"publisher"` scope).
- `MongoAIUsageSink` token mapping (`inputTokens`/`outputTokens`), `BaseAgent` `userId`/`featureId`/`maxTokensOverride` propagation, `JsonSelfHealingMiddleware` `rawResponse` preservation, and per-user `ProactiveRateLimiter`.

### Dependencies
- None (foundational stabilization sprint; zero schema migrations, zero breaking API changes).

### Files / Modules Likely Affected
- `open-trash-tech-be/controllers/{ai.controller.js, editor.controller.js, courseIntelligence.controller.js}`
- `open-trash-tech-be/ai/agent/{base.agent.ts, diagram.agent.ts}`
- `open-trash-tech-be/ai/execution/{facade.ts, pipeline.ts, middleware.ts, policy.ts, rateLimiter.ts}`
- `open-trash-tech-be/ai/runtime/AIRuntime.ts`
- `open-trash-tech-be/ai/config/models.ts`
- `open-trash-tech-be/ai/usage/sink/mongoAIUsage.sink.ts`
- `open-trash-tech-be/services/{ocr.services.ts, courseIntelligence.services.js, knowledgeCheck.services.js, tutor.services.js}`
- `open-trash-tech/src/app/api/{ai/**, generate/route.ts}`

### Implementation Tasks
1. Replace `OptionalAuthMiddleware` with `AuthMiddleware` on `POST /api/editor/action` and `POST /ai/v1/content-studio/*`.
2. Fix `req.user._id` -> `req.userInfo._id` in `AIController.generateImage` (`ai.controller.js:387`) and `AIController.editImage` (`ai.controller.js:506`).
3. Fix `providerRegistry.getProvider()` -> `providerRegistry.getDefault()` and `provider.completeJSON()` -> `provider.generateJSON()` in `courseIntelligence.services.js`, `knowledgeCheck.services.js`, and `tutor.services.js`; import `tutorService` in `courseIntelligence.controller.js`.
4. Fix `OCRService.performOCR()` image part payload to `{ type: "image", mimeType, base64Data }` (`ocr.services.ts:76-81`).
5. Align `DiagramAgent` prompt enum with `DiagramResultSchema` and attach `AIMermaidValidatorService`.
6. Fix `MongoAIUsageSink` (`mongoAIUsage.sink.ts:36-37`) to read `entry.tokenUsage?.inputTokens ?? entry.tokenUsage?.promptTokens ?? 0` and `outputTokens`, and pass `userId` + `featureId` + `providerId` through `BaseAgent` -> `ExecutionFacade` -> `TelemetryLoggingMiddleware`.
7. Preserve `rawResponse` on `AIError("parse_error")` so `JsonSelfHealingMiddleware` repairs the actual malformed JSON; honor `promptDef.metadata.{temperature,maxTokens}` in `ExecutionFacade.execute()`.
8. Convert `ProactiveRateLimiter` from global 5 RPM to per-user (`userId`-scoped) sliding window; remove outer duplicate retry loop in `ExecutionPipeline` so retries happen once in the provider; update `MODEL_ALIASES` to verified Gemini model IDs + env overrides; register `"publisher"` scope in `PolicyRegistry`.
9. Replace direct `@google/generative-ai` execution in Next.js `src/app/api/**` routes with authenticated proxy forwarding to Express (or remove unused `/api/generate`).

### Acceptance Criteria
- Unauthenticated requests to `/api/editor/action` and `/ai/v1/content-studio/*` return HTTP `401`/`403`.
- `POST /ai/v1/image/generate`, `POST /ai/v1/image/edit`, `POST /ai/v1/diagram/generate` (all 6 diagram types), `OCRService.processAssetOCR`, and `/ai/course/lesson/:id/analyze` succeed without `TypeError` or Zod enum errors.
- Every `BaseAgent` execution writes non-zero `inputTokens`, `outputTokens`, `userId`, `provider`, and `featureId` to `ai_usages`.
- Two concurrent users running Smart Publish do not block each other on a global 5 RPM queue.

### Testing Strategy
- Unit + integration tests in `open-trash-tech-be/tests/` covering `MongoAIUsageSink`, `ExecutionPipeline` retry count bounds, `JsonSelfHealingMiddleware`, `DiagramAgent`, `OCRService`, `AIController` image routes, and auth guards.
- Run `npm test` in `open-trash-tech-be` and `npx tsc --noEmit --skipLibCheck` in `open-trash-tech`.

### Risks & Migration Considerations
- **Risk**: Frontend Content Studio pages accessed before user login token hydration could receive `403` after switching from `OptionalAuthMiddleware` to `AuthMiddleware`. **Mitigation**: Verify `/management/content-studio` route is already behind dashboard auth guard on the frontend before flipping middleware.

---

## Sprint 2 — Content Intelligence, Prompt Governance & Studio-to-Editor Continuity

### Objectives
Make Content Studio genuinely aware of OpenIdear's published MongoDB inventory, wire `PromptRegistry` + Zod validation + `BrandVoice`, and fix metadata/cover/lineage handoff into the TipTap Editor.

### Scope
- Fix `ContentInventoryService` MongoDB queries (`published: true, del_flag: 0` + `PostTranslation`) and remove hardcoded PC Hardware mock injection.
- Migrate Content Studio inline prompts to `src/ai/prompts/content-studio-{ideas,brief,outline}.v1.md` with Zod schema enforcement.
- Wire `BrandVoiceService` into `AIContextCollector` and planner/writer/studio endpoints.
- Fix `PostController.create` / `useContentStudio.ts` handoff (`hero.image`, `aiContext`, initial `ArticleVersion` v1.0, and removal of silent fake-article fallback).

### Dependencies
- Sprint 1 (`ExecutionFacade` frontmatter metadata + `JsonSelfHealingMiddleware` fixes).

### Files / Modules Likely Affected
- `open-trash-tech-be/ai/content-studio/{content-inventory.service.ts, idea-generator.ts, brief-generator.ts, outline-generator.ts, schemas.ts}`
- `open-trash-tech-be/src/ai/prompts/content-studio-{ideas,brief,outline}.v1.md`
- `open-trash-tech-be/ai/context/ai.context.ts`, `ai/brand-voice/brandVoice.service.ts`
- `open-trash-tech-be/controllers/{ai.controller.js, post.controller.js}`, `services/post.services.js`
- `open-trash-tech/src/features/content-studio/{api/contentStudio.api.ts, hooks/useContentStudio.ts}`

### Implementation Tasks
1. Update `ContentInventoryService.inspectInventory()` to query `Post.find({ published: true, del_flag: 0 })`, count drafts (`{ published: false, del_flag: 0 }`), overlay `PostTranslation` titles/slugs by `locale`, and remove hardcoded PC Hardware overrides.
2. Refactor `IdeaGeneratorService`, `BriefGeneratorService`, and `OutlineGeneratorService` to load `content-studio-*.v1.md` via `PromptRegistry` and pass `ContentIdeaSchema` / `ContentBriefSchema` / `ContentOutlineSchema` to `aiExecutionFacade`.
3. Inject `BrandVoiceProfile` instructions via `AIContextCollector` when `brandVoiceId` or user default `BrandVoice` is present.
4. Update `PostController.create` & `PostService.addPost` to persist `hero.image` / `background`, full `aiContext` (`idea`, `brief`, `outline`, `brandVoiceId`), and initial `ArticleVersion` (`1.0`, `source: "ai"` when `aiContext` is present).
5. Remove the silent fake-article bullet filler fallback in `useContentStudio.ts:798-843`; surface actionable retry UI instead.

### Acceptance Criteria
- `POST /ai/v1/content-studio/intelligence` returns accurate `allInventoryCount`, `matchedArticles`, and `duplicateRisk` matching real `Post` documents in MongoDB.
- Selecting a `BrandVoice` measurably alters generated tone/code-style in Planner and Writer prompts.
- Drafts created from Content Studio open in `/create` with cover image, `aiContext`, and `ArticleVersion` `1.0` (`source: "ai"`) intact.

### Testing Strategy
- Integration tests seeding published & draft `Post` + `PostTranslation` records and asserting `inspectInventory()` and `checkDuplicateRisk()` accuracy.
- Frontend `npx tsc --noEmit --skipLibCheck` + Content Studio -> Editor E2E verification.

### Risks & Migration Considerations
- Existing `Post` documents need zero migration (`aiContext` and `hero` are already optional sub-schemas on `models/post.schema.js` and `models/postTranslation.schema.js`).

---

## Sprint 3 — Unified Writer, Publisher Consolidation & Resumable Checkpoints

### Objectives
Consolidate the 3 parallel planning/writing/publishing pipelines onto a single canonical `OutlineAdapter` + `WriterAgent` + `PublisherCoverImageService`, add section-by-section long-form writing, and add `AIJob` checkpoint resume.

### Scope
- Backend `OutlineAdapter` unifying `ContentOutline` and `PlannerOutline`.
- Section-by-section writing mode in `WriterAgent` (using `src/ai/prompts/writer/section/v2.md`) for `Long` / `Deep Dive` articles, plus automatic `VisualClassifierService` placeholder generation after streaming.
- Fix `PublisherOrchestrator.createContext()` (`userId`, `coverSource`), fix `PublisherCoverImageService` stock search signature, and refactor `PublisherOrchestrator` to reuse `PlannerAgent`, `WriterAgent`, and `SmartPublish` SEO tasks (retiring duplicate `PublisherPlannerAgent`, `PublisherWriterAgent`, `PublisherSEOAgent`, and dead `ai/pipeline/*.js`).
- Persist multi-stage `PublisherOrchestrator` / server-side Studio run state in `AIJob` (`type: "article_writing"`).

### Dependencies
- Sprint 1 & Sprint 2.

### Files / Modules Likely Affected
- `open-trash-tech-be/ai/agent/writer.agent.ts`, `src/ai/prompts/writer/section/v2.md`
- `open-trash-tech-be/ai/publisher/{publisherOrchestrator.ts, publisherCoverImage.service.ts}`
- `open-trash-tech-be/ai/workflow/{createArticle.workflow.ts, publisherPipeline.workflow.ts}`
- `open-trash-tech-be/controllers/ai.controller.js`, `services/aiJob.services.js`
- Archive/delete dead `open-trash-tech-be/ai/pipeline/*` and `open-trash-tech-be/ai/prompt/templates/*.js`.

### Implementation Tasks
1. Remove mutable `this.currentOutlineHeadings` from `WriterAgent` (pass headings via execution validation closure).
2. Implement `OutlineAdapter.toPlannerOutline()` and accept `ContentOutline | PlannerOutline` in `POST /ai/v1/writer` and `/ai/v1/writer/stream`.
3. Implement `WriterAgent.executeSectioned()` for articles with `> 6` sections or `>= 2,500` target words, streaming section progress events.
4. Append deterministic `visualClassifierService.analyzeArticle()` metadata at the end of `/ai/v1/writer/stream` (or Content Studio Stage 4) so streamed articles enter TipTap with `image-placeholder` recommendations.
5. Fix `PublisherOrchestrator.createContext()` to preserve `userId`, `coverSource`, `language`, `category`, and `brandVoiceId`; fix `PublisherCoverImageService` call to `imageSearchService.searchImages({ query: title, limit: 4, orientation: "landscape", userId })`; save `category`, `tags`, `aiContext`, and `PostTranslation` in `oneClickPublish`.
6. Persist `PublisherRunContext` checkpoints in `AIJob` and add `POST /ai/v1/publisher/resume/:jobId`.

### Acceptance Criteria
- `POST /ai/v1/publisher`, `/publisher/one-click`, `/publisher/generate`, and Content Studio all execute through the single `WriterAgent` + `ContentStructureService` pipeline.
- `coverSource: "internet" | "ai" | "none"` works as requested without `TypeError`.
- Interrupted multi-stage generation runs can be resumed from the failed stage via `AIJob` without repeating completed stages.

### Testing Strategy
- Unit tests for `OutlineAdapter`, `WriterAgent` sectioned mode, `PublisherOrchestrator` state transitions & resume, and regression tests on all `/ai/v1/publisher/*` contracts.

### Risks & Migration Considerations
- Keep `/ai/v1/publisher`, `/ai/v1/publisher/generate`, and `/ai/v1/publisher/one-click` JSON response envelopes 100% identical so `publisher.api.ts`, `AIPublisherCard.tsx`, and `OneClickPublisherModal.tsx` require zero breaking changes.

---

## Sprint 4 — Shared Tools, Grounded Internal Linking, AEO, Fact-Checking & Topic Research

### Objectives
Wire the existing `ai/tool/` layer into agents and implement the four missing/partial intelligence capabilities: **Grounded Internal Linking**, **Topic Research (`research_topic`)**, **AEO Optimization**, and **Fact-Checking**.

### Scope
- Wire `SearchPostTool`, `ReadPostTool`, `SuggestTagsTool`, `GenerateSlugTool`, `SearchCategoryTool`.
- Upgrade `InternalLinkAgent` to indexed relevance search + non-destructive link suggestions.
- Implement `ResearchAgent` (`POST /ai/v1/research`), `AEOTask` (direct-answer snippets + `FAQPage`/`TechArticle` `schemaOrg` persistence), and `FactCheckTask` (preflight claim audit).
- Locale-aware `SmartPublish` prompts (`en` and `vi`).

### Dependencies
- Sprint 2 (`ContentInventoryService`) & Sprint 3 (unified pipeline).

### Files / Modules Likely Affected
- `open-trash-tech-be/ai/tool/builtin/index.ts`
- `open-trash-tech-be/ai/agent/{internalLink.agent.ts, research.agent.ts}`
- `open-trash-tech-be/ai/workflow/{smartPublish.tasks.ts, smartPublish.workflow.ts, publishTask.registry.ts, growthTask.registry.ts}`
- `open-trash-tech-be/src/ai/prompts/{research.v1.md, smart-publish-*.v1.md, aeo.v1.md, fact-check.v1.md}`
- `open-trash-tech/src/features/publish/` & `src/features/editor/` (surface AEO & Fact-Check badges in Publish Drawer / Checklist; remove dead `publishing.api.ts` `PUT /api/posts/:id`).

### Implementation Tasks
1. Fix `SearchPostTool` (`ai/tool/builtin/index.ts`) to query `{ published: true, del_flag: 0 }` using `$text` search + category/tag boosts + `PostTranslation` locale slugs.
2. Refactor `InternalLinkAgent` to retrieve top 15 relevant candidates via `SearchPostTool` and return targeted anchor insertions (preserving non-paragraph blocks untouched); redirect `growthTaskRegistry` `"internal-links"` to `InternalLinkAgent`.
3. Implement `ResearchAgent` (`research_topic` in `aiFeatureRegistry`) synthesizing internal corpus coverage + technical subtopics, angles, tradeoffs, and target reader questions into `ContentBrief`.
4. Implement `AEOTask`: audit/generate 40–60 word direct answers under question headings, validate `FAQBlock`, and populate `Post.seo.schemaOrg.{article, faqPage}` on the backend.
5. Implement `FactCheckTask` in `publishTaskRegistry`: extract quantitative/version/API/code claims from draft Markdown, cross-check internal references via `ReadPostTool`, and flag unverified claims for human review before publishing.
6. Localize `SmartPublish` tasks (`en`/`vi`) and move inline prompts to `src/ai/prompts/`.

### Acceptance Criteria
- `POST /ai/v1/internal-link` links only to verified published slugs in the matching locale and scales beyond 30 posts.
- `POST /ai/v1/research` fulfills the `research_topic` feature definition in `aiFeatureRegistry`.
- Preflight review surfaces SEO score, AEO readiness + `schemaOrg` JSON-LD, and Fact-Check warnings in both English and Vietnamese.

### Testing Strategy
- Unit & integration tests for `SearchPostTool`, `InternalLinkAgent`, `ResearchAgent`, `AEOTask`, and `FactCheckTask`.

### Risks & Migration Considerations
- **Fact-checking scope**: Without live web search APIs, `FactCheckTask` must clearly label findings as *Claim Verification & Citation Warnings* rather than claiming live internet truth verification.

---

## Sprint 5 — Local/Multi-Provider AI Support & Visual/Media Consolidation

### Objectives
Enable local LLM execution (`Ollama` / `vLLM` / OpenAI-compatible endpoints) alongside Gemini, unify the duplicate image generation registries, and route `DIAGRAM` sections in `BatchVisualService` to Mermaid `DiagramAgent`.

### Scope
- `OpenAICompatibleProvider` in `ai/provider/` using native Node `fetch` (zero new dependencies).
- Unify `ai/image/` and `ai/image-generation/` provider adapters.
- Upgrade `BatchVisualService` so `DIAGRAM` sections can generate validated Mermaid blocks via `DiagramAgent` + `AIMermaidValidatorService`.
- Route `aiSemanticSearch.services.js` and `aiSuggestion.services.js` through `aiExecutionFacade` so all LLM calls appear in `AIUsage`.

### Dependencies
- Sprint 1 (provider/model router cleanup).

### Files / Modules Likely Affected
- `open-trash-tech-be/ai/provider/{openaiCompatible.provider.ts, index.ts}`, `open-trash-tech-be/index.js`
- `open-trash-tech-be/ai/image/*`, `open-trash-tech-be/ai/image-generation/*`
- `open-trash-tech-be/services/{batchVisual.service.ts, aiSemanticSearch.services.js, aiSuggestion.services.js}`

### Implementation Tasks
1. Implement `OpenAICompatibleProvider` (`generate`, `generateJSON`, `stream` SSE parser) configurable via `LOCAL_AI_BASE_URL` / `LOCAL_AI_MODEL` and optional `OPENAI_API_KEY`, registered in `index.js` alongside `GeminiProvider`.
2. Consolidate `ai/image/providers/*` and `ai/image-generation/*` behind one shared image generator adapter while keeping `/ai/v1/image/generate` and `/ai/v1/images/generate` contracts intact.
3. Update `BatchVisualService` to invoke `DiagramAgent` (validated by `AIMermaidValidatorService`) when `recommendation === "DIAGRAM"`, falling back to isometric illustration only if Mermaid validation fails.
4. Route `AISemanticSearchService.expandQuery` and `AISuggestionService.suggestImages` through `aiExecutionFacade` for unified telemetry and rate limiting.

### Acceptance Criteria
- Setting `LOCAL_AI_BASE_URL` allows OpenIdear to run Planner/Writer/Copilot against a local Ollama/vLLM server or fail over cleanly when `GEMINI_API_KEY` quota is exhausted.
- 100% of LLM calls in `open-trash-tech-be` flow through `aiExecutionFacade` and `AIUsage`.
- `BatchVisualService` produces valid Mermaid diagrams for architecture sections and stock/illustrations for product/concept sections, always requiring explicit author approval before publishing.

### Testing Strategy
- Mock HTTP server tests for `OpenAICompatibleProvider` (JSON + SSE stream + failover from `GeminiProvider`), `BatchVisualService` diagram routing tests, and full backend + frontend regression suite.

### Risks & Migration Considerations
- Local smaller open-weights models (7B–14B) have weaker strict-JSON adherence than Gemini; `JsonSelfHealingMiddleware` (fixed in Sprint 1) mitigates schema drift automatically.
