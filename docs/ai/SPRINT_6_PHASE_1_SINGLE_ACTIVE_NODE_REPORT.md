# OpenIdear AI Content Engine — Sprint 6 Phase 1 Single-Active-Node Report (WP6.3)

**Timestamp**: `2026-12-14T17:12:08.258Z` (2026-12-15 00:12:08 +07:00)  
**Gate WP6.3 Verdict**: **FAIL (Blocked — Production Host, Cloudflare Tunnel, and Render Configuration Access Unavailable)**

---

## 1. Source-Level Controls Verified

- **`config/instanceConfig.js`**: In production (`NODE_ENV=production`), `resolveInstanceConfig()` requires explicit `INSTANCE_ROLE` (`primary` | `backup`) and `ENABLE_BACKGROUND_WORKERS` (`true` | `false`), and fails fast (`process.exit(1)`) if `INSTANCE_ROLE=backup` is combined with `ENABLE_BACKGROUND_WORKERS=true`.
- **`index.js`**: `aiWorker.start()` executes **only** when `instanceConfig.enableBackgroundWorkers === true`. Zero `node-cron` or background `setInterval` AI workers exist in `index.js`, `functions/`, `services/`, or `ai/`.
- **`workflowJobProcessor.ts`**: Has no background polling loop; it is invoked strictly by HTTP requests (`POST /ai/v1/content-studio/article`, `POST /ai/v1/workflows/:jobId/resume`). Therefore, preventing simultaneous active AI execution requires Cloudflare Tunnel / DNS routing to send 100% of active AI HTTP traffic exclusively to Home Server Primary.

---

## 2. Live Runtime Observations

### 2.1 Render Standby (`https://open-trash-tech-be.onrender.com/health`)
- **Command**: `curl -sS -m 15 https://open-trash-tech-be.onrender.com/health`
- **HTTP Status**: `200` (`2026-12-14T17:12:08.258Z`)
- **Sanitized Response Summary**:
  - `status`: `"healthy"`
  - `environment`: `"production"`
  - `serverStartTime`: `"2026-12-14T17:03:55.244Z"`
  - `ai`: `{ "configured": false, "providers": [] }` (no `GEMINI_API_KEY` active on Render)
  - `database`: `{ "status": "Connected", "connected": true, "readyState": 1, "name": "test", "pingMs": 36 }`
  - `instance`: **MISSING** (field absent)
  - `system`: **PRESENT** (Node `v22.14.0`, Linux x64, RSS `181.0 MB`)
- **Critical Finding**: Render is currently running an **older pre-Sprint 5 commit** (before `instance: { role, workersEnabled }` reporting and production `system`/`database.name` redaction were added to `HealthController`). Because `instance` is absent and Render dashboard env vars are inaccessible from this workspace, `INSTANCE_ROLE=backup` and `ENABLE_BACKGROUND_WORKERS=false` **cannot be verified live** on Render.

### 2.2 Home Server Primary & Cloudflare Tunnel
- **Accessibility from Current Workspace**: **UNAVAILABLE**.
  - No SSH access, Windows Home Server remote shell, Cloudflare dashboard/API token, or reachable Primary API URL is available from this macOS workstation (`api.openidear.xyz` is `NXDOMAIN`; local `.env` `NEXT_PUBLIC_API_URL` points to `http://localhost:5001`).
  - Therefore, Home Server Primary's `INSTANCE_ROLE=primary`, `ENABLE_BACKGROUND_WORKERS=true`, running commit, active worker process, and Cloudflare Tunnel routing rules **cannot be verified**.

---

## 3. Required Human Actions to Pass Gate WP6.3

1. **On Home Server Primary (Windows)**:
   - Confirm production `.env` / service environment sets `NODE_ENV=production`, `INSTANCE_ROLE=primary`, `ENABLE_BACKGROUND_WORKERS=true`, and `GEMINI_API_KEY`.
   - Confirm Cloudflare Tunnel routes the production API hostname exclusively to Home Server Primary (`127.0.0.1:5001`).
2. **On Render Standby**:
   - Confirm Render environment variables set `NODE_ENV=production`, `INSTANCE_ROLE=backup`, `ENABLE_BACKGROUND_WORKERS=false`.
   - Deploy `02bf341` to Render Standby (keeping `ENABLE_BACKGROUND_WORKERS=false`) so `/health` exposes `instance: { role: "backup", workersEnabled: false }` and redacts `system` + `database.name` in production.
   - Verify no DNS/Vercel production route sends active AI workflow traffic to `open-trash-tech-be.onrender.com` while Primary is healthy.

## 4. Conclusion

**Gate WP6.3: FAIL (Blocked).** Per Sprint 6 execution rules, dependent work packages WP6.4–WP6.7 are stopped until Primary, Cloudflare Tunnel, and Render Standby runtime states are verified.
