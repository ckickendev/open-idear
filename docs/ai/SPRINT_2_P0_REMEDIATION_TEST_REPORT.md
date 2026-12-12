# OpenIdear — Sprint 2 P0 Security Remediation Test Report

**Date**: 2026-12-08  
**Environment**: Offline deterministic Node.js / Express HTTP / TypeScript verification (zero live Gemini API calls; `bilingualPost.test.ts` additionally verified against local MongoDB cleanly and cleaned up its temporary test records)  
**Repositories**:
- Frontend: `/Users/mac/Documents/workspace/workspace_coding/open-trash-tech`
- Backend: `/Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be`

---

## 1. Test Execution Summary

- **Backend Automated Suites**: **16 / 16 suites passed (`168 / 168` assertions, `0` failures)**
- **Frontend Automated Suites**: **4 / 4 suites passed (`39 / 39` assertions, `0` failures)**
- **Frontend TypeScript Check (`npx tsc --noEmit --skipLibCheck`)**: **PASS (exit code `0`, `0` errors)**
- **Frontend ESLint Check (all created/modified P0 files)**: **PASS (exit code `0`, `0` errors, `0` warnings)**

---

## 2. New P0 Security Test Suites

### 2.1 Frontend HTML Sanitization Suite (`S2-INT-01`)
- **File**: `open-trash-tech/src/lib/security/__tests__/s2P0HtmlSanitization.test.ts`
- **Command**:
  ```bash
  node --experimental-strip-types src/lib/security/__tests__/s2P0HtmlSanitization.test.ts
  ```
- **Result**: **12 / 12 passed (`0` failed)**
- **Verified Rendering Pipelines & Attack Vectors**:
  1. `<script>` tags stripped (inline, external `src`, uppercase `<SCRIPT>`, nested).
  2. Inline DOM event-handler attributes stripped (`onerror`, `onload`, `onclick`, `onmouseover`, `onfocus`, `ontoggle`).
  3. `javascript:`, `vbscript:`, `data:text/html`, mixed-case `JaVaScRiPt:`, tab/newline `java\t\nscript:`, and NUL-prefixed `\u0000javascript:` links neutralized across both rendered HTML (`<a>`) and direct `sanitizeSafeUrl()` guards.
  4. Malformed and mutated HTML payloads neutralized (`<img src=x onerror=alert(1)//`, `<<script>alert(1)//<</script>`, `<scr<script>ipt>`, unclosed nested tags).
  5. Dangerous `<img>` URLs dropped (`javascript:`, `data:image/svg+xml;utf8,<svg onload=...>`, protocol-relative `//evil.example/...`, backslash `/\evil.example/...`) while preserving `/uploads/...` and `https://...` images without leaking internal marker attributes.
  6. Inline `<svg onload=...>` / `<foreignObject>` and `<math>` mXSS vectors stripped.
  7. Active embeds and navigation-hijacking tags stripped (`<iframe>`, `<object>`, `<embed>`, `<base>`, `<meta http-equiv="refresh">`, `<form>`, `<input>`, `<button>`).
  8. CSS execution & UI redressing blocked (`<style>`, `expression()`, `background-image: url(javascript:...)`, `position: fixed; z-index: 999999`) while preserving legitimate TipTap `color` and `text-align` inline styles.
  9. Legitimate TipTap output preserved end-to-end (`h1`–`h6` with injected safe anchor IDs, `p`, `strong`, `em`, `u`, `s`, `mark`, `code`, `ul`, `ol[start]`, `blockquote`, external `<a rel="noopener noreferrer">`, internal `/post/...` & `#anchor` links, `<img data-media-id="...">`, `div[data-type="image-placeholder"]`, and `div[data-type="product-embed"]` extracted into `product-embed` segments, while stripping arbitrary `data-*` attributes from non-NodeView `<div>`s).
  10. Tables (wrapped in `.responsive-table-wrapper`) and `<pre><code class="language-typescript" data-language="typescript">` blocks containing `<`, `>`, `&&`, and literal `&lt;script&gt;` text preserved without corruption.
  11. `ArticleRenderer` Markdown/HTML block helpers (`renderSanitizedParagraphBlockHtml`, `renderSanitizedInlineBlockHtml`) and `VersionDiffViewer` snapshot preview (`renderSanitizedVersionPreviewHtml` for both HTML and Markdown snapshots) verified.
  12. Idempotency verified: `sanitizeArticleHtml(sanitizeArticleHtml(x)) === sanitizeArticleHtml(x)` and `sanitizeInlineHtml(sanitizeInlineHtml(x)) === sanitizeInlineHtml(x)`.

---

### 2.2 Backend Public Visibility, Ownership & Private Data Suite (`S2-INT-02` & Backend `S2-INT-01`)
- **File**: `open-trash-tech-be/tests/sprint2P0SecurityRemediation.test.js`
- **Command**:
  ```bash
  node -r ts-node/register tests/sprint2P0SecurityRemediation.test.js
  ```
- **Result**: **8 / 8 multi-assertion HTTP integration tests passed (`0` failed)**
- **Verified Controller/Middleware/Service Behaviors**:
  1. **`GET /post` Admin Gate**: Anonymous `GET /post` and `GET /post?status=trash` return `401`; authenticated non-admin returns `403` even when presenting a JWT with a forged `role: 1` claim; verified DB admin (`role: 1`) returns `200`.
  2. **`GET /post/getPostByID/:id` DB-Level Visibility**: Unpublished draft returns `404` and recorded `Post.findOne` filter is verified to contain `{ _id, published: true, del_flag: 0 }`; soft-deleted post (`del_flag: 1`) returns `404`; published non-deleted post returns `200` with `aiContext`, `translation.aiContext`, `author.email`, and `del_flag` stripped.
  3. **`GET /post/getPostBySlug/:slug` & Bilingual Partial Publish (`S2-INT-05`)**: Draft slug returns `404`; soft-deleted slug returns `404`; bilingual post where `"vi"` is published (`Post.published === true`) while `"en"` default-locale translation is unpublished (`published: false`) returns `404` on `/post/getPostBySlug/unpublished-en-root-draft-slug` and `200` on `/post/getPostBySlug/bai-viet-tieng-viet-da-xuat-ban?locale=vi` with zero private field leakage.
  4. **`GET /post/getPostByAuthorId` vs `GET /post/getPostByAuthor`**: Public `getPostByAuthorId` enforces `{ author, published: true, del_flag: 0 }` in `Post.find`, excludes drafts, deleted posts, and unpublished locale drafts, and strips `aiContext`/`author.email`. Private `getPostByAuthor` rejects anonymous (`401`) and cross-user `profileId` spoofing (`403`), while allowing the authenticated owner and verified admin (`200`).
  5. **Draft Edit & Side-Channel Protection**: `GET /post/getPostToEdit` enforces `401` anonymous, `403` cross-user, and `200` owner/admin; `GET /post/getSideInformation?postId=<otherUserDraft>` returns `404` instead of leaking draft existence.
  6. **ArticleVersion History & Snapshot Access Control**: Anonymous `GET /articles/:slug/history`, `GET /articles/:id/history`, and `GET /post/:slug/version/1.0` on unpublished drafts or deleted posts return `404`, enforce `{ published: true, del_flag: 0 }` at DB query level, and perform **zero** `ArticleVersion.create` writes; authenticated non-owner receives `403`; owner and verified admin receive `200`; public readers accessing published articles receive `200` with `author.email` omitted and legacy `<script>` tags stripped from `version.html`.
  7. **Public Feeds, Search, Likes, Bookmarks, Categories, Collections & Builtin AI Tools**: Verified `GET /post/getAllPosts`, `GET /post/getRecentlyData`, `GET /post/getTop10IdeasMonth`, `GET /post/search`, `GET /post/getMarkedByUser`, `GET /post/getLikeByUser`, `GET /category?status=trash` (`401`), `GET /category/getPostsByCategorySlug/:slug/:page`, `GET /collections/:slug` (filtering out unpublished drafts and deleted posts saved inside a public collection), `SearchPostTool`, and `ReadPostTool` (`type: "id"` returning `null` for drafts/deleted posts). Zero responses contained `aiContext`, `author.email`, password hashes, tokens, or `del_flag`.
  8. **Backend Defense-in-Depth HTML Sanitization on Write**: Verified `PostService.addPost` and `PostService.updatePost` strip `<script>`, `onclick`, `onerror`, `javascript:` URLs, `<iframe>`, and `<svg onload>` while preserving headings, formatting, `<img data-media-id="...">`, `div[data-type="image-placeholder"]`, and `published: false`.

---

## 3. Full Regression Matrix (Sprint 1 + Sprint 2 + Platform)

### 3.1 Backend Test Suites (`open-trash-tech-be`)

| # | Suite | Command | Passed / Total | Status |
|---|---|---|---|---|
| 1 | Sprint 2 P0 Security Remediation | `node -r ts-node/register tests/sprint2P0SecurityRemediation.test.js` | `8 / 8` | **PASS** |
| 2 | WP4.1A Security Hotfix | `node tests/wp41aSecurityHotfix.test.js` | `10 / 10` | **PASS** |
| 3 | WP4.1B Content Inventory | `node tests/wp41bContentInventory.test.js` | `8 / 8` | **PASS** |
| 4 | WP4.2 Prompt Governance | `node -r ts-node/register tests/wp42PromptGovernance.test.js` | `11 / 11` | **PASS** |
| 5 | WP4.3 Studio → Editor Handoff | `node -r ts-node/register tests/wp43StudioEditorHandoff.test.js` | `11 / 11` | **PASS** |
| 6 | Sprint 1 WP1 AI Security Hardening | `node -r ts-node/register tests/wp1AiSecurityHardening.test.js` | `15 / 15` | **PASS** |
| 7 | Sprint 1 WP2 Runtime Crash Fixes | `node -r ts-node/register tests/wp2RuntimeCrashFixes.test.js` | `17 / 17` | **PASS** |
| 8 | Sprint 1 WP3.2 Unified Retry Policy | `node -r ts-node/register tests/wp3RetryPolicy.test.js` | `16 / 16` | **PASS** |
| 9 | Sprint 1 WP3.3 Per-User Rate Limiting | `node -r ts-node/register tests/wp3RateLimit.test.js` | `9 / 9` | **PASS** |
| 10 | Sprint 1 WP3.4 Concurrency Limiter | `node -r ts-node/register tests/wp3ConcurrencyLimiter.test.js` | `12 / 12` | **PASS** |
| 11 | Sprint 1 WP3.4 Secondary Path Hardening | `node -r ts-node/register tests/wp3SecondaryPathHardening.test.js` | `6 / 6` | **PASS** |
| 12 | Admin Authorization | `node -r ts-node/register tests/adminAuthorization.test.js` | `9 / 9` | **PASS** |
| 13 | Production Readiness | `node -r ts-node/register tests/productionReadiness.test.js` | `12 / 12` | **PASS** |
| 14 | Article Versioning | `node -r ts-node/register tests/articleVersioning.test.ts` | `7 / 7` | **PASS** |
| 15 | Bilingual Post Architecture | `node -r ts-node/register tests/bilingualPost.test.ts` | `13 / 13` | **PASS** |
| 16 | Knowledge Collections | `node -r ts-node/register tests/collections.test.ts` | `4 / 4` | **PASS** |
| — | **Backend Total** | **16 Suites** | **`168 / 168`** | **ALL PASS** |

### 3.2 Frontend Test Suites & Static Analysis (`open-trash-tech`)

| # | Suite / Check | Command | Result | Status |
|---|---|---|---|---|
| 1 | S2-INT-01 HTML Sanitization Security Suite | `node --experimental-strip-types src/lib/security/__tests__/s2P0HtmlSanitization.test.ts` | `12 / 12` | **PASS** |
| 2 | WP4.3 Studio → Editor Handoff Frontend Suite | `node --experimental-strip-types src/features/editor/__tests__/wp43StudioEditorHandoff.test.ts` | `6 / 6` | **PASS** |
| 3 | Bilingual Editor & Autosave Suite | `npm run test:editor` | `7 / 7` | **PASS** |
| 4 | Sprint 5 Bilingual Hardening & QA Suite | `npm run test:sprint5` | `14 / 14` | **PASS** |
| 5 | TypeScript Non-Emitting Compiler Verification | `npx tsc --noEmit --skipLibCheck` | `0 errors` (exit `0`) | **PASS** |
| 6 | Targeted ESLint on Modified/New P0 Files | `npx eslint src/lib/security/sanitizeHtml.ts src/lib/security/__tests__/s2P0HtmlSanitization.test.ts src/features/preview/components/HtmlRenderer.tsx src/features/article/components/HTMLRenderer.tsx src/features/article/components/ArticleRenderer.tsx src/features/article/components/ArticleCTA.tsx src/features/article/versioning/components/VersionDiffViewer.tsx "src/app/(marketing)/shop/[slug]/page.tsx"` | `0 errors, 0 warnings` (exit `0`) | **PASS** |
| — | **Frontend Total** | **4 Test Suites + TypeScript + ESLint** | **`39 / 39` + `0` TS/Lint errors** | **ALL PASS** |
