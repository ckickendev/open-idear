# Sprint 2 Audit Report — WP4.1: Content Inventory & Real Article Queries

**Audit Date**: 2026-12-07  
**Status**: Complete (Read-Only)  
**Verdict**: **CONDITIONAL GO** (No DB migration needed; immediate security + query + mock-removal fixes required)

---

## 1. Objective & Verification Scope

Verify how OpenIdear Content Intelligence, Internal Linking, Search Tools, and Post Services query MongoDB `Post` / `PostTranslation` documents, check index coverage, and identify synthetic fallbacks replacing real article inventory.

---

## 2. Canonical Schema & Index Verification

### 2.1 `Post` Schema (`open-trash-tech-be/models/post.schema.js`)
Verified field definitions:
- **Publication flag**: `published: { type: Boolean, default: false }` (line 24). There is **no** `isPublished` field and **no** `status` field.
- **Soft-delete flag**: `del_flag: { type: Number, default: 0 }` where `0` = active and `1` = soft-deleted (lines 41–44). There is **no** `isDeleted` boolean field.
- **Ownership**: `author: { type: ObjectId, ref: "user", required: true }` (line 18). There is **no** `userId` field on `Post`.
- **Taxonomy & Media**: `category: ObjectId (ref "category")`, `tags: [ObjectId (ref "tag")]`, `image: ObjectId (ref "media")`.
- **Bilingual fields**: `defaultLocale: "en" | "vi"`, `availableLocales: [String]`.
- **Structured content**: `contentVersion: "html-v1" | "blocks-v1"` (default `"html-v1"`), `blocks: [Schema.Types.Mixed]`, `hero`, `aiContext`, `seo`, `currentVersionId`, `latestVersion`.

### 2.2 `PostTranslation` Schema (`open-trash-tech-be/models/postTranslation.schema.js`)
- Holds locale-specific content (`postId`, `locale: "en" | "vi"`, `title`, `slug`, `description`, `content`, `markdown`, `text`, `contentVersion`, `blocks`, `hero`, `aiContext`, `seo`, `published`, `publishedAt`).
- Compound unique indexes: `{ postId: 1, locale: 1 }` and `{ locale: 1, slug: 1 }`.

### 2.3 Existing Index Coverage (`open-trash-tech-be/models/post.schema.js:174-177`)
Verified indexes already defined on `postSchema`:
1. `{ author: 1, createdAt: -1 }`
2. `{ category: 1, createdAt: -1 }`
3. `{ published: 1, del_flag: 1, createdAt: -1 }` — **Exact match for `{ published: true, del_flag: 0 }` sorted by `createdAt: -1`**.
4. `{ text: "text" }`

**Conclusion**: **Zero database migrations or schema changes are required for WP4.1.**

---

## 3. Verified Broken Queries & Synthetic Fallbacks

| Component & Location | Current Behavior (Verified) | Root Cause / Impact | Required Fix |
|---|---|---|---|
| **`ContentInventoryService.inspectInventory()`**<br>`ai/content-studio/content-inventory.service.ts:49-56, 399` | Queries `Post.find({ isDeleted: { $ne: true }, $or: [{ isPublished: true }, { status: "published" }] })` with no `.populate("tags")` and no `.limit()`. Hardcodes `draftCount = 0`. | `isDeleted`, `isPublished`, and `status` do not exist on `Post`. Always matches **0 real articles**; raw tag ObjectIds become `[""]`; unbounded query risk. | Query `{ published: true, del_flag: 0 }` (and optional locale overlay via `PostTranslation`), `.populate("category", "name slug").populate("tags", "name slug")`, apply bounded `.limit(MAX_INVENTORY_POSTS)` (e.g. `200`). Compute real `draftCount` (scoped or omitted for public global inventory). |
| **Synthetic Mock Replacement**<br>`ai/content-studio/content-inventory.service.ts:120-290, 387-437`<br>& `ai/content-studio/idea-generator.ts:132, 241, 245` | When `topic` matches `/gpu\|pc hardware\|hardware\|graphics card\|vram\|cpu\|ram/i` (or `articles.length === 0`), replaces DB state with **7 hardcoded fake PC hardware articles** (`"What is VRAM?"`, `"RTX 3060 vs 4060 vs 5060"`, fake slugs `what-is-vram`, `gaming-cpu-guide`, `publishedCount = 7`). For non-hardware topics, lines 429–437 invent a fake slug `${slugify(topic)}-foundations`. | Content Studio suggests links to non-existent URLs (404s) and plans ideas around fabricated inventory instead of real DB state. | Remove synthetic PC hardware inventory and fabricated fallback internal links completely. Return honest empty inventory (`hasInventory: false`, `publishedCount: 0`, `internalLinkOpportunities: []`) when DB has 0 matching posts. |
| **`SearchPostTool.execute()`**<br>`ai/tool/builtin/index.ts:59-71` | Registered with `requiredRole: "public"`, executes `Post.find({ del_flag: 0, $or: [{ title: { $regex: args.query } }, { content: { $regex: args.query } }] })`. | **P0 Security Vulnerability**: Missing `published: true` exposes unpublished private drafts across all authors to any caller; unescaped `args.query` creates a **ReDoS** risk. | Enforce `{ published: true, del_flag: 0 }`, escape regex metacharacters in `args.query`, cap result limit safely (e.g. `<= 20`), and exclude sensitive internal fields via `.select(...)`. |
| **`InternalLinkAgent.execute()`**<br>`ai/agent/internalLink.agent.ts:50-58` | Queries `{ published: true }` without `del_flag: 0`; selects `tags` without `.populate("tags", "name slug")`. | Soft-deleted articles (`del_flag: 1`) with `published: true` can be recommended as internal links; raw tag ObjectIds sent to the LLM degrade link relevance. | Add `del_flag: 0` filter and `.populate("tags", "name slug")` (plus optional `PostTranslation` locale alignment). |
| **`PostService.getLastestPostByUser()`**<br>`services/post.services.js:23-26` | Queries `Post.find({ userId })`. | `Post` stores ownership in `author`, not `userId`. Always returns `[]`. | Query `{ author: userId, del_flag: 0 }`. |
| **`PostService.getPostByUser()`**<br>`services/post.services.js:34` | Queries `Post.find({ author: userId })`. | Missing `del_flag: 0` allows soft-deleted posts into author query results unless stripped downstream. | Add `del_flag: 0` to base query. |

### Note on Verified Healthy Queries
- `smartPublish.tasks.ts:188` (`generateSlug`) checks `Post.findOne({ slug: candidate }).select("_id").lean()`. This is intentional for slug collision checks (note: `PostTranslation` should also be checked when generating locale-specific slugs).
- `services/post.services.js` (`fetchHotPosts`, `getAllPosts`, `searchPosts`, `getPublishedPostIdsForLocale`) and `services/globalSearch.services.js` consistently filter `{ published: true, del_flag: 0 }` and consult `PostTranslation`.

---

## 4. Bilingual (`PostTranslation`) Inventory Gap

Currently, `ContentInventoryService` and `InternalLinkAgent` read only from the parent `Post` collection. When an author works in Content Studio with `locale: "vi"` (or `"en"`):
- A post whose `defaultLocale` is `"en"` and has a published `"vi"` translation in `PostTranslation` will still expose its English `title`/`slug` from parent `Post` unless `PostTranslation` is overlaid.
- Conversely, an English-only published post has `Post.published === true` even if no published `"vi"` `PostTranslation` exists, risking cross-language internal link suggestions.

**Recommendation**: When a target `locale` (`"en" | "vi"`) is supplied to `ContentInventoryService` or `InternalLinkAgent`, intersect or overlay published `PostTranslation` documents (`{ locale, published: true }`) before building link candidates and topic clusters.

---

## 5. Minimal WP4.1 Fix Scope & Acceptance Criteria

### Minimal Changes
1. Fix `ContentInventoryService.inspectInventory()` query (`{ published: true, del_flag: 0 }`), add `.populate("category", "name slug")` and `.populate("tags", "name slug")`, add `.limit(200)`, compute accurate `draftCount` (never exposed publicly if unauthenticated/other-user), and support `locale` overlay.
2. Remove all hardcoded PC hardware demo inventory and fabricated `${slug}-foundations` links in `content-inventory.service.ts` and `idea-generator.ts`.
3. Fix `SearchPostTool.execute()` (`published: true`, `del_flag: 0`, escaped regex, safe projection/limit).
4. Fix `InternalLinkAgent.execute()` (`del_flag: 0` + `.populate("tags", "name slug")`).
5. Fix `PostService.getLastestPostByUser()` (`{ author: userId, del_flag: 0 }`) and `PostService.getPostByUser()` (`del_flag: 0`).

### Verification Plan
- Unit tests mocking/exercising `ContentInventoryService` confirming:
  - Query uses `{ published: true, del_flag: 0 }`.
  - Hardware topics (e.g. `"GPU VRAM guide"`) on an empty DB return `hasInventory: false`, `publishedCount: 0`, `internalLinkOpportunities: []` (zero hardcoded PC hardware mocks).
  - Non-empty DB returns populated category/tag names (not ObjectId hex strings).
- Unit tests for `SearchPostTool` confirming unpublished drafts (`published: false`) and deleted posts (`del_flag: 1`) are excluded and regex metacharacters (`[`, `(`, `.*`) do not throw or trigger catastrophic backtracking.
- Unit tests for `InternalLinkAgent` confirming `del_flag: 0` and populated tag names.
