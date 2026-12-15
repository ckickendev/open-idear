# OpenIdear Sprint 6 — Render Retirement Preparation Report (WP6)

**Timestamp**: `2026-12-15T13:46:26Z` (2026-12-15 20:46:26 +07:00)  
**Render Service URL**: `https://open-trash-tech-be.onrender.com`  
**Mode**: Read-only audit & retirement checklist (Render has **not** been deleted, suspended, or modified).

---

## 1. Current Render Service State

- **Live Probe (`2026-12-15T13:46:26Z`)**: `curl -m 15 https://open-trash-tech-be.onrender.com/health` **timed out after 15s (`HTTP_STATUS=000`)** — consistent with Render free/starter tier cold-start spin-down after inactivity.
- **Prior Verified Probe (`2026-12-14T17:12:08Z`)**:
  - Deployed version: **Pre-Sprint 5 commit** (missing `instance` metadata and production `system`/`database.name` redaction).
  - Database: Connected to production Atlas `test` DB (`pingMs: 36`).
  - AI Provider: `ai: { configured: false, providers: [] }` (no `GEMINI_API_KEY`).
  - Background Workers: Unverified on Render dashboard, and because Render runs a pre-`instanceConfig.js` build connected to the **same production `test` MongoDB**, there is a non-zero risk that Render's `aiWorker` could poll `ai_jobs` whenever Render wakes up!
- **Current Frontend References (6 files)**:
  1. `src/api/const.ts:2`
  2. `src/lib/api/serverFetch.ts:4`
  3. `src/app/(marketing)/category/[slug]/PostInCategory.tsx:86`
  4. `src/app/(marketing)/category/[slug]/PostInAnotherCategory.tsx:56`
  5. `src/features/series/components/recent_courses/RecentCourses.tsx:76`
  6. `src/features/series/components/hot_series/HotSeries.tsx:28`
- **External Integrations to Check Before Retirement**:
  - PayOS payment webhooks (verify webhook URL points to `https://api.openidear.xyz`, not `open-trash-tech-be.onrender.com`).
  - Bunny Stream webhooks (verify webhook URL points to `https://api.openidear.xyz`).
  - Vercel production environment variables (`NEXT_PUBLIC_API_URL`, `API_URL`).
  - Any external uptime monitors or cron pingers hitting Render (which would keep waking Render up).

---

## 2. Safe Render Retirement Checklist (Do Not Execute Yet)

1. **Stabilize Home Server First**: Verify `https://api.openidear.xyz` runs `02bf341` in `NODE_ENV=production`, `INSTANCE_ROLE=primary`, `ENABLE_BACKGROUND_WORKERS=true` as a persistent Windows Service with stable 24–48h uptime.
2. **Cut Over All Callers**:
   - Update Vercel `NEXT_PUBLIC_API_URL=https://api.openidear.xyz` (and `API_URL` if set) and redeploy.
   - Update PayOS and Bunny Stream webhook URLs to `https://api.openidear.xyz`.
   - Remove the 6 hardcoded `open-trash-tech-be.onrender.com/api` fallbacks in `open-trash-tech`.
3. **Verify Zero Traffic on Render**:
   - Check Render HTTP logs for 48–72 hours after cutover to confirm zero legitimate user or webhook requests arrive.
4. **Prevent Accidental DB Worker Polling**:
   - Before final deletion, suspend Render (or disable its service/auto-deploy) so an old Render build cannot wake up and poll production `test.ai_jobs`.
5. **Final Deletion (Separate Approval)**:
   - Only delete the Render service after the controlled pilot succeeds on Home Server and zero traffic dependency is confirmed.
