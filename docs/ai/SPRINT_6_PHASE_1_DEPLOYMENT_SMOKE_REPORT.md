# OpenIdear AI Content Engine — Sprint 6 Phase 1 Deployment Smoke Report

**Date**: 2026-12-14  
**Deployment Smoke Status**: **NOT EXECUTED YET (Blocked on Pre-Deployment Prerequisites in WP6.1–WP6.3)**

> Per Sprint 6 execution rules: *"Do not claim a production smoke check succeeded without an actual response."*  
> No live production deployment or live smoke requests were executed because frontend branch merge approval, Sprint 5 commits/deployments, and MongoDB Atlas index confirmation are still pending.

---

## 1. Local Pre-Deployment Evidence vs. Deployed Production Smoke Status

| Check Area | Local Automated Evidence (Verified) | Deployed Production Smoke Status | Required Live Production Command / Check |
|---|---|---|---|
| **Health (`GET /health`)** | PASS — Verified via real local `http.createServer` (`sprint5Phase2ProductionReadiness.test.js` Test #1) | **NOT EXECUTED** | `curl -i https://<PRIMARY_API_DOMAIN>/health` — confirm HTTP `200`, `database.connected: true`, `instance.role: "primary"`, `instance.workersEnabled: true`, `ai.configured: true` |
| **Admin Telemetry (`GET /ai/v1/telemetry`)** | PASS — Verified unauthenticated 401, non-admin 403, admin 200 (`sprint5Phase2ProductionReadiness.test.js` Test #9) | **NOT EXECUTED** | 1) Unauth `curl` → `401`; 2) Non-admin token → `403`; 3) Admin token → `200` with operational snapshot and zero secrets/article PII |
| **Authentication & Security** | PASS — `AuthMiddleware` malformed cookie 401, P0 XSS & public API stripping suites (33/33 backend, 9/9 frontend) | **NOT EXECUTED** | Verify login/cookie auth on deployed frontend → primary backend via Cloudflare Tunnel |
| **Graceful Shutdown (`SIGTERM`)** | PASS — Verified in-flight lease release to `pending`, 503 draining, stale write 409, and resume (`sprint5Phase2ProductionReadiness.test.js` Test #2) | **NOT EXECUTED** | During maintenance window on primary: send `SIGTERM`, verify logs emit `workflow_shutdown_completed`, process exits within deadline, and restart resumes cleanly without duplicate execution |
| **Worker Recovery** | PASS — Verified `checkpointSeq` + `lockToken` fencing and `AIQueueService` `media_metadata` scoping (Tests #2, #3, #4) | **NOT EXECUTED** | Confirm after restart that interrupted test job resumes from latest checkpoint and completes with `published: false` |
| **Frontend Connectivity** | PASS — `npm run build` Exit `0` (43/43 pages), `npx tsc --noEmit` 0 errors, Axios retry/timeout tests 4/4 | **NOT EXECUTED** | Load deployed Content Studio & Editor, verify zero CORS/TLS/proxy errors |
| **Editor Integration (`S4-INT-01.4`)** | PASS on `develop` (`2528c52`); **NOT YET MERGED TO `main`** | **NOT EXECUTED** | After merging `2528c52` and deploying: verify `ResearchReport`, `FactCheckReport`, `AEOReport`, `reviewRequired`, autosave persistence, and reload restoration |

---

## 2. Post-Deployment Smoke Execution Runbook (Ready to Run After Deploy)

1. **Health Check**: Confirm `GET /health` returns HTTP `200` and `ai.configured: true`, `database.connected: true`, `instance.role: "primary"`.
2. **Standby Check**: Confirm Render standby `GET /health` reports `instance.role: "backup"`, `instance.workersEnabled: false`, and receives zero production AI workflow traffic.
3. **Telemetry Auth Check**: Confirm `GET /ai/v1/telemetry` returns `401` (no auth), `403` (standard user), and `200` (admin) without leaking `GEMINI_API_KEY`, `MONGO_URL`, or private article content.
4. **Controlled `SIGTERM` Check (Maintenance Window Only)**: Confirm draining returns `503` with `Connection: close` for non-health routes while `/health` stays reachable, active leases release to `pending`, and restart completes cleanly.
