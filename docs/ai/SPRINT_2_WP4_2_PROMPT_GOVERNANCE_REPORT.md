# Sprint 2 — WP4.2 Prompt Governance & BrandVoice Implementation Report

**Date**: 2026-12-07  
**Status**: Complete  
**Scope**: BrandVoice integration, PromptRegistry Zod variable & metadata contracts, frontmatter propagation in `ExecutionFacade`, `PromptBuilder` safety hardening, `PublisherAgent` & legacy template deprecation, and migration of high-value PromptRegistry bypasses.

---

## 1. Before / After Architecture

| Concern | Before WP4.2 | After WP4.2 |
|---|---|---|
| **BrandVoice Propagation** | Double-broken: controllers dropped `brandVoice`, `BaseAgent` formatted `DEFAULT_BRAND_VOICE` (Vietnamese) into `{brandVoiceInstructions}` which 0/29 templates contained. | Explicit-only opt-in: `AIController` & `EditorController` forward `brandVoice` / `brandVoiceId` -> `BaseAgent` / workflows -> `ExecutionFacade` resolves ownership-checked BrandVoice and injects `<brand_voice_style priority="subordinate">` into system constraints. Unselected calls keep existing behavior intact (no implicit `DEFAULT_BRAND_VOICE`). |
| **Prompt Variable Contracts** | Missing variables silently stayed as literal `{varName}`; objects could coerce via `String(obj)`; `review` Copilot mapping mismatched `{title}`/`{content}`. | Centralized Zod & variable contract validation in [ai/prompt/contracts.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/prompt/contracts.ts) wired into `PromptRegistry` & `ExecutionFacade`, rejecting `null`/`undefined`/`NaN`/missing required vars cleanly with HTTP `400` (`PromptVariableError`) and applying documented optional defaults. |
| **Frontmatter Metadata** | `ExecutionFacade.execute()` ignored frontmatter `temperature` and `maxTokens`; invalid values and forbidden keys were unchecked. | Both `execute()` and `executeStream()` call `promptRegistry.validateMetadata()`, honoring validated `temperature` (`0..2.0`) and `maxTokens` (`1..16384`) below explicit caller overrides, rejecting invalid numbers (`PromptMetadataError` `400`), and stripping security-sensitive keys (`model`, `provider`, `allowedModels`, `timeoutMs`, `budgetCap`, etc.). |
| **PromptBuilder Safety** | Raw `{var}` regex replacement silently left missing tokens and injected unsanitized multi-line strings into system sections. | Single-pass interpolation (never re-interpolates substituted text), detects unbalanced `{}` / empty `{}` / strict `{{var}}`, neutralizes forged `# ROLE`/`# SYSTEM`/`<system>` directives inside system-section variables, and preserves legitimate Markdown & HTML inside user prompts. |
| **PromptRegistry Bypasses & Legacy Assets** | `DiagramAgent`, `SmartPublishTasks`, and Content Studio generators bypassed `PromptRegistry` (`promptName: "custom"`); `PublisherAgent` pointed to missing `publisher.v1.md`; legacy `.prompts.js` lacked deprecation notices. | `DiagramAgent`, `SmartPublishTasks`, and Content Studio (`Idea`, `Brief`, `Outline`) route through versioned `.v1.md` templates in `src/ai/prompts/`. `PublisherAgent` and 5 legacy `.prompts.js` files carry `@deprecated` notices; remaining utility/course/vision prompts are documented exceptions. `MongoAIUsageSink` logs `"unversioned"` for unversioned `"custom"` calls instead of coercing `""` to `"v1"`. |

---

## 2. BrandVoice Data Flow & Security Controls

1. **Profile Storage & Retrieval ([ai/brand-voice/brandVoice.service.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/brand-voice/brandVoice.service.ts))**:
   - Users create/list/delete profiles via `GET / POST / DELETE /ai/v1/brand-voice`.
   - `createProfile()` now validates inputs through `validateBrandVoiceProfile()` ([ai/brand-voice/types.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/brand-voice/types.ts)), rejecting control characters, newlines, template `{var}` / `{{var}}` tokens, and prompt-injection directives (`Ignore previous instructions`, `# ROLE`, `<system>`, etc.) with `400 BrandVoiceValidationError`.
2. **Ownership Enforcement (`resolveExplicitBrandVoice` / `getProfileByIdForUser`)**:
   - Returns `undefined` when neither `brandVoice` nor `brandVoiceId` is explicitly supplied (`BrandVoiceService.formatPromptInstructions(undefined)` returns `""`). **Never applies `DEFAULT_BRAND_VOICE` or forces Vietnamese implicitly.**
   - When `brandVoiceId` (or an inline `brandVoice._id` matching a Mongo ObjectId) is passed, `getProfileByIdForUser(userId, profileId)` verifies `String(doc.user) === String(userId)` — returning `403 BrandVoiceAccessError` on cross-user access or `404` if missing, and re-validates stored fields before prompt injection.
3. **Propagation Paths Covered**:
   - [controllers/ai.controller.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/controllers/ai.controller.js): `planArticle` (`PlannerAgent`), `writeArticle` (`WriterAgent`), `streamArticle` (`WriterAgent.executeStream`), `translateArticle` (`TranslatorAgent`), `oneClickPublish` (`PublisherOrchestrator` upfront validation), `generateContentStudioIdeas`, `generateContentStudioBrief`, `generateContentStudioOutline`.
   - [controllers/editor.controller.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/controllers/editor.controller.js): `handleAction` (`EditingWorkflow` -> `EditorCopilot`).
4. **System-Rule Precedence**:
   - Formatted output is wrapped in `<brand_voice_style priority="subordinate"> ... </brand_voice_style>` inside `PromptBuilder.constraint(...)` with explicit instruction that BrandVoice preferences must never override system rules, safety constraints, schemas, or target language rules.

---

## 3. PromptRegistry & Zod Variable Contracts

- Implemented in [ai/prompt/contracts.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/prompt/contracts.ts) and wired into [ai/prompt/registry.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/prompt/registry.ts):
  - `DEFAULT_PROMPT_VARIABLE_CONTRACTS` defines required variables, documented optional defaults (`additionalInstructions: ""`, `existingCategories: "General"`, etc.), and Zod schemas for all active templates (`planner`, `planner:v2`, `writer`, `translator`, `continue`, `improve`, `example`, `review`, `content-studio-*`, `diagram`, `smart-publish-*`, `internal-link`, `publisher-*`, `seo`, `metadata`, `affiliate`, `category`, `comparison-table`, `content-gap`, `faq`, `internal-links`, `social-post`, `suggest`, `image`).
  - Dynamic fallback: Any new/custom named template not listed in `DEFAULT_PROMPT_VARIABLE_CONTRACTS` automatically extracts `{varName}` placeholders from `system` + `user` and enforces them as required.
  - `serializePromptVariable()` cleanly serializes primitive arrays (`keywords`, `targetAudience`), nested objects (e.g. `plan` JSON), numbers, and booleans without ever producing `"[object Object]"`, `"undefined"`, `"null"`, or accepting functions/symbols/`NaN`.
  - Backward compatibility: `CopilotAgent` normalizes `"review"` (`articleTitle`/`currentArticle` -> `title`/`content`) so existing `review.v1.md` and `EditingWorkflow` payloads remain compatible. Legacy anonymous test stubs without `promptDef.name` retain non-strict interpolation inside `ExecutionFacade` so Sprint 1 mock harnesses remain unbroken.

---

## 4. Frontmatter Metadata Behavior

- Implemented via `validatePromptMetadata()` in [ai/prompt/contracts.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/prompt/contracts.ts) and applied in both `ExecutionFacade.execute()` and `ExecutionFacade.executeStream()` ([ai/execution/facade.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/execution/facade.ts)):
  - **Numeric Bounds**: `temperature` must be a finite number in `[0, 2.0]`; `maxTokens` must be an integer in `[1, 16384]`. Out-of-range or non-numeric values throw `400 PromptMetadataError`.
  - **Security Isolation**: Forbidden security keys (`model`, `provider`, `allowedModels`, `timeoutMs`, `budgetCap`, `maxAttempts`, `userId`, `scope`, `apiKey`, `baseUrl`, `credentials`) and unsupported keys are stripped with a warning and cannot alter execution policy.
  - **Option Precedence**: `callerOverride -> validatedPromptMetadata -> policyDefault -> configDefault`. Missing metadata preserves existing policy/config defaults cleanly.

---

## 5. PromptBuilder Safety Design

Hardened in [ai/prompt/builder.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/prompt/builder.ts):
- **Single-Pass Interpolation**: Replaces `{varName}` once; placeholder strings inside user-supplied values (e.g., code blocks containing `{extra}` or `{{var}}`) are never re-expanded.
- **Malformed Syntax Detection**: Rejects unbalanced curly braces (`{unclosed`, stray `}`), empty `{}` placeholders, and (when `rejectDoubleBraces: true` for named prompts) `{{var}}` directives.
- **Section Boundary Separation**: System-section variables pass through `sanitizeSystemVariableValue()` (neutralizing injected `# ROLE` / `# SYSTEM` / `<system>` markers and newlines), while user-section variables preserve legitimate Markdown headings, fenced code blocks, lists, and HTML tags untouched.

---

## 6. Agent, Legacy Template & Bypass Path Dispositions

### A. `PublisherAgent` Decision (`@deprecated`, Retained)
- **Evidence**: Repo-wide search confirmed zero production routes, workflows, or tests call `PublisherAgent` / `publisherAgent`; live publishing pipelines use `PublisherOrchestrator` (`ai/agent/publisher/*`) and `PublishingEngine` (`ai/workflow/publishTask.registry.ts`).
- **Action**: Added `@deprecated` JSDoc notices and runtime warning in [ai/agent/publisher.agent.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/agent/publisher.agent.ts) while keeping the export intact for compatibility.

### B. Legacy Prompt Files (`@deprecated`, Retained)
- `ai/prompt/templates/{planner,writer,image,reviewer,seo}.prompts.js`: Verified to be comment-only scaffold files with zero runtime exports and zero imports. Marked `@deprecated` pointing to `src/ai/prompts/*.v1.md` without deleting.
- `src/ai/prompts/writer/section/{v1.json,v2.md}`: Documented as `FilePromptSource` subdirectory naming example fixtures referenced in `ai/prompt/loader.ts:56`; kept intact.

### C. PromptRegistry Bypass Paths Disposition

| # | Bypass Path | Caller | Disposition & Rationale |
|---|---|---|---|
| 1 | `DiagramAgent` (`ai/agent/diagram.agent.ts`) | `AIController.generateDiagram` | **Migrated** to [src/ai/prompts/diagram.v1.md](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/src/ai/prompts/diagram.v1.md) via `aiExecutionFacade.execute()`. |
| 2 | `SmartPublishTasks` (`ai/workflow/smartPublish.tasks.ts`) | `SmartPublishWorkflow` / `SmartPublishController` | **Migrated** to [smart-publish-description.v1.md](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/src/ai/prompts/smart-publish-description.v1.md), [smart-publish-tags.v1.md](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/src/ai/prompts/smart-publish-tags.v1.md), and [smart-publish-category.v1.md](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/src/ai/prompts/smart-publish-category.v1.md); forwards `userId`. |
| 3 | `IdeaGeneratorService` (`ai/content-studio/idea-generator.ts`) | `AIController.generateContentStudioIdeas` | **Migrated** primary + fallback rendering to `content-studio-ideas.v1.md` via `promptRegistry`; propagates `brandVoice`/`brandVoiceId` and avoids fallback on `400`/`403`/`404` validation/auth errors. |
| 4 | `BriefGeneratorService` (`ai/content-studio/brief-generator.ts`) | `AIController.generateContentStudioBrief` | **Migrated** primary + fallback rendering to `content-studio-brief.v1.md`; propagates `brandVoice`/`brandVoiceId`. |
| 5 | `OutlineGeneratorService` (`ai/content-studio/outline-generator.ts`) | `AIController.generateContentStudioOutline` | **Migrated** primary + fallback rendering to `content-studio-outline.v1.md`; propagates `brandVoice`/`brandVoiceId`. |
| 6 | Course Intelligence (`ai/course-intelligence/prompts.ts`) | `courseIntelligence`, `knowledgeCheck`, `tutor`, `transcript.provider` | **Legitimate Exception**: Self-versioned (`COURSE_INTELLIGENCE_PROMPTS.version = "v1.0"`) coupled to `AIJob` SHA cache fingerprinting in `aiJob.services.js`. |
| 7 | `AIImagePlannerService` (`services/aiContentEnhancement/image-planner/imagePlanner.prompt.js`) | `enhancementPipeline` / `AIController.enhanceImages` | **Legitimate Exception**: Modular enhancement pipeline plugin with its own collocated versioned prompt definition and Zod `ImagePlanSchema`. |
| 8 | `AIMermaidPlannerService` & `AIMermaidGeneratorService` | `MermaidDiagramEnhancementPass` | **Legitimate Exception**: Enhancement pass utilities using `executeProviderWithPolicy` directly with strict Zod output contracts and explicit `promptVersion: "v1"` telemetry. |
| 9 | `contentAnalyzer.js`, `ocr.services.ts`, `aiSemanticSearch.services.js` | Utility/multimodal pipelines | **Legitimate Exception**: Single-purpose utility / binary `AIImagePart` multimodal calls where Markdown frontmatter templates add overhead without BrandVoice benefit. |

---

## 7. Files Changed

**Created**:
- [ai/prompt/contracts.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/prompt/contracts.ts)
- [src/ai/prompts/diagram.v1.md](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/src/ai/prompts/diagram.v1.md)
- [src/ai/prompts/smart-publish-description.v1.md](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/src/ai/prompts/smart-publish-description.v1.md)
- [src/ai/prompts/smart-publish-tags.v1.md](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/src/ai/prompts/smart-publish-tags.v1.md)
- [src/ai/prompts/smart-publish-category.v1.md](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/src/ai/prompts/smart-publish-category.v1.md)
- [tests/wp42PromptGovernance.test.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/tests/wp42PromptGovernance.test.js)

**Modified**:
- [ai/brand-voice/types.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/brand-voice/types.ts), [ai/brand-voice/brandVoice.service.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/brand-voice/brandVoice.service.ts)
- [ai/prompt/registry.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/prompt/registry.ts), [ai/prompt/builder.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/prompt/builder.ts), [ai/prompt/index.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/prompt/index.ts), [ai/index.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/index.ts)
- [ai/prompt/templates/planner.prompts.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/prompt/templates/planner.prompts.js), [writer.prompts.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/prompt/templates/writer.prompts.js), [image.prompts.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/prompt/templates/image.prompts.js), [reviewer.prompts.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/prompt/templates/reviewer.prompts.js), [seo.prompts.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/prompt/templates/seo.prompts.js)
- [ai/execution/facade.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/execution/facade.ts), [ai/usage/sink/mongoAIUsage.sink.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/usage/sink/mongoAIUsage.sink.ts)
- [ai/agent/types.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/agent/types.ts), [ai/agent/base.agent.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/agent/base.agent.ts), [ai/agent/copilot.agent.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/agent/copilot.agent.ts), [ai/agent/diagram.agent.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/agent/diagram.agent.ts), [ai/agent/publisher.agent.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/agent/publisher.agent.ts)
- [ai/publisher/publisherOrchestrator.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/publisher/publisherOrchestrator.ts), [ai/workflow/smartPublish.tasks.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/workflow/smartPublish.tasks.ts), [ai/workflow/smartPublish.workflow.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/workflow/smartPublish.workflow.ts)
- [ai/content-studio/idea-generator.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/content-studio/idea-generator.ts), [brief-generator.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/content-studio/brief-generator.ts), [outline-generator.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/content-studio/outline-generator.ts)
- [controllers/ai.controller.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/controllers/ai.controller.js), [controllers/editor.controller.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/controllers/editor.controller.js)
- [tests/wp2RuntimeCrashFixes.test.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/tests/wp2RuntimeCrashFixes.test.js) *(updated `T5.2` mock harness to resolve `req.promptName` via `promptRegistry`)*

---

## 8. Remaining Risks & Limitations

1. **In-Memory `PromptVersionManager` State**: Active version overrides set at runtime in `PromptRegistry` / `PromptVersionManager` still reset to `"v1"` across server restarts (persisting prompt version pins in MongoDB was intentionally omitted per Sprint 2 minimal scope).
2. **`validateSimpleYaml` Parser Limitations ([ai/prompt/loader.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/prompt/loader.ts))**: Existing lightweight YAML frontmatter parser supports flat keys, multiline scalars (`|`, `>`), and one `metadata:` nesting block; deeply nested YAML objects are unsupported.
3. **Frontend BrandVoice Forwarding Coverage**: Frontend `AIPublisherCard.tsx` already sends `brandVoice` on publisher endpoints; wiring optional BrandVoice selectors into Editor Copilot or Content Studio UI components remains a future UI enhancement outside WP4.2 backend scope.
