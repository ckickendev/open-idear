# Sprint 2 — WP4.3: Content Studio → Editor Handoff Implementation Report

**Work Package**: Sprint 2 — WP4.3 (`Content Studio → Editor Handoff`)
**Status**: Completed & Verified (Stopped at WP4.3; Sprint 3 not started)
**Repositories Modified**:
- Backend: `open-trash-tech-be`
- Frontend: `open-trash-tech`

---

## 1. Executive Summary

WP4.3 delivers an end-to-end **Content Studio → Draft Persistence → TipTap Rich Editor → Versioning → Human-Approved Publish** workflow without breaking Sprint 1 controls, WP4.1 content inventory/security, WP4.2 prompt governance, or existing bilingual routing.

The implementation eliminates four critical data-loss and security/contract issues identified in the audit:
1. **Rich HTML Corruption Eliminated**: TipTap HTML (`content`) is now authoritative over auxiliary `markdown`; autosave no longer runs lossy regex HTML→Markdown stripping over edited rich content and no longer rebuilds `blocks` from stripped text over edited HTML.
2. **Complete Studio → Draft Field Handoff**: Draft creation now preserves rich HTML `content`, auxiliary `markdown`, full-article plain `text` & `readtime`, `description`, `hero.image.src` + cover URL validation, normalized `seo`, sanitized `aiContext`, `blocks`, `category`, `tags`, and `defaultLocale`/`availableLocales` while strictly enforcing `published: false`.
3. **Serialized Autosave & Dead Publish Route Repair**: Added single-flight serialized save queueing (`AutoSaveQueueController`) with monotonic sequence discarding and duplicate-create prevention, replaced dead `PUT /api/posts/:id` in `publishing.api.ts` with canonical `PATCH /post/update` + `POST /post/public`, and scoped offline Studio fallback storage by token so DB-saved drafts never collide across tabs.
4. **PostTranslation & ArticleVersion Synchronization**: `AIController.oneClickPublish`, `PostService`, and `ArticleVersionService` now synchronize `Post` and `PostTranslation` consistently, deduplicate identical version snapshots, support admin/owner version actions, and never auto-publish on creation or rollback.

---

## 2. Backend Changes (`open-trash-tech-be`)

### 2.1 Canonical Article Contract & Sanitization
- **Created** `utils/articleContract.js`:
  - `isRichHtmlContent()`: distinguishes canonical TipTap/HTML documents (including code blocks containing `#` comments) from legacy Markdown strings.
  - `stripHtmlToPlainText()` & `calculateReadTime()`: computes accurate plain text and reading time (225 wpm baseline).
  - `validateSafeHttpOrRelativeUrl()`, `validateSafeImageUrl()`, `validateSafeCanonicalUrl()`: restricts external URLs to `https:`, `http:`, or root-relative `/...` paths while rejecting `javascript:`, `data:`, `vbscript:`, `file:`, `blob:`, protocol-relative `//`, and ASCII control characters. No server-side image downloading/ingestion added.
  - `sanitizeAiContext()`: allowlists `plannerOutput`, `writerOutput`, `growthResults`, and `generation`; strips sensitive keys (`apiKey`, `secret`, `token`, `password`, `authorization`, `systemPrompt`, `systemInstruction`, etc.); redacts `sk-...`, `AIza...`, `Bearer ...` secret patterns; enforces depth (5), array (50), string (2000), and serialized byte (64KB) limits.
  - `normalizeSeoMetadata()` & `normalizeHeroMetadata()`: reconciles cover image URLs, Media ObjectIds, `hero` subtitles/alt text, explicit clearing (`null` / `""`), and SEO fields (`metaTitle`, `metaDescription`, `keywords`, `canonicalUrl`).
  - `stripPrivatePostFields()`: removes `aiContext` (top-level and `translation.aiContext`) before returning public responses.

### 2.2 Post Controller & Service Hardening
- **Updated** `controllers/post.controller.js`:
  - `create`: forwards `image`, `background`, `description`, `markdown`, `blocks`, `hero`, `aiContext`, `seo`, `category`, `tags`, `contentVersion`, `isFreePreview`, `lessonType`, `mediaContent`; enforces verified `req.userInfo._id` as `author` and `published: false`.
  - `getPostToEdit`: enforces `hasPostOwnershipOrAdmin(post, req.userInfo)` (401/403/404) and returns `aiContext` for authorized editor sessions.
  - `getPostByID` & `getPostBySlug`: strips private `aiContext` via `stripPrivatePostFields()`.
  - `update`: enforces `hasPostOwnershipOrAdmin(post, req.userInfo)` and strict field allowlist (`title`, `content`, `text`, `markdown`, `description`, `image`, `background`, `category`, `tags`, `contentVersion`, `blocks`, `hero`, `aiContext`, `seo`), ignoring/stripping `published`, `author`, `del_flag`, `views`, `likes`, `marked`, `currentVersionId`, `latestVersion`.
  - `public`: validates `req.userInfo._id` & `publicInfo.postId` and uses `hasPostOwnershipOrAdmin(post, req.userInfo)`.
- **Updated** `services/post.services.js`:
  - `addPost()`: persists validated cover image/hero URLs (never assigning raw URL strings into `Post.image` ObjectId), `markdown`, `description` (on both `Post` and `PostTranslation`), normalized `seo`, sanitized `aiContext`, full-text `readtime`, `published: false`, `del_flag: 0`; rolls back parent `Post` if `PostTranslation.create()` throws.
  - `getPostById()`: prevents misclassifying rich HTML as Markdown and preserves `translation.aiContext` and `hero` fallbacks.
  - `updatePost()`: preserves omitted optional fields while honoring explicit clears (`""` / `null`), validates cover image & SEO URLs (`400 BadRequestException` on unsafe protocols), skips rebuilding `blocks` from lossy regex over edited rich HTML, upserts `PostTranslation` with `$setOnInsert: { published: false, publishedAt: null }`, and mirrors default-locale updates cleanly.
  - `updateStatusPost()`: sets `publishedAt` on publish and returns updated `Post`.
  - `publicPost()`: validates cover image URLs, normalizes `seo`, seeds `PostTranslation` fields via `$setOnInsert` for legacy posts, passes `validLocale` to `ensureInitialVersion()`, and preserves `HttpException` (`status < 500`) rather than masking 4xx errors as 500 `ServerException`.

### 2.3 One-Click Autonomous Publisher (`controllers/ai.controller.js`)
- Updated `oneClickPublish()` to enforce `published: false`, `del_flag: 0`, `defaultLocale`/`availableLocales`, validated `hero`, `seo`, sanitized `aiContext`, full-text `readtime`, and create the matching `PostTranslation` record with full rollback (`Post` + `ArticleVersion` cleanup) if `PostTranslation` upsert fails.

### 2.4 Versioning Service & Controller
- **Updated** `services/articleVersion.services.js` & `controllers/article.controller.js`:
  - Allows verified post author or admin (`isAdminUser`), keeping `"Access denied"` in `ForbiddenException` for compatibility.
  - `ensureInitialVersion()`: initializes v1.0 using `post.markdown` (instead of `post.text`) and syncs existing `PostTranslation.currentVersionId`.
  - `createNewVersion()`: deduplicates identical consecutive snapshots (`deduplicated: true` unless `force` or `isMajor`), retries duplicate version collisions (`11000`) up to 3 times, updates both `Post` and existing `PostTranslation` without altering `published` or creating unrequested translations.
  - `rollbackVersion()`: creates append-only rollback snapshot restoring rich `html`, auxiliary `markdown`, `blocks`, derived `text`, and `readtime` across BOTH `Post` and existing `PostTranslation`, strictly preserving `published` state (never auto-publishing drafts).

---

## 3. Frontend Changes (`open-trash-tech`)

### 3.1 Pure Handoff & Queue Utilities
- **Created** `src/features/editor/utils/studioHandoff.ts`:
  - `isRichHtmlContent()`, `stripHtmlToPlainText()`, `isSafeImageUrl()`, `resolvePostEditorContent()`, `buildStudioDraftPayload()`, `AutoSaveQueueController`, `computeAutoSaveHash()`.
  - Zero `@/` path aliases or DOM globals so both React runtime and Node `--experimental-strip-types` execute the same implementation.

### 3.2 Content Studio Handoff
- **Updated** `src/features/content-studio/hooks/useContentStudio.ts`:
  - Added duplicate-submit ref lock (`isGeneratingArticleRef`).
  - Uses `buildStudioDraftPayload()` to populate full plain `text`, `seo`, safe `aiContext`, `hero`, `image`, `description`, `tags`, `blocks`, `contentVersion`, `content`, `markdown`, `published: false`.
  - Clears `content_studio_draft` keys when DB `postApi.createPost()` succeeds; stores token-scoped fallback storage (`content_studio_draft_<token>`) ONLY when DB save fails.
- **Updated** `src/features/content-studio/components/ArticleWritingProgress.tsx`:
  - Syncs fallback draft to `localStorage` only when `!completedArticle?.postId`.

### 3.3 TipTap Editor & Autosave
- **Updated** `src/features/editor/components/EditorShell.tsx`:
  - Replaced local `resolvePostEditorContent()` with canonical `studioHandoff.resolvePostEditorContent()` (authoritative rich HTML wins over auxiliary/legacy markdown).
  - Removed lossy regex `getCurrentArticleMarkdown()` call from `autoSave.getContent()` while keeping `getCurrentArticleMarkdown` available for `BatchVisualsModal`.
  - Autosave now sends authoritative `html`, clean `text`, `description`, `aiContext`, `seo`, and validated `hero`.
  - Added `hasUserEditedRef` & `loadedSeo` state; loads token-scoped Studio fallback drafts safely without letting stale cross-tab storage overwrite DB posts.
- **Updated** `src/features/autosave/hooks/useAutoSave.ts`, `src/features/autosave/types/autosave.types.ts`, and `src/features/ideas/api/post.api.ts`:
  - Integrated `AutoSaveQueueController` (monotonic sequence counter, coalesced follow-up save, single-flight create lock, stale response discard, retry recovery).
  - Added typed `CreatePostPayload` and `UpdatePostPayload`.

### 3.4 Publishing API Alignment
- **Updated** `src/features/editor/api/publishing.api.ts`:
  - Replaced dead `PUT /api/posts/${id}` with canonical metadata patch (`PATCH /post/update`) + human approval publish call (`POST /post/public`).
