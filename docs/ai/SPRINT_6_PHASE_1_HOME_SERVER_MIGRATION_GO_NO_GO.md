# OpenIdear Sprint 6 — Home Server Migration Architecture Review & GO / NO-GO (WP7)

**Timestamp**: `2026-12-15T13:47:00Z` (2026-12-15 20:47:00 +07:00)  
**Architecture Decision Under Review**: Home Server as Sole Production Backend (`https://api.openidear.xyz` via Cloudflare Tunnel), retiring Render from the normal request path.  
**Final Verdict**: **NO-GO** *(Pending Home Server Production Hardening, Persistent Service Setup, and Focused Health/Frontend Source Fixes)*

---

## 1. Explicit Architecture Review Answers

| Question | Answer | Evidence |
|---|---|---|
| **1. Does Home Server currently run the approved backend commit (`02bf341`)?** | **UNVERIFIED / LIKELY NO** | Live probe to `https://api.openidear.xyz/health` at `13:46:09Z` returned **`HTTP/2 502`** (origin offline); prior user-observed state showed `development`/`standalone`/Node v26; exact Windows host Git SHA requires local host check. |
| **2. Is production configuration ready?** | **NO** | Home Server was running `development` / `standalone`. Must be configured with `NODE_ENV=production`, `INSTANCE_ROLE=primary`, `ENABLE_BACKGROUND_WORKERS=true`, `BACKEND_URL=https://api.openidear.xyz`, and production `CORS_ALLOW_ORIGINS`. |
| **3. Is Cloudflare Tunnel suitable for production?** | **CONDITIONAL (Not Ready Yet)** | Cloudflare edge DNS/HTTPS/HTTP2+3 is live (`server: cloudflare`, `SIN` PoP), but `HTTP 502` proved origin persistence is not yet reliable. Both `cloudflared` and Node.js backend must run as auto-restarting Windows services; also monitor 100s Cloudflare proxy timeout on synchronous AI calls. |
| **4. Can frontend use `https://api.openidear.xyz`?** | **CONDITIONAL YES** | Core Axios, Auth, Content Studio, Editor, Streaming, and SSR/ISR clients support `NEXT_PUBLIC_API_URL=https://api.openidear.xyz` (no `/api` suffix) once `CORS_ALLOW_ORIGINS` is set. However, `AIUsageDashboard.tsx:46` hardcodes `http://localhost:5001/ai/v1/telemetry`, and 6 files still contain `open-trash-tech-be.onrender.com/api` fallbacks. |
| **5. Can Render be removed from the request path?** | **NOT YET (Safe After Cutover)** | Render is already cold-sleeping (`15s` timeout) with `ai.configured: false`, but 6 frontend fallback references, Vercel env vars, and external webhooks (PayOS, Bunny Stream) must be confirmed pointing to `https://api.openidear.xyz` before suspending/retiring Render. |

---

## 2. Remaining Source Changes (Require Approval Before Implementing)

1. **Backend — Public `/health` Security Hardening (`controllers/health.controller.js`)**:
   - Strip `environment`, `instance`, `ai`, `database.name`, `database.readyState`, `database.pingMs`, `serverStartTime`, `uptime`, `system`, and the public HTML dashboard from unauthenticated `/`, `/health`, `/api/health`, `/health/ready` responses, returning minimal `{ status, timestamp }` (`200`/`503`).
   - Move detailed diagnostics behind `AdminMiddleware` (e.g., `GET /health/details` or existing `GET /ai/v1/telemetry`).
2. **Frontend — Telemetry URL & Render Fallback Cleanup (`open-trash-tech`)**:
   - Fix hardcoded `http://localhost:5001/ai/v1/telemetry` in `src/features/ai/components/AIUsageDashboard.tsx:46` to use `ENV.ROOT_API`.
   - Remove or replace the 6 hardcoded `https://open-trash-tech-be.onrender.com/api` fallbacks (`src/api/const.ts`, `src/lib/api/serverFetch.ts`, `PostInCategory.tsx`, `PostInAnotherCategory.tsx`, `RecentCourses.tsx`, `HotSeries.tsx`).

---

## 3. Remaining Operational Actions (On Windows Home Server, Vercel & External Services)

1. **Windows Home Server**:
   - Verify repo path, checkout `open-trash-tech-be` `main` @ `02bf341` (plus approved `/health` hardening commit), verify Node.js runtime (consider Node 22 LTS vs v26).
   - Configure production env (`NODE_ENV=production`, `INSTANCE_ROLE=primary`, `ENABLE_BACKGROUND_WORKERS=true`, `BACKEND_URL=https://api.openidear.xyz`, `CORS_ALLOW_ORIGINS`, `MONGO_URL`, `GEMINI_API_KEY`, etc.).
   - Install/verify persistent auto-restarting Windows services for **both** the Node.js backend and `cloudflared` tunnel (`api.openidear.xyz` → `http://127.0.0.1:5001`, zero admin ports exposed).
   - Verify `https://api.openidear.xyz/health` returns `HTTP 200` stably across backend restarts.
2. **Vercel & Webhooks**:
   - Set `NEXT_PUBLIC_API_URL=https://api.openidear.xyz` (and align/remove `API_URL`) in Vercel production env.
   - Verify PayOS & Bunny Stream webhooks point to `https://api.openidear.xyz`.
3. **Render Retirement (Last Step)**:
   - After Home Server + Vercel cutover and 48–72h zero-traffic verification, suspend Render so its older build cannot wake up and poll `test.ai_jobs`.

---

## 4. Next Step

Audit complete with zero modifications made to source, `.env`, Cloudflare, Vercel, Render, Git, or MongoDB. Stopping here for your review and approval to implement the two focused source remediations (WP3 `/health` security + WP5 `AIUsageDashboard.tsx` & Render fallback cleanup).
