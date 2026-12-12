# OpenIdear Sprint 3 — WP5.1D Implementation Report: Persistent AIJob Checkpoints & Workflow Recovery

**Date**: 2026-12-10  
**Scope**: WP5.1D (final Sprint 3 work package) — Durable MongoDB `AIJob` checkpoints, atomic worker leasing & stale-worker protection, workflow recovery skipping completed AI stages, cancellation & state machine enforcement, and authorized status/resume/cancel APIs.  
**Sprint 4 Status**: **NOT STARTED**.

---

## 1. Pre-Implementation Architecture Audit

1. **Existing Persistence Reused**: `models/aiJob.schema.js` already provides `status` (`queued | pending | processing | completed | failed | cancelled`), `user`, `inputFingerprint` (SHA-256), `attempts`/`maxAttempts`, `lockedAt`/`lockedBy`/`lockToken` (fencing token), `runAt`, `error`/`errorCode`, `outputReference`, and compound indexes. `AIQueueService` already proves the atomic `findOneAndUpdate` lease pattern.
2. **Previous Gaps**: Multi-stage content generation (`Planner → Outline → Writer`) held intermediate outputs only in memory or browser Zustand; a crash or transient 503 during Writing forced repeating Planner/Outline LLM calls.
3. **Minimal Additive Schema Changes**: Added purely optional, backward-compatible fields to `models/aiJob.schema.js` (`articleId`, `workflowType`, `currentStage`, `checkpointVersion`, `checkpointSeq`, `checkpoint`, `stageIdempotencyKeys`, `retryable`, `cancelledAt`, `expiresAt`, plus `"content_generation"` / `"publishing_preparation"` in `type` enum) — **zero destructive migration and zero new infrastructure** (no Redis/Kafka/second queue).

---

## 2. Checkpoint Architecture & Data Contract (`ai/workflow/workflowCheckpoint.schema.ts`)

- **Schema Version**: `CHECKPOINT_SCHEMA_VERSION = 1` (checked on both write and restore).
- **Strict Size Bound**: `MAX_CHECKPOINT_BYTES = 256 * 1024` (256 KB serialized JSON ceiling; single latest checkpoint stored on `AIJob.checkpoint` — zero unbounded history accumulation).
- **Sensitive & Runtime Field Exclusion**: `validateCheckpointPayload()` recursively rejects forbidden keys (`apiKey`, `token`, `secret`, `password`, `authorization`, `cookie`, `signal`, `provider`, `db`, `connection`, `rawPrompt`, `systemPrompt`) and non-plain live objects (`AbortSignal`, functions, symbols, class instances).
- **Canonical Output Validation**: Every stage output (`plan`, `outline`, `writer`, `preflight`, `smartPublish`) is validated against WP5.1A/WP5.1B Zod schemas before persistence AND upon restoration (never trusting raw MongoDB documents blindly).
- **Human Approval Invariant**: Checkpoint schema enforces literal `published: false` and `requiresHumanApproval: true`.

---

## 3. State Machine & Transition Rules

Uses the existing 6-state vocabulary (`VALID_JOB_TRANSITIONS`):
- `queued` → `processing | cancelled | failed`
- `pending` (waiting/retryable) → `processing | cancelled | failed`
- `processing` → `pending | completed | failed | cancelled`
- `failed` → `pending | processing` *(ONLY via explicit authorized `resumeJob` when `retryable !== false` and `attempts < maxAttempts`)*
- `completed` → *(terminal)*
- `cancelled` → *(terminal — NEVER silently resumed as an ordinary failed job)*

---

## 4. Worker Locking, Stale-Worker Protection & Idempotency (`ai/workflow/workflowCheckpoint.service.ts`)

- **Duplicate Delivery Idempotency**: `createOrFindWorkflowJob()` deduplicates by `(user, inputFingerprint)` across active/completed jobs.
- **Atomic Claim & Expired-Lease Recovery**: `claimJobForExecution()` atomically claims `queued`/`pending` (`runAt <= now`) or expired `processing` leases (`lockedAt <= now - leaseTimeoutMs`) via MongoDB `findOneAndUpdate`, setting `{ status: "processing", lockedBy, lockToken, lockedAt }` and incrementing `attempts`.
- **Compare-and-Set Checkpoint Writes**: `saveStageCheckpoint()` filters strictly on `{ _id, status: "processing", lockedBy, lockToken, checkpointSeq: expectedSeq }` and increments `checkpointSeq`. A stale worker whose lease expired or whose sequence is behind receives `StaleWorkerError` (`409`) and cannot overwrite a newer checkpoint or complete the job.
- **LLM Invocation Safety & Honest Limitation**:
  - Completed stages persisted in `AIJob.checkpoint` are skipped on resume (`ContentGenerationOrchestrator.generateFromBriefWithCheckpoints` and `generateFromTopicWithCheckpoints`), preventing repeated LLM calls for completed Planner/Outline/Writer stages.
  - **Honest At-Least-Once Limitation**: If the Node process crashes *after* Gemini returns a response but *before* `saveStageCheckpoint()` commits to MongoDB, that single in-flight stage will execute once more on recovery. Exactly-once LLM execution is intentionally not claimed.

---

## 5. Cancellation, Shutdown, Retention & API Compatibility

- **Cancellation**: Explicit `cancelJob()` transitions to terminal `cancelled` and clears the lease. `ContentGenerationOrchestrator` checks `ctx.signal?.throwIfAborted()` before every stage and before `completeJob()`, ensuring cancelled jobs are never marked `completed`.
- **Retention Cleanup**: `cleanupExpiredCheckpoints()` sets `checkpoint: null` ONLY on expired terminal jobs (`status: { $in: ["completed", "failed", "cancelled"] }`, `expiresAt <= now`) — strictly never touching `status: "processing"`.
- **Authorized API (`controllers/ai.controller.js`)**:
  - `GET /ai/v1/jobs/:jobId` (`AuthMiddleware`): owner or verified admin (`isAdminUser`), returns ONLY `toSafeJobStatusView(job)` (never exposes internal `checkpoint`, `lockToken`, prompts, or secrets).
  - `POST /ai/v1/jobs/:jobId/resume` (`AuthMiddleware`, `aiTextLimiter`): owner or verified admin, uses verified `req.userInfo._id` (never trusts `req.body.userId`), atomically claims eligible job.
  - `POST /ai/v1/jobs/:jobId/cancel` (`AuthMiddleware`): owner or verified admin, transitions job to terminal `cancelled`.

---

## 6. Exact Files Changed

### Backend (`open-trash-tech-be`)
- `models/aiJob.schema.js` *(modified)*: Additive optional checkpoint/retention fields + `"content_generation"` / `"publishing_preparation"` type enum values.
- `ai/workflow/workflowCheckpoint.schema.ts` *(created)*: State machine, Zod checkpoint contract, 256 KB bound, secret/live-object guard, `toSafeJobStatusView`.
- `ai/workflow/workflowCheckpoint.service.ts` *(created)*: `WorkflowCheckpointService` (atomic create/claim/save/restore/complete/fail/cancel/resume/cleanup).
- `ai/workflow/contentGeneration.orchestrator.ts` *(modified)*: Added `generateFromBriefWithCheckpoints` and `generateFromTopicWithCheckpoints`.
- `ai/workflow/index.ts` *(modified)*: Exported checkpoint schema & service.
- `controllers/ai.controller.js` *(modified)*: Added authorized `GET /ai/v1/jobs/:jobId`, `POST /ai/v1/jobs/:jobId/resume`, `POST /ai/v1/jobs/:jobId/cancel`.
- `tests/sprint3Wp51dCheckpointsRecovery.test.js` *(created)*: 5 comprehensive WP5.1D tests.
