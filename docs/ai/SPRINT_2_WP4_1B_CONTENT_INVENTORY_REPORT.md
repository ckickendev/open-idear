# Sprint 2 — WP4.1B Content Inventory Implementation Report

**Date**: 2026-12-07  
**Status**: Complete  
**Scope**: Real MongoDB inventory queries (`ContentInventoryService`, `InternalLinkAgent`, `PostService.getLastestPostByUser()`), removal of fabricated PC hardware inventory & slugs, error/empty-result separation, zero DB migrations.

---

## 1. Source Files Modified

1. [ai/content-studio/content-inventory.service.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/content-studio/content-inventory.service.ts)
2. [ai/content-studio/idea-generator.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/content-studio/idea-generator.ts)
3. [ai/agent/internalLink.agent.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/agent/internalLink.agent.ts)
4. [controllers/ai.controller.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/controllers/ai.controller.js)
5. [services/post.services.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/services/post.services.js)
6. **Test Added**: [tests/wp41bContentInventory.test.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/tests/wp41bContentInventory.test.js)

---

## 2. Canonical Schema Verification

Verified against [models/post.schema.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/models/post.schema.js):
- Publication state: `published` (`Boolean`, default `false`, line 24) — `isPublished` and `status` do not exist.
- Soft-deletion state: `del_flag` (`Number`, default `0`, lines 41–44) — `isDeleted` does not exist.
- Ownership: `author` (`ObjectId` ref `"user"`, required, line 18) — `userId` does not exist.
- Index coverage: `{ published: 1, del_flag: 1, createdAt: -1 }` (line 176) and `{ author: 1, createdAt: -1 }` (line 174) are already present. **No database migration was created or needed.**

---

## 3. Before / After Behavior

### A. `ContentInventoryService` (`ai/content-studio/content-inventory.service.ts`)
- **Before**:
  - Queried `{ isDeleted: { $ne: true }, $or: [{ isPublished: true }, { status: "published" }] }` (matched 0 real posts).
  - Did not `.populate("tags")`, did not sort, and had no `.limit()`.
  - Swallowed DB query failures and logged a warning, returning `[]`.
  - When topic matched `/gpu|pc hardware|hardware|graphics card|vram|cpu|ram/i` (or when `matchedArticles` was empty), substituted **7 hardcoded fake PC hardware articles** (`"What is VRAM?"`, `"RTX 3060 vs 4060 vs 5060"`, fake slugs `what-is-vram`, `gaming-cpu-guide`, `publishedCount = 7`) or fabricated `${slug}-foundations` internal links and gap articles (`dyn-1`..`dyn-4`).
- **After**:
  - **Canonical Filters**: Queries `Post.find({ published: true, del_flag: 0 })` backed by index `{ published: 1, del_flag: 1, createdAt: -1 }`.
  - **Relationships**: Populates both `.populate("category", "name slug")` and `.populate("tags", "name slug")` and extracts real tag names/slugs (never raw ObjectIds).
  - **Sorting & Bounded Pagination**: Accepts optional `{ userId, limit, page }`, sorts `{ createdAt: -1 }`, defaults limit to `DEFAULT_INVENTORY_LIMIT = 100`, clamps maximum limit to `MAX_INVENTORY_LIMIT = 200`, and calculates `skip`.
  - **Visibility-Safe `draftCount`**: Computes `draftCount` via `Post.countDocuments({ author: options.userId, published: false, del_flag: 0 })` **only when `options.userId` is provided** (never exposes other authors' drafts).
  - **Zero Fabricated Data**: Removed all 7 hardcoded PC hardware articles, `dyn-1`..`dyn-4` stubs, and fabricated `${slug}-foundations` links. Empty DB results return a valid, schema-compliant empty `ContentIntelligence` object (`existingCount: 0`, `coveredTopics: []`, `clusters: []`, `hierarchicalClusters: []`, `internalLinkOpportunities: []`, `topicCoverage.publishedCount: 0`).
  - **Distinguishable DB Errors**: Database query errors throw `InventoryQueryError` (`code: "INVENTORY_DB_ERROR"`) instead of being silently converted into an empty/fake inventory. ([AIController.getContentStudioIntelligence](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/controllers/ai.controller.js#L1480-L1495) returns HTTP `500` with sanitized error message when `InventoryQueryError` is thrown.)

### B. `IdeaGeneratorService` (`ai/content-studio/idea-generator.ts`) & `AIController`
- **Before**: `IdeaGeneratorService` duplicated the `isHardwareTopic` branch, appending fake `"What is VRAM?"` / `"what-is-vram"` / `"used-gpu-buying-guide"` and `${topic}-foundations` internal links even when DB inventory was empty, and omitted `userId` when calling `inspectInventory()`.
- **After**: Passes `{ userId: options.userId }` cleanly; filters AI-returned `internalLinkingSuggestions` against real `matchedArticles` slugs (defaulting to `[]` and `contentRelationship: "new_topic"` when DB has 0 matching articles); removes the hardcoded `isHardware` template claims in `generateStrategicFallbackIdeas()`. `AIController.getContentStudioIntelligence` and `processInternalLinks` now forward verified `req.userInfo?._id`.

### C. `InternalLinkAgent` (`ai/agent/internalLink.agent.ts`)
- **Before**: Queried `{ published: true }` without `del_flag: 0`, selected `tags` without `.populate("tags", "name slug")` (sending raw ObjectIds to the LLM), and did not sort.
- **After**:
  - Queries `{ published: true, del_flag: 0 }` (excluding `_id: { $ne: currentPostId }` when provided).
  - Populates `.populate("tags", "name slug")`, sorts `{ createdAt: -1 }`, and caps `.limit(30)`.
  - Applies a defensive post-query visibility filter (`doc.published === true && (doc.del_flag === undefined || doc.del_flag === 0)` and `doc._id !== currentPostId`).
  - Maps populated tags to string names while preserving the `{ blocks, insertedLinksCount, insertedSlugs }` output contract.

### D. `PostService.getLastestPostByUser()` & `getPostByUser()` (`services/post.services.js`)
- **Before**:
  - `getLastestPostByUser(userId)` queried `Post.find({ userId })` (non-existent field — always returned `[]`).
  - `getPostByUser(userId, locale)` queried `Post.find({ author: userId })` without `del_flag: 0`.
- **After**:
  - `getLastestPostByUser(userId)` guards falsy `userId` (`return []`) and queries `Post.find({ author: userId, del_flag: 0 }).sort({ createdAt: -1 }).limit(5)`.
  - `getPostByUser(userId, locale)` queries `Post.find({ author: userId, del_flag: 0 })`.

---

## 4. Empty-Result vs Error Behavior

| Scenario | `ContentInventoryService.inspectInventory()` Behavior |
|---|---|
| DB succeeds, `0` published matching posts | Resolves `{ matchedArticles: [], allInventoryCount: N, intelligence: { existingCount: 0, internalLinkOpportunities: [], clusters: [], ... } }` |
| DB throws connection/query error (`Post.find` or `Post.countDocuments` rejects) | Rejects with `InventoryQueryError` (`code: "INVENTORY_DB_ERROR"`, preserves `cause`) |
| DB succeeds, `N` published posts match topic tokens | Resolves real `matchedArticles` with populated category/tag names, real clusters, and real slug link opportunities |

---

## 5. Remaining Limitations & Risks

1. **Bilingual `PostTranslation` Overlay in Inventory**: Per WP4.1 scope boundaries (`Do not modify PostTranslation behavior`), `ContentInventoryService` and `InternalLinkAgent` still query parent `Post` titles/slugs rather than localized `PostTranslation` records. Supporting locale-specific `PostTranslation` overlays in inventory and internal linking remains a clean future enhancement.
2. **Author-Only `draftCount` Visibility**: `ContentInventoryService.inspectInventory()` returns `draftCount` only when called with a verified `options.userId`, scoped to that author's own `{ author: userId, published: false, del_flag: 0 }` posts.
3. **Top-Level Category/Tag Matching Beyond Page Window**: When a site exceeds `200` published posts (`MAX_INVENTORY_LIMIT`), `inspectInventory` inspects the newest page (`limit` up to `200`) rather than running an unindexed regex across the entire collection; adding MongoDB `$text` filtering on `{ $text: { $search } }` can be considered if the published corpus grows past 200 articles.
