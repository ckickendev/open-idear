# OpenIdear Sprint 6 — Home Server Runtime & Production Configuration Audit (WP1 & WP2)

**Timestamp**: `2026-12-15T13:46:09Z` (2026-12-15 20:46:09 +07:00)  
**Target Architecture**: Home Server as Sole Production Backend (`https://api.openidear.xyz` via Cloudflare Tunnel)  
**Approved Backend Baseline**: `open-trash-tech-be` `main` @ `02bf341`

---

## 1. WP1 — Home Server Runtime Audit

### 1.1 Live Remote Probe Results (`https://api.openidear.xyz`)
- **Probe Executed**: `curl -sS -i -m 15 https://api.openidear.xyz/health` at `2026-12-15T13:46:09Z`
- **Observed Result**: **`HTTP/2 502`** (`error code: 502`, `server: cloudflare`, `cf-ray: a6a5e48e6f74d98b-SIN`)
- **Comparison with Prior User-Observed State**:
  - Prior user observation showed `environment: development`, `instance.role: standalone`, `workersEnabled: true`, `database: test`, `provider: Gemini`, `runtime: Windows / Node.js v26`.
  - Current live probe returned `502 Bad Gateway` from Cloudflare edge, indicating the local Node.js backend behind the tunnel was either stopped, crashed, or not supervised as a persistent Windows service at probe time.

### 1.2 Host-Level Items Requiring Local Verification on Windows Home Server
Because this audit runs from a separate macOS development workstation without SSH/RDP access to the Windows Home Server, the following items **cannot be assumed** and must be verified directly on the Windows host:

| # | Audit Item | Remote Inference / Observation | Required Windows Host Verification |
|---|---|---|---|
| 1 | Exact backend source directory | Unavailable remotely | Confirm exact repo path on Windows host |
| 2 | Git branch & commit vs `02bf341` | Prior response included `instance: { role: "standalone", workersEnabled: true }` (post-dual-backend); exact SHA unconfirmed | Run `git branch --show-current && git rev-parse HEAD && git status -s` — must equal `02bf341` |
| 3 | Sprint 5 changes present | Unconfirmed without exact commit SHA | Confirm `02bf341` is checked out and clean |
| 4 | Node.js version | User observed **Node.js v26** (bleeding-edge non-LTS) | Verify compatibility or pin to Node.js 22 LTS (matching Render/CI) to avoid native/ESM surprises |
| 5 | Process manager / Windows service | `502` observed at `13:46:09Z` suggests non-persistent or manually started process | Configure persistent Windows Service (NSSM / PM2 Windows Service / Task Scheduler) with auto-restart on boot/crash |
| 6 | Environment variable loading | Running in `development` / `standalone` (missing production env vars) | Verify `.env` or Windows service env loads production values cleanly |
| 7 | MongoDB Atlas connectivity | Prior response reported `database: test`; Atlas `status_1_lockedAt_1` index verified in WP6.2 | Confirm live `200` `/health` after restart |
| 8 | Gemini provider configuration | Prior response reported `Gemini` configured | Confirm `GEMINI_API_KEY` loads in production service context |
| 9 | Background worker startup | Prior response reported `workersEnabled: true` | Confirm `aiWorker.start()` logs `[Bootstrap] Instance role: primary \| Background workers: ENABLED` |
| 10 | Graceful shutdown & restart | Code in `02bf341` handles `SIGINT`/`SIGTERM` cleanly | Note: On Windows, `SIGTERM` is not always delivered to raw child processes unless managed properly (NSSM/PM2 graceful stop); test controlled stop + lease release |

---

## 2. WP2 — Production Configuration Audit

### 2.1 Source-Verified Enforcement (`index.js` & `config/instanceConfig.js`)
Inspecting `open-trash-tech-be/index.js` (lines 33–68) and `config/instanceConfig.js` (lines 15–89) confirms the backend **strictly reads and enforces**:

```env
NODE_ENV=production
INSTANCE_ROLE=primary
ENABLE_BACKGROUND_WORKERS=true
```

- When `NODE_ENV=production`:
  - `config/instanceConfig.js` requires `INSTANCE_ROLE` (`primary` or `backup`) and `ENABLE_BACKGROUND_WORKERS` (`true` or `false`), exiting with code `1` if missing or invalid.
  - `index.js` (lines 34–54) fails fast (`process.exit(1)`) if any required production variable is missing:
    - Core required: `MONGO_URL`, `CORS_ALLOW_ORIGINS`, `SECRET_KEY`
    - Additional production required: `JWT_EXPIRED`, `JWT_REFRESH_EXPIRED`, `ROOT_FRONTEND`, `BACKEND_URL`
  - `functions/appServer.js:259` sets `autoIndex: isDev` (`false` in production) — safe because WP6.2 already created `status_1_lockedAt_1` on `test.ai_jobs`.
  - `functions/appServer.js:73–85` warns if `CORS_ALLOW_ORIGINS` contains `*`, `http://`, or `localhost` in production.
  - `controllers/health.controller.js:135` suppresses `system` and `database.name` when `NODE_ENV === "production"`, though additional redaction is still required (see WP3 report).

### 2.2 Required Production Variables Checklist (No Secret Values Printed)
- **Runtime / Topology**: `NODE_ENV=production`, `INSTANCE_ROLE=primary`, `ENABLE_BACKGROUND_WORKERS=true`, `PORT=5001` (or configured local port)
- **Security & Routing**: `CORS_ALLOW_ORIGINS` (must include `https://openidear.vercel.app` and production custom domain if any; no `*`), `ROOT_FRONTEND`, `BACKEND_URL=https://api.openidear.xyz`, `SECRET_KEY`, `JWT_EXPIRED`, `JWT_REFRESH_EXPIRED`
- **Database & AI**: `MONGO_URL`, `GEMINI_API_KEY`
- **Optional Integrations (warned at startup if missing)**: Cloudinary (`CLOUDINARY_*`), Bunny Stream (`BUNNY_STREAM_*`), PayOS (`PAYOS_*`), SMTP (`ADMIN_EMAIL_ADDRESS`, `PASSWORD`).

**Status**: Production configuration is **NOT YET ACTIVE** on Home Server (currently observed in `development`/`standalone` and returning `502` at audit time).
