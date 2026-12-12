# OpenIdear — Sprint 2 P1 Remediation Implementation Report

**Date**: 2026-12-08  
**Scope**: Focused Sprint 2 P1 remediation (`S2-INT-03` & `S2-INT-04` only; P2/P3 findings deferred; Sprint 3 not started)  
**Repositories**:
- Frontend: `/Users/mac/Documents/workspace/workspace_coding/open-trash-tech` (`develop` @ `b445312d1045032a476852e4faf5a7f9b1a78efd`)
- Backend: `/Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be` (`develop` @ `b6be018e870d35affeb85c91eb8250ccbabeb02f`)

---

## 1. Executive Summary & Finding Dispositions

| Finding | Severity | Status | Summary |
|---|---|---|---|
| `S2-INT-03` | **P1** | **RESOLVED** | Unified the canonical `ContentBrief` contract (`targetAudience: string[]`) across `utils/aiInputValidation.js`, `AIController.generateContentStudioOutline`, `ai/content-studio/schemas.ts`, `OutlineGeneratorService`, and Next.js proxy `/api/ai/content-studio/outline`. |
| `S2-INT-04` | **P1** | **RESOLVED** | Established canonical HTML-first article rendering (`resolveCanonicalArticleContent`) across `ArticleRenderer`, `TableOfContents`, historical version snapshots, and Editor/Draft preview fallback checks, reusing the centralized P0 HTML sanitizer without mutating database records. |
| `S2-INT-01` & `S2-INT-02` (plus `S2-INT-05`) | **P0 / P1** | **INTACT (VERIFIED)** | All Sprint 2 P0 HTML sanitization and public API visibility/authorization/redaction controls remain intact and verified by automated suites. |

> **Governance Note**: Per completion gate rules, Sprint 2 is **not** declared Production Ready solely from unit/integration tests; a separate final read-only integration audit and review should sign off on production readiness. Sprint 3 has **not** started.

---

## 2. `S2-INT-03` — Canonical `ContentBrief` & Step 3 Outline Contract

### 2.1 Root Cause
- The established product and frontend contract (`src/features/content-studio/types/contentStudio.types.ts:199-205`, `ContentBriefEditor.tsx`, `useContentStudio.ts:376-380`, and backend `ContentBriefSchema` in `ai/content-studio/schemas.ts:175-182`) represents `ContentBrief.targetAudience` as `string[]` (multi-select audience chips).
- `AIController.generateContentStudioOutline` (`controllers/ai.controller.js:1676`) validated `contentBrief.targetAudience` with `validateRequiredString()`, which immediately failed `typeof value !== "string"` and rejected 100% of valid Step 3 outline HTTP requests with `400 Bad Request`.
- Pre-implementation inspection also identified two adjacent contract inconsistencies:
  1. `AIController.generateContentStudioOutline` checked a non-existent `contentBrief.keyTakeaway` field instead of validating `tone`, `length`, `category`, and `objective` at the HTTP `400` boundary (allowing malformed types on sibling fields to reach `OutlineGeneratorInputSchema.parse` and surface as HTTP `500`).
  2. Next.js proxy route `src/app/api/ai/content-studio/outline/route.ts` previously accepted `z.union([z.array(...), z.string()])`, allowed whitespace-only array entries, and stripped optional `brandVoice` / `brandVoiceId` parameters before forwarding to Express.

### 2.2 Canonical `ContentBrief` Contract
Shared across `contentStudio.types.ts`, `/api/ai/content-studio/outline/route.ts`, `utils/aiInputValidation.js`, and `ai/content-studio/schemas.ts`:

| Field | Canonical Type | Validation & Normalization Rules |
|---|---|---|
| `targetAudience` | `string[]` (required) | Must be an `Array` of `1..20` entries (`CONTENT_BRIEF_LIMITS.MIN_TARGET_AUDIENCES = 1`, `MAX_TARGET_AUDIENCES = 20`). Every entry must strictly have `typeof entry === "string"` (no silent `String(...)` coercion of numbers, objects, booleans, or `null`). Each entry is `.trim()`-normalized, must be non-empty (`>= 1` char), and `<= 200` chars. Order and all valid entries are preserved. Raw strings or empty arrays return HTTP `400`. |
| `tone` | `string` | Non-empty trimmed string `<= 200` chars (defaults to `"Technical"` only when `undefined` on minimal API calls; rejects `null`, `""`, whitespace, non-strings, or `> 200` chars with HTTP `400`). |
| `length` | `string` | Non-empty trimmed string `<= 200` chars (defaults to `"Medium — 1,500–2,500 words"` only when `undefined`; rejects invalid/empty/oversized values with HTTP `400`). |
| `category` | `string` | Non-empty trimmed string `<= 200` chars (defaults to normalized `idea.category || "General"` only when `undefined`; rejects invalid/empty/oversized values with HTTP `400`). |
| `objective` | `string` | Non-empty trimmed string `<= 500` chars (defaults to `"Educate"` only when `undefined`; rejects invalid/empty/oversized values with HTTP `400`). |

### 2.3 Prompt & Governance Preservation
- `OutlineGeneratorService.generateOutline()` joins the validated `string[]` (`contentBrief.targetAudience.join(", ")`) into `promptInput.targetAudience` and executes through `aiExecutionFacade.execute()` → `PromptRegistry` (`content-studio-outline` `v1`) → `PromptBuilder`.
- `AuthMiddleware`, per-user `aiContentStudioLimiter` (shared `ai_content_studio` workload bucket across `/ai/v1/content-studio/outline` and `/api/ai/content-studio/outline`), WP3.4 concurrency permits, WP3.2 retry policy, explicit-only `BrandVoice` resolution, and secret redaction remain completely unchanged. No direct Gemini fallback or static mock boilerplate was introduced.

---

## 3. `S2-INT-04` — Canonical Article Rendering Precedence

### 3.1 Root Cause
- Content Studio (`buildStudioDraftPayload`) and `AIController.oneClickPublish` create initial drafts with `contentVersion: "blocks-v1"` and `blocks: articleBlocks` alongside `content` (HTML) and `markdown`.
- When an author edits the draft in TipTap Editor, `EditorShell` autosave and `PATCH /post/update` persist the updated authoritative TipTap HTML to `post.content` (`Post` and `PostTranslation`) without regenerating `post.blocks` or mutating `contentVersion`.
- `ArticleRenderer.tsx` previously checked `if (contentVersion !== "blocks-v1" || !blocks || blocks.length === 0)` — causing `/post/[slug]`, `/vi/post/[slug]`, and `/post/[slug]/version/[version]` to render the stale unedited initial AI `blocks` instead of the author's edited `post.content` HTML, and causing `buildTableOfContents(postData.blocks)` to emit stale `#block-...` heading anchors.

### 3.2 Canonical Article Rendering Precedence Contract
Implemented in `src/features/article/utils/resolveCanonicalArticleContent.ts` (and mirrored in `hasMeaningfulRichHtml` inside `src/features/editor/utils/studioHandoff.ts`):

1. **Tier 1 — Authoritative Rich HTML (`post.content` / `htmlContent`)**:
   - Selected whenever `isRichHtmlContent(rawHtml)` is `true` **and** `sanitizedHtml = sanitizeArticleHtml(rawHtml)` passes `hasMeaningfulSanitizedHtml(sanitizedHtml)` (contains visible text OR at least one valid `<img>`, `<table>`, `<hr>`, or supported TipTap NodeView `div[data-type="image-placeholder"|"product-card"|"product-embed"]`).
   - Wins even when `contentVersion === "blocks-v1"` and stale `blocks` or `markdown` exist.
   - Returns `{ mode: "html", source: "html", html: sanitizedHtml, blocks: null }`.
2. **Tier 2 — Legacy Structured Blocks (`post.blocks`)**:
   - Selected only when Tier 1 does not match (missing HTML, empty `<p></p>` / `<p><br></p>` TipTap stub, non-HTML string, or malicious HTML that sanitizes to empty) and `blocks` contains at least one valid typed `ArticleBlock`.
   - Returns `{ mode: "blocks", source: "blocks", html: "", blocks: validBlocks }`.
3. **Tier 3 — Legacy Markdown (`post.markdown`, or non-HTML Markdown stored in `post.content`)**:
   - Selected only when neither Tier 1 nor Tier 2 matches and non-empty Markdown exists.
   - Parsed via `marked` and sanitized through the existing centralized P0 `renderSanitizedParagraphBlockHtml` / `sanitizeArticleHtml` pipeline.
   - Returns `{ mode: "html", source: "markdown", html: sanitizedMarkdownHtml, blocks: null }`.
4. **Tier 4 — Empty Fallback**:
   - Returns `{ mode: "empty", source: "empty", html: "", blocks: null }`.

### 3.3 Backward Compatibility & Security Guarantees
- **Strict Mutual Exclusion**: `ArticleRenderer` renders *either* `renderPlan.blocks` *or* `<HTMLRenderer html={renderPlan.html} />` — HTML and blocks are never rendered together.
- **No Database Mutation or Migration**: Stored `blocks`, `markdown`, and `contentVersion` remain untouched in MongoDB; `PostService.getPublicPostById` and `getPostBySlug` now also copy `translation.markdown` onto `postObj.markdown` so legacy Markdown-only translations resolve Tier 3 cleanly.
- **Single Centralized P0 Sanitizer**: All HTML and Markdown rendering reuses `src/lib/security/sanitizeHtml.ts`. Additionally, `LivePreviewSystem.tsx` (`onOpenNewWindow`) now passes draft HTML through `sanitizeArticleHtml()` and escapes `title` before `win.document.write(...)`.
- **Consistent TOC & Editor Preview**: `buildCanonicalTableOfContents()` generates heading anchors matching `HtmlRenderer` (`slugifyHeading`) when Tier 1/3 HTML is active and `block-${id}` anchors when Tier 2 `blocks` is active. `resolvePostEditorContent()` uses `hasMeaningfulRichHtml()` so empty `<p></p>` or stripped-script stubs fall back to legacy content identically in Editor preview and Public reader.

---

## 4. Files Changed & Rationale

### Backend (`open-trash-tech-be`)
- `utils/aiInputValidation.js` — Added `CONTENT_BRIEF_LIMITS`, `validateRequiredStringArray`, `validateAndNormalizeContentBrief`, and `validateAndNormalizeContentIdea` (`S2-INT-03`).
- `controllers/ai.controller.js` — Replaced `validateRequiredString(contentBrief.targetAudience, ...)` in `generateContentStudioOutline` with `validateAndNormalizeContentIdea` + `validateAndNormalizeContentBrief` (`S2-INT-03`).
- `ai/content-studio/schemas.ts` — Enforced non-empty trimmed bounds (`1..20` items, `<= 200` chars/entry) on `ContentBriefSchema` (`S2-INT-03`).
- `ai/content-studio/outline-generator.ts` — Converted `OutlineGeneratorInputSchema.parse` to `.safeParse` throwing a `400 VALIDATION_ERROR` (non-fallback) on direct-call schema violations (`S2-INT-03`).
- `services/post.services.js` — Propagated `translation.markdown` in `getPublicPostById` and `getPostBySlug` for legacy Markdown translation rendering (`S2-INT-04`).
- `tests/sprint2P1ContentStudioOutlineContract.test.js` *(new)* — 8 route/controller/service regression tests covering `S2-INT-03` and backend `S2-INT-04` Markdown overlay.

### Frontend (`open-trash-tech`)
- `src/app/api/ai/content-studio/outline/route.ts` — Aligned proxy Zod schema strictly with `targetAudience: string[]` (`1..20` non-empty trimmed strings `<= 200` chars) and forwarded optional `brandVoice` / `brandVoiceId` (`S2-INT-03`).
- `src/features/article/utils/resolveCanonicalArticleContent.ts` *(new)* — Pure canonical 4-tier article content resolver reusing centralized P0 `sanitizeArticleHtml` (`S2-INT-04`).
- `src/features/article/components/ArticleRenderer.tsx` — Delegated rendering to `resolveCanonicalArticleContent` with optional `markdownContent` support and strict mutual exclusion between HTML and blocks (`S2-INT-04`).
- `src/features/article/utils/buildTableOfContents.ts` & `src/features/article/index.ts` — Added `buildTableOfContentsFromHtml` and `buildCanonicalTableOfContents` aligned with the active render branch (`S2-INT-04`).
- `src/app/(marketing)/post/[slug]/page.tsx`, `src/app/(marketing)/vi/post/[slug]/page.tsx`, `src/app/(marketing)/post/[slug]/version/[version]/page.tsx` — Passed `markdownContent` to `ArticleRenderer`, wired `buildCanonicalTableOfContents`, and prioritized authoritative `postData.readtime` (`S2-INT-04`).
- `src/features/editor/utils/studioHandoff.ts` — Added `hasMeaningfulRichHtml()` so empty `<p></p>` or script-only HTML stubs fall back to legacy content consistently with public rendering (`S2-INT-04`).
- `src/features/preview/components/LivePreviewSystem.tsx` — Applied centralized P0 `sanitizeArticleHtml` and title escaping to `onOpenNewWindow` preview (`S2-INT-01` / `S2-INT-04` defense-in-depth).
- `src/features/article/__tests__/s2P1CanonicalArticleRendering.test.ts` *(new)* — 8 rendering & cross-surface consistency regression tests covering `S2-INT-04` and frontend Step 3 `ContentBrief` alignment.

---

## 5. Deferred P2 / P3 Findings (Unchanged per Strict Scope)

- **`S2-INT-06` (`P2` — OPEN)**: `@tiptap/extension-table` is not registered in `createEditorExtensions()`, causing `<table>` markup loaded into TipTap to flatten on subsequent editor save.
- **`S2-INT-07` (`P2` — OPEN)**: Multi-document writes across `Post`, `PostTranslation`, and `ArticleVersion` run without MongoDB transactions on `updatePost`/`publicPost`/versioning; `ArticleVersion.html` `required: true` empty-string edge case; locale-shared version history.
- **`S2-INT-08` (`P2` — OPEN)**: Frontend `contentStudioApi.ts` catches `4xx`/`429`/`503` errors and substitutes client-side mock data containing fabricated PC hardware slugs.
- **`S2-INT-09` (`P2` — OPEN)**: Multi-tab last-write-wins autosave (no optimistic concurrency check) and parent-only locale queries in `ContentInventoryService` / `InternalLinkAgent`.
- **`S2-INT-10` (`P3` — PARTIALLY RESOLVED)**: `OptionalAuthMiddleware` preserves `role`, while `PublishingController`, `SmartPublishController`, and `verifyPostOwnership` still check strict author equality without `isAdminUser`.
