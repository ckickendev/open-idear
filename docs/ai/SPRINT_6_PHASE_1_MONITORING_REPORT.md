# OpenIdear AI Content Engine — Sprint 6 Phase 1 Monitoring & Rollback Report (WP6.8)

**Timestamp**: `2026-12-14T17:13:00Z` (2026-12-15 00:13:00 +07:00)  
**Live Monitoring Verification Status**: **PARTIAL / BLOCKED** (Source-level telemetry & health endpoints verified locally; live Primary monitoring not yet reachable from this workspace)

---

## 1. Monitoring Capability Audit (Implemented vs. Live-Verified)

| Signal | Source Endpoint / Mechanism | Local Code Verified | Live Production Verified |
|---|---|---|---|
| Application Health & Uptime | `GET /health` (`HealthController`) | YES | Render only (running older build); Primary **UNAVAILABLE** |
| MongoDB Connectivity & Ping | `GET /health` (`database.connected`, `database.pingMs`) | YES | Render confirmed `test` connected (`36ms`); Primary **UNAVAILABLE** |
| Instance Role & Unexpected Active Nodes | `GET /health` (`instance.role`, `instance.workersEnabled`) | YES (`02bf341`) | **NOT VERIFIED** (Render still on pre-`02bf341` build; Primary unavailable) |
| AI Provider Availability & Errors | `GET /health` (`ai.configured`), `GET /ai/v1/telemetry`, structured `[AIWorkflow]` logs | YES | **NOT VERIFIED** |
| AIJob Backlog, Expired Leases & Stuck Jobs | `GET /ai/v1/telemetry` (admin-only DB snapshot with bounded timeout) + `ai_jobs` index `status_1_lockedAt_1` | YES | Index live on Atlas (`PASS`); telemetry endpoint **NOT VERIFIED** |
| Rate-Limit Exhaustion & Concurrency | `GET /ai/v1/telemetry` (in-process store & limiter counters) | YES | **NOT VERIFIED** |
| Memory Usage & Process Restarts | `GET /ai/v1/telemetry` (`process.memoryUsage()`, `uptime`) + host process supervisor (PM2/NSSM/Windows Service) | YES (API) | Host supervisor **UNAVAILABLE** |

---

## 2. Post-Deployment Monitoring Procedure

Once Home Server Primary (`02bf341`) and Frontend (`21a344b`) are deployed:
1. Poll Primary `GET /health` every 60s; alert on non-200, `database.connected !== true`, `ai.configured !== true`, or `instance.role !== "primary"`.
2. Poll Render Standby `GET /health` periodically; alert immediately if `instance.workersEnabled === true` or `instance.role !== "backup"`.
3. Poll admin-authenticated `GET /ai/v1/telemetry` during the pilot; watch for rising `processing` jobs with expired `lockedAt`, `capacityExhausted` rate-limit events, elevated `workflow_failed` counts, or RSS memory growth.
4. Tail structured `[AIWorkflow]` JSON logs on Primary for `STALE_WORKER_LEASE`, `INTERRUPTED_BY_SHUTDOWN`, and repeated provider 429/503 retries.

---

## 3. Safe Rollback Procedure (Incident-Only — Do Not Execute Without Incident)

1. **Pause Pilot Traffic**: Disable AI workflow usage / stop sending new Content Studio generation requests (or drain Primary via `SIGTERM` so active leases release cleanly to `pending`).
2. **Backend Rollback (Home Server Primary)**:
   - Checkout previous stable `main` commit (`379975e`) on Home Server Primary and restart the service.
   - **Do NOT drop** the `status_1_lockedAt_1` index on `test.ai_jobs` (it is purely additive and backward-compatible).
3. **Frontend Rollback (Vercel)**:
   - Promote the previous stable deployment (`c1bbe08` or `1d4faf1`) in Vercel Deployments (instant immutable rollback; never force-push Git).
4. **Post-Rollback Check**: Verify `/health` returns `200` and no `ai_jobs` remain stuck in `processing` with dead `lockedBy` worker IDs.
