# OpenIdear AI Content Engine — Sprint 6 Phase 1 Deployment Readiness Report

**Date**: 2026-12-14  
**Scope**: WP6.1 (Repository & Merge Readiness), WP6.2 (MongoDB Atlas Index Readiness), WP6.3 (Single-Active-Node Topology Control).  
**Mode**: Read-only source & Git verification (zero Git merges/pushes, zero `.env` changes, zero live Atlas mutations).

---

## 1. WP6.1 — Repository & Branch State

### 1.1 Backend (`open-trash-tech-be`)
- **Current Branch**: `main`
- **`main` HEAD**: `379975e` (`Merge pull request #20 from ckickendev/develop`)
- **`develop` HEAD**: `bd82676` (`refactor: remove AI provider initialization and health check details`)
- **Divergence**:
  - `main..develop`: **0 commits** (all `develop` commits are already merged into `main`).
  - `develop..main`: `379975e` (merge commit only).
- **Working Tree (Uncommitted Sprint 5 Phase 1 + Phase 2 Changes — Verified 33/33 Tests)**:
  - Modified (13): `ai/provider/gemini.provider.ts`, `ai/workflow/contentGeneration.orchestrator.ts`, `ai/workflow/workflowCheckpoint.service.ts`, `ai/workflow/workflowJobProcessor.ts`, `controllers/ai.controller.js`, `functions/appServer.js`, `index.js`, `middlewares/aiRateLimit.middleware.js`, `middlewares/auth.middleware.js`, `models/aiJob.schema.js`, `services/aiQueue.services.js`, `services/aiWorker.js`, `services/post.services.js`.
  - Untracked (1): `tests/sprint5Phase2ProductionReadiness.test.js`.

### 1.2 Frontend (`open-trash-tech`)
- **Current Branch**: `main`
- **`main` HEAD**: `1d4faf1` (`Fix some bug related to UI`)
- **`develop` HEAD**: `2528c52` (`docs: add sprint 4 final go/no-go audit reports and editor handoff implementation`)
- **Divergence (`main..develop`)**: **Exactly 1 commit** (`2528c52`, 21 files, +3,321 / -87 lines).
- **Sprint 4 `S4-INT-01.4` Editor AI Review Panel Verification**:
  - Confirmed `main` (`1d4faf1`) is **missing** `Sprint4ReviewSidebar.tsx`, `sprint4ReviewModel.ts`, and the Sprint 4 handoff extensions in `article.types.ts`, `contentStudio.types.ts`, `contentStudioClient.ts`, `contentStudioStore.ts`, `useContentStudio.ts`, `ContentOutlineEditor.tsx`, `studioHandoff.ts`, and `EditorShell.tsx`.
  - Confirmed `develop` (`2528c52`) contains **all 10 required Sprint 4 UI/handoff files**, plus `sprint4EditorHandoffAndReview.test.ts` and 9 Sprint 4 audit reports, with **zero unrelated feature changes**.
  - Dry-run `git merge-tree $(git merge-base main develop) main develop` confirms **zero merge conflicts** between `main` (`1d4faf1`) and `develop` (`2528c52`).
- **Working Tree (Uncommitted Sprint 5 Phase 1 + Phase 2 Changes — Verified 9/9 Tests, 0 TS Errors, Build Exit 0)**:
  - Modified (2): `src/features/editor/components/EditorShell.tsx`, `src/lib/api/axios.ts`.
  - Untracked: `src/lib/api/__tests__/sprint5Phase2FrontendReliability.test.ts`, `docs/ai/SPRINT_5_*.md`.
  - *Note*: The uncommitted edit in `EditorShell.tsx` (lines 769–777, preferring `post.translation?.seo` and nulling `aiContext` for `isNewTranslation`) should be preserved cleanly when merging `2528c52`.

### 1.3 Merge Recommendation (Awaiting Explicit User Approval)
- **Recommendation**: **Merge `develop` (`2528c52`) into `main`** (equivalent to cherry-picking `2528c52`, since `2528c52` is the sole commit in `main..develop`), then commit the verified Sprint 5 Phase 1 & Phase 2 changes on both `open-trash-tech-be` (`main`) and `open-trash-tech` (`main`).
- **Commit Range for Frontend Approval**: `1d4faf1..2528c52` (single commit `2528c526cfaf73786587e5bf9ca1de1d65bf460b`).
- **Status**: **NOT MERGED YET** — stopped per Sprint 6 Section 4 rule requiring explicit user approval before merging.

---

## 2. WP6.2 — MongoDB Atlas Readiness (`ai_jobs` Index)

- **Schema Verification** (`open-trash-tech-be/models/aiJob.schema.js`, lines 182–193):
  - Collection name: `ai_jobs` (Mongoose model: `ai_job`).
  - Required index declared on line 191: `aiJobSchema.index({ status: 1, lockedAt: 1 });` (default name: `status_1_lockedAt_1`).
  - Existing compound indexes:
    1. `{ inputFingerprint: 1, status: 1 }`
    2. `{ lesson: 1, capability: 1, createdAt: -1 }`
    3. `{ status: 1, runAt: 1, createdAt: 1 }`
    4. `{ status: 1, lockedAt: 1 }` (new in Sprint 5 — no duplicate/conflicting index).
- **Critical Production Finding (`functions/appServer.js:259`)**:
  - Mongoose is configured with `autoIndex: isDev`. In production (`NODE_ENV=production`), `autoIndex` is `false`.
  - Therefore, `{ status: 1, lockedAt: 1 }` will **NOT** be created automatically at backend startup; it **must** be created explicitly in MongoDB Atlas before enabling production AI workflow traffic.
- **Live Atlas Status**: **NOT CONFIRMED** (live Atlas access/secrets are not read or modified during this preparation step).
- **Safe Non-Destructive Manual Index Procedure (Run in `mongosh` or Atlas UI against `ai_jobs`)**:
  ```javascript
  // 1. Inspect existing indexes first (read-only)
  db.ai_jobs.getIndexes();

  // 2. Create the missing compound index non-destructively (never drop existing indexes)
  db.ai_jobs.createIndex(
    { status: 1, lockedAt: 1 },
    { name: "status_1_lockedAt_1" }
  );

  // 3. Confirm index presence and readiness
  db.ai_jobs.getIndexes().filter(i => i.name === "status_1_lockedAt_1");
  ```
  - *Workload Impact*: MongoDB 4.2+ uses rolling hybrid index builds that allow concurrent reads/writes; on a low-volume `ai_jobs` collection, creation completes in milliseconds without blocking production traffic.

---

## 3. WP6.3 — Single-Active-Node Deployment Control

### 3.1 Source-Verified Startup Behavior (`index.js`, `config/instanceConfig.js`)
- **Production Fail-Fast Enforcement**: `resolveInstanceConfig(process.env)` requires both `INSTANCE_ROLE` (`primary` | `backup`) and `ENABLE_BACKGROUND_WORKERS` (`true` | `false`) when `NODE_ENV=production`, and **exits with code 1** if `INSTANCE_ROLE=backup` is combined with `ENABLE_BACKGROUND_WORKERS=true`.
- **Background Workers Checked**:
  - `aiWorker` (media metadata worker): Started **only** when `instanceConfig.enableBackgroundWorkers === true` (`index.js:210`).
  - `node-cron` / `setInterval` scheduled AI jobs: **None exist** in `index.js`, `functions/`, `services/`, or `ai/`.
  - `workflowJobProcessor`: Has **no background polling loop**; it is invoked strictly on-demand by HTTP requests (`POST /ai/v1/content-studio/article`, `POST /ai/v1/workflows/:jobId/resume`).

### 3.2 Topology Risk & Required Manual Deployment Settings
- **Verified Risk**: While Render (`INSTANCE_ROLE=backup`, `ENABLE_BACKGROUND_WORKERS=false`) will **not** start `aiWorker`, its HTTP server still exposes `/ai/v1/*` routes. If external traffic hits Render's URL directly or via active-active load balancing while the Home Server Primary is running, both nodes would execute `workflowJobProcessor` with independent process-local rate-limit, concurrency, and abort maps.
- **Required Production Environment Settings (Manual Verification Required)**:
  - **Home Server (Primary)**:
    - `NODE_ENV=production`
    - `INSTANCE_ROLE=primary`
    - `ENABLE_BACKGROUND_WORKERS=true`
    - `GEMINI_API_KEY=<configured in secret store>`
  - **Render (Standby)**:
    - `NODE_ENV=production`
    - `INSTANCE_ROLE=backup`
    - `ENABLE_BACKGROUND_WORKERS=false`
    - Routing/Cloudflare Tunnel must route **100% of production traffic to Home Server Primary** and activate Render **only** during primary outage failover (never active-active).
  - *Optional Hardening (Requires User Approval)*: If stricter code-level enforcement is desired, a 10-line middleware can reject mutating AI workflow routes with `503` when `INSTANCE_ROLE=backup` unless an explicit failover flag (`ALLOW_BACKUP_AI_TRAFFIC=true`) is set.

---

## 4. Deployment Prerequisites Checklist

| # | Prerequisite | Status | Action Required |
|---|---|---|---|
| 1 | Backend Sprint 5 changes committed & pushed to `main` | **PENDING** | User approval to commit & push |
| 2 | Frontend `develop` (`2528c52`) merged into `main` + Sprint 5 committed | **PENDING** | User approval for merge (`1d4faf1..2528c52`) |
| 3 | MongoDB Atlas `ai_jobs` index `status_1_lockedAt_1` confirmed | **PENDING** | Run `createIndex` + `getIndexes()` on Atlas |
| 4 | Primary (`INSTANCE_ROLE=primary`, `ENABLE_BACKGROUND_WORKERS=true`) vs Standby (`INSTANCE_ROLE=backup`, `ENABLE_BACKGROUND_WORKERS=false`) verified | **PENDING** | Confirm env vars on Home Server & Render |
| 5 | Backend & Frontend deployed to target environments | **PENDING** | Deploy after prerequisites #1–#4 |
