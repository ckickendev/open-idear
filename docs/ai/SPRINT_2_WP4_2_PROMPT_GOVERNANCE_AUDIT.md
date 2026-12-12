# Sprint 2 Audit Report — WP4.2: Prompt Governance, Templates & BrandVoice

**Audit Date**: 2026-12-07  
**Status**: Complete (Read-Only)  
**Verdict**: **CONDITIONAL GO** (Registry exists, but BrandVoice is disconnected, frontmatter metadata is ignored in non-streaming `execute()`, and 9 paths bypass the registry)

---

## 1. Prompt Infrastructure Inventory

### 1.1 Active Registry & Loader
- **`PromptRegistry`** (`open-trash-tech-be/ai/prompt/registry.ts`) + **`FilePromptSource` / `PromptLoader`** (`open-trash-tech-be/ai/prompt/loader.ts`):
  - Loads JSON or YAML-frontmatter Markdown prompts from `open-trash-tech-be/src/ai/prompts/` (either `name/version.md|json` or flat `name.version.md|json`).
  - Defaults active version per prompt to `"v1"`.
  - Built-in minimal YAML frontmatter parser (`parseSimpleYaml`) parses `system`, multiline block scalars (`|`, `>`), and `metadata.*` (e.g., `temperature`, `maxTokens`, `constraints`).
- **`src/ai/prompts/` Inventory (29 files verified)**:
  - **Active flat `.v1.md` / `.v2.md` templates (27 files)**: `affiliate.v1.md`, `category.v1.md`, `comparison-table.v1.md`, `content-gap.v1.md`, `content-studio-brief.v1.md`, `content-studio-ideas.v1.md`, `content-studio-outline.v1.md`, `continue.v1.md`, `example.v1.md`, `faq.v1.md`, `image.v1.md`, `improve.v1.md`, `internal-link.v1.md`, `internal-links.v1.md`, `metadata.v1.md`, `planner.v1.md`, `planner.v2.md`, `publisher-image.v1.md`, `publisher-planner.v1.md`, `publisher-seo.v1.md`, `publisher-writer.v1.md`, `review.v1.md`, `seo.v1.md`, `social-post.v1.md`, `suggest.v1.md`, `translator.v1.md`, `writer.v1.md`, `writer.v2.md`.
  - **Leaked test fixtures inside production prompt folder (2 files)**: `src/ai/prompts/writer/section/v1.json` (`"Write a paragraph about {topic}."`) and `src/ai/prompts/writer/section/v2.md` (`"Compose a beautiful story about {topic} in tone {tone}."`).
- **`PromptBuilder`** (`open-trash-tech-be/ai/prompt/builder.ts`):
  - Assembles `system` (`# ROLE`, `# GOAL`, `# CONTEXT`, `# CONSTRAINTS`, `# OUTPUT FORMAT`) and `user`, then runs `_interpolate()` over `{variableName}` tokens (`ai/prompt/builder.ts:142-150`).

### 1.2 Unused / Stubbed Prompt Modules
- **`PromptVersionManager`** (`ai/prompt/manager.ts`): Exported via `ai/index.ts`, supports rollback history and fallback to `"v1"`, **zero production callers**. Active version state is purely in-memory (resets on server restart).
- **`ai/prompt/templates/*.prompts.js`** (5 files: `image`, `planner`, `reviewer`, `seo`, `writer`): **Dead code** — zero imports anywhere in the backend.
- **`ai/prompt/validator.ts` & `ai/prompt/renderer.ts`**: Empty `export {};` stub files (20 lines of JSDoc comments only).

---

## 2. Critical Prompt Governance Defects

### 2.1 `BrandVoice` Is Double-Broken End-to-End
`BrandVoiceService` (`ai/brand-voice/brandVoice.service.ts`) implements `GET / POST / DELETE /ai/v1/brand-voice` (`controllers/ai.controller.js:1073-1123`), and the frontend (`src/features/ai/components/publisher/AIPublisherCard.tsx:139-141, 212-214, 259-261`, `PublisherConfigGrid.tsx`, `BrandVoiceSelector.tsx`) lets authors pick a profile and sends `brandVoice` in API payloads.

However, the runtime prompt integration fails at **two independent points**:
1. **Controller Drop**: `grep` across `controllers/ai.controller.js`, `ai/workflow/`, and `ai/agent/` confirms **zero controllers read `req.body.brandVoice` or `req.body.brandVoiceId` and forward it** into agents or `ExecutionFacade`.
2. **Dead Template Placeholder**: `BaseAgent.execute()` (`ai/agent/base.agent.ts:50-56`) and `BaseAgent.executeStream()` (`ai/agent/base.agent.ts:116-122`) compute `brandVoiceInstructions = BrandVoiceService.formatPromptInstructions(...)` and put it into `enrichedInput`. Because `ExecutionFacade` only interpolates keys matching `{varName}` inside `PromptBuilder`, and **0 out of 29 prompt files in `src/ai/prompts/` contain `{brandVoiceInstructions}`**, the formatted BrandVoice rules are **silently discarded on every single agent call**.
3. **Hidden Default Risk**: Note that `DEFAULT_BRAND_VOICE` (`ai/brand-voice/types.ts`) specifies `language: "Vietnamese"`. If `BaseAgent` unconditionally injected `DEFAULT_BRAND_VOICE` when no profile was requested, it would contradict English-language requests. BrandVoice injection should only occur when a `brandVoice` / `brandVoiceId` is explicitly supplied by the user/caller.

### 2.2 `ExecutionFacade.execute()` Ignores Frontmatter `temperature` and `maxTokens`
- `ExecutionFacade.executeStream()` (`ai/execution/facade.ts:224-235`) falls back to `promptDef.metadata?.temperature` and `promptDef.metadata?.maxTokens` when caller overrides are not provided.
- `ExecutionFacade.execute()` (`ai/execution/facade.ts:117-123`) **ignores** `promptDef.metadata?.temperature` and `promptDef.metadata?.maxTokens` completely, reading only `config.temperature` / `config.maxTokens` (it reads only `promptDef.metadata?.constraints` at line 84).
- Consequence: Changing temperature or token budgets in versioned `.md` prompt frontmatter has **zero effect** on non-streaming agents.

### 2.3 Missing Template Runtime Crash: `PublisherAgent`
- `PublisherAgent` (`ai/agent/publisher.agent.ts:32`) sets `protected readonly promptName = "publisher"`.
- **Verified**: `src/ai/prompts/publisher.v1.md` (and `publisher/v1.md`) **does not exist** on disk. Any invocation crashes with `Prompt "publisher" with version "v1" not found`.

### 2.4 `PromptBuilder` Variable Validation & Prompt-Injection Exposure
In `ai/prompt/builder.ts:129-150`:
1. **Silent Missing Variables**: If a template expects `{existingCategories}` or `{brandVoiceInstructions}` and the caller omits it, `_interpolate()` leaves the literal string `{existingCategories}` in the prompt without error or warning.
2. **Single-Brace Collision Risk**: `_interpolate()` matches `/\{([a-zA-Z0-9_]+)\}/g`, which can accidentally match JSON snippets inside templates if a key name overlaps with `variables`.
3. **System-Prompt Interpolation of User Data**: `builder.build(variables)` runs `_interpolate()` on **both** `system` and `user` sections (lines 130 & 134). Templates such as `content-studio-outline.v1.md:12-27` (`{targetAudience}`, `{tone}`, `{objective}`, `{searchIntent}`) and `translator.v1.md:4-19` interpolate user-supplied strings directly into `# ROLE` (the `system` prompt) without sanitization or XML/fence delimiters.

### 2.5 Duplicate / Divergent Prompt Templates
- `internal-link.v1.md` (used by `InternalLinkAgent`) vs `internal-links.v1.md` (used by `GrowthTaskRegistry` `"internal-links"`).
- `planner.v1.md` (1582 bytes, rich JSON schema) vs `planner.v2.md` (376 bytes, unformatted outline stub) vs `publisher-planner.v1.md` (1133 bytes).
- `writer.v1.md` (JSON `{ markdown, estimatedReadingTime, visualSuggestions, imageSuggestions }`) vs `writer.v2.md` (raw Markdown stream) vs `publisher-writer.v1.md`.
- `seo.v1.md` vs `publisher-seo.v1.md`; `image.v1.md` vs `publisher-image.v1.md`.

---

## 3. Complete Catalog of `PromptRegistry` Bypasses & Zod Coverage

### 3.1 Inline Prompt Bypasses (Not Using `PromptRegistry`)
1. **`DiagramAgent`** (`ai/agent/diagram.agent.ts:118-160`): Builds inline `systemPrompt` and `userPrompt` strings and passes `messages` to `aiExecutionFacade.execute()`. Telemetry logs `promptName: "custom"`, `promptVersion: ""`.
2. **`SmartPublishTasks`** (`ai/workflow/smartPublish.tasks.ts:24-168`): `generateDescription`, `suggestTags`, and `detectCategory` build inline `messages` and call `aiExecutionFacade.execute()` without `promptName`, `promptVersion`, or `userId`. Logs `promptName: "custom"`, `promptVersion: ""`.
3. **Content Studio Fallbacks** (`ai/content-studio/idea-generator.ts:295+`, `brief-generator.ts:115+`, `outline-generator.ts:126+`): `fallbackDirectGeneration()` constructs inline prompt strings instead of reusing the rendered `PromptRegistry` templates (`content-studio-ideas`, `content-studio-brief`, `content-studio-outline`).
4. **Course Intelligence Suite** (`ai/course-intelligence/prompts.ts`, `services/courseIntelligence.services.js`, `services/knowledgeCheck.services.js`, `services/tutor.services.js`, `ai/course-intelligence/transcript.provider.ts`): Uses an isolated `COURSE_INTELLIGENCE_PROMPTS` TypeScript constant (`version: "v1.0"`). Does pass `promptVersion: "v1.0"` to `aiLogger` on most calls.
5. **Image Enhancement Planner** (`services/aiContentEnhancement/image-planner/imagePlanner.prompt.js` + `AIImagePlannerService.js:40-43, 93-105`): Inline JS prompt module; telemetry logs `featureId: "image_planner"` without `promptName`/`promptVersion`.
6. **Diagram Enhancement Planners** (`services/aiContentEnhancement/diagram/mermaid-planner/AIMermaidPlannerService.ts:102-103`, `mermaid-generator/AIMermaidGeneratorService.ts:115-116`): Inline prompt builders with hardcoded telemetry strings (`mermaid_planner`/`v1`, `mermaid_generator`/`v1`).
7. **`ContentAnalyzer`** (`services/aiContentEnhancement/contentAnalyzer.js:127-131`): Inline prompt calling `provider.generate()` directly (only logs via `executeProviderWithPolicy` metadata, no `promptName`/`promptVersion`).
8. **`OCRService`** (`services/ocr.services.ts:83-115`): Inline OCR prompt string; no `promptVersion`.
9. **`AISemanticSearchService`** (`services/aiSemanticSearch.services.js:156-167`): Inline query expansion prompt; no `promptVersion`.

### 3.2 Zod Output Validation Coverage
- **Validated via Zod**: `PlannerAgent` (`PlannerSchema`), `WriterAgent` (`WriterOutputSchema`), `CopilotAgent` (all actions except streaming), `AffiliateAgent`, `SeoAgent`, `ImageAgent`, `InternalLinkAgent`, `TranslatorAgent`, `DiagramAgent`, `PublisherPlanner/SEO/ImageAgent`, `PublisherAgent`, `PublishingEngine` (`publishTask.schema.ts`), `GrowthEngine` (`growthTask.schema.ts`), `SmartPublishTasks` (`DescriptionResultSchema`, `TagsResultSchema`, `CategoryDetectionResultSchema`), `ContentStudio` (`ContentIdea`/`ContentBrief`/`ContentOutline`), `AIImagePlannerService` (`ImagePlanSchema`), `AIMermaidPlanner/GeneratorService`.
- **Unvalidated / Free-Text Only**: `ImproveAgent`, `ExampleAgent`, `ReviewAgent` (standalone agents have `responseFormat: "json"` or `"text"`? — check: these three extend `BaseAgent` without `protected readonly schema`), `PublisherWriterAgent` (`text`), `AISuggestionService` (`suggest.v1.md` expects JSON without Zod schema), `ContentAnalyzer` (`JSON.parse` without Zod), `AISemanticSearchService`, `OCRService`, and Course Intelligence services.

### 3.3 Prompt Version Telemetry Observability
- `TelemetryLoggingMiddleware` (`ai/execution/middleware.ts:54-55`) and `mongoAIUsage.sink.ts:48` capture `promptName` and `promptVersion`.
- Registry-backed `BaseAgent` / `ExecutionFacade` calls accurately record `promptName` and resolved `promptVersion`.
- Inline `messages` callers log `promptName: "custom"` and `promptVersion: ""` (normalized to `"v1"` by `mongoAIUsage.sink.ts:48` / `aiUsage.repository.ts:83`, which **masks unversioned calls as `"v1"`**!).

---

## 4. Minimal WP4.2 Fix Scope & Acceptance Criteria

### Minimal Changes
1. **Fix `BrandVoice` End-to-End**:
   - Update `ExecutionFacade.execute()` and `executeStream()` to append `brandVoiceInstructions` to `builder.constraint(...)` whenever `input.brandVoice` / `input.brandVoiceProfile` / `input.brandVoiceInstructions` is explicitly present (do NOT rely on every `.md` file manually including `{brandVoiceInstructions}`, and do NOT force `DEFAULT_BRAND_VOICE` Vietnamese constraints when the caller requested English or sent no profile).
   - Forward optional `brandVoice` / `brandVoiceId` (validated & owned by `req.userInfo._id` via `BrandVoiceService`) in `controllers/ai.controller.js` for writer/planner/publisher/copilot/content-studio endpoints.
2. **Honor Frontmatter Metadata in `ExecutionFacade.execute()`**:
   - Mirror `executeStream()` by falling back to `promptDef.metadata?.temperature` and `promptDef.metadata?.maxTokens` when no explicit caller/policy override is set.
3. **Harden `PromptBuilder` & Fix Missing/Dead Assets**:
   - Add optional strict/warn check for unresolved `{placeholder}` variables in `PromptBuilder.build()` (avoid breaking legitimate `{ "key": ... }` JSON examples by matching identifier tokens `{[a-zA-Z_][a-zA-Z0-9_]*}` or escaping).
   - Isolate untrusted user variables into delimited `<user_input>` / `---` blocks in user messages rather than interpolating user strings into `system` instructions where feasible.
   - Add missing `src/ai/prompts/publisher.v1.md` or deprecate/remove `PublisherAgent` if unused; remove dead `ai/prompt/templates/*.prompts.js` and move/remove test fixtures `src/ai/prompts/writer/section/` out of production prompt root.
4. **Migrate High-Value Prompt Bypasses**:
   - Move `DiagramAgent`, `SmartPublishTasks`, and `ContentStudio` fallbacks to load templates via `promptRegistry` (preserving exact output schemas and adding `userId` to `SmartPublishTasks`), and stop `mongoAIUsage.sink.ts` from mislabeling `promptName: "custom"` as `promptVersion: "v1"`.

### Verification Plan
- Unit tests verifying `BrandVoice` profile lookup + constraint injection into final `system` prompt when explicitly supplied, and absence when omitted.
- Unit tests verifying `ExecutionFacade.execute()` reads `promptDef.metadata.temperature` and `maxTokens`.
- Smoke test script iterating every agent's `promptName` + version and asserting `promptRegistry.get(name, version)` resolves cleanly on disk (catching missing `publisher.v1.md` or future broken references).
- Unit tests confirming `DiagramAgent` and `SmartPublishTasks` record real `promptName` and `promptVersion` in telemetry.
