# Sprint 2 — WP4.1B Content Inventory Test Report

**Date**: 2026-12-07  
**Test Suite**: [tests/wp41bContentInventory.test.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/tests/wp41bContentInventory.test.js)  
**Mode**: Deterministic unit tests with mocked Mongoose `Post` / `aiExecutionFacade` (zero live MongoDB mutations, zero live Gemini API calls)

---

## 1. WP4.1B & Full Regression Commands Executed (After Final Edit)

All commands executed inside `/Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be`, plus frontend TypeScript check inside `/Users/mac/Documents/workspace/workspace_coding/open-trash-tech`:

| Command | Suite | Observed Result |
|---|---|---|
| `node tests/wp41aSecurityHotfix.test.js` | WP4.1A Security Hotfix | **10 passed, 0 failed** |
| `node tests/wp41bContentInventory.test.js` | WP4.1B Content Inventory & Links | **8 passed, 0 failed** |
| `node -r ts-node/register tests/wp1AiSecurityHardening.test.js` | WP1 AI Security Hardening | **15 passed, 0 failed** |
| `node -r ts-node/register tests/wp2RuntimeCrashFixes.test.js` | WP2 Runtime Crash Fixes | **17 passed, 0 failed** |
| `node -r ts-node/register tests/wp3RetryPolicy.test.js` | WP3.2 Retry Policy | **16 passed, 0 failed** |
| `node -r ts-node/register tests/wp3RateLimit.test.js` | WP3.3 Per-User Rate Limiting | **9 passed, 0 failed** |
| `node -r ts-node/register tests/wp3ConcurrencyLimiter.test.js` | WP3.4 Concurrency Limiter | **12 passed, 0 failed** |
| `node -r ts-node/register tests/wp3SecondaryPathHardening.test.js` | WP3.4 Secondary Path Hardening | **6 passed, 0 failed** |
| `node -r ts-node/register tests/adminAuthorization.test.js` | Admin Authorization | **9 passed, 0 failed** |
| `node -r ts-node/register tests/productionReadiness.test.js` | Production Readiness | **12 passed, 0 failed** |
| `node -r ts-node/register tests/imageSearchSprint1.test.ts` | Image Search Sprint 1 | **9 passed, 0 failed** |
| `node -r ts-node/register tests/deletePostForever.test.js` | Delete Post Forever | **2 passed, 0 failed** |
| `npx tsc --noEmit --skipLibCheck` *(frontend)* | Frontend TypeScript Check | **Exit 0 (0 errors)** |

**Combined Backend Suite Total**: **125 passed, 0 failed**.

---

## 2. Verified WP4.1B Test Cases ([tests/wp41bContentInventory.test.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/tests/wp41bContentInventory.test.js))

| # | Test Case | Verified Assertions | Status |
|---|---|---|---|
| 1 | `ContentInventoryService` real query, tag population & bounded pagination | Filters `{ published: true, del_flag: 0 }`, populates `category` and `tags`, sorts `{ createdAt: -1 }`, clamps `limit: 9999` to `200`, counts author-scoped drafts via `{ author: userId, published: false, del_flag: 0 }`. | Pass |
| 2 | Drafts & deleted posts excluded from inventory | `published: false` and `del_flag: 1` documents never appear in `matchedArticles` or `coveredTopics`. | Pass |
| 3 | Empty DB returns honest empty inventory without fake articles/slugs | Hardware topic (`"GPU VRAM hardware guide"`) and generic topic (`"WebAssembly"`) on `[]` return `existingCount: 0`, `internalLinkOpportunities: []`, `clusters: []`, zero `"what-is-vram"`, `"What is VRAM?"`, `"gaming-cpu-guide"`, or `"-foundations"`. | Pass |
| 4 | Database failure throws `InventoryQueryError` | Rejected `Post.find` throws `InventoryQueryError` (`code: "INVENTORY_DB_ERROR"`), never silently converted into empty or fabricated results. | Pass |
| 5 | `IdeaGeneratorService` produces zero fabricated links on empty DB | With mocked `aiExecutionFacade.execute`, empty inventory yields `internalLinkingSuggestions: []`, `relatedArticleSlug: undefined`, `contentRelationship: "new_topic"`. | Pass |
| 6 | `InternalLinkAgent` filters, tag population & contract preservation | Queries `{ published: true, del_flag: 0, _id: { $ne: currentPostId } }`, populates `tags` to string names (`["gpu"]`), excludes drafts/deleted/self, preserves `{ blocks, insertedLinksCount, insertedSlugs }`. | Pass |
| 7 | `PostService.getLastestPostByUser()` & `getPostByUser()` | Both query `{ author: userId, del_flag: 0 }`; `getLastestPostByUser` sorts `{ createdAt: -1 }` with `limit(5)` and returns `[]` for null userId. | Pass |
| 8 | `PostController.getLastestPostByUser()` authorization guard | Non-admin spoofed `req.body.userId` is ignored in favor of `req.userInfo._id`; verified admin `role: 1` can query target `userId`. | Pass |

---

## 3. Notes & Remaining Risks

- Tests use mocked Mongoose query chains and a mocked `aiExecutionFacade.execute` response to stay deterministic and avoid live DB/Gemini calls.
- Pre-existing backend repository TypeScript baseline (`npx tsc --noEmit --skipLibCheck`) has unrelated errors in untouched files (e.g., `ai/agent/internalLink.schema.ts`, `ai/content-studio/brief-generator.ts`, `ai/vision/*`, `tests/*`); newly edited lines in `content-inventory.service.ts` and `idea-generator.ts` were cleaned of introduced unused-import and `exactOptionalPropertyTypes` errors.
