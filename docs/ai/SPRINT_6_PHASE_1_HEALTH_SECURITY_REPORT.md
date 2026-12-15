# OpenIdear Sprint 6 — Health Endpoint & Telemetry Security Report (WP3)

**Timestamp**: `2026-12-15T13:47:00Z` (2026-12-15 20:47:00 +07:00)  
**Mode**: Read-only source audit (no source files modified; remediation planned for approval).

---

## 1. Public Health Endpoint Findings (`controllers/health.controller.js`)

`HealthController` exposes **six unauthenticated public routes** (`lines 482–492`):
- `GET /`, `GET /health`, `GET /api/health`, `GET /health/ready` → `this.getHealth`
- `GET /ping`, `GET /health/live` → `this.getPing`

### 1.1 Sensitive / Internal Data Currently Exposed Publicly

| Field / Surface | Exposed in `development` (Current Home Server) | Exposed in `production` (`02bf341`) | Risk |
|---|---|---|---|
| `database.name` (`"test"`) | **YES** (`line 130`) | Redacted | Leaks internal DB name when `NODE_ENV` is unset/dev |
| `system` (`nodeVersion`, `platform`, `arch`, `pid`, `memory`) | **YES** (`lines 135–148`) | Redacted | Leaks OS, Node v26 runtime, PID, heap/RSS memory |
| `environment` (`"production"` / `"development"`) | **YES** (`line 117`) | **YES** | Leaks runtime mode publicly |
| `instance` (`{ role, workersEnabled }`) | **YES** (`lines 118–121`) | **YES** | Leaks internal single-node/worker topology publicly |
| `ai` (`{ configured, providers }`) | **YES** (`lines 122–125`) | **YES** | Leaks internal AI provider stack publicly |
| `serverStartTime`, `uptime`, `database.readyState`, `database.pingMs` | **YES** (`lines 112–132`) | **YES** | Leaks restart cadence and internal DB latency |
| Public HTML Dashboard (`renderHtmlDashboard`) | **YES** (`lines 458–467`) | **YES** | Renders internal endpoint directory (`/course`, `/post`, `/topic`, `/category`) and status card to any browser hitting `/` or `/health` |

---

## 2. Admin Telemetry Endpoint Audit (`GET /ai/v1/telemetry`)

- **Route Registration** (`controllers/ai.controller.js:2161`):
  ```javascript
  this._router.get(`${this._rootPath}/telemetry`, AdminMiddleware, this.getTelemetry);
  ```
- **Auth Enforcement**: Verified in `sprint5Phase2ProductionReadiness.test.js` Test #9 — unauthenticated requests receive `401`, authenticated non-admin users receive `403`, and verified admins receive `200` with an operational snapshot (uptime, memory, concurrency, rate-limit metrics, bounded-timeout DB snapshot) containing zero secrets or private article content.
- **Live Check Note**: Unauthenticated `GET https://api.openidear.xyz/ai/v1/telemetry` returned `HTTP 502` at audit time because the origin was offline; must be re-verified once the Home Server origin is online.

---

## 3. Recommended Focused Source Remediation (Awaiting Approval Before Editing)

1. **Minimal Public `/health` Response** (`controllers/health.controller.js`):
   - Return strictly minimal JSON on `/`, `/health`, `/api/health`, `/health/ready`:
     ```json
     {
       "status": "healthy",
       "timestamp": "2026-12-15T13:47:00.000Z"
     }
     ```
     (with HTTP `200` when healthy, HTTP `503` with `status: "shutting_down"` or `"degraded"` when draining or DB disconnected).
   - Remove `environment`, `instance`, `ai`, `database.name`, `database.readyState`, `database.pingMs`, `serverStartTime`, `uptime`, `system`, and the public HTML dashboard from unauthenticated `/health` in production (or all environments).
2. **Minimal Public `/ping` / `/health/live`**:
   - Return `{ "status": "alive", "timestamp": "..." }` (remove `uptime` if minimizing restart fingerprinting).
3. **Admin-Only Detailed Diagnostics**:
   - Move detailed diagnostics (`instance`, `database`, `ai`, `system`, `uptime`) exclusively to an `AdminMiddleware`-protected endpoint (e.g., `GET /health/details` or embedded in existing `GET /ai/v1/telemetry`).
4. **Update Dependent Tests**:
   - Update `tests/dualBackendArchitecture.test.js` and `tests/sprint5Phase2ProductionReadiness.test.js` if they assert `instance` fields on public `/health`, routing those assertions to the admin diagnostics endpoint instead.
