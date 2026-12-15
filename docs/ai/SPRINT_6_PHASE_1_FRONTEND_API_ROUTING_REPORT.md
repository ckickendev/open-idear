# OpenIdear Sprint 6 — Frontend API Routing Audit Report (WP5)

**Timestamp**: `2026-12-15T13:47:00Z` (2026-12-15 20:47:00 +07:00)  
**Repository**: `open-trash-tech` (`main` @ `21a344b`)  
**Target Production Backend URL**: `https://api.openidear.xyz`  
**Mode**: Read-only source audit (no Vercel env changes, no source edits).

---

## 1. Complete Inventory of Backend URL References

| Subsystem | File(s) | Resolution Logic | Uses `NEXT_PUBLIC_API_URL`? | Issues / Findings |
|---|---|---|---|---|
| **Global API Base** | `src/api/const.ts:2` | `process.env.NEXT_PUBLIC_API_URL \|\| "https://open-trash-tech-be.onrender.com/api"` | YES | **Render fallback + `/api` suffix mismatch** (see Section 2) |
| **Axios Client (Auth, Editor, Content Studio, Workflow Resume)** | `src/lib/api/axios.ts:66` | `baseURL: ENV.ROOT_API \|\| "http://localhost:5001"` | YES (via `ENV.ROOT_API`) | Safe when `NEXT_PUBLIC_API_URL=https://api.openidear.xyz` |
| **Server-Side Fetch (SSR/ISR)** | `src/lib/api/serverFetch.ts:4,36` | `ENV.ROOT_API \|\| process.env.NEXT_PUBLIC_API_URL \|\| "https://open-trash-tech-be.onrender.com/api"` | YES | **Render fallback** if env unset |
| **Server Auth / Next.js AI Proxies** | `src/lib/ai/serverAuth.ts:7–9` | `process.env.API_URL \|\| process.env.NEXT_PUBLIC_API_URL \|\| "http://localhost:5001"` | YES (`API_URL` takes precedence!) | Check Vercel does NOT have a stale `API_URL` pointing to Render |
| **AI Streaming** | `src/features/ai/api/ai.api.ts:100` | `` `${ENV.ROOT_API \|\| "http://localhost:5001"}/ai/v1/writer/stream` `` | YES | Safe when `NEXT_PUBLIC_API_URL=https://api.openidear.xyz` |
| **AI Telemetry Dashboard** | `src/features/ai/components/AIUsageDashboard.tsx:46` | `fetch("http://localhost:5001/ai/v1/telemetry", ...)` | **NO — HARDCODED `localhost:5001`!** | **BUG**: Always fails in Vercel production; must be changed to `${ENV.ROOT_API}/ai/v1/telemetry` |
| **Marketing / Series Fallbacks** | `PostInCategory.tsx:86`, `PostInAnotherCategory.tsx:56`, `RecentCourses.tsx:76`, `HotSeries.tsx:28` | `ENV.ROOT_API \|\| "https://open-trash-tech-be.onrender.com/api"` | YES | 4 hardcoded Render fallbacks if `ENV.ROOT_API` is empty |
| **Ideas / Admin Components** | `LastestFeature.tsx:69,183`, `HotPost.tsx:64`, `AdminHeaderActions.tsx:131` | `ENV?.ROOT_API \|\| "http://localhost:5001"` | YES | Safe when `NEXT_PUBLIC_API_URL` is set |
| **Next.js API Routes (Direct External / Local)** | `src/app/api/image_upload/route.ts` (Cloudinary SDK), `src/app/api/ai/media-metadata/route.ts` & `src/app/api/generate/route.ts` (direct Gemini SDK), `src/app/api/revalidate/route.ts` | Do not call backend API URL directly | N/A | Independent of Render/Home Server URL |

---

## 2. Critical Routing, CORS, Cookie & Suffix Findings

1. **No `/api` Suffix on `https://api.openidear.xyz`**:
   - Backend controllers mount at root paths (`/health`, `/post`, `/auth`, `/ai/v1/...`), NOT `/api/...`.
   - Therefore, Vercel production **must** set:
     - `NEXT_PUBLIC_API_URL=https://api.openidear.xyz` (no trailing slash, no `/api` suffix)
     - `API_URL=https://api.openidear.xyz` (or unset so `serverAuth.ts` falls through to `NEXT_PUBLIC_API_URL`)
2. **CORS & Authentication Compatibility**:
   - `axios.ts` sends `Authorization: Bearer <token>` and `x-locale` headers (not cross-site cookies; `withCredentials` is NOT enabled on `apiClient`, and tokens are read from `localStorage`/same-origin frontend cookies).
   - Backend `functions/appServer.js:65–107` allows `Authorization`, `Content-Type`, `Accept-Language`, `x-locale`, `x-cron-secret`, `x-idempotency-key` with `credentials: true` for origins listed in `CORS_ALLOW_ORIGINS`.
   - **Requirement**: Home Server's `CORS_ALLOW_ORIGINS` must include `https://openidear.vercel.app` (and any custom production frontend domain like `https://openidear.com` / `https://www.openidear.com`).
3. **Hardcoded `AIUsageDashboard.tsx:46` Bug**:
   - `fetch("http://localhost:5001/ai/v1/telemetry")` breaks telemetry UI on Vercel regardless of `NEXT_PUBLIC_API_URL`. Must be remediated in a small focused fix before production telemetry dashboard use.
4. **6 Hardcoded Render Fallbacks**:
   - Even when `NEXT_PUBLIC_API_URL` is set on Vercel, keeping `https://open-trash-tech-be.onrender.com/api` as a silent fallback in 6 source files risks accidentally routing traffic to a retired/dead Render service if an env var is ever misconfigured. These should be removed before Render retirement.

---

## 3. Verdict for Frontend API Routing

**CONDITIONAL YES**: Vercel production can safely use `https://api.openidear.xyz` for Auth, Content Studio, Editor, Streaming, Workflow Resume, and SSR/ISR once `NEXT_PUBLIC_API_URL=https://api.openidear.xyz` (and `API_URL` aligned) + Home Server `CORS_ALLOW_ORIGINS` are configured — **except** `AIUsageDashboard.tsx:46` (hardcoded `localhost:5001`), which requires a 1-line source fix.
