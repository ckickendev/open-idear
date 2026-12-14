# OpenIdear AI Content Engine — Sprint 5 Phase 1 Deferred Issues

**Date**: 2026-12-14  
**Scope**: Issues explicitly deferred out of Sprint 5 Phase 1 (Source-Only Implementation) grouped by required operational category.

---

## 1. Issues Requiring New Infrastructure (Explicitly Out of Scope for Current Topology)
1. **Cross-Instance Shared Rate Limiting & Concurrency Accounting**: `InMemorySlidingWindowStore` and `AIConcurrencyLimiter` are process-local. Active-active multi-instance scaling (beyond the current primary Windows Home Server + standby Render backup model) would require a shared store (e.g., Redis).
2. **Cross-Instance Live Cancellation Preemption**: `WorkflowJobProcessor.activeControllers` is process-local. If `POST /ai/v1/jobs/:jobId/cancel` hits a different process than the one executing the job, MongoDB marks `status: "cancelled"` immediately and blocks any subsequent checkpoint write via CAS fencing, but the in-flight HTTP call on the other instance is not preempted mid-request until the current stage finishes.
3. **Centralized Log Aggregation & Persistent Alerting**: Backend telemetry reads local `logs/ai.log` (capped at 1 MB tail). Render's ephemeral filesystem resets local log files on redeploy/restart; durable cross-instance metrics and alerting require an external log/metrics sink.
4. **Corporate Proxy SSRF Egress Filtering**: `SafeWebFetcher` enforces `proxy: false` to guarantee socket-level IP pinning. Environments requiring an outbound HTTP proxy need proxy-layer SSRF egress rules.

---

## 2. Issues Requiring Live Environment Validation
1. **Graceful Shutdown Timing Under WinSW & Render**: Verify real `SIGTERM` / `SIGBREAK` drain behavior (`12s` drain budget, `20s` force exit < `25s` WinSW stop timeout) and Cloudflare Tunnel / Render `65s` keep-alive idle timeout behavior against live reverse proxies.
2. **Primary-to-Backup Failover Drill**: Validate `ENABLE_BACKGROUND_WORKERS=false` on Render backup, MongoDB distributed lock handoff (`worker:ai_media_metadata`), and MongoDB Atlas connection pool recovery across transient network blips.
3. **Gemini SDK Timeout & Degraded-Mode Startup**: Validate `AI_PROVIDER_REQUEST_TIMEOUT_MS` (`90s` default) and `TAVILY_API_KEY` absent/present behavior in staging.

---

## 3. Issues Requiring Controlled Database Operations
1. **Production Index Creation (`ai_jobs`)**: Because `AppServer` sets `autoIndex: false` in production, the newly declared `{ status: 1, lockedAt: 1 }` index on `ai_jobs` must be created in MongoDB Atlas during a controlled index-sync window (non-blocking background build).
2. **Scheduled `cleanupExpiredCheckpoints()` Execution**: `WorkflowCheckpointService.cleanupExpiredCheckpoints()` now prunes both `checkpoint` and `workflowInput` on expired terminal jobs (`expiresAt <= now`), and should be wired to a low-frequency operational maintenance schedule or admin endpoint in Phase 2 / Operations.

---

## 4. Issues Requiring Automated Testing & Static Verification (Deferred to Sprint 5 Phase 2)
Per Sprint 5 Phase 1 rules, **zero tests, TypeScript checks, lint checks, or builds were executed**. The following must be executed and verified in Sprint 5 Phase 2:
1. Backend syntax & TypeScript checks (`node --check index.js`, Sprint 3–5 TypeScript compilation).
2. Frontend TypeScript, ESLint, and Next.js production build (`npx tsc --noEmit --skipLibCheck`, `npm run lint`, `npm run build`).
3. New targeted tests for Phase 1 changes:
   - `AppServer` shutdown draining guard (`503 SERVICE_SHUTTING_DOWN` on keep-alive non-health requests while `/health` still reports `503 shutting_down`).
   - `WorkflowJobProcessor.shutdown(timeoutMs)` aborting active executions and releasing MongoDB leases via `releaseLeaseForShutdown()`.
   - `WorkflowCheckpointService.completeJob()` `checkpointSeq` fencing and `cleanupExpiredCheckpoints()` pruning `workflowInput`.
   - `GeminiProvider` `maxOutputTokens` ceiling clamping, SDK timeout option propagation, and `_normalizeError()` secret redaction.
   - `InMemorySlidingWindowStore` bounded bucket eviction (`MAX_RATE_LIMIT_BUCKETS`).
   - `AuthMiddleware` malformed percent-encoded cookie handling (`401` instead of `URIError`).
   - `GET /ai/v1/telemetry` operational snapshot and error redaction.
   - Frontend `axios.ts` `status: 0` network error classification and `getCookie` malformed-encoding safety.
4. Full Sprint 1–4 backend and frontend regression suites.

---

## 5. Issues Deferred to Sprint 5 Phase 2
1. **Frontend Branch Alignment (`main` vs `develop`)**: Merge/reconcile Sprint 4 `S4-INT-01.4` frontend Content Studio pipeline & `Sprint4ReviewSidebar` changes onto `main` and wire `AbortSignal` + `timeout: 180000` into `generateArticlePipeline()` once merged.
2. **Transactional `Post` + `PostTranslation` Writes**: Evaluate wrapping `PostService.updatePost()` in an optional MongoDB session transaction (with standalone-node fallback) if Atlas replica-set transactional guarantees are desired for simultaneous root+translation updates.
