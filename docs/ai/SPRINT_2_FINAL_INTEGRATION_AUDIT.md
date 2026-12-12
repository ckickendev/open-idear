# OpenIdear — Sprint 2 Final Integration Audit

**Audit Date**: 2026-12-07  
**Audit Mode**: Strictly READ-ONLY (zero source, test, package, `.env`, database, or infrastructure modifications)  
**Repositories Audited**:
- Backend: `/Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be` (branch `develop`, HEAD `b6be018e870d35affeb85c91eb8250ccbabeb02f`)
- Frontend: `/Users/mac/Documents/workspace/workspace_coding/open-trash-tech` (branch `develop`, HEAD `b445312d1045032a476852e4faf5a7f9b1a78efd`)

---

## 1. Executive Summary

All individual Sprint 1 and Sprint 2 automated test suites pass (**16/16 backend suites — 167/167 assertions**; **5/5 frontend suites — 42/42 assertions**; **`npx tsc --noEmit --skipLibCheck` exit 0**). Within their respective boundaries, WP4.1 (Content Inventory & SearchPostTool hardening), WP4.2 (Prompt Governance, Zod contracts, `PromptBuilder` single-pass safety, & explicit-only `BrandVoice`), and WP4.3 (Studio → Editor payload contract, `AutoSaveQueueController`, `PostTranslation` creation, & `ArticleVersionService` deduplication/rollback) are cleanly implemented and preserve all Sprint 1 retry, per-user rate-limit, and concurrency controls.

However, **end-to-end cross-boundary source inspection uncovered 2 P0 security vulnerabilities and 3 P1 integration/lifecycle defects** that unit tests missed because each test suite exercised individual layers in isolation:

1. **`S2-INT-01` (P0 / FAIL — Stored XSS)**: Neither backend (`open-trash-tech-be`) nor frontend (`open-trash-tech`) sanitizes stored HTML before rendering via `dangerouslySetInnerHTML` in `HtmlRenderer.tsx`, `HTMLRenderer.tsx`, `ArticleRenderer.tsx`, and `VersionDiffViewer.tsx`. `articleContract.isRichHtmlContent()` is a classifier, not a sanitizer.
2. **`S2-INT-02` (P0 / FAIL — Unauthenticated Private Draft & `aiContext` Exposure)**: Legacy public routes `GET /post`, `GET /post/getPostByID/:id`, `GET /post/getPostByAuthorId`, `GET /articles/:slug/history`, and `GET /articles/:slug/version/:version` lack authentication/publication guards, exposing unpublished drafts (`published: false`), soft-deleted posts (`del_flag: 1`), `author.email`, and (on `getAll`, `getPostByUser`, `getTop10IdeasMonth`) raw `aiContext`.
3. **`S2-INT-03` (P1 / FAIL — Content Studio Outline Contract Deadlock)**: `AIController.generateContentStudioOutline` validates `contentBrief.targetAudience` with `validateRequiredString()` (requiring a `string`), while frontend `ContentBrief` and backend `ContentBriefSchema` require `string[]`. Every live Step 3 outline request fails with HTTP `400` and silently falls back to hardcoded client boilerplate.
4. **`S2-INT-04` (P1 / FAIL — Public Reader Ignores Edited TipTap HTML for `blocks-v1` Posts)**: Content Studio and `oneClickPublish` drafts save `contentVersion: "blocks-v1"` alongside initial `blocks`. Editor autosave updates `post.content` (HTML) without updating `blocks` or switching `contentVersion` to `"html-v1"`. Upon publishing, `ArticleRenderer.tsx` sees `contentVersion === "blocks-v1"` and renders the stale unedited initial AI `blocks`, discarding all human TipTap edits on `/post/[slug]` and `/vi/post/[slug]`.
5. **`S2-INT-05` (P1 / FAIL — Bilingual Unpublished Default-Locale Leak in `getPostBySlug`)**: Publishing a secondary locale (`vi`) sets aggregate `Post.published = true` while `PostTranslation[en].published` remains `false`; `getPostBySlug()` falls back to root `Post.findOne({ slug, published: true })` and serves the unpublished default-locale draft publicly.

### Final Decisions
- **Sprint 2 Production Integration**: **NO-GO** (pending resolution of `S2-INT-01` through `S2-INT-05`).
- **Sprint 3 Readiness**: **NO-GO** (blocked until `S2-INT-01` through `S2-INT-05` are fixed in a focused pre-Sprint-3 remediation pass; no schema migrations or new infrastructure are needed).

---

## 2. Repository Baseline & Inspected Artifacts

### 2.1 Git Baseline
- **`open-trash-tech` (Frontend)**:
  - Branch: `develop` | Commit: `b445312d1045032a476852e4faf5a7f9b1a78efd`
  - Modified tracked files at audit start: 7 (`useAutoSave.ts`, `autosave.types.ts`, `ArticleWritingProgress.tsx`, `useContentStudio.ts`, `publishing.api.ts`, `EditorShell.tsx`, `post.api.ts`; `296 insertions, 267 deletions`).
  - Untracked files: `docs/ai/SPRINT_1_*.md`, `docs/ai/SPRINT_2_*.md`, `src/features/editor/utils/studioHandoff.ts`, `src/features/editor/__tests__/wp43StudioEditorHandoff.test.ts`.
- **`open-trash-tech-be` (Backend)**:
  - Branch: `develop` | Commit: `b6be018e870d35affeb85c91eb8250ccbabeb02f`
  - Modified tracked files at audit start: 63 (`3525 insertions, 1965 deletions`).
  - Untracked files: Sprint 1 & Sprint 2 modules (`concurrencyLimiter.ts`, `retryPolicy.ts`, `ai/prompt/contracts.ts`, `middlewares/aiRateLimit.middleware.js`, `utils/aiInputValidation.js`, `utils/articleContract.js`, `src/ai/prompts/{diagram,smart-publish-*}.v1.md`, `tests/wp*.test.js`).

### 2.2 Sprint 2 Reports Inspected
All requested reports were located in `open-trash-tech/docs/ai/` and cross-checked against live source code:
- `SPRINT_2_ARCHITECTURE_AUDIT.md` — Available & inspected
- `SPRINT_2_WP4_1_CONTENT_INVENTORY_AUDIT.md` — Available & inspected (plus `SPRINT_2_WP4_1A_*` and `SPRINT_2_WP4_1B_*`)
- `SPRINT_2_WP4_2_PROMPT_GOVERNANCE_REPORT.md` — Available & inspected
- `SPRINT_2_WP4_2_PROMPT_GOVERNANCE_TEST_REPORT.md` — Available & inspected
- `SPRINT_2_WP4_3_STUDIO_EDITOR_IMPLEMENTATION_REPORT.md` — Available & inspected
- `SPRINT_2_WP4_3_STUDIO_EDITOR_TEST_REPORT.md` — Available & inspected

---

## 3. End-to-End Architecture & Failure Boundary Diagram

```mermaid
flowchart TD
  CS["Content Studio UI (useContentStudio.ts)"] -->|"1. Ideas / Brief (PASS)"| AIC["AIController (/ai/v1/content-studio/*)"]
  CS -->|"2. Outline targetAudience: string[] (FAIL: S2-INT-03 400)"| AIC
  AIC -->|"PromptRegistry + Zod + BrandVoice"| EF["ExecutionFacade -> GeminiProvider"]
  CS -->|"3. Writer Stream (/ai/v1/writer/stream)"| EF
  CS -->|"4. buildStudioDraftPayload (published:false, blocks-v1)"| PC["PostController.create -> PostService.addPost"]
  PC -->|"Writes Post + PostTranslation"| DB[("MongoDB: Post / PostTranslation / ArticleVersion")]
  DB -->|"5. getPostToEdit (Owner/Admin PASS)"| ES["EditorShell + TipTap + AutoSaveQueueController"]
  ES -->|"6. PATCH /post/update (updates content HTML; leaves old blocks-v1)"| DB
  ES -->|"7. POST /post/public (Human Approval PASS)"| DB
  DB -->|"8a. Public Reader /post/[slug] (FAIL: S2-INT-04 renders stale blocks)"| AR["ArticleRenderer / HtmlRenderer"]
  AR -->|"8b. dangerouslySetInnerHTML (FAIL: S2-INT-01 no HTML sanitizer)"| VIS["Public Browser DOM"]
  DB -->|"8c. Unauthenticated GET /post, /getPostByID, /articles/:slug/version (FAIL: S2-INT-02)"| EXT["Unauthenticated Caller"]
```

---

## 4. Integration Audits A–H

### Audit A — Authentication and Ownership

| # | Lifecycle Stage | Endpoint / Service | Verdict | Evidence |
|---|---|---|---|---|
| 1 | Content Studio generation | `POST /ai/v1/content-studio/{ideas,brief,outline,intelligence}` (`controllers/ai.controller.js:1748-1755`) | **PASS** | Protected by `AuthMiddleware` + `aiContentStudioLimiter`; uses `req.userInfo._id.toString()`. |
| 2 | BrandVoice retrieval & selection | `GET/POST/DELETE /ai/v1/brand-voice`, `BrandVoiceService.resolveExplicitBrandVoice` (`ai/brand-voice/brandVoice.service.ts:57-136`) | **PASS** | Protected by `AuthMiddleware`; `getProfileByIdForUser` verifies `doc.user === userId` (throws `403 BrandVoiceAccessError` on cross-user `brandVoiceId` or inline `brandVoice._id`). |
| 3 | Prompt execution | `ExecutionFacade.execute` / `executeStream` (`ai/execution/facade.ts:84-205, 215-320`) | **PASS** | Propagates verified `userId` to BrandVoice ownership check, concurrency limiter, and telemetry. |
| 4 | Editor initialization | `GET /post/getPostToEdit` (`controllers/post.controller.js:42-59, 482`) | **PASS** | `AuthMiddleware` + `hasPostOwnershipOrAdmin(post, req.userInfo)` (`401`/`403`/`404`). |
| 5 | Draft creation | `POST /post/create` (`controllers/post.controller.js:206-259, 500`) | **PASS** | `LoginMiddleware` + `AuthMiddleware`; hardcodes `author: req.userInfo._id` and `published: false` (ignores spoofed `req.body.author` and `req.body.published`). |
| 6 | Draft updates & Autosave | `PATCH /post/update` (`controllers/post.controller.js:383-427, 508`) | **PASS** | `AuthMiddleware` + `hasPostOwnershipOrAdmin`; strict field allowlist strips `author`, `published`, `del_flag`. |
| 7 | Article version create & restore | `POST /articles/:id/version`, `PATCH /articles/:id/rollback/:version` (`controllers/article.controller.js:62-128`) | **PASS** | `AuthMiddleware`; `assertCanModifyArticle` verifies owner or `isAdminUser({ role: req.userInfo.role })`. |
| 8 | Publishing & Status Toggle | `POST /post/public`, `PATCH /post/changePublicManager` (`controllers/post.controller.js:333-381`) | **PASS** | `AuthMiddleware` + `hasPostOwnershipOrAdmin` verified from DB `User.role` in `AuthMiddleware` (`middlewares/auth.middleware.js:40, 55-58`). *(Minor P3 note: `/api/publishing/task`, `/api/smart-publish/fill`, and `verifyPostOwnership` reject verified admins with 403; see `S2-INT-10`.)* |
| 9 | Public article & version retrieval | `GET /post`, `GET /post/getPostByID/:id`, `GET /post/getPostByAuthorId`, `GET /articles/:slug/{history,version/:version}` | **FAIL** | **See `S2-INT-02` (P0)** and **`S2-INT-05` (P1)**: unauthenticated access to unpublished private drafts (`published: false`), trash posts (`del_flag: 1`), `author.email`, and `aiContext`. |

---

### Audit B — Prompt Governance to Content Studio

- **Prompt Resolution & Zod Variable Validation (`PASS`)**: `PromptRegistry` (`ai/prompt/registry.ts:54-98`) resolves active versions (`v1`, or explicit `writer` `v2` for streaming) and validates inputs via `validateAndNormalizePromptVariables()` (`ai/prompt/contracts.ts:194-490`). Required variables, documented optional defaults, and clean JSON/array serialization prevent `"[object Object]"`, `"undefined"`, or `"null"` coercion.
- **Frontmatter & Security Isolation (`PASS`)**: Both `ExecutionFacade.execute()` (`facade.ts:88, 155-170`) and `executeStream()` (`facade.ts:260, 293-307`) validate `temperature` (`[0, 2.0]`) and `maxTokens` (`[1, 16384]`), honor `callerOverride -> frontmatter -> policy -> config`, and strip forbidden keys (`model`, `provider`, `allowedModels`, `timeoutMs`, `budgetCap`, `apiKey`, etc.).
- **Explicit-Only BrandVoice (`PASS`)**: `BrandVoiceService.resolveExplicitBrandVoice()` returns `undefined` unless `brandVoice` or `brandVoiceId` is explicitly supplied; `DEFAULT_BRAND_VOICE` (Vietnamese) is never implicitly injected (`facade.ts:69-78, 248-255`). Subordinate `<brand_voice_style priority="subordinate">` tags enforce system-rule precedence.
- **Template Injection & Single-Pass Safety (`PASS`)**: `PromptBuilder.build()` (`ai/prompt/builder.ts:181-265`) performs single-pass regex replacement (never re-expanding `{var}` inside user values), rejects unbalanced `{}` / empty `{}` / `{{var}}`, neutralizes forged `# ROLE` / `# SYSTEM` / `<system>` lines in system variables, and preserves Markdown/HTML in user prompts.
- **Sprint 1 Governance Preservation (`PASS`)**: Retry policy (`executeProviderWithPolicy`), per-user workload rate limits (`aiContentStudioLimiter`, `aiTextLimiter`, `aiImageGenLimiter`), concurrency permits (`aiConcurrencyLimiter`), `AbortSignal`, and `isNonFallbackError()` checks in `idea-generator.ts`, `brief-generator.ts`, and `outline-generator.ts` remain intact. Documented `PromptRegistry` exceptions (`course-intelligence`, `imagePlanner`, `AIMermaid*`, `contentAnalyzer`, `ocr`, `aiSemanticSearch`) remain governed by `executeProviderWithPolicy` / concurrency limits.
- **Content Studio Controller → Outline Service Handoff (`FAIL`)**: **See `S2-INT-03` (P1)** — `AIController.generateContentStudioOutline` (`controllers/ai.controller.js:1673`) calls `validateRequiredString(contentBrief.targetAudience, ...)` on an array (`string[]`), rejecting 100% of valid frontend requests before `OutlineGeneratorService` or `PromptRegistry` is reached.

---

### Audit C — Content Studio to Editor

Tracing `useContentStudio.ts` → `buildStudioDraftPayload()` → `POST /post/create` → `PostController.create` → `PostService.addPost` → `GET /post/getPostToEdit` → `EditorShell.tsx`:
- **Full Article & Metadata Preservation (`PASS`)**:
  - `useContentStudio.ts:871, 908-923` converts full streamed Markdown (`articleMarkdown`) via `toEditorHtml(articleMarkdown)` and invokes `buildStudioDraftPayload()` (`src/features/editor/utils/studioHandoff.ts:210-285`).
  - Full plain text is computed via `stripHtmlToPlainText(input.editorHtml || input.articleMarkdown)` (`studioHandoff.ts:213`), fixing the prior bug where only `outline.introduction` was sent as `text`.
  - Preserves `title`, `content` (rich HTML), `markdown` (full Markdown), `blocks` (`blocks-v1`), `description` (160-char intro summary), `category`, `tags`, `hero` (`{ title, subtitle, image: { src, alt } }`), `seo` (`metaTitle`, `metaDescription`, `keywords`), and sanitized `aiContext` (`plannerOutput` with `topic`, `ideaTitle`, `hook`, `contentType`, `targetAudience`, `searchIntent`, `brief` [including `tone`, `objective`, `length`], `outline` [full `introduction`, `sections`, `conclusion`], `writerOutput`, `generation.generatedAt`).
- **Human-in-the-Loop Draft Invariant (`PASS`)**: `buildStudioDraftPayload` sets `published: false`, `PostService.addPost` hardcodes `published: false` on both `Post` and `PostTranslation` (`services/post.services.js:391, 421`), and `AIController.oneClickPublish` hardcodes `published: false` (`controllers/ai.controller.js:1094, 1126`).
- **Frontend Error Masking Warning (`WARNING`)**: **See `S2-INT-08` (P2)** — `contentStudioApi.ts` catches 4xx/429/503 errors on ideas/brief/outline calls and substitutes client-side mock data (including the 7 fabricated PC hardware articles removed from backend in WP4.1B).

---

### Audit D — Rich Content Integrity & HTML Sanitization Boundary

- **Canonical Editor Precedence (`PASS`)**:
  - `resolvePostEditorContent()` (`src/features/editor/utils/studioHandoff.ts:105-162`) checks `isRichHtmlContent(post.content)` **first**, falling back to `post.markdown` and `post.blocks` only when `post.content` is empty or non-HTML.
  - `EditorShell.tsx:517-538` no longer runs lossy regex HTML-to-Markdown stripping during autosave, and `PostService.updatePost` (`services/post.services.js:787-799`) no longer overwrites `blocks` from stripped text when `isRichHtmlContent(post.content)` is true.
  - `ArticleVersionService` (`services/articleVersion.services.js:354, 486, 505`) preserves `html` verbatim across snapshot creation and rollback.
- **Supported TipTap Constructs (`WARNING`)**:
  - Headings (`h1`–`h6`), paragraphs, bold/italic/underline/strike, bullet/ordered lists, links, images (`data-media-id`), blockquotes, code blocks, and custom atomic NodeViews (`imagePlaceholder`, `productEmbed`) round-trip cleanly through TipTap and MongoDB.
  - **Table Gap (`S2-INT-06`, P2)**: `@tiptap/starter-kit` v3.0.3 does not bundle `@tiptap/extension-table`, and no table extension is registered in `src/features/editor/extensions/index.ts`. Loading `<table>` HTML into TipTap drops table tags and flattens cell text into paragraphs upon the next editor save.
- **Public Reader `blocks-v1` vs `content` Desynchronization (`FAIL`)**: **See `S2-INT-04` (P1)** — `ArticleRenderer.tsx:278-288` renders stale initial `blocks` instead of edited `post.content` HTML whenever `contentVersion === "blocks-v1"` and `blocks.length > 0`.
- **HTML Sanitization & Stored XSS Security Check (`FAIL`)**: **See `S2-INT-01` (P0)** — Zero HTML sanitization exists on write or before `dangerouslySetInnerHTML` in `HtmlRenderer.tsx:267`, `HTMLRenderer.tsx:31-34`, `ArticleRenderer.tsx:125, 162, 193, 211`, and `VersionDiffViewer.tsx:212`.

---

### Audit E — Autosave and Concurrency

- **Single-Tab Frontend Guarantees (`PASS`)**:
  - `useAutoSave.ts` debounces dirty changes (`3000ms` default) and registers a `beforeunload` listener while `status === "unsaved" || status === "saving"`.
  - `AutoSaveQueueController` (`studioHandoff.ts:321-510`) enforces single-flight request execution (`inFlightPromise`), coalesces concurrent edits into a single follow-up save (`pendingResave`, promoting manual save over background autosave), uses a monotonic `latestSeq` counter to discard out-of-order responses, prevents duplicate `POST /post/create` requests when `postId` is initially `null`, and skips empty-title saves safely.
  - `EditorShell.tsx:890-894` flushes dirty autosaves before locale tab switching and tracks `hasUserEditedRef` (`L420, 711`) so delayed hydration does not overwrite active typing.
  - Scoped offline fallback tokens (`content_studio_draft_<token>`) prevent cross-tab `localStorage` collisions when DB creation succeeds (`useContentStudio.ts:942-969`).
- **Backend & Multi-Tab / Multi-Device Limitations (`WARNING` — `S2-INT-09`, P2)**:
  - In-app Next.js client router transitions (`router.push`) do not trigger browser `beforeunload`; only `handleSelectLocale` explicitly flushes `autoSave.save()` before navigation.
  - Backend `PostService.updatePost()` performs an unconditional `$set` without optimistic concurrency (`expectedUpdatedAt` / `__v` / version check). Two browser tabs or devices editing the same `(postId, locale)` follow **last-write-wins**, meaning a delayed save in Tab A can silently overwrite newer content saved in Tab B.

---

### Audit F — Post and PostTranslation Consistency

- **Schema & Locale Alignment (`PASS`)**: `PostTranslation` (`models/postTranslation.schema.js:173-174`) enforces unique compound indexes `{ postId: 1, locale: 1 }` and `{ locale: 1, slug: 1 }`. `addPost`, `updatePost`, `publicPost`, and `oneClickPublish` maintain `defaultLocale`, `$addToSet: { availableLocales }`, and `{ upsert: true }` by `{ postId, locale }` (preventing duplicate translation records).
- **Compensating Cleanup Safety (`PASS`)**: `PostService.addPost` (`services/post.services.js:426-428`) and `AIController.oneClickPublish` (`controllers/ai.controller.js:1132-1137`) only delete newly allocated `ObjectId` documents created within the same request invocation — they cannot delete pre-existing valid records.
- **Non-Transactional Multi-Document Writes (`WARNING` — `S2-INT-07`, P2)**: Although `aiQueue.services.js` and `shopOrder.services.js` use `mongoose.startSession()` + `withTransaction()`, `PostService` (`addPost`, `updatePost`, `publicPost`, `updateStatusPost`) and `AIController.oneClickPublish` execute sequential multi-collection writes without MongoDB transactions. Mid-flight failure in `updatePost` or `publicPost` after `PostTranslation.findOneAndUpdate` leaves `PostTranslation` updated while parent `Post` remains stale.
- **Bilingual Default-Locale Draft Leak (`FAIL` — `S2-INT-05`, P1)**: When non-default locale `vi` is published (`Post.published = true`) while default locale `en` remains unpublished (`PostTranslation[en].published = false`), `getPostBySlug()` (`services/post.services.js:561`) falls back to root `Post` and serves the unpublished `en` draft.

---

### Audit G — Article Versioning

- **Snapshot Integrity, Deduplication, Collision Retry & Ownership (`PASS`)**:
  - `ensureInitialVersion()` (`services/articleVersion.services.js:158`) uses `baselineTrans?.markdown ?? post.markdown ?? ""` (fixing the old `post.text` bug) and preserves `html`.
  - `createNewVersion()` (`L326-349`) deduplicates consecutive identical `(html, markdown, blocks)` snapshots (`deduplicated: true`) and retries `11000` unique index collisions up to 3 attempts (`L356-385`).
  - `assertCanModifyArticle()` (`L54-68`) enforces post owner or verified `isAdminUser`.
  - `rollbackVersion()` (`L461-548`) appends a new immutable version, syncs both `Post` and existing `PostTranslation`, and **never alters `published`**.
- **Public Exposure of Draft Versions (`FAIL` — `S2-INT-02`, P0)**: `GET /articles/:slug/history` and `GET /articles/:slug/version/:version` do not check `post.published === true` or `post.del_flag === 0` and execute DB writes (`ensureInitialVersion`) during unauthenticated `GET` requests.
- **Non-Transactional Rollback, Empty `html` Required Validator & Locale Sharing (`WARNING` — `S2-INT-07`, P2)**:
  1. `rollbackVersion` writes `ArticleVersion.create`, `post.save()`, and `syncExistingTranslation()` without a transaction.
  2. `articleVersionSchema` (`models/articleVersion.schema.js:33-36`) sets `html: { type: String, required: true }`, which throws a Mongoose `ValidationError` if `html` is `""`.
  3. `ArticleVersion` has no `locale` field; creating/rolling back a secondary-locale version overwrites root `Post.content` regardless of `post.defaultLocale`.

---

### Audit H — Public API and Data Exposure

- **Cover Image & Canonical SEO URL Validation (`PASS`)**: `validateSafeHttpOrRelativeUrl()` (`utils/articleContract.js:111-175`) rejects `javascript:`, obfuscated whitespace/control-char schemes (`java\nscript:`), `data:`, `vbscript:`, `file:`, `blob:`, `about:`, and protocol-relative `//evil.com` URLs on both cover images and `seo.canonicalUrl`.
- **`aiContext` Sanitization & Private Endpoint Scoping (`PASS`)**: `sanitizeAiContext()` (`utils/articleContract.js:238-281`) strips keys matching `apiKey|secret|token|password|authorization|cookie|credential|systemPrompt|systemInstruction|promptOverride` and redacts `sk-...`, `AIza...`, and `Bearer ...` values. `getPostByID` and `getPostBySlug` strip `aiContext` via `stripPrivatePostFields()`.
- **Public Route Leakage (`FAIL` — `S2-INT-02`, P0 & `S2-INT-05`, P1)**:
  - `GET /post` (`PostService.getAll`), `GET /post/getPostByAuthorId` (`PostService.getPostByUser`), and `GET /post/getTop10IdeasMonth` (`PostService.getTop10IdeasOfMonth`) still return `aiContext` in public responses.
  - `GET /post`, `GET /post/getPostByID/:id`, `GET /post/getPostByAuthorId`, and `GET /articles/:slug/{history,version/:version}` expose unpublished private drafts (`published: false`), trash posts (`del_flag: 1`), and `author.email`.

---

## 5. Risk-Classified Findings Catalog

### `S2-INT-01` — Stored XSS via Unsanitized HTML Rendering (`P0` | `FAIL`)
- **Repositories & Files**:
  - `open-trash-tech`: `src/features/article/components/HTMLRenderer.tsx:27-35`, `src/features/preview/components/HtmlRenderer.tsx:265-268`, `src/features/article/components/ArticleRenderer.tsx:117-126, 141, 162, 193, 211-214`, `src/features/article/versioning/components/VersionDiffViewer.tsx:212`
  - `open-trash-tech-be`: `services/post.services.js:385, 412, 711, 780`, `utils/articleContract.js:58-63`
- **Evidence**: `HTMLRenderer.tsx:27-32` assigns `const safeHtml = html` with zero sanitization and forwards it to `HtmlRenderer.tsx:267` (`dangerouslySetInnerHTML={{ __html: segment.content || "" }}`). In `blocks-v1` mode, `ArticleRenderer.tsx` runs `marked.parse()` (which passes inline HTML through untouched) into `dangerouslySetInnerHTML`. Neither repository has `DOMPurify` / `isomorphic-dompurify` / `sanitize-html` installed.
- **Reproduction**: Authenticated user calls `POST /post/create` with `content: '<p>Hi</p><img src="x" onerror="alert(document.domain)">'` and `POST /post/public`, then any visitor or admin opens `/post/<slug>`.
- **Actual Impact**: Arbitrary JavaScript execution (session/token theft from `localStorage.getItem("access_token")`, account takeover, admin privilege escalation) in every reader's browser.
- **Recommended Next Action**: Sanitize HTML on backend write (`sanitize-html` allowlisting safe TipTap tags/attributes + `http`/`https`/relative `href`/`src` only) AND sanitize on frontend before every `dangerouslySetInnerHTML` sink (`isomorphic-dompurify` preserving `data-type="product-card"`, `data-product-id`, etc.).
- **Blocks Sprint 3?**: **Yes**.

---

### `S2-INT-02` — Unauthenticated Public Endpoints Leak Private Drafts, Deleted Posts, `aiContext`, and Author Emails (`P0` | `FAIL`)
- **Repository & Files**: `open-trash-tech-be`:
  - `controllers/post.controller.js:36-40, 61-69, 128-142, 481, 483, 489-490`
  - `services/post.services.js:19-30, 40-81, 452, 1503-1608`
  - `controllers/article.controller.js:33-55, 111-118`
  - `services/articleVersion.services.js:54-70, 187-281`
- **Evidence**:
  1. `GET /post` (no auth) queries `Post.find({ del_flag: 0 })` (or `{ del_flag: 1 }` for `?status=trash`) without `published: true`, returning all users' unpublished drafts, trash posts, `aiContext`, and `author.email`.
  2. `GET /post/getPostByID/:id` (no auth) returns any unpublished draft or soft-deleted post by ObjectId.
  3. `GET /post/getPostByAuthorId?profileId=<id>` (no auth) and `GET /post/getPostByAuthor?profileId=<id>` (any logged-in user) return all unpublished drafts + `aiContext` + `author.email` for any target author.
  4. `GET /articles/:slug/history` and `GET /articles/:slug/version/:version` (no auth) return full `html`, `markdown`, and `blocks` for unpublished drafts and deleted posts (and trigger `ensureInitialVersion` DB writes on `GET`).
  5. `GET /post/getTop10IdeasMonth` lacks an aggregation `$project` stage and leaks `aiContext` on published posts.
- **Reproduction**: Run unauthenticated `GET /post` or `GET /articles/<draft-slug>/version/1.0` against an unpublished Content Studio draft.
- **Actual Impact**: Complete confidentiality breach of unpublished AI/human drafts, soft-deleted articles, internal `aiContext` planning metadata, and user email addresses.
- **Recommended Next Action**: Require `AdminMiddleware` on `GET /post` (or enforce `{ published: true, del_flag: 0 }` + `stripPrivatePostFields`); enforce `{ published: true, del_flag: 0 }` on `getPostByID`, `getPostByAuthorId`, `getVersionHistory`, and `getVersionContent` unless caller is verified owner/admin via `OptionalAuthMiddleware` (with `role` preserved); restrict `getPostByAuthor` to `req.userInfo._id` unless `isAdminUser`; remove `email` from public `.populate('author', ...)` projections; strip `aiContext` in `getTop10IdeasOfMonth`.
- **Blocks Sprint 3?**: **Yes**.

---

### `S2-INT-03` — Content Studio Outline Endpoint Contract Deadlock Always Returns HTTP 400 (`P1` | `FAIL`)
- **Repositories & Files**:
  - `open-trash-tech-be/controllers/ai.controller.js:1673`
  - `open-trash-tech-be/ai/content-studio/schemas.ts:176, 216`
  - `open-trash-tech/src/features/content-studio/api/contentStudio.api.ts:588-628`
- **Evidence**: `AIController.generateContentStudioOutline` checks `validateRequiredString(contentBrief.targetAudience, "contentBrief.targetAudience", ...)`, which rejects any non-string (`typeof value !== "string"`). Both frontend `ContentBrief.targetAudience` and backend `ContentBriefSchema.shape.targetAudience` define `targetAudience` as `string[]` (`z.array(z.string())`). Passing `string[]` fails line 1673 with HTTP `400`; passing `string` fails line 1684 (`OutlineGeneratorInputSchema.parse`) with HTTP `500`.
- **Reproduction**: Select any idea in Content Studio → generate brief (`targetAudience: ["Developers"]`) → proceed to Outline (`POST /ai/v1/content-studio/outline`). Backend returns `400 { error: "contentBrief.targetAudience is required and must be a non-empty string" }`; frontend catches the error and renders hardcoded 3-section client fallback outline.
- **Actual Impact**: Backend AI outline generation (`content-studio-outline.v1.md`, PromptRegistry, BrandVoice) is 100% unreachable through HTTP routes in production.
- **Recommended Next Action**: Replace `validateRequiredString(contentBrief.targetAudience, ...)` in `controllers/ai.controller.js:1673` with `validateArrayBounds(contentBrief.targetAudience, "contentBrief.targetAudience", { required: true, min: 1, max: 20 })` + per-item string length validation.
- **Blocks Sprint 3?**: **Yes** (Sprint 3 section-by-section generation depends directly on Content Studio outlines).

---

### `S2-INT-04` — Public `ArticleRenderer` Ignores Edited TipTap HTML (`post.content`) When `contentVersion === "blocks-v1"` (`P1` | `FAIL`)
- **Repositories & Files**:
  - `open-trash-tech/src/features/article/components/ArticleRenderer.tsx:271-289`
  - `open-trash-tech/src/app/(marketing)/post/[slug]/page.tsx:234-239`
  - `open-trash-tech/src/app/(marketing)/vi/post/[slug]/page.tsx:261-266`
  - `open-trash-tech/src/features/editor/components/EditorShell.tsx:517-538`
  - `open-trash-tech-be/services/post.services.js:762-799`
- **Evidence**: Content Studio (`buildStudioDraftPayload`) and `oneClickPublish` initialize drafts with `contentVersion: "blocks-v1"` and `blocks: articleBlocks`. When the author edits the draft in TipTap Editor, autosave updates `post.content` (authoritative HTML) and omits `blocks`/`contentVersion`. `PostService.updatePost` leaves `contentVersion: "blocks-v1"` and the initial unedited `blocks` intact in MongoDB. On public pages, `ArticleRenderer` checks `if (contentVersion !== "blocks-v1" || !blocks || blocks.length === 0)` — since `contentVersion` is still `"blocks-v1"` and `blocks` is non-empty, it renders the unedited initial AI `blocks` instead of `post.content`!
- **Reproduction**: Generate an article in Content Studio → edit headings/text/images in TipTap Editor → autosave → click Publish → view `/post/<slug>`. Public page displays the original unedited AI draft, missing all human edits.
- **Actual Impact**: Violates the core WP4.3 invariant that TipTap HTML (`content`) is authoritative through publishing and public rendering.
- **Recommended Next Action**: Either transition `contentVersion` to `"html-v1"` when saving rich HTML edits from TipTap (`EditorShell` / `PostService.updatePost` when `isRichHtmlContent(post.content)` and `post.blocks === undefined`), OR update `ArticleRenderer` to prefer sanitized `htmlContent` whenever `isRichHtmlContent(htmlContent)` is present.
- **Blocks Sprint 3?**: **Yes**.

---

### `S2-INT-05` — Bilingual Legacy Fallback in `getPostBySlug` Exposes Unpublished Default-Locale Draft (`P1` | `FAIL`)
- **Repository & Files**: `open-trash-tech-be/services/post.services.js:536-569, 982-1115`
- **Evidence**: Publishing a `"vi"` translation sets `PostTranslation[vi].published = true` and root `Post.published = true`, while `PostTranslation[en].published` remains `false`. Calling `getPostBySlug(enDraftSlug, "en")` finds no published `PostTranslation`, then falls back at line 561 to `Post.findOne({ slug: enDraftSlug, published: true, del_flag: 0 })`, returning root `Post` (which holds the unpublished `"en"` draft title/content).
- **Reproduction**: Create `"en"` draft (`slug: "my-en-draft"`), create & publish only `"vi"` translation (`slug: "ban-tieng-viet"`), then visit `/post/my-en-draft`.
- **Actual Impact**: Unpublished default-locale draft becomes publicly readable as soon as another locale is published.
- **Recommended Next Action**: In `getPostBySlug()`, only allow the legacy root `Post` fallback when zero `PostTranslation` documents exist for `{ postId: post._id }` (true unmigrated legacy post).
- **Blocks Sprint 3?**: **Yes** (part of public publication guard hotfix).

---

### `S2-INT-06` — Missing TipTap Table Extension Flattens `<table>` Markup on Editor Load (`P2` | `WARNING`)
- **Repository & Files**: `open-trash-tech/src/features/editor/extensions/index.ts:42-130`, `open-trash-tech/package.json:22-35`
- **Evidence**: `@tiptap/starter-kit` v3.0.3 does not include `@tiptap/extension-table`, and no table extension is installed. When `editor.commands.setContent(html)` parses HTML containing `<table><thead><tr><th>...`, ProseMirror drops unknown table tags and merges cells into paragraphs on subsequent save.
- **Recommended Next Action**: Install and configure `@tiptap/extension-table` (`Table`, `TableRow`, `TableHeader`, `TableCell`) in `createEditorExtensions()`.
- **Blocks Sprint 3?**: **No**.

---

### `S2-INT-07` — Non-Transactional Multi-Document Writes, `ArticleVersion.html` Empty-String Validator, and Locale-Shared Version History (`P2` | `WARNING`)
- **Repository & Files**: `open-trash-tech-be/services/post.services.js:399-435, 798-856, 1084-1108`, `controllers/ai.controller.js:1072-1138`, `services/articleVersion.services.js:158-183, 353-411, 480-528`, `models/articleVersion.schema.js:33-36`
- **Evidence**:
  1. Multi-collection mutations across `Post`, `PostTranslation`, and `ArticleVersion` execute without MongoDB transactions (`updatePost`, `publicPost`, `createNewVersion`, and `rollbackVersion` have no rollback on partial failure).
  2. `articleVersionSchema` marks `html: { type: String, required: true }`, which fails Mongoose validation when `html === ""`.
  3. `ArticleVersion` lacks a `locale` field; creating or rolling back a `"vi"` version overwrites root `Post.content` even when `post.defaultLocale === "en"`.
- **Recommended Next Action**: Wrap multi-document writes in `_withTransaction` (with replica-set fallback, matching `shopOrder.services.js:462`), relax `articleVersionSchema.path("html")` to `default: ""` (not `required: true`), and only mirror version updates onto root `Post.content` when `targetLocale === post.defaultLocale`.
- **Blocks Sprint 3?**: **No**.

---

### `S2-INT-08` — Frontend `contentStudioApi` Masks 4xx/429/503 Governance Errors with Fabricated Hardware Inventory (`P2` | `WARNING`)
- **Repository & Files**: `open-trash-tech/src/features/content-studio/api/contentStudio.api.ts:28-63, 65-474, 516-582, 591-676`
- **Evidence**: Catch blocks swallow HTTP `400`, `401`, `403` (`BrandVoiceAccessError`), `429` (rate limit), and `503` (concurrency limit) errors and silently return hardcoded client fallbacks — including the 7 fake PC hardware articles (`what-is-vram`, `rtx-3060-vs-4060-vs-5060`, `${topic}-foundations`) removed from the backend in WP4.1B.
- **Recommended Next Action**: Rethrow 4xx/429/503 API errors in `contentStudioApi` so the UI surfaces actionable rate-limit/auth/validation feedback, and remove fabricated slugs from client fallback data.
- **Blocks Sprint 3?**: **No**.

---

### `S2-INT-09` — Multi-Tab Last-Write-Wins Autosave & Parent-Only Inventory/InternalLink Locale Queries (`P2` | `WARNING`)
- **Repositories & Files**: `open-trash-tech/src/features/autosave/hooks/useAutoSave.ts`, `open-trash-tech-be/services/post.services.js:686-881`, `ai/content-studio/content-inventory.service.ts:83-94`, `ai/agent/internalLink.agent.ts:50-60`
- **Evidence**: `PATCH /post/update` has no optimistic concurrency token (`expectedUpdatedAt`), so concurrent browser tabs follow last-write-wins. In-app Next.js route changes other than locale switching do not flush pending debounced saves. Additionally, `ContentInventoryService` and `InternalLinkAgent` query parent `Post` without overlaying `PostTranslation` titles/slugs per locale.
- **Recommended Next Action**: Optional `expectedUpdatedAt` conflict check (`409 Conflict` wired to existing `SaveStatus = "conflict"`) and locale-aware `PostTranslation` overlay in inventory/internal-link queries.
- **Blocks Sprint 3?**: **No**.

---

### `S2-INT-10` — Admin Authorization Inconsistency on Secondary Publishing/Copilot Routes & `OptionalAuthMiddleware` (`P3` | `WARNING`)
- **Repository & Files**: `open-trash-tech-be/controllers/publishing.controller.js:63`, `controllers/smartPublish.controller.js:50`, `utils/aiInputValidation.js:88`, `middlewares/auth.middleware.js:124`
- **Evidence**: `PublishingController`, `SmartPublishController`, and `verifyPostOwnership` reject verified admins (`role: 1`) with `403`, whereas `PostController` and `ArticleVersionService` allow admins. `OptionalAuthMiddleware` sets `req.userInfo = { _id }` without `role`.
- **Recommended Next Action**: Include `isAdminUser(req.userInfo)` in `verifyPostOwnership`, `PublishingController`, and `SmartPublishController`, and include `role: checkingUser.role` in `OptionalAuthMiddleware`.
- **Blocks Sprint 3?**: **No**.

---

## 6. Confirmed Limitations & Production Risks

1. **In-Memory Runtime Stores**: `PromptRegistry` runtime version overrides and WP3.3/WP3.4 rate-limit/concurrency stores are process-local in memory (documented Sprint 1/2 design; no Redis required for single-instance deployment).
2. **Pre-Existing Frontend Lint Debt**: Repo-wide `npm run lint` reports 804 errors and 132 warnings in pre-existing files outside Sprint 2 scope (`auth`, `dashboard`, `courses`, `users`, `lib/api/axios.ts`), while newly created/rewritten WP4.3 files pass `npx eslint` with 0 errors and 0 warnings.
3. **Production Deployment Risk**: Deploying Sprint 2 to production without fixing `S2-INT-01` (Stored XSS) and `S2-INT-02`/`S2-INT-05` (unauthenticated draft/`aiContext` leaks) exposes user sessions and private drafts; deploying without fixing `S2-INT-03` and `S2-INT-04` breaks live AI outline generation and hides author TipTap edits on published Content Studio articles.

---

## 7. Final GO / NO-GO Decisions

### A. Sprint 2 Integration: **NO-GO**
- **Reasoning**: Although all 16 backend and 5 frontend unit/integration test suites pass and TypeScript compiles cleanly, unit test coverage alone cannot override two confirmed **P0** security vulnerabilities (`S2-INT-01` Stored XSS across public article renderers; `S2-INT-02` unauthenticated private draft, trash post, `author.email`, and `aiContext` exposure) and three confirmed **P1** article-lifecycle integration defects (`S2-INT-03` outline `targetAudience` HTTP 400 deadlock; `S2-INT-04` public `ArticleRenderer` ignoring edited TipTap HTML on `blocks-v1` posts; `S2-INT-05` `getPostBySlug` leaking unpublished default-locale drafts).

### B. Sprint 3 Readiness: **NO-GO (Pending Focused P0/P1 Remediation Pass)**
- **Reasoning**: Sprint 3 builds directly on top of the Content Studio outline → section writing → TipTap editor → public reader lifecycle. Starting Sprint 3 while Step 3 outline HTTP calls always return `400` (`S2-INT-03`), public rendering ignores edited HTML (`S2-INT-04`), and public HTML rendering lacks XSS sanitization (`S2-INT-01`) would compound defects across new agents.
- **Unblocking Criteria for Sprint 3 GO**: Resolve `S2-INT-01`, `S2-INT-02`, `S2-INT-03`, `S2-INT-04`, and `S2-INT-05` in a focused Sprint 2 stabilization hotfix and add HTTP-level controller-to-renderer integration tests covering these five boundaries.
