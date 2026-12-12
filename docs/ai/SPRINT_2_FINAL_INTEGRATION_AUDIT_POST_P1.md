# OpenIdear — Sprint 2 Final Integration Audit (Post-P1 Remediation)

**Audit Date**: 2026-12-10  
**Audit Mode**: Strict READ-ONLY (zero modifications to source, tests, configs, lockfiles, `.env`, or MongoDB)  
**Repositories Audited**:
- Frontend: `open-trash-tech` (`develop` @ `6715acbffd1c217ba9c1260316cb42b519e7ce66`)
- Backend: `open-trash-tech-be` (`develop` @ `a3285c0618df4a4c3a2f90bba221e71de37a4060`)

---

## 1. Executive Summary

A full read-only cross-repository integration audit was performed across `open-trash-tech` and `open-trash-tech-be` following completion of the Sprint 2 P0 Security Remediation (`S2-INT-01`, `S2-INT-02`, `S2-INT-05`) and Sprint 2 P1 Functional Remediation (`S2-INT-03`, `S2-INT-04`).

### Independent Readiness Decisions

| Gate | Decision | Rationale |
| :--- | :--- | :--- |
| **A. Sprint 2 Production Readiness** | **CONDITIONAL GO** | All P0 security vulnerabilities and P1 functional/data-integrity blockers (`S2-INT-01` through `S2-INT-05`) are verified **RESOLVED** in source and backed by `17/17` backend suites (`166/166` assertions) and `7/7` frontend suites (`62/62` assertions). Conditional upon accepting or scheduling follow-up for 5 documented P2/P3 operational limitations (`S2-INT-06`..`S2-INT-10`), most notably TipTap table extension registration (`S2-INT-06`) and client-side mock fallback masking HTTP `429`/auth errors in Content Studio UI (`S2-INT-08`). |
| **B. Sprint 3 Readiness** | **GO** | All security boundaries (centralized HTML sanitization, DB-level public visibility, private-field stripping, bilingual isolation) and core contracts (`ContentBrief.targetAudience: string[]`, canonical `HTML > blocks > Markdown > empty` rendering precedence, PromptRegistry/BrandVoice, and Sprint 1 governance) required by Sprint 3 (ResearchAgent, FactCheck, AEO, section-based writing) are verified intact. None of the deferred P2/P3 items block Sprint 3 architecture; `S2-INT-08` is recommended for early Sprint 3 cleanup so real `429`/`400` responses surface cleanly in Content Studio. |

---

## 2. Verification Matrix (`S2-INT-01` through `S2-INT-10`)

| ID | Severity | Finding | Status | Audit Verdict | Primary Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **S2-INT-01** | **P0** | Stored XSS / centralized HTML sanitization | **RESOLVED** | **PASS** | `src/lib/security/sanitizeHtml.ts`, all 11 `dangerouslySetInnerHTML` sinks verified, `utils/articleContract.js` write-time sanitization, `s2P0HtmlSanitization.test.ts` (12/12) |
| **S2-INT-02** | **P0** | Public API visibility, ownership authorization, and private-field stripping | **RESOLVED** | **PASS** | `routes/post.routes.js`, `services/post.services.js`, `utils/publicPostSerializer.js`, `services/articleVersion.service.js`, `sprint2P0SecurityRemediation.test.js` (8/8) |
| **S2-INT-03** | **P1** | `ContentBrief.targetAudience` (`string[]`) contract mismatch | **RESOLVED** | **PASS** | `contentStudio.types.ts`, `src/app/api/ai/content-studio/outline/route.ts`, `utils/aiInputValidation.js`, `controllers/ai.controller.js`, `ai/content-studio/schemas.ts`, `sprint2P1ContentStudioOutlineContract.test.js` (8/8) |
| **S2-INT-04** | **P1** | Canonical `ArticleRenderer` content precedence over stale `blocks-v1` | **RESOLVED** | **PASS** | `resolveCanonicalArticleContent.ts`, `ArticleRenderer.tsx`, `buildTableOfContents.ts`, `post/[slug]/page.tsx`, `vi/post/[slug]/page.tsx`, `studioHandoff.ts`, `LivePreviewSystem.tsx`, `s2P1CanonicalArticleRendering.test.ts` (8/8) |
| **S2-INT-05** | **P1** | Bilingual publication visibility leak in `getPostBySlug` | **RESOLVED** | **PASS** | `services/post.services.js` (`getPostBySlug` restricts root `Post` fallback to unmigrated posts with `PostTranslation.countDocuments({ postId }) === 0`; `getPublicPostsByUser` blocks unpublished exact-locale fallback), `sprint2P0SecurityRemediation.test.js` Test 3 & 4 |
| **S2-INT-06** | **P2** | Missing TipTap `@tiptap/extension-table` registration | **OPEN** | **WARNING** | `src/features/editor/extensions/index.ts:1-90` (no table extension imported/registered) |
| **S2-INT-07** | **P2** | Non-transactional multi-doc writes, `ArticleVersion.html` required non-empty, locale-shared version history | **OPEN** | **WARNING** | `models/articleVersion.schema.js:33-36` (`html: { type: String, required: true }`, no `locale` field), `services/post.services.js` |
| **S2-INT-08** | **P2** | Frontend Content Studio API client-side mock outline fallback on `4xx`/`429`/`503` | **OPEN** | **WARNING** | `src/features/content-studio/api/contentStudio.api.ts:601-676` |
| **S2-INT-09** | **P3** | Multi-tab autosave concurrency (no backend optimistic lock) & parent-only inventory/internal-link queries | **OPEN** | **WARNING** | `ai/content-studio/content-inventory.service.ts:83-86`, `ai/agent/internalLink.agent.ts:50-55`, `AutoSaveQueueController` |
| **S2-INT-10** | **P3** | Admin authorization parity in `PublishingController`, `SmartPublishController`, and `verifyPostOwnership` | **PARTIALLY RESOLVED** | **WARNING** | `OptionalAuthMiddleware` preserves `role`; `controllers/publishing.controller.js:63`, `controllers/smartPublish.controller.js:50`, `utils/aiInputValidation.js:106-120` still enforce strict author-only equality |

---

## 3. P0 Security Verification

### 3.1 `S2-INT-01` — HTML Sanitization (`PASS`)

A repository-wide search across `open-trash-tech/src/` for `dangerouslySetInnerHTML`, `.innerHTML =`, and `document.write(` returned **11 rendering sinks**. Every sink was verified against current source:

1. `src/app/(learn)/courses/[slug]/learn/[lessonSlug]/page.tsx:610` — passes through `sanitizeArticleHtml(currentLesson.content)`.
2. `src/app/(marketing)/shop/[slug]/page.tsx:55` — JSON-LD serializer escapes `<` via `JSON.stringify(structuredData).replace(/</g, "\\u003c")`.
3. `src/features/preview/components/LivePreviewSystem.tsx:82` — sanitizes body via `sanitizeArticleHtml(html)` and escapes title via `escapeHtmlText(title)`.
4. `src/features/preview/components/HtmlRenderer.tsx:182` — hardcoded static button markup (`<span class="btn-copy-label">Copy</span>`); no user-controlled input.
5. `src/features/preview/components/HtmlRenderer.tsx:213` — renders `buildSanitizedHtmlSegments(html, slugifyHeading)` backed by `sanitizeArticleHtml`.
6. `src/features/article/components/ArticleRenderer.tsx:82` — renders `renderSanitizedParagraphBlockHtml(content)`.
7. `src/features/article/components/ArticleRenderer.tsx:119` — renders `renderSanitizedInlineBlockHtml(content)`.
8. `src/features/article/components/ArticleRenderer.tsx:155` — renders `renderSanitizedInlineBlockHtml(block.caption)` and validates image URLs via `sanitizeSafeUrl(block.src)`.
9. `src/features/article/components/ArticleRenderer.tsx:173` — renders `renderSanitizedInlineBlockHtml(item)`.
10. `src/features/article/versioning/components/VersionDiffViewer.tsx:216` — renders `renderSanitizedVersionPreviewHtml(oldText)`.
11. `src/features/seo/schemas/JsonLd.tsx:33` — escapes `<` via `JSON.stringify(data).replace(/</g, "\\u003c")`.

Additional verified boundaries:
- `AIDiagramView.tsx` uses `textContent` and Mermaid `securityLevel: "strict"`.
- `ArticleCTA.tsx` validates links via `sanitizeSafeUrl`.
- Backend write-time sanitization (`sanitizeArticleHtml` / `sanitizeRichContentIfHtml` in `open-trash-tech-be/utils/articleContract.js`) remains active on `PostService.addPost`, `PostService.updatePost`, `AIController.oneClickPublish`, and `ArticleVersionService`.
- `s2P0HtmlSanitization.test.ts` (12/12) and `sprint2P0SecurityRemediation.test.js` Test 8 verify neutralization of `<script>`, event handlers, `javascript:`/`vbscript:`/unsafe `data:`/protocol-relative URLs, `<svg>`/`<math>`, `<iframe>`/`<object>`/`<embed>`/`<form>`, and unsafe CSS while preserving TipTap formatting, tables, code blocks, and custom NodeViews.

### 3.2 `S2-INT-02` — Public API Visibility, Ownership & Private Field Stripping (`PASS`)

- **Route & Query Enforcement**:
  - `GET /post` requires `AdminMiddleware` (rejects anonymous `401` and forged-JWT non-admin `403`).
  - `GET /post/getPostByID/:id` uses `PostService.getPublicPostById()` enforcing `{ _id, published: true, del_flag: 0 }` at MongoDB query level.
  - `GET /post/getPostByAuthorId` uses `PostService.getPublicPostsByUser()` enforcing `{ author: userId, published: true, del_flag: 0 }` at query level (`services/post.services.js:96-112`).
  - `GET /post/getPostToEdit` enforces `401` anonymous, `403` cross-user, `200` owner/verified admin.
  - Article version routes (`GET /articles/:slug/history`, `GET /articles/:slug/version/:version`) block anonymous access to drafts/deleted posts with `404` and **zero DB writes**, block cross-user draft access with `403`, and allow owner/verified admin or public published articles.
  - `SearchPostTool`, feeds, categories, collections, series, likes, bookmarks, and reading progress enforce `{ published: true, del_flag: 0 }`.
- **Private Field Projection Audit (`grep -rn "populate.*email"`)**:
  - In `services/post.services.js`, the only 3 `.populate('author', ...email...)` calls remain strictly on authenticated/admin paths: `getAll` (`L27`, `AdminMiddleware`), `getPostByUser` (`L54`, authenticated owner/admin `getPostByAuthor`), and internal/authenticated `getPostById` (`L550`, edit/update/delete/publish).
  - All public post endpoints use `PUBLIC_AUTHOR_SELECT` and `serializePublicPost()` stripping `aiContext`, `translation.aiContext`, `author.email`, and internal generation metadata.

### 3.3 `S2-INT-05` — Bilingual Publication Visibility (`PASS`)

- Verified in `services/post.services.js`:
  - `getPostBySlug()` restricts legacy root `Post` fallback strictly to unmigrated posts (`PostTranslation.countDocuments({ postId }) === 0`). When a secondary locale translation is published while the default locale remains unpublished, requesting the unpublished default-locale slug returns `404` rather than falling back to the root `Post`.
  - `getPublicPostsByUser()` (`services/post.services.js:126-143`) checks `postTransList` and explicitly skips posts whose exact requested `validLocale` translation exists with `published !== true`, preventing unpublished locale leakage on author profiles.
- Verified by `sprint2P0SecurityRemediation.test.js` Tests 3 & 4 and `sprint5BilingualHardening.test.ts` (14/14).

---

## 4. P1 Functional Integration Verification

### 4.1 `S2-INT-03` — Content Studio Outline Contract (`PASS`)

End-to-end trace verified:
- **Frontend types & Step 3 payload**: `ContentBrief.targetAudience` is `string[]` (`contentStudio.types.ts`), forwarded as `string[]` through Next.js proxy `src/app/api/ai/content-studio/outline/route.ts`.
- **Backend validation & normalization**: `utils/aiInputValidation.js` and `controllers/ai.controller.js` (`generateContentStudioOutline`) validate `targetAudience` as a required `string[]` (1–20 trimmed non-empty strings, max 200 chars each; rejects empty arrays, plain strings, non-string elements, oversized arrays/strings with HTTP `400`, zero silent coercion). Sibling `ContentBrief` fields (`tone`, `length`, `category`, `objective`) use compatible validation.
- **Generator & Governance**: Normalized `ContentBrief` passes to `OutlineGeneratorService` (`ai/content-studio/schemas.ts`) through `PromptRegistry` and `ExecutionFacade` with `AuthMiddleware` (`401`/`403`), `aiContentStudioLimiter` (`429`), `ConcurrencyLimitError` (`429`), explicit-only BrandVoice injection, retry policy, and secret redaction preserved. Backend never substitutes static boilerplate on errors.
- **Cross-layer note**: See `S2-INT-08` below regarding the frontend client-side `catch` fallback in `contentStudio.api.ts:601-676`.

### 4.2 `S2-INT-04` — Canonical Article Rendering Precedence (`PASS`)

End-to-end trace verified across `src/features/article/utils/resolveCanonicalArticleContent.ts`, `ArticleRenderer.tsx`, `buildTableOfContents.ts`, `/post/[slug]/page.tsx`, `/vi/post/[slug]/page.tsx`, `/post/[slug]/version/[version]/page.tsx`, `studioHandoff.ts`, `LivePreviewSystem.tsx`, and backend `PostService` translation markdown overlay:

1. **Precedence**: `Valid rich HTML (post.content)` → `Legacy blocks (blocks-v1)` → `Legacy Markdown` → `Empty content`.
2. **Stale `blocks-v1` fix**: When `contentVersion === "blocks-v1"` and both stale blocks and newer valid TipTap HTML exist, the resolver selects HTML for both body rendering and TOC generation.
3. **Mutual exclusion**: HTML and blocks are never rendered simultaneously.
4. **Empty stub handling**: Empty TipTap stubs (`<p></p>`, `<p><br></p>`) or stripped invalid HTML fall back cleanly to valid legacy blocks or Markdown.
5. **Sanitization**: Every HTML and Markdown-derived output passes through the centralized P0 `sanitizeHtml.ts` boundary.
6. **Verified by**: `s2P1CanonicalArticleRendering.test.ts` (8/8) and `sprint2P1ContentStudioOutlineContract.test.js` Test 8.

---

## 5. Deferred P2/P3 Risk Assessment

Per audit instructions, these findings were NOT modified; each was re-verified against current source.

### `S2-INT-06` (P2) — Missing TipTap Table Extension Registration
- **Current Status**: **OPEN**
- **Evidence**: `open-trash-tech/src/features/editor/extensions/index.ts:1-90` does not import or register `@tiptap/extension-table` (or row/cell/header extensions) in `createEditorExtensions()`.
- **User Impact**: Authors pasting or loading articles containing `<table>` markup into TipTap will lose table structure upon editor parse/autosave.
- **Data Integrity / Security Impact**: Medium data-fidelity loss on table-heavy articles edited in TipTap; zero security impact (tables survive sanitization in public rendering).
- **Blocks Production Readiness?**: No (conditional limitation; public table rendering works for existing HTML).
- **Blocks Sprint 3?**: No.
- **Recommended Priority**: High-priority P2 follow-up (early Sprint 3).

### `S2-INT-07` (P2) — Multi-Document Write Consistency, `ArticleVersion.html` Empty Edge Case, Locale-Shared Version History
- **Current Status**: **OPEN**
- **Evidence**: `open-trash-tech-be/models/articleVersion.schema.js:33-36` defines `html: { type: String, required: true }` and omits a `locale` field. Multi-document writes across `Post`, `PostTranslation`, and `ArticleVersion` rely on best-effort manual rollback rather than MongoDB multi-document transactions.
- **User Impact**: Bilingual posts share a single version timeline across `en`/`vi`; empty-HTML drafts can fail schema validation on version snapshot; rare mid-flight DB crashes during publish/create could leave orphan documents.
- **Data Integrity / Security Impact**: Moderate data consistency risk under crash/bilingual-rollback edge cases; zero authorization/XSS risk.
- **Blocks Production Readiness?**: No (manual rollback and duplicate-free create paths are tested in `wp43StudioEditorHandoff.test.js`).
- **Blocks Sprint 3?**: No.
- **Recommended Priority**: Medium-priority P2 (schedule when MongoDB replica-set transactions or bilingual version partitioning are planned).

### `S2-INT-08` (P2) — Frontend Content Studio Client-Side Mock Fallback on `4xx`/`429`/`503`
- **Current Status**: **OPEN**
- **Evidence**: `open-trash-tech/src/features/content-studio/api/contentStudio.api.ts:601-676` catches errors from both `/ai/v1/content-studio/outline` and `/api/ai/content-studio/outline` and returns a hardcoded 3-section client outline (`"Understanding the Foundations..."`, `"Critical Pitfalls..."`, `"Actionable Best Practices..."`) instead of surfacing `400`, `401`, `429`, or `503` errors to the user.
- **User Impact**: While valid Step 3 requests now succeed cleanly via `S2-INT-03`, if a user hits rate limiting (`429`), concurrency saturation (`429`), session expiry (`401`), or an upstream outage (`503`), the UI silently displays generic boilerplate instead of an actionable error/retry message.
- **Data Integrity / Security Impact**: Low-to-moderate UX/observability risk; does not bypass backend auth, rate limits, or publish anything automatically.
- **Blocks Production Readiness?**: No (conditional caveat — valid requests work end-to-end; error UX is degraded under saturation/outage).
- **Blocks Sprint 3?**: No, **but strongly recommended to fix first in Sprint 3** so long-form/research Content Studio steps surface real API errors.
- **Recommended Priority**: High-priority P2 (top of Sprint 3 backlog).

### `S2-INT-09` (P3) — Multi-Tab Autosave Concurrency & Parent-Only Inventory/Internal-Link Queries
- **Current Status**: **OPEN**
- **Evidence**: `AutoSaveQueueController` serializes saves within a single browser tab, but `PostService.updatePost` does not enforce optimistic concurrency (`updatedAt` / version precondition) across simultaneous tabs/devices. `ai/content-studio/content-inventory.service.ts:83-86` and `ai/agent/internalLink.agent.ts:50-55` query parent `Post` (`{ published: true, del_flag: 0 }`) without locale-specific `PostTranslation` filtering.
- **User Impact**: Editing the same draft in two browser tabs simultaneously uses last-write-wins; Vietnamese-only internal link suggestions may reference parent `Post` titles/slugs.
- **Data Integrity / Security Impact**: Low (owner-only multi-tab overwrite; no private draft leakage because `published: true, del_flag: 0` is enforced).
- **Blocks Production Readiness?**: No.
- **Blocks Sprint 3?**: No.
- **Recommended Priority**: P3 backlog.

### `S2-INT-10` (P3) — Admin Authorization Parity in Publishing & Ownership Helper
- **Current Status**: **PARTIALLY RESOLVED**
- **Evidence**: `OptionalAuthMiddleware` now preserves verified `role: checkingUser.role`. However, `controllers/publishing.controller.js:63`, `controllers/smartPublish.controller.js:50`, and `utils/aiInputValidation.js:106-120` (`verifyPostOwnership`) still enforce strict `post.author.toString() !== userId.toString()` without `isAdminUser` parity.
- **User Impact**: Admins cannot trigger `PublishingController`, `SmartPublishController`, or AI post-scoped endpoints on another user's post (fails closed with `403`, never fails open).
- **Data Integrity / Security Impact**: Zero privilege-escalation risk (strictly fail-closed); minor admin workflow friction.
- **Blocks Production Readiness?**: No.
- **Blocks Sprint 3?**: No.
- **Recommended Priority**: P3 backlog.

---

## 6. Explicit Limitations & Unverified Items

1. **Live MongoDB Integration Blocks**: Per Rule 1 (zero database modifications), `articleVersioning.test.ts` and `bilingualPost.test.ts` were executed with empty MongoDB env vars (`MONGO_URL="" MONGO_URI="" MONGODB_URI=""`), verifying their offline unit/schema/route suites (`3/3` and `7/7`) while intentionally skipping their live-DB write blocks.
2. **Live Gemini / External Provider Calls**: Per audit rules, zero live Gemini or external image API calls were made; all AI provider boundaries were verified using deterministic mocks.
3. **Browser E2E / Visual Smoke Testing**: No live browser session or production deployment smoke test was executed during this read-only static + unit/integration audit.
4. **Pre-existing ESLint Errors on Legacy Page Files**: Two existing App Router page files (`src/app/(marketing)/post/[slug]/page.tsx` and `src/app/(marketing)/vi/post/[slug]/page.tsx`) contain 12 pre-existing ESLint errors (`ENV` unused import and 5 `any` annotations each) that predate Sprint 2 P0/P1 changes.
5. **Pre-existing Unstaged Diff in Backend Repo**: `open-trash-tech-be/tests/sprint2P1ContentStudioOutlineContract.test.js` had a pre-existing unstaged diff (`1 file changed, 9 insertions(+), 5 deletions(-)`) before this audit began; it was not touched during the audit.
