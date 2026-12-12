# Sprint 1 — WP3.3: Per-User Rate Limiting Test Report

## Executed Test Suites & Actual Results

All suites below were executed after completing WP3.3 implementation:

| Test Suite | Command | Actual Result |
| --- | --- | --- |
| WP3.3 Per-User Rate Limiting | `node -r ts-node/register tests/wp3RateLimit.test.js` | **9 passed, 0 failed** |
| WP3.2 Unified Retry & Streaming | `node -r ts-node/register tests/wp3RetryPolicy.test.js` | **16 passed, 0 failed** |
| WP2 Runtime Crash Fixes | `node -r ts-node/register tests/wp2RuntimeCrashFixes.test.js` | **17 passed, 0 failed** |
| WP1 Security Hardening | `node -r ts-node/register tests/wp1AiSecurityHardening.test.js` | **15 passed, 0 failed** |
| Production Readiness | `node tests/productionReadiness.test.js` | **12 passed, 0 failed** |
| Image Search Foundation | `npx ts-node tests/imageSearchSprint1.test.ts` | **9 passed, 0 failed** |

**Total**: **78 passed, 0 failed**.

## WP3.3 Test Cases Verified (`tests/wp3RateLimit.test.js`)

- `RL1`: Sliding window enforces quota, calculates exact `Retry-After`, and resets after window expiration.
- `RL2`: Same authenticated user shares limits across equivalent route aliases; HTTP `429` JSON contract and `Retry-After` header are consistent and leak no user ID.
- `RL3`: Different users have completely independent limits (exhausting User A does not block User B).
- `RL4`: Spoofed `userId` in `req.body` or `req.query` cannot override authenticated `req.userInfo._id`.
- `RL5`: Distinct workload categories (`ai_text` vs `ai_content_studio`) maintain independent buckets.
- `RL6`: Missing authenticated user context on protected workloads fails closed with HTTP `401`.
- `RL7`: Intentionally public endpoint (`ai_public_anon`) uses a separate IP bucket independent from authenticated user buckets.
- `RL8`: Real `AIController` Content Studio aliases (`/ai/v1/content-studio/intelligence` and `/api/ai/content-studio/intelligence`) share one `ai_content_studio` bucket.
- `RL9`: Legacy `ProactiveRateLimiter.throttle()` is non-blocking and `RateLimiterMiddleware` is removed from `ExecutionFacade.defaultPipeline`.
