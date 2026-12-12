# OpenIdear — Sprint 2 P1 Remediation Test Report

**Date**: 2026-12-08  
**Mode**: Deterministic offline Node.js / Express HTTP / TypeScript / ESLint verification (mocked AI provider boundary; zero live Gemini API calls; `bilingualPost.test.ts` also verified against local MongoDB and cleaned up temporary records)  
**Repositories**:
- Frontend: `/Users/mac/Documents/workspace/workspace_coding/open-trash-tech`
- Backend: `/Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be`

---

## 1. Overall Verification Summary

- **Backend Automated Test Suites**: **17 / 17 suites passed (`176 / 176` assertions, `0` failed)**
- **Frontend Automated Test Suites**: **7 / 7 suites passed (`62 / 62` assertions, `0` failed)**
- **Frontend TypeScript Check (`npx tsc --noEmit --skipLibCheck`)**: **PASS (exit code `0`, `0` errors)**
- **Frontend Targeted ESLint Check (all new/modified P1 modules)**: **PASS (exit code `0`, `0` errors, `0` warnings)**

---

## 2. New Sprint 2 P1 Test Suites

### 2.1 Backend Route & Controller Suite (`S2-INT-03` & Backend `S2-INT-04`)
- **File**: `open-trash-tech-be/tests/sprint2P1ContentStudioOutlineContract.test.js`
- **Command**:
  ```bash
  node -r ts-node/register tests/sprint2P1ContentStudioOutlineContract.test.js
  ```
- **Result**: **8 / 8 passed (`0` failed)**
- **Route/Controller Evidence**:
  1. Valid frontend Step 3 `GenerateOutlineRequest` (`targetAudience: ["Backend Engineers"]`) returns HTTP `200` on both `POST /ai/v1/content-studio/outline` and `POST /api/ai/content-studio/outline`.
  2. Multiple `targetAudience` entries (`["  Backend Engineers  ", "Database Reliability Engineers", "System Architects "]`) are trimmed, preserved in order, and verified inside the rendered `content-studio-outline.v1.md` prompt delivered to the mocked provider.
  3. Empty array `targetAudience: []` returns HTTP `400` (`providerCallCount === 0`).
  4. Non-array `targetAudience` values (`"Backend Engineers"`, `""`, `null`, `12345`, `{ audience: "..." }`, `true`) return HTTP `400` without silent coercion (`providerCallCount === 0`).
  5. Arrays containing empty, whitespace-only, or non-string entries (`[""]`, `["   "]`, `["Backend Engineers", ""]`, `["Backend Engineers", 42]`, `["Backend Engineers", null]`, `["Backend Engineers", { name: "SRE" }]`, `["Backend Engineers", ["Nested"]]`) return HTTP `400` (`providerCallCount === 0`).
  6. Oversized arrays (`21` items > max `20`), oversized entries (`201` chars > max `200`), and malformed sibling `ContentBrief` fields (`tone: 123`, `tone: "   "`, `length: {}`, `category: ""`, `objective` > `500` chars) return HTTP `400` (`providerCallCount === 0`).
  7. Missing auth returns `401`; deactivated user returns `403`; explicit `brandVoiceId` injects subordinate `<brand_voice_style>` rules; `ConcurrencyLimitError` returns `429` + `Retry-After` without direct fallback; upstream errors redact `AIza...` API keys without returning fabricated boilerplate; `aiContentStudioLimiter` enforces the shared per-user quota (`429` + `Retry-After` on request `#16`) across `/ai/v1/content-studio/outline` and `/api/ai/content-studio/outline`.
  8. `PostService.getPublicPostById` and `PostService.getPostBySlug` overlay `translation.markdown` for legacy Markdown translations while stripping `aiContext` and `author.email`.

---

### 2.2 Frontend Canonical Article Rendering Suite (`S2-INT-04` & Frontend `S2-INT-03` Proxy)
- **File**: `open-trash-tech/src/features/article/__tests__/s2P1CanonicalArticleRendering.test.ts`
- **Command**:
  ```bash
  node --experimental-strip-types src/features/article/__tests__/s2P1CanonicalArticleRendering.test.ts
  ```
- **Result**: **8 / 8 passed (`0` failed)**
- **Rendering Regression Evidence**:
  1. `contentVersion: "blocks-v1"` with both stale initial AI `blocks` and newer edited TipTap `htmlContent` resolves `mode: "html"`, renders the edited HTML, omits all stale block strings, and builds `TableOfContents` headings from the edited HTML rather than stale `block-*` IDs.
  2. Legacy post with `blocks` and empty `htmlContent` resolves `mode: "blocks"`, renders structured blocks (`id="block-..."`), and builds block-based TOC items.
  3. Legacy post with Markdown (`markdownContent`, or raw Markdown inside `htmlContent`) and no HTML/blocks resolves `mode: "html"` (`source: "markdown"`) through `marked` + centralized P0 `sanitizeArticleHtml`.
  4. Empty or invalid HTML (`""`, `"   "`, `"<p></p>"`, `"<p><br></p>"`, `'<script>alert("xss")</script>'`, `'<img src="javascript:alert(1)">'`, `'<iframe src="https://evil.example"></iframe>'`) safely falls back to valid legacy `blocks` or valid legacy `markdown`.
  5. Strict mutual exclusion verified across `resolveCanonicalArticleContent` and `ArticleRenderer.tsx` so HTML and blocks are never rendered together.
  6. Valid TipTap tables (`.responsive-table-wrapper`), `<pre><code>` blocks (with `<`, `>`, and `#` comments), `<img data-media-id="...">`, external/internal links, blockquotes, lists, inline marks, and custom TipTap NodeViews (`image-placeholder`, `product-embed`) remain intact.
  7. XSS payloads (`<script>`, `onclick`, `onerror`, `javascript:`, `vbscript:`, `<svg onload>`, `data:image/svg+xml`, `<iframe>`) are neutralized across authoritative HTML, Markdown fallback, and structured blocks via the centralized P0 sanitizer.
  8. Public article (`resolveCanonicalArticleContent` + `buildSanitizedHtmlSegments`) and Editor/Draft preview (`resolvePostEditorContent` + `buildSanitizedHtmlSegments`) resolve identical sources and segments across edited `blocks-v1` posts, `<p></p>` stubs with legacy blocks, and legacy Markdown-only posts; frontend Step 3 `GenerateOutlineRequest` and `/api/ai/content-studio/outline/route.ts` enforce `targetAudience: string[]`.

---

## 3. Full Regression Matrix

### 3.1 Backend Test Suites (`open-trash-tech-be`)

| # | Suite | Exact Command | Passed / Total | Status |
|---|---|---|---|---|
| 1 | Sprint 2 P1 Outline & Brief Contract | `node -r ts-node/register tests/sprint2P1ContentStudioOutlineContract.test.js` | `8 / 8` | **PASS** |
| 2 | Sprint 2 P0 Security Remediation | `node -r ts-node/register tests/sprint2P0SecurityRemediation.test.js` | `8 / 8` | **PASS** |
| 3 | WP4.1A Security Hotfix | `node tests/wp41aSecurityHotfix.test.js` | `10 / 10` | **PASS** |
| 4 | WP4.1B Content Inventory | `node tests/wp41bContentInventory.test.js` | `8 / 8` | **PASS** |
| 5 | WP4.2 Prompt Governance | `node -r ts-node/register tests/wp42PromptGovernance.test.js` | `11 / 11` | **PASS** |
| 6 | WP4.3 Studio → Editor Handoff | `node -r ts-node/register tests/wp43StudioEditorHandoff.test.js` | `11 / 11` | **PASS** |
| 7 | Sprint 1 WP1 AI Security Hardening | `node -r ts-node/register tests/wp1AiSecurityHardening.test.js` | `15 / 15` | **PASS** |
| 8 | Sprint 1 WP2 Runtime Crash Fixes | `node -r ts-node/register tests/wp2RuntimeCrashFixes.test.js` | `17 / 17` | **PASS** |
| 9 | Sprint 1 WP3.2 Unified Retry Policy | `node -r ts-node/register tests/wp3RetryPolicy.test.js` | `16 / 16` | **PASS** |
| 10 | Sprint 1 WP3.3 Per-User Rate Limiting | `node -r ts-node/register tests/wp3RateLimit.test.js` | `9 / 9` | **PASS** |
| 11 | Sprint 1 WP3.4 Concurrency Limiter | `node -r ts-node/register tests/wp3ConcurrencyLimiter.test.js` | `12 / 12` | **PASS** |
| 12 | Sprint 1 WP3.4 Secondary Path Hardening | `node -r ts-node/register tests/wp3SecondaryPathHardening.test.js` | `6 / 6` | **PASS** |
| 13 | Admin Authorization | `node -r ts-node/register tests/adminAuthorization.test.js` | `9 / 9` | **PASS** |
| 14 | Production Readiness | `node -r ts-node/register tests/productionReadiness.test.js` | `12 / 12` | **PASS** |
| 15 | Article Versioning | `node -r ts-node/register tests/articleVersioning.test.ts` | `7 / 7` | **PASS** |
| 16 | Bilingual Post Architecture | `node -r ts-node/register tests/bilingualPost.test.ts` | `13 / 13` | **PASS** |
| 17 | Knowledge Collections | `node -r ts-node/register tests/collections.test.ts` | `4 / 4` | **PASS** |
| — | **Backend Total** | **17 Suites** | **`176 / 176`** | **ALL PASS** |

### 3.2 Frontend Test Suites & Static Analysis (`open-trash-tech`)

| # | Suite / Verification | Exact Command | Result | Status |
|---|---|---|---|---|
| 1 | Sprint 2 P1 Canonical Article Rendering | `node --experimental-strip-types src/features/article/__tests__/s2P1CanonicalArticleRendering.test.ts` | `8 / 8` | **PASS** |
| 2 | Sprint 2 P0 HTML Sanitization | `node --experimental-strip-types src/lib/security/__tests__/s2P0HtmlSanitization.test.ts` | `12 / 12` | **PASS** |
| 3 | WP4.3 Studio → Editor Handoff | `node --experimental-strip-types src/features/editor/__tests__/wp43StudioEditorHandoff.test.ts` | `6 / 6` | **PASS** |
| 4 | Bilingual Editor & Autosave | `npm run test:editor` | `7 / 7` | **PASS** |
| 5 | Sprint 5 Bilingual Hardening & QA | `npm run test:sprint5` | `14 / 14` | **PASS** |
| 6 | Bilingual Routing, SSR & SEO | `npm run test:bilingual` | `6 / 6` | **PASS** |
| 7 | Multilingual AI Workflows | `npm run test:multilingual-ai` | `9 / 9` | **PASS** |
| 8 | TypeScript Compiler Check | `npx tsc --noEmit --skipLibCheck` | `0 errors` (exit `0`) | **PASS** |
| 9 | Targeted ESLint on P1 Modules | `npx eslint src/features/article/utils/resolveCanonicalArticleContent.ts src/features/article/utils/buildTableOfContents.ts src/features/article/components/ArticleRenderer.tsx src/features/article/index.ts src/features/editor/utils/studioHandoff.ts src/features/preview/components/LivePreviewSystem.tsx src/app/api/ai/content-studio/outline/route.ts "src/app/(marketing)/post/[slug]/version/[version]/page.tsx" src/features/article/__tests__/s2P1CanonicalArticleRendering.test.ts` | `0 errors, 0 warnings` (exit `0`) | **PASS** |
| — | **Frontend Total** | **7 Test Suites + TypeScript + ESLint** | **`62 / 62` + `0` TS/Lint errors** | **ALL PASS** |

---

## 4. Skipped / Omitted Checks & Reasons

| Check | Reason |
|---|---|
| Live Gemini API calls | Prohibited by remediation rules (`Do not use live Gemini calls. Mock the provider boundary in tests.`). |
| Repo-wide `npm run lint` | Omitted as a blocking gate due to pre-existing unrelated lint errors in untouched legacy modules (`auth`, `dashboard`, `courses`, `users`, `lib/api/axios.ts`), documented in `SPRINT_2_FINAL_INTEGRATION_TEST_REPORT.md`; targeted ESLint passed with `0` errors and `0` warnings on all new/rewritten P1 modules. |
