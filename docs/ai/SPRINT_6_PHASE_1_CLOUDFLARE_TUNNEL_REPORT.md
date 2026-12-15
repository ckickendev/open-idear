# OpenIdear Sprint 6 — Cloudflare Tunnel Audit Report (WP4)

**Timestamp**: `2026-12-15T13:46:09Z` (2026-12-15 20:46:09 +07:00)  
**Public API Domain**: `https://api.openidear.xyz`  
**Mode**: Read-only external HTTPS/edge audit + host checklist (zero Cloudflare DNS or tunnel changes made).

---

## 1. External Edge & HTTPS Verification

Executed read-only `curl` probes against `https://api.openidear.xyz`:

| Probe | Command / Target | Observed Response | Finding |
|---|---|---|---|
| Public Health | `GET https://api.openidear.xyz/health` | `HTTP/2 502`, `server: cloudflare`, `cf-ray: a6a5e48e6f74d98b-SIN`, `alt-svc: h3=":443"` | Cloudflare DNS, TLS/HTTPS, and HTTP/2+HTTP/3 edge termination are **working**, but the local origin behind the tunnel returned **502 Bad Gateway** |
| Telemetry Auth | `GET https://api.openidear.xyz/ai/v1/telemetry` | `HTTP/2 502`, `cf-ray: a6a5e49c9dfe40f2-SIN` | Origin unreachable at probe time |
| CORS Preflight | `OPTIONS https://api.openidear.xyz/ai/v1/telemetry` (`Origin: https://openidear.vercel.app`) | `HTTP/2 502`, `cf-ray: a6a5e49f48b2d4a5-SIN` | Cannot verify live CORS headers until origin is online |

---

## 2. Suitability & Risks Identified

1. **Active Origin Unavailability (`HTTP 502`)**:
   - The `502` proves that Cloudflare Tunnel itself is connected to Cloudflare's edge (`SIN` PoP), but the local backend port on the Windows Home Server was down or unreachable when probed.
   - As the **sole** production backend, both `cloudflared` and the Node.js backend **must** run as auto-restarting Windows services.
2. **Proxy & Keep-Alive Timeouts**:
   - Backend `02bf341` sets `keepAliveTimeout = 65000` and `headersTimeout = 66000` (`functions/appServer.js`), which is compatible with Cloudflare's default proxy keep-alive.
   - **Important for Long AI Workflows**: Cloudflare imposes a **100-second** proxy read timeout on standard (Free/Pro/Business) HTTP responses. Streaming endpoints (`/ai/v1/writer/stream`) emit chunks continuously, but synchronous AI endpoints (`POST /ai/v1/content-studio/article` with Research + FactCheck + AEO enabled) can exceed 100s if not returning quickly or using async job polling. Monitor end-to-end latency during the pilot.
3. **Host-Level Tunnel Checks Required on Windows Home Server** (cannot be inspected remotely):
   - Verify `cloudflared` runs as a persistent Windows Service (`sc query cloudflared` → `RUNNING`, `START_TYPE: AUTO_START`).
   - Verify tunnel ingress rules route `api.openidear.xyz` strictly to `http://127.0.0.1:5001` (matching `appServer.js` local bind) with a catch-all `http_status:404` fallback.
   - Verify **no** other public hostnames or ingress rules expose local admin ports (RDP, MongoDB, PM2 web UI, SSH, internal dashboards).
   - Test backend restart (`net stop`/`net start` or PM2 restart) and verify `https://api.openidear.xyz/health` recovers cleanly to `HTTP 200` without needing to restart `cloudflared`.

---

## 3. Verdict for Cloudflare Tunnel

**CONDITIONAL / NOT YET PRODUCTION-READY**: Cloudflare edge TLS and routing are live, but `HTTP 502` at audit time demonstrates that persistent service supervision for both `cloudflared` and the Node.js backend must be verified on the Windows host before moving production traffic onto `api.openidear.xyz`.
