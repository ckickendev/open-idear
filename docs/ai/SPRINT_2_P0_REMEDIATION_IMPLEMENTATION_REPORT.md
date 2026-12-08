# OpenIdear — Sprint 2 P0 Security Remediation Implementation Report

**Date**: 2026-12-08  
**Scope**: Focused P0 security remediation (`S2-INT-01` & `S2-INT-02` only; zero P1/P2 feature changes, zero Sprint 3 work)  
**Repositories**:
- Frontend: `/Users/mac/Documents/workspace/workspace_coding/open-trash-tech` (`develop` @ `b445312d1045032a476852e4faf5a7f9b1a78efd`)
- Backend: `/Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be` (`develop` @ `b6be018e870d35affeb85c91eb8250ccbabeb02f`)

---

## 1. Executive Summary

Both **P0** security vulnerabilities discovered during the Sprint 2 Final Integration Audit (`S2-INT-01` and `S2-INT-02`) have been resolved end-to-end across the frontend and backend without altering database schemas, migrations, `.env` files, deployment infrastructure, or Sprint 1 retry/rate-limit/concurrency policies:

1. **`S2-INT-01` — Stored XSS / Missing HTML Sanitization (`RESOLVED`)**:
   - Installed the maintained AST-based HTML sanitizer `sanitize-html` in both `open-trash-tech` (with `@types/sanitize-html`) and `open-trash-tech-be`.
   - Implemented centralized sanitization in `open-trash-tech/src/lib/security/sanitizeHtml.ts` and wired it across **every** untrusted HTML/URL rendering boundary (`HtmlRenderer.tsx`, `HTMLRenderer.tsx`, `ArticleRenderer.tsx`, `ArticleCTA.tsx`, `VersionDiffViewer.tsx`, course text lesson reader, `AIDiagramView.tsx`, and shop JSON-LD `<script>` serialization).
   - Added defense-in-depth backend HTML sanitization (`sanitizeArticleHtml` / `sanitizeRichContentIfHtml` in `open-trash-tech-be/utils/articleContract.js`) across `PostService.addPost`, `PostService.updatePost`, `AIController.oneClickPublish`, and `ArticleVersionService` (`ensureInitialVersion`, `createNewVersion`, `getVersionContent`), without mutating TipTap's live in-memory ProseMirror editor document while typing.

2. **`S2-INT-02` — Public API Private Data Exposure (`RESOLVED`, including `getPostBySlug` visibility check `S2-INT-05`)**:
   - Protected admin listing `GET /post` with `AdminMiddleware` (`401` anonymous, `403` non-admin, `200` verified admin).
   - Enforced `{ published: true, del_flag: 0 }` at the **database query level** across `GET /post/getPostByID/:id` (`postService.getPublicPostById`), `GET /post/getPostBySlug/:slug` (blocking root `Post` fallback whenever `PostTranslation` documents exist so unpublished default-locale drafts never leak when a secondary locale is published), `GET /post/getPostByAuthorId` (`postService.getPublicPostsByUser`), `GET /articles/:slug/history`, `GET /articles/:slug/version/:version` (and `/post/:slug/*` aliases), public likes/bookmarks, category post counts/feeds, public collections, series post populations, reading progress lookups, and `ReadPostTool` (`requiredRole: "public"`).
   - Enforced owner/admin authorization on `GET /post/getPostByAuthor` (rejecting cross-user `profileId` spoofing with `403`), `GET /articles/:slug/{history,version/:version}` (`OptionalAuthMiddleware` preserving verified `role`, returning `404` without DB writes for anonymous draft/trash requests and `403` for non-owner authenticated draft/trash requests), and side-channel draft probing on `getSideInformation` / `followUser`.
   - Centralized public response serialization (`serializePublicPost`, `serializePublicPostList`, `PUBLIC_AUTHOR_SELECT` in `utils/articleContract.js`) to strip `aiContext`, `translation.aiContext`, `author.email`, credentials/tokens, `del_flag`, and `__v` across all public endpoints.

---

## 2. Phase 1 — Centralized HTML Sanitization (`S2-INT-01`)

### 2.1 Sanitizer Selection & Explicit Allowlist Policy

- **Library**: `sanitize-html` (`htmlparser2` AST tokenizer/serializer; zero custom regex HTML stripping; compatible with Node 22 SSR, Next.js 15 App Router Server/Client Components, and Express).
- **Allowed Tags**:
  - Structural & typography: `h1`–`h6`, `p`, `br`, `hr`, `div`, `span`, `figure`, `figcaption`, `details`, `summary`, `blockquote`
  - Rich inline marks: `strong`, `b`, `em`, `i`, `u`, `s`, `del`, `mark`, `sub`, `sup`, `small`, `kbd`, `code`, `pre`
  - Lists & tables: `ul`, `ol`, `li`, `table`, `thead`, `tbody`, `tfoot`, `tr`, `th`, `td`, `caption`, `colgroup`, `col`
  - Media & links: `a`, `img`
- **Explicitly Stripped Tags**: `<script>`, `<style>`, `<iframe>`, `<object>`, `<embed>`, `<svg>`, `<math>`, `<foreignObject>`, `<form>`, `<input>`, `<button>`, `<textarea>`, `<base>`, `<meta>`, `<link>`.
- **Attribute & URL Protocol Policy**:
  - Zero `on*` event-handler attributes permitted on any element.
  - `sanitizeSafeUrl()` allows only `https://`, `http://`, safe root-relative `/path` (rejecting protocol-relative `//evil.com` and backslash `/\evil.com`), and `#anchor` fragments on `<a href>`. Rejects `javascript:`, `vbscript:`, `data:`, `file:`, `blob:`, `about:`, and ASCII control-character obfuscation (`java\tscript:`, `\x00javascript:`).
  - External links automatically enforce `rel="noopener noreferrer"`; `target` is restricted to `_blank` or `_self`.
  - `<img>` elements preserve `src`, `alt`, `width`, `height`, `loading`, `decoding`, and TipTap Media Library `data-media-id`; images with unsafe/empty `src` are discarded cleanly via `exclusiveFilter`.
  - Inline `style` is restricted strictly to `color` (validated hex/rgb/rgba/hsl/named color regex) and `text-align` (`left|right|center|justify`), neutralizing CSS `expression()`, `url(javascript:...)`, and `position: fixed` UI redressing overlays.
  - `div[data-type]` preserves attributes **only** for OpenIdear's canonical TipTap atomic NodeViews (`image-placeholder`, `product-card`, `product-embed`), stripping arbitrary `data-*` attributes from plain `<div>` elements.

### 2.2 Rendering & Persistence Boundaries Secured

| Layer | File | Change Summary |
|---|---|---|
| Frontend Core | `src/lib/security/sanitizeHtml.ts` | Created centralized `sanitizeArticleHtml`, `sanitizeInlineHtml`, `sanitizeSafeUrl`, `buildSanitizedHtmlSegments`, `renderSanitizedParagraphBlockHtml`, `renderSanitizedInlineBlockHtml`, and `renderSanitizedVersionPreviewHtml`. |
| Editor Preview & Public Legacy HTML | `src/features/preview/components/HtmlRenderer.tsx` | Replaced raw HTML segmentation with `buildSanitizedHtmlSegments()`; guarded image lightbox `src` and intercepted external link `window.open()` with `sanitizeSafeUrl()`. |
| Public HTML Adapter | `src/features/article/components/HTMLRenderer.tsx` | Sanitized incoming HTML with `sanitizeArticleHtml()` in `useMemo`. |
| Public `blocks-v1` Reader | `src/features/article/components/ArticleRenderer.tsx` | Routed `ArticleParagraph`, `ArticleHeading`, `ArticleImage` (both `src` and `caption`), and `ArticleList` through `renderSanitizedParagraphBlockHtml`, `renderSanitizedInlineBlockHtml`, and `sanitizeSafeUrl`. |
| Public CTA Block | `src/features/article/components/ArticleCTA.tsx` | Validated `block.button.href` via `sanitizeSafeUrl(..., { allowHashAnchor: true })` and enforced `rel="noopener noreferrer"` on external URLs. |
| Version History Preview | `src/features/article/versioning/components/VersionDiffViewer.tsx` | Replaced raw `dangerouslySetInnerHTML={{ __html: oldText }}` with memoized `renderSanitizedVersionPreviewHtml(oldText)`. |
| Course Text Lesson | `src/app/(learn)/courses/[slug]/learn/[lessonSlug]/page.tsx` | Wrapped `currentLesson.content` in `sanitizeArticleHtml()`. |
| AI Mermaid Preview | `src/features/ai/components/AIDiagramView.tsx` | Replaced `containerRef.current.innerHTML = ...` interpolation with `document.createElement("div")` + `textContent` and switched Mermaid `securityLevel` from `"loose"` to `"strict"`. |
| Shop Product JSON-LD | `src/app/(marketing)/shop/[slug]/page.tsx` | Escaped `<` as `\u003c` in `JSON.stringify(structuredData)` to prevent `</script>` breakout. |
| Backend Defense-in-Depth | `utils/articleContract.js`, `services/post.services.js`, `controllers/ai.controller.js`, `services/articleVersion.services.js` | Added AST `sanitizeArticleHtml` / `sanitizeRichContentIfHtml` on HTML persistence in `addPost`, `updatePost`, `oneClickPublish`, `ensureInitialVersion`, `createNewVersion`, and `getVersionContent`. |

---

## 3. Phase 2 — Public API Visibility, Authorization & Field Projection (`S2-INT-02`)

### 3.1 Endpoint-by-Endpoint Remediation Matrix

| Endpoint / Tool | Previous Defect | Remediation Implemented |
|---|---|---|
| `GET /post` (`PostController.getAll`) | Unauthenticated; returned all drafts, trash (`?status=trash`), `aiContext`, and `author.email`. | Protected route with `AdminMiddleware` + controller-level `isAdminUser(req.userInfo)` guard (`401` anonymous, `403` non-admin, `200` verified admin). |
| `GET /post/getPostByID/:id` (`PostController.getPostByID`) | Queried `Post.findById(id)` without `published: true` or `del_flag: 0`; leaked drafts, deleted posts, and `author.email`. | Routed to new `postService.getPublicPostById(id, locale)` enforcing `{ _id: id, published: true, del_flag: 0 }` in `Post.findOne`, requiring `published: true` `PostTranslation` when translations exist, using `PUBLIC_AUTHOR_SELECT`, and returning `serializePublicPost()`. |
| `GET /post/getPostBySlug/:slug` (`PostService.getPostBySlug`) | Populated `author.email`; legacy fallback `Post.findOne({ slug, published: true })` leaked unpublished default-locale drafts when another locale was published (`S2-INT-05`). | Enforced `{ published: true, del_flag: 0 }` on parent `Post`, restricted legacy root `Post` fallback strictly to unmigrated posts (`PostTranslation.countDocuments({ postId }) === 0`), used `PUBLIC_AUTHOR_SELECT`, and serialized via `serializePublicPost()`. |
| `GET /post/getPostByAuthorId` (`PostController.getPostByAuthorId`) | Called `getPostByUser` (`del_flag: 0` only, `onlyPublished = false`), leaking every author's drafts, `aiContext`, and `author.email`. | Routed to new `postService.getPublicPostsByUser(profileId, locale)` enforcing `{ author: profileId, published: true, del_flag: 0 }` at DB query level, excluding unpublished locale translations, using `PUBLIC_AUTHOR_SELECT`, and serializing via `serializePublicPost()`. |
| `GET /post/getPostByAuthor` (`PostController.getPostByAuthor`) | Accepted arbitrary `req.query.profileId` from any logged-in user, allowing cross-user draft enumeration. | Verified `req.userInfo._id` (`401` if missing) and rejected cross-user `req.query.profileId` with `403 Forbidden` unless `isAdminUser(req.userInfo)`. |
| `GET /articles/:slug/history` & `GET /articles/:slug/version/:version` (plus `/post/:slug/*` aliases) | Unauthenticated; `findPostBySlugOrId` had no `published`/`del_flag` check, exposed draft/trash snapshots and `author.email`, and executed `ensureInitialVersion` DB writes on anonymous `GET`. | Updated `OptionalAuthMiddleware` to preserve verified `role`; wired `OptionalAuthMiddleware` on all 4 history/version GET routes; enforced `{ published: true, del_flag: 0 }` at DB query level for anonymous callers (`404`, zero DB writes), `403 Forbidden` for authenticated non-owners on drafts/trash, `200` for owner/admin, stripped `author.email`, and sanitized version `html`. |
| `GET /post/getTop10IdeasMonth`, `getAllPosts`, `getRecentlyData`, `getRecentlyDataByFeatures`, `getHotTopics`, `getHotPostsWeek`, `getDiscoverySidebar`, `search`, `getMarkedByUser`, `getLikeByUser`, `getAllPostLikeByUser` | Exposed `aiContext` (notably on `getTop10IdeasOfMonth` and `searchPosts`), `author.email`, and (on `getMarkedByUser` / `getLikeByUser`) soft-deleted or unpublished liked posts. | Enforced `{ published: true, del_flag: 0 }`, replaced author projections with `PUBLIC_AUTHOR_SELECT`, and passed all returned post lists through `serializePublicPostList()`. |
| `CategoryController` / `CategoryService` | `GET /category?status=trash` lacked admin check; public category counts included drafts; category post lists populated `author.email`. | Required verified admin on `?status=trash` (`401`/`403`), counted only `{ published: true, del_flag: 0 }` posts on public categories, used `PUBLIC_AUTHOR_SELECT`, and serialized via `serializePublicPostList()`. |
| `CollectionService.getCollectionByIdOrSlug` | Populated `articleId` with `aiContext` and without `{ published: true, del_flag: 0 }` match, leaking drafts/deleted posts saved inside public collections. | Removed `aiContext` from projection, enforced `{ published: true, del_flag: 0 }` for non-owners (`{ del_flag: 0 }` for owners), and serialized articles via `serializePublicPost()`. |
| `SeriesService` & `ReadingProgressService` | Public series populated `user.email` and unpublished posts; reading progress resolved unpublished/deleted posts by ID/slug. | Used `PUBLIC_AUTHOR_SELECT`, filtered series `posts` and reading-progress `articleId` by `{ published: true, del_flag: 0 }`, and removed `aiContext` from reading-progress projections. |
| `ReadPostTool` & `SearchCategoryTool` (`ai/tool/builtin/index.ts`) | `ReadPostTool` (`requiredRole: "public"`) called `getPostById` (exposing drafts by ID) and suffered a top-level circular `require` bug; `SearchCategoryTool` used unescaped regex. | Updated `ReadPostTool` (`type: "id"`) to call `postService.getPublicPostById` via lazy module resolution and hardened `SearchCategoryTool` with `escapeRegexLiteral(normalizeSearchQuery(...))` and `del_flag: 0`. |

---

## 4. Modified & Created Files Inventory

### Frontend (`open-trash-tech`)
- `package.json`, `package-lock.json` — Added `sanitize-html` and `@types/sanitize-html`.
- `src/lib/security/sanitizeHtml.ts` *(new)* — Centralized AST HTML & URL sanitization + shared rendering pipelines.
- `src/lib/security/__tests__/s2P0HtmlSanitization.test.ts` *(new)* — 12-case XSS & TipTap preservation test suite.
- `src/features/preview/components/HtmlRenderer.tsx` — Sanitized segments, lightbox `src`, and link click/hover URLs.
- `src/features/article/components/HTMLRenderer.tsx` — Sanitized legacy HTML input.
- `src/features/article/components/ArticleRenderer.tsx` — Sanitized paragraph, heading, image (`src` + `caption`), and list blocks.
- `src/features/article/components/ArticleCTA.tsx` — Validated CTA button `href` and external `rel`.
- `src/features/article/versioning/components/VersionDiffViewer.tsx` — Sanitized version snapshot HTML/Markdown preview.
- `src/app/(learn)/courses/[slug]/learn/[lessonSlug]/page.tsx` — Sanitized text lesson HTML.
- `src/features/ai/components/AIDiagramView.tsx` — Replaced `.innerHTML` with `textContent` and enforced Mermaid `securityLevel: "strict"`.
- `src/app/(marketing)/shop/[slug]/page.tsx` — Escaped `<` in JSON-LD `<script>`.

### Backend (`open-trash-tech-be`)
- `package.json`, `package-lock.json` — Added `sanitize-html`.
- `utils/articleContract.js` — Added `PUBLIC_AUTHOR_SELECT`, `sanitizeArticleHtml`, `sanitizeRichContentIfHtml`, `sanitizePublicAuthor`, `serializePublicPost`, and `serializePublicPostList`.
- `middlewares/auth.middleware.js` — Preserved `role: checkingUser.role` in `OptionalAuthMiddleware`.
- `controllers/post.controller.js` — Added `AdminMiddleware` on `GET /post`, wired `getPublicPostById` & `getPublicPostsByUser`, blocked cross-user `profileId` spoofing on `getPostByAuthor`, and prevented side-channel draft probing on `getSideInformation`/`followUser`.
- `services/post.services.js` — Added `getPublicPostById` and `getPublicPostsByUser`, hardened `getPostBySlug` bilingual fallback (`S2-INT-05`), sanitized HTML on `addPost`/`updatePost`, and applied `PUBLIC_AUTHOR_SELECT` + `serializePublicPostList` across all public endpoints.
- `controllers/article.controller.js` & `services/articleVersion.services.js` — Wired `OptionalAuthMiddleware`, enforced `{ published: true, del_flag: 0 }` DB filters for anonymous readers (zero DB writes on anonymous GET), enforced `403` for non-owner authenticated draft/trash access, stripped `author.email`, and sanitized version HTML.
- `controllers/ai.controller.js` — Sanitized `initialHtml` in `oneClickPublish`.
- `controllers/category.controller.js` & `services/category.services.js` — Restricted `?status=trash` to admin, filtered public counts by `{ published: true, del_flag: 0 }`, and stripped `author.email`/`aiContext`.
- `services/collection.services.js`, `services/series.services.js`, `services/readingProgress.services.js` — Enforced `{ published: true, del_flag: 0 }` public article visibility and stripped `aiContext`/`email`.
- `ai/tool/builtin/index.ts` — Fixed `ReadPostTool` (`getPublicPostById` + circular import fix) and `SearchCategoryTool` regex escaping.
- `tests/sprint2P0SecurityRemediation.test.js` *(new)* — End-to-end HTTP Express security test suite covering `S2-INT-01` and `S2-INT-02`.
- `tests/wp43StudioEditorHandoff.test.js` — Updated fixture link expectation for `rel="noopener noreferrer"` and `getPublicPostById` stub target.

---

## 5. Remaining Audit Findings Status (Out of Scope for P0 Pass)

| ID | Severity | Status After P0 Pass | Summary & Next Step Before Sprint 3 |
|---|---|---|---|
| `S2-INT-01` | **P0** | **RESOLVED** | Stored XSS / missing HTML sanitization fixed across frontend & backend. |
| `S2-INT-02` | **P0** | **RESOLVED** | Public API private draft, trash, `aiContext`, and `author.email` exposure fixed across all public endpoints. |
| `S2-INT-05` | **P1** | **RESOLVED (via Phase 2 §5)** | `getPostBySlug` bilingual root fallback restricted to unmigrated posts (`0` `PostTranslation` docs), preventing unpublished default-locale draft leaks. |
| `S2-INT-03` | **P1** | **OPEN (Next Pass)** | `AIController.generateContentStudioOutline` validates `contentBrief.targetAudience` (`string[]`) with `validateRequiredString`, causing HTTP `400` on live Step 3 outline requests. |
| `S2-INT-04` | **P1** | **OPEN (Next Pass)** | Public `ArticleRenderer` prefers stale initial `blocks` when `contentVersion === "blocks-v1"`, ignoring subsequent human TipTap HTML edits saved to `post.content`. |
| `S2-INT-06` | **P2** | **OPEN** | `@tiptap/extension-table` not registered in `createEditorExtensions()`, flattening `<table>` HTML on subsequent editor load/save. |
| `S2-INT-07` | **P2** | **OPEN** | Non-transactional multi-document writes on `updatePost`/`publicPost`/versioning, `ArticleVersion.html` `required: true` empty-string edge case, and shared locale version timeline. |
| `S2-INT-08` | **P2** | **OPEN** | Frontend `contentStudioApi.ts` catches `4xx`/`429`/`503` errors and substitutes client mock data with fabricated hardware slugs. |
| `S2-INT-09` | **P2** | **OPEN** | Multi-tab last-write-wins autosave (no optimistic concurrency token) and parent-only locale titles in `ContentInventoryService` / `InternalLinkAgent`. |
| `S2-INT-10` | **P3** | **PARTIALLY RESOLVED** | `OptionalAuthMiddleware` now preserves verified `role`; `PublishingController`, `SmartPublishController`, and `verifyPostOwnership` still check strict author equality without `isAdminUser`. |
