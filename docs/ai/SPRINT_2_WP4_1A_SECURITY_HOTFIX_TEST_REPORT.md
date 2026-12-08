# Sprint 2 — WP4.1A Security Hotfix Test Report

**Date**: 2026-12-07  
**Test Suite**: [tests/wp41aSecurityHotfix.test.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/tests/wp41aSecurityHotfix.test.js)  
**Mode**: Deterministic unit + HTTP controller integration tests (mocked Mongoose `Post.find` / `User.findOne` / `postService`; ephemeral local HTTP server; zero live DB mutations or live Gemini API calls)

---

## 1. Test Command & Pass/Fail Summary

```bash
cd /Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be && node tests/wp41aSecurityHotfix.test.js
```

**Observed Output**: `WP4.1A Security Hotfix Results: 10 passed, 0 failed`

### Sprint 1 & Security Regression Runs (Executed After Final Edit)

| Command | Suite | Result |
|---|---|---|
| `node tests/wp41aSecurityHotfix.test.js` | WP4.1A Security Hotfix | **10 passed, 0 failed** |
| `node -r ts-node/register tests/wp1AiSecurityHardening.test.js` | WP1 AI Security Hardening | **15 passed, 0 failed** |
| `node -r ts-node/register tests/adminAuthorization.test.js` | Admin Authorization Regression | **9 passed, 0 failed** |
| `node -r ts-node/register tests/deletePostForever.test.js` | Delete Post Forever Unit Tests | **2 passed, 0 failed** |

---

## 2. Verified Security Cases (`wp41aSecurityHotfix.test.js`)

| # | Test Case | Expected Behavior | Status |
|---|---|---|---|
| 1 | Public search excludes unpublished drafts | `SearchPostTool.execute()` filters `{ published: true, del_flag: 0 }`; unpublished `published: false` posts are excluded. | Pass |
| 2 | Public search excludes soft-deleted posts | Filter requires `del_flag: 0`; trashed `del_flag: 1` posts are excluded. | Pass |
| 3 | Regex metacharacters escaped (ReDoS mitigation) | `escapeRegexLiteral("(a+)+$")` → `\\(a\\+\\)\\+\\$`; literal `"(v1.0)"` matches; raw `".*"` and nested quantifiers `"([a-zA-Z]+)*$"` do not act as wildcards. | Pass |
| 4 | Empty, whitespace, non-string & oversized queries rejected | Rejects `""`, `"    "`, `null`, and 101-char strings (`> SEARCH_POST_MAX_QUERY_LENGTH`) in both `execute()` and `inputSchema`. | Pass |
| 5 | Search result limits enforced | Defaults `limit` to `10`, clamps `999` to `25`, rejects `0` and `-5`. | Pass |
| 6 | Author owner can update status & restore post | Owner JWT succeeds (`200`) on `PATCH /post/changePublicManager` and `POST /post/restorePost`. | Pass |
| 7 | Non-owner cannot change publication status | Non-owner receives `403`, even when spoofing `userId`/`authorId` in query or body; service untouched. | Pass |
| 8 | Non-owner cannot restore another user's post | Non-owner receives `403`, even when spoofing `userId`/`authorId` in query or body; service untouched. | Pass |
| 9 | Authorized admin can manage/restore post; missing post 404 | Verified admin (`role: 1`) succeeds (`200`) on another author's post; non-existent ID returns `404`. | Pass |
| 10 | Missing, invalid, tampered, expired & deactivated auth rejected | Missing/tampered/expired JWTs return `401`; deactivated user (`activate: false`) returns `403`. | Pass |

---

## 3. Scope & Mocking Caveats

- Mongoose `Post.find`, `User.findOne`, and `postService` methods were mocked deterministically in-memory so tests run without touching production MongoDB or `.env` secrets.
- Full verification against a live MongoDB staging instance should still be included during staging smoke testing.
