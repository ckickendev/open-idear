# Sprint 2 — WP4.1A Security Hotfix Report

**Date**: 2026-12-07  
**Status**: Complete  
**Scope**: `SearchPostTool` public search security hardening & `PostController` ownership authorization enforcement (zero DB migrations, zero frontend modifications).

---

## 1. Source Files Modified

1. [ai/tool/builtin/index.ts](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/ai/tool/builtin/index.ts) (`SearchPostTool`, `SEARCH_POST_MAX_QUERY_LENGTH`, `SEARCH_POST_DEFAULT_LIMIT`, `SEARCH_POST_MAX_LIMIT`, `escapeRegexLiteral`, `normalizeSearchQuery`)
2. [middlewares/auth.middleware.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/middlewares/auth.middleware.js) (`AuthMiddleware`)
3. [controllers/post.controller.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/controllers/post.controller.js) (`hasPostOwnershipOrAdmin`, `restorePost`, `changePublicManager`, `getLastestPostByUser`)
4. **Test Added**: [tests/wp41aSecurityHotfix.test.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/tests/wp41aSecurityHotfix.test.js)

---

## 2. Before / After Behavior

### A. `SearchPostTool` (`ai/tool/builtin/index.ts`)
- **Before**:
  - Permissions declared `requiredRole: "public"`, and `execute()` queried `Post.find({ del_flag: 0, $or: [{ title: { $regex: args.query, $options: "i" } }, { content: { $regex: args.query, $options: "i" } }] })`.
  - **Omitted `published: true`**, allowing unpublished private drafts across all authors to be returned through a `"public"` tool.
  - Passed unvalidated, unescaped user input directly into `$regex` (enabling ReDoS / unintended regex injection).
  - Unbounded `limit` (`args.limit || 10` allowed arbitrary positive/negative values) and returned unrestricted full lean documents.
- **After**:
  - **Canonical Database Filters**: Enforces `{ published: true, del_flag: 0 }` unconditionally — never relies on `requiredRole` as a substitute for publication filtering.
  - **Input Validation & Normalization**: `normalizeSearchQuery()` enforces string type, trims and collapses internal whitespace, rejects empty queries, and caps length at `SEARCH_POST_MAX_QUERY_LENGTH = 100` (also enforced in Zod `inputSchema`).
  - **ReDoS Mitigation**: `escapeRegexLiteral()` escapes all regex metacharacters (`[.*+?^${}()|[\]\\]`) before constructing `{ $regex: safePattern, $options: "i" }`, converting user input strictly into literal substring matching.
  - **Bounded Limits & Safe Projection**: Rejects invalid limits (`< 1` or non-finite), defaults to `SEARCH_POST_DEFAULT_LIMIT = 10`, clamps maximum to `SEARCH_POST_MAX_LIMIT = 25`, sorts `{ createdAt: -1 }`, and selects only public fields (`_id title slug description category tags image published readtime createdAt updatedAt`).

### B. `AuthMiddleware` (`middlewares/auth.middleware.js`) & `PostController` (`controllers/post.controller.js`)
- **Before**:
  - `AuthMiddleware` queried `_id role email username activate`, verified activation, and attached only `req.userInfo = { _id: user._id }` (dropping `role`).
  - `PostController.changePublicManager` (`PATCH /post/changePublicManager`) and `PostController.restorePost` (`POST /post/restorePost`) ran behind `AuthMiddleware` with **zero ownership or admin check** — any authenticated user could publish, unpublish, or restore any other user's article.
  - `PostController.getLastestPostByUser` trusted `req.body.userId` directly without checking identity or admin role.
- **After**:
  - `AuthMiddleware` preserves the verified `role` from MongoDB (`req.userInfo = { _id: user._id, role: user.role }`) without trusting any client-supplied header/body/query values.
  - Added `hasPostOwnershipOrAdmin(post, userInfo)` reusing canonical `post.author` and `isAdminUser(userInfo)` (`role === 1 || role === "1" || role === "admin"`).
  - **`PostController.changePublicManager`**: Requires authenticated `req.userInfo._id` (`401`), requires `id` (`400`), loads target post (`404` if missing), and enforces `hasPostOwnershipOrAdmin` (`403` for non-owners/non-admins) before calling `postService.updateStatusPost`.
  - **`PostController.restorePost`**: Requires authenticated `req.userInfo._id` (`401`), requires `postId` (`400`), loads post (`404` if missing), and enforces `hasPostOwnershipOrAdmin` (`403` for non-owners/non-admins) before calling `postService.restorePost`.
  - **`PostController.getLastestPostByUser`**: Uses verified `req.userInfo._id` by default, ignoring client-supplied `userId` unless `isAdminUser(req.userInfo)` is true.

---

## 3. Authorization & Validation Rules Summary

| Endpoint / Tool | Auth Check | Ownership / Role Rule | Input / Query Guard |
|---|---|---|---|
| `SearchPostTool` (`builtin.search-post`) | `requiredRole: "public"` | Public published content only (`published: true, del_flag: 0`) | String required, trimmed `1..100` chars, regex metacharacters escaped, limit clamped `1..25` |
| `PATCH /post/changePublicManager` | `AuthMiddleware` (`401` missing/bad JWT, `403` deactivated) | `post.author === req.userInfo._id` OR `isAdminUser(req.userInfo)` (`403` otherwise) | `id` required (`400`); missing post returns `404` |
| `POST /post/restorePost` | `AuthMiddleware` (`401` missing/bad JWT, `403` deactivated) | `post.author === req.userInfo._id` OR `isAdminUser(req.userInfo)` (`403` otherwise) | `postId` required (`400`); missing post returns `404` |
| `GET /post/getLastestPostByUser` | `AuthMiddleware` | Own `req.userInfo._id`; `body/query.userId` honored only for verified admins | Queries `{ author: targetUserId, del_flag: 0 }` |

---

## 4. Remaining Limitations & Risks

1. **Regex Substring Search vs Atlas Text Search**: `SearchPostTool` uses case-insensitive literal `$regex` across `title` and `content`. While ReDoS is eliminated by `escapeRegexLiteral()` and the 100-char cap, unindexed leading-wildcard `$regex` still scans `{ published: true, del_flag: 0 }` documents sequentially under very large collections; migrating to `{ $text: { $search } }` can be evaluated later if collection size warrants it.
2. **`ReadPostTool` (`ai/tool/builtin/index.ts:14-37`)**: Marked `requiredRole: "public"`, delegates `type: "id"` to `postService.getPostById()`, which does not filter `published: true`. Left untouched outside WP4.1A scope; should be reviewed if `ReadPostTool` is exposed to untrusted public tool callers.
3. **Bilingual `PostTranslation` Search**: `SearchPostTool` searches root `Post` fields rather than `PostTranslation` (consistent with WP4.1 scope preserving `PostTranslation` behavior).
