# Sprint 2 Audit Report — WP4.3: Studio → Editor → Publish Handoff

**Audit Date**: 2026-12-07  
**Status**: Complete (Read-Only)  
**Verdict**: **CONDITIONAL GO** (P0 round-trip formatting corruption, dropped fields on draft creation, P1 ownership gaps in publish/restore routes, and broken `publishingApi` route)

---

## 1. End-to-End Handoff Flows Traced

### Flow A: Content Studio → Editor (`useContentStudio.ts` → `POST /post/create` → `EditorShell.tsx`)
1. `useContentStudio.generateArticle()` (`open-trash-tech/src/features/content-studio/hooks/useContentStudio.ts:653-1017`) converts `ContentOutline` into `PlannerResponse` and streams text-only markdown (`writer.v2.md` via `aiApi.runWriterStream`).
2. Calls `aiApi.structureArticle()` → `ContentStructureService.buildArticleStructure()` (`ai/content/contentStructure.service.ts`) → `ArticleBlock[]` (`blocks-v1`).
3. Searches Unsplash via `aiVisualApi.searchImages()` for a single cover URL (`resolvedCoverImage`).
4. Calls `postApi.createPost()` (`POST /post/create`) with `published: false`.
5. Unconditionally writes `content_studio_draft` to **both** `sessionStorage` and `localStorage` (`useContentStudio.ts:961-962`), then navigates to `/create?id=${createdPostId}&locale=${finalLocale}` (or `/create?locale=${finalLocale}` if DB create failed).
6. `EditorShell.tsx` loads via `postApi.getPostToEdit(id, locale)`, merges `studioDraft` fallbacks (`lines 775-861`), applies HTML to TipTap, calls `clearStudioDraft()`, and autosaves via `useAutoSave` (`PATCH /post/update`).

### Flow B: One-Click Autonomous Publisher (`AIController.oneClickPublish` → `EditorShell.tsx`)
1. `POST /ai/v1/publisher/one-click` (`controllers/ai.controller.js:960-1067`) executes `PublisherOrchestrator`, resolves cover `Media`, creates `ArticleVersion` (`1.0`, `source: "ai"`), and calls `Post.create({ ..., published: false, contentVersion: "blocks-v1" })` **directly** (bypassing `PostService.addPost()`).
2. Frontend redirects to `/create?id=${draftId}`.

### Flow C: Publish by AI (`PublisherPipelineWorkflow`)
1. `PublisherPipelineWorkflow.execute()` (`ai/workflow/publisherPipeline.workflow.ts`) runs `PlannerAgent` → `WriterAgent` (`writer.v1.md` JSON with `visualSuggestions`) → `ContentStructureService` → returns structured draft payload to caller.

---

## 2. Field-by-Field Preservation Matrix (Studio → DB Create → Editor Load → Autosave → Reload)

| Field | Studio Sends (`POST /post/create`) | Backend `create` / `addPost` Result | Editor Initial Load | Editor Autosave (`PATCH /post/update`) | After Page Reload | Verdict |
|---|---|---|---|---|---|---|
| `title` | `postTitle` | Saved on `Post` & `PostTranslation` | Loaded cleanly | Updated on `PostTranslation` (& `Post` if default locale) | Preserved | **OK** |
| `content` (HTML) | `toEditorHtml(articleMarkdown)` | Saved on `Post` & `PostTranslation` | Loaded into TipTap | Sent as `editor.getHTML()` | **CORRUPTED** (see `markdown` below!) | **P0 BROKEN** |
| `markdown` | Sent (`articleMarkdown`) | **DROPPED** in `addPost()` (`post.services.js:334-381` never writes `markdown`) | Read from `localStorage` on 1st load only | `getCurrentArticleMarkdown()` (`EditorShell.tsx:476-511`) runs `.replace(/<[^>]+>/g, "")` on TipTap HTML, stripping `<a>`, `<code>/<pre>`, `<table>`, `<strong>`, `<em>`, `<blockquote>`, `<ol>`, embeds | `resolvePostEditorContent()` (`EditorShell.tsx:655-659`) checks `if (post.markdown)` **before** `post.content`, converting lossy stripped markdown back to HTML! | **P0 DATA LOSS** |
| `blocks` (`blocks-v1`) | Sent (`articleBlocks`) | Saved on `Post` & `PostTranslation` | Stored in `loadedPost`; used only if HTML has no headings (`lines 663-672`) | Rebuilt by backend from corrupted `markdown` (`post.services.js:719-729`) | Rebuilt `blocks` lose code blocks, links, formatting, placeholders | **P0 CORRUPTED** |
| `image` (Cover) | Stock URL (`resolvedCoverImage`) | **DROPPED** twice: `PostController.create:188` omits `image`, `PostService.addPost` never stores `image` or `hero.image.src` | Temporarily rescued from `content_studio_draft` (`EditorShell.tsx:775-784`) | `useAutoSave` sends `hero: undefined` (`EditorShell.tsx:518-527`) | `clearStudioDraft()` deletes storage on load → **Cover image vanishes on reload** | **P0 DROPPED** |
| `description` | `intro.slice(0, 160)` | Saved on `PostTranslation`, omitted from parent `Post` | Loaded via `getPostToEdit` | Not sent by `useAutoSave` | Preserved on `PostTranslation`; blank on parent `Post` | **P2 PARTIAL** |
| `text` | Sends `currentOutline.introduction` only (`useContentStudio.ts:919`) | Saved as `text`; `readtime` computed on intro only (~1 min); `{ text: "text" }` index misses article body | Computed from `editor.getText()` on autosave | Full plain text sent after first edit | Fixed only after author edits | **P1 BUG** |
| `tags` / `category` | Sent & auto-resolved to ObjectIds | Resolved via `resolveCategoryId` / `resolveTagIds` | Category loaded cleanly in DB path; **tags/image/keywords dropped in storage-only fallback** (`EditorShell.tsx:721-733`) | Not overwritten on autosave (tags live in publish/meta drawer) | Preserved in DB path; lost in storage fallback | **P2 PARTIAL** |
| `aiContext` & `seo` | **Not sent** by `useContentStudio.ts:917-930` | Supported by schema & `addPost`, receives `undefined` | `generatedAiContext` null unless later generated | `aiContext` sent only if `generatedAiContext` set | Lost on Studio → Editor transfer | **P1 LOST** |
| Inline Visuals | Not generated (Studio uses `writer.v2.md` stream without `visualSuggestions`) | None | None | N/A | N/A | **P2 FEATURE GAP** |

---

## 3. Additional Verified Bugs & Architectural Risks

### 3.1 TipTap Round-Trip Corruption Details (`EditorShell.tsx:476-511, 652-694`)
This is the highest-impact handoff defect:
1. Author creates or opens an article containing bold/italic text, hyperlinks, fenced code blocks, tables, blockquotes, ordered lists, `imagePlaceholder` nodes, or `productEmbed` nodes.
2. On autosave, `EditorShell.tsx:522` calls `getCurrentArticleMarkdown()`. That regex helper converts only `<h1>`–`<h6>`, `<img>`, `<li>`, `<p>`, `<br>`, then executes `.replace(/<[^>]+>/g, "")` — wiping out every link URL, formatting mark, `<pre><code>` fence, `<table>`, `<ol>`, and custom TipTap extension node.
3. `PostService.updatePost()` (`services/post.services.js:711, 719-729`) saves that stripped text as `post.markdown` and parses it to overwrite `post.blocks` (wait — line 719 only rebuilds `blocks` if `!updateObj.blocks`, and `useAutoSave` sends `blocks: undefined`!).
4. When the author reloads `/create?id=...`, `resolvePostEditorContent()` (`EditorShell.tsx:655-659`) hits branch #1 (`if (post.markdown && post.markdown.trim())`) **before** ever inspecting `post.content` (the intact HTML), overwriting the TipTap editor with the corrupted markdown-to-HTML output.

### 3.2 `Post` / `PostTranslation` / `ArticleVersion` Drift
1. **`AIController.oneClickPublish()` (`controllers/ai.controller.js:1035-1050`)**: Calls `Post.create(...)` directly and **never creates a `PostTranslation` record**. Because `PostService.getPostById()` (`services/post.services.js:413-441`) and `getPublishedPostIdsForLocale()` treat `PostTranslation` as authoritative, One-Click Publisher drafts bypass locale overlays until edited.
2. **`ArticleVersionService` (`services/articleVersion.services.js`)**:
   - `ensureInitialVersion()` (`L107-117`) falls back to `post.text || post.content` instead of `post.markdown` and marks Studio AI drafts as `source: "manual"`.
   - `createNewVersion()` (`L290-297`) and `rollbackVersion()` (`L372-379`) update parent `Post` (`currentVersionId`, `latestVersion`, `content`, `text`, `blocks`) but **never update `PostTranslation`**, causing readers/editors reading `PostTranslation` via `getPostById()` to see stale content after a rollback!
3. **`PostService.addPost()` (`services/post.services.js:334-381`)**: Does not create an initial `ArticleVersion` `1.0` (`source: "ai"` when created from Studio).

### 3.3 Storage, Multi-Tab & Idempotency Bugs
- `useContentStudio.ts:961-962` always writes `localStorage.setItem("content_studio_draft", ...)` **even when `createdPostId` succeeded**. Two tabs opening `/create` can read stale `localStorage` data (`EditorShell.tsx:775-784, 824-850`).
- `useContentStudio.generateArticle()` has no in-flight idempotency key or reuse of an existing created draft ID, so retry/re-trigger creates duplicate DB posts.
- `src/features/editor/api/publishing.api.ts:28-33` (`publishingApi.publishPost`, called by `usePublishing.ts:65`) sends `PUT /api/posts/${id}`, which does not exist in `PostController` (live publish uses `usePublishPost` → `POST /post/public`).

### 3.4 Authorization Gaps Discovered in `PostController`
- **`PostController.changePublicManager`** (`controllers/post.controller.js:287-297, 395`, `PATCH /post/changePublicManager`): Protected by `AuthMiddleware` only — **no check** that `post.author === req.userInfo._id` or `role === 1`. Any authenticated user can publish or unpublish any other user's article by supplying `id`.
- **`PostController.restorePost`** (`controllers/post.controller.js:238-242, 391`, `POST /post/restorePost`): Protected by `AuthMiddleware` only — **no check** for post ownership or admin role.

---

## 4. Human-in-the-Loop Publishing Safety Check

- **Studio Draft Creation**: `published: false` enforced in `useContentStudio.ts:928` and `PostService.addPost:343, 378`.
- **One-Click Publisher**: `published: false` enforced in `AIController.oneClickPublish:1045`.
- **Smart Publish & Publishing Preflight**: Read-only advisory suggestions (`SmartPublishController`, `PublishingController`).
- **Scheduler Mock (`ai/workflow/publishingScheduler.ts`)**: Pure in-memory `Map` prototype with `checkAndReleaseScheduledPosts()`. Not wired to MongoDB; must never auto-publish AI drafts without explicit user scheduling consent.

---

## 5. Minimal WP4.3 Fix Scope & Acceptance Criteria

### Minimal Changes
1. **Fix TipTap HTML Authority & Round-Trip Corruption**:
   - In `resolvePostEditorContent()` (`EditorShell.tsx`), prefer non-empty TipTap `post.content` (HTML) over `post.markdown` once edited, or only convert `post.markdown` when `post.content` is empty/plain-markdown; stop overwriting rich HTML with lossy regex markdown in `getCurrentArticleMarkdown()`.
2. **Fix `POST /post/create` & `addPost` Contract**:
   - Destructure and persist `image` (as `hero.image.src` or `Media` ref), `markdown`, and parent `description` in `PostController.create()` + `PostService.addPost()`; send full plain text (`text`), `aiContext`, and `seo` from `useContentStudio.ts`.
3. **Fix Storage Handoff & Idempotency**:
   - Write `content_studio_draft` to `sessionStorage` ONLY when DB draft creation (`createPost`) failed, avoiding cross-tab `localStorage` pollution; guard `generateArticle()` against double-submission.
4. **Fix Bilingual & Version Consistency**:
   - Ensure `oneClickPublish()` also creates the matching `PostTranslation` record; update `ArticleVersionService.createNewVersion()` and `rollbackVersion()` to sync the active `PostTranslation`; use `post.markdown` when creating lazy `1.0` snapshot.
5. **Fix Security & Broken Endpoint**:
   - Add ownership/admin authorization checks to `PostController.changePublicManager` and `PostController.restorePost`.
   - Fix or deprecate dead `publishingApi.publishPost` (`PUT /api/posts/${id}`).

### Verification Plan
- Frontend round-trip test (`EditorShell` helpers): create HTML containing `<a href>`, `<pre><code>`, `<strong>`, `<blockquote>`, `<table>`, `<ol>`, `imagePlaceholder`, `productEmbed`, simulate autosave + reload, and assert zero formatting or node loss.
- Backend integration test for `POST /post/create` + `GET /post/getPostToEdit` verifying `title`, `content`, `markdown`, `blocks`, `hero.image.src`, `description`, `aiContext`, `seo`, `readtime`, `PostTranslation`, and `published === false`.
- Backend test verifying `oneClickPublish()` creates `PostTranslation` and `ArticleVersionService.rollbackVersion()` updates both `Post` and `PostTranslation`.
- Security regression tests confirming non-owners receive `403` on `PATCH /post/changePublicManager` and `POST /post/restorePost`.
