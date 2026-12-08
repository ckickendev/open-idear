# Sprint 2 Architecture Audit — OpenIdear AI Content Engine

**Audit Date**: 2026-12-07  
**Mode**: Read-Only Technical Audit (zero application source changes, zero database/config modifications)  
**Repositories Audited**:
- Backend: `/Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be` (Express 4, Mongoose 8, `ts-node/register`)
- Frontend: `/Users/mac/Documents/workspace/workspace_coding/open-trash-tech` (Next.js 15 App Router, React 19, Tailwind CSS v4, TipTap v3)

---

## 1. Executive Summary & Readiness Verdict

**Overall Sprint 2 Readiness Verdict**: **CONDITIONAL GO**

Sprint 1 security, runtime, retry, per-user rate-limiting, concurrency-limiting, and secondary-path hardening controls (WP1–WP3.4) are complete and verified as the stable execution foundation (backend reports 96/96 passing tests and frontend passes `npx tsc --noEmit --skipLibCheck`). No new infrastructure (Redis, queues, separate AI services, or database schema migrations) is required for Sprint 2.

However, our read-only trace of WP4.1 (Content Inventory), WP4.2 (Prompt Governance), and WP4.3 (Studio → Editor Handoff) uncovered **P0/P1 functional defects, data-loss bugs, and authorization/leakage gaps** that must be sequenced cleanly:

1. **WP4.1 — Content Inventory (`CONDITIONAL GO`)**: `ContentInventoryService` queries non-existent fields (`isPublished`, `status`, `isDeleted`), returns 0 real posts, and silently falls back to 7 hardcoded fake PC hardware articles and fabricated slugs. In addition, `SearchPostTool` (`requiredRole: "public"`) leaks unpublished drafts across users and uses unescaped regexes (ReDoS risk). Existing `Post` indexes already cover `{ published: 1, del_flag: 1, createdAt: -1 }`, so **no DB migration is needed**.
2. **WP4.2 — Prompt Governance (`CONDITIONAL GO`)**: `BrandVoice` is double-broken end-to-end (backend controllers never forward `brandVoice`, and 0/29 prompt templates contain `{brandVoiceInstructions}`). Nine AI paths bypass `PromptRegistry` (`src/ai/prompts/`), `ExecutionFacade.execute()` ignores frontmatter `temperature`/`maxTokens`, `PublisherAgent` points to a missing `"publisher"` template, and `PromptBuilder` performs raw `{var}` interpolation without missing-key checks or injection boundaries.
3. **WP4.3 — Studio → Editor Handoff (`CONDITIONAL GO`)**: Rich formatting is silently destroyed on reload because `EditorShell.tsx` `getCurrentArticleMarkdown()` strips HTML tags via regex during autosave (`PATCH /post/update`), `PostService.updatePost()` persists that lossy `markdown`, and `resolvePostEditorContent()` prefers `post.markdown` over `post.content` on reload. Meanwhile, `PostController.create()` drops cover `image`, `PostService.addPost()` drops `markdown`/`image`, `useContentStudio.ts` omits `aiContext`/`seo` and sends only the intro for `text`, `oneClickPublish()` skips `PostTranslation`, `ArticleVersionService` mutates only parent `Post`, and `PostController.changePublicManager` / `restorePost` lack ownership checks.
4. **Human-in-the-Loop Publishing Invariant**: **VERIFIED SAFE across all AI generation paths**. No AI workflow or Studio endpoint automatically sets `published: true`.

---

## 2. Sprint 1 Baseline (Must Be Preserved Untouched)

The following approved Sprint 1 architecture must not be refactored or bypassed during Sprint 2:
- **WP1 & WP2**: Auth context fixes (`req.userInfo._id`), sanitized errors (`utils/sanitizeError.js`), input validation (`utils/aiInputValidation.js`), and controller/service contract fixes.
- **WP3.2 (`ai/execution/retryPolicy.ts`)**: Single authoritative retry/failover/timeout policy (`executeWithRetryPolicy`, `executeProviderWithPolicy`).
- **WP3.3 (`middlewares/aiRateLimit.middleware.js`)**: Per-user workload rate limiting (`aiTextLimiter`, `aiStreamLimiter`, `aiContentStudioLimiter`, etc.).
- **WP3.4 (`ai/execution/concurrencyLimiter.ts` + `ai/execution/facade.ts` + `ai/content-studio/*`)**: Bounded global + per-user concurrency permits across synchronous, streaming, direct-provider, and Content Studio fallback paths, plus `AbortSignal` propagation.

---

## 3. Cross-Cutting Findings Across WP4.1, WP4.2, WP4.3

| Area | Severity | Verified Finding | Primary Location |
|---|---|---|---|
| **WP4.1** | **P0** | `SearchPostTool` (`requiredRole: "public"`) queries `{ del_flag: 0 }` without `published: true` (leaks unpublished drafts across users) and uses raw unescaped regex. | `open-trash-tech-be/ai/tool/builtin/index.ts:59-71` |
| **WP4.1** | **P0** | `ContentInventoryService.inspectInventory()` queries non-existent `isDeleted`, `isPublished`, `status` → always 0 real posts; substitutes 7 fake hardware articles & fake slugs. | `open-trash-tech-be/ai/content-studio/content-inventory.service.ts:49-56, 120-290, 387-437` |
| **WP4.1** | **P1** | `InternalLinkAgent` omits `del_flag: 0` (suggests deleted posts) and reads raw `tag` ObjectIds without `.populate("tags")`. | `open-trash-tech-be/ai/agent/internalLink.agent.ts:50-58` |
| **WP4.1** | **P2** | `PostService.getLastestPostByUser()` queries `{ userId }` (non-existent field; always `[]`); `getPostByUser()` omits `del_flag: 0`. | `open-trash-tech-be/services/post.services.js:23-26, 34` |
| **WP4.2** | **P1** | `BrandVoice` double-broken: `AIController` never forwards `brandVoice`; 0/29 templates in `src/ai/prompts/` reference `{brandVoiceInstructions}` injected by `BaseAgent`. | `open-trash-tech-be/ai/agent/base.agent.ts:50-56, 116-122`; `open-trash-tech-be/src/ai/prompts/` |
| **WP4.2** | **P1** | `PublisherAgent` references `promptName = "publisher"`, which does not exist in `src/ai/prompts/` (crashes if called). | `open-trash-tech-be/ai/agent/publisher.agent.ts:32` |
| **WP4.2** | **P1** | `ExecutionFacade.execute()` ignores frontmatter `metadata.temperature` and `metadata.maxTokens` (unlike `executeStream()`). | `open-trash-tech-be/ai/execution/facade.ts:117-123` vs `224-235` |
| **WP4.2** | **P1** | 9 AI modules bypass `PromptRegistry` with hardcoded prompts; telemetry records `promptName: "custom"`, `promptVersion: ""`. | `diagram.agent.ts`, `smartPublish.tasks.ts`, `ai/content-studio/*-generator.ts`, `ai/course-intelligence/prompts.ts`, `services/aiContentEnhancement/*`, `services/ocr.services.ts`, `services/aiSemanticSearch.services.js` |
| **WP4.2** | **P2** | `PromptBuilder._interpolate()` silently keeps unresolved `{var}` placeholders and injects unescaped user values into `system` prompts. | `open-trash-tech-be/ai/prompt/builder.ts:129-150` |
| **WP4.3** | **P0** | Autosave + Reload corruption loop: `getCurrentArticleMarkdown()` strips rich HTML via `.replace(/<[^>]+>/g, "")`; `updatePost()` saves it as `markdown`; `resolvePostEditorContent()` prefers `markdown` over `content` on reload, destroying formatting/links/code/tables/embeds. | `open-trash-tech/src/features/editor/components/EditorShell.tsx:476-511, 652-694`; `open-trash-tech-be/services/post.services.js:711-729` |
| **WP4.3** | **P0** | `PostController.create()` drops cover `image`; `PostService.addPost()` drops `markdown`, cover `image`, and parent `description`. Cover only survives first load via `sessionStorage`/`localStorage` and vanishes on refresh after `clearStudioDraft()`. | `open-trash-tech-be/controllers/post.controller.js:186-209`; `open-trash-tech-be/services/post.services.js:334-381`; `EditorShell.tsx:775-784, 860` |
| **WP4.3** | **P1** | **Authorization gaps**: `PostController.changePublicManager` and `PostController.restorePost` use `AuthMiddleware` without checking `post.author === req.userInfo._id` or admin `role === 1`. | `open-trash-tech-be/controllers/post.controller.js:238-242, 287-297, 391, 395` |
| **WP4.3** | **P1** | Bilingual drift: `oneClickPublish()` creates `Post` without `PostTranslation`; `ArticleVersionService.createNewVersion()` / `rollbackVersion()` update parent `Post` without updating `PostTranslation`. | `open-trash-tech-be/controllers/ai.controller.js:1035-1050`; `open-trash-tech-be/services/articleVersion.services.js:290-298, 372-379` |
| **WP4.3** | **P1** | `publishingApi.publishPost()` calls non-existent `PUT /api/posts/${id}` (live `usePublishPost` uses `POST /post/public`). | `open-trash-tech/src/features/editor/api/publishing.api.ts:28-33` |
| **WP4.3** | **P2** | `useContentStudio.ts` writes `content_studio_draft` to global `localStorage` even when DB draft succeeded (cross-tab collision), has no double-click idempotency, sends `text: currentOutline.introduction` (skewing `readtime`), and drops `aiContext`/`seo`. | `open-trash-tech/src/features/content-studio/hooks/useContentStudio.ts:917-965` |

---

## 4. Verification of Human-in-the-Loop Publishing Invariant

We audited every occurrence of `published: true` / `published = true` across backend `ai/`, `controllers/`, `services/`, and `models/`, as well as frontend Studio/Editor flows:
- `useContentStudio.ts:928` explicitly passes `published: false`.
- `PostService.addPost()` (`services/post.services.js:343, 378`) hardcodes `published: false` on both `Post` and `PostTranslation`.
- `AIController.oneClickPublish()` (`controllers/ai.controller.js:1045`) hardcodes `published: false`.
- `SmartPublishWorkflow` and `PublishingEngine` produce advisory suggestions only and never mutate `published`.
- **Exception / Caveat**: `PublishingScheduler` (`ai/workflow/publishingScheduler.ts`) is an in-memory `Map` mock containing `publishImmediately()` and `checkAndReleaseScheduledPosts()`. While not currently wired to MongoDB `Post`, it must not be connected to background auto-publishing without explicit author-initiated scheduling consent. Meanwhile, manual human status toggles in `PostController.changePublicManager` lack ownership checks (flagged as P1 security).

---

## 5. Companion Audit Reports

- WP4.1 Deep Dive: [SPRINT_2_WP4_1_CONTENT_INVENTORY_AUDIT.md](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/docs/ai/SPRINT_2_WP4_1_CONTENT_INVENTORY_AUDIT.md)
- WP4.2 Deep Dive: [SPRINT_2_WP4_2_PROMPT_GOVERNANCE_AUDIT.md](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/docs/ai/SPRINT_2_WP4_2_PROMPT_GOVERNANCE_AUDIT.md)
- WP4.3 Deep Dive: [SPRINT_2_WP4_3_STUDIO_EDITOR_AUDIT.md](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/docs/ai/SPRINT_2_WP4_3_STUDIO_EDITOR_AUDIT.md)
- Implementation Roadmap: [SPRINT_2_IMPLEMENTATION_ROADMAP.md](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech/docs/ai/SPRINT_2_IMPLEMENTATION_ROADMAP.md)
