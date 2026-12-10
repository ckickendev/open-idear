# OpenIdear Sprint 3 — WP5.1A Implementation Report: Canonical Agent Contracts & Context Propagation

**Date**: 2026-12-10  
**Scope**: WP5.1A only — Canonical execution context, canonical Planner/Outline/Writer/Publisher contracts, narrow compatibility adapters, and context propagation leak fixes.  
**WP5.1B Status**: **NOT STARTED** (orchestration unification and implementation consolidation deferred to WP5.1B).

---

## 1. Status Summary

| Deliverable | Status | Summary |
| :--- | :--- | :--- |
| **Canonical Execution Context** | **RESOLVED** | Defined frozen, Zod-validated `CanonicalExecutionContext` (`ai/agent/canonical/executionContext.ts`) with `createExecutionContext()`, `toAgentOptions()`, and redacted `toSerializableExecutionContext()`. |
| **Canonical Agent Contracts** | **RESOLVED** | Defined Zod input/output contracts, execution metadata, error/cancellation envelope, and lossless compatibility adapters for Planner, Outline, Writer, and non-publishing Publisher (`ai/agent/canonical/contracts.ts`). |
| **PublisherOrchestrator Context Fix** | **RESOLVED** | Fixed `createContext()` to preserve `brandVoice`, `brandVoiceId`, `userId`, `articleId`, `locale`, `requestId`, `featureId`, `workflowId`; wired `createExecutionContext()` + `toAgentOptions()` in `execute()` and upfront BrandVoice authorization in `AIController.publishMultiAgent`. |
| **PublisherPipelineWorkflow Context Fix** | **RESOLVED** | Propagated verified `userId`, explicit `brandVoice`/`brandVoiceId`, `articleId`, `locale`, `requestId`, `featureId`, and `AbortSignal` to both `PlannerAgent` and `WriterAgent`; updated `AIController.publisherGenerate`. |
| **PublishingEngine & GrowthEngine Context Fix** | **RESOLVED** | Propagated `context.userId`, `context.postId`, `context.signal`, and explicit BrandVoice to `PublishTaskAgent` and `GrowthTaskAgent`; hardened `PublishingController.executePublishingTask` to bind `AbortController` and strip spoofed `req.body.context.userId`. |

---

## 2. Canonical Execution Context (`ai/agent/canonical/executionContext.ts`)

Standardized per-invocation, frozen (`Object.freeze`) context fields:
- `requestId` (validated correlation ID, defaults to `crypto.randomUUID()`)
- `userId` (optional verified 24-char ObjectId from authenticated backend context ONLY — never from client payload)
- `articleId` (optional verified 24-char ObjectId)
- `locale` (`"en" | "vi"`, normalized via `normalizeAgentLocale()`)
- `featureId`, `workflowId` (optional safe identifiers)
- `brandVoice`, `brandVoiceId` (explicit selection only; empty `{}` treated as unselected; never auto-defaulted; ownership verified downstream by `BrandVoiceService.resolveExplicitBrandVoice`)
- `signal` (`AbortSignal`, runtime-only; stripped by `toSerializableExecutionContext()` alongside raw `brandVoice` contents so secrets/runtime handles never enter logs, telemetry, or persisted payloads)

---

## 3. Canonical Agent Contracts (`ai/agent/canonical/contracts.ts`)

Common envelope: `CanonicalAgentRequest<TPayload>`, `CanonicalAgentResponse<TOutput>`, `CanonicalExecutionMetadataSchema`, `CanonicalAgentErrorSchema` (`VALIDATION_ERROR | UNAUTHORIZED | FORBIDDEN | RATE_LIMITED | CONCURRENCY_LIMIT_EXCEEDED | PROVIDER_ERROR | CANCELLED`).

1. **PlannerAgent**: `CanonicalPlannerInputSchema` (`topic`, `audience`, `goal`, `tone`, `length`, `category`, optional `contentGoal`/`selectedIdea`) → `CanonicalPlannerOutputSchema` (`PlannerSchema`).
2. **OutlineAgent**: `CanonicalOutlineInputSchema` (`idea`, `contentBrief` preserving `targetAudience: string[]`, optional `plannerOutput`, `language`) → `CanonicalOutlineOutputSchema` (`ContentOutlineSchema`).
3. **WriterAgent**: `CanonicalWriterInputSchema` (canonical `outline: ContentOutline` or `@deprecated plan: PlannerOutline`, optional `brief`, `additionalInstructions`, `includeBlocks`) → `CanonicalWriterOutputSchema` (preserves authoritative `html`, `markdown`, `wordCount`, `estimatedReadingTime`, `blocks`, `contentVersion`, `visualSuggestions`, `imageSuggestions`).
4. **PublisherAgent (Strictly Non-Publishing)**: `CanonicalPublisherInputSchema` (`postId`, `title`, `html` or `markdown`, optional `tasks`) → `CanonicalPublisherOutputSchema` enforcing hard literals `requiresHumanApproval: true` and `published: false`.

---

## 4. Compatibility Adapters & Deprecation Strategy

- `adaptContentOutlineToLegacyPlannerOutline(outline, meta)` *(@deprecated — retire in WP5.1B)*: Bridges canonical `ContentOutline` to legacy `PlannerOutline` while returning `preservedExtras` (`introduction`, `conclusion`, `faq`) so zero fields are silently discarded.
- `adaptContentOutlineToPublisherPlan(outline, meta)` *(@deprecated — retire in WP5.1B)*: Bridges `ContentOutline` to `PublisherPlan` for `PublisherOrchestrator`.
- `adaptWriterOutputToCanonical(output, extras)`: Wraps legacy `WriterOutput` into `CanonicalWriterOutput` while preserving authoritative `html` if present (never converting rich HTML to lossy Markdown).
- `buildCanonicalPublisherOutput(params)`: Wraps `PublishingEngine` results into `CanonicalPublisherOutput` (`published: false`, `requiresHumanApproval: true`).

---

## 5. Files Changed

### Backend (`open-trash-tech-be`)
- `ai/agent/canonical/executionContext.ts` *(created)*: Canonical execution context schema, factory, `toAgentOptions`, `toSerializableExecutionContext`.
- `ai/agent/canonical/contracts.ts` *(created)*: Canonical Planner, Outline, Writer, Publisher contracts & adapters.
- `ai/agent/canonical/index.ts` *(created)*: Barrel export.
- `ai/agent/index.ts` *(modified)*: Re-exports `./canonical`.
- `ai/agent/types.ts` *(modified)*: Added optional `featureId`, `requestId`, `articleId`, `workflowId` to `AgentOptions` and `promptName`, `promptVersion`, `requestId` to `AgentResult`.
- `ai/agent/base.agent.ts` *(modified)*: Forwarded `featureId` to `ExecutionFacade` and returned `promptName`, `promptVersion`, `requestId` metadata.
- `ai/publisher/publisherOrchestrator.ts` *(modified)*: Fixed `createContext()` and `execute()` to preserve and propagate explicit BrandVoice, verified `userId`, `articleId`, `locale`, `requestId`, `featureId`, `workflowId`, and `AbortSignal`.
- `ai/workflow/publisherPipeline.workflow.ts` *(modified)*: Accepted and propagated canonical execution context to `PlannerAgent` and `WriterAgent`.
- `ai/workflow/publishingEngine.ts` *(modified)*: Forwarded `context.userId`, `context.postId`, `context.signal`, and explicit BrandVoice to `PublishTaskAgent`.
- `ai/workflow/growthEngine.ts` *(modified)*: Forwarded `context.userId`, `context.postId`, and `context.signal` to `GrowthTaskAgent`.
- `controllers/ai.controller.js` *(modified)*: Updated `publisherGenerate` and `publishMultiAgent` to validate explicit BrandVoice upfront and forward verified `req.userInfo._id`, `locale`, `featureId`, and `AbortSignal`.
- `controllers/publishing.controller.js` *(modified)*: Wired `AbortController`, verified `userId`, `locale`, explicit BrandVoice, and stripped spoofed `req.body.context.userId`.
- `tests/sprint3Wp51aCanonicalContracts.test.js` *(created)*: 9 deterministic tests for contracts, adapters, context propagation, security, and concurrency isolation.

---

## 6. Security, Governance & Deferred WP5.1B Dependencies

- **Preserved**: `PromptRegistry`, explicit-only `BrandVoiceService` ownership enforcement, `ExecutionFacade` retry/rate-limit/concurrency governance, `AbortSignal` cancellation, centralized HTML sanitization, and human-approval-only publishing.
- **Deferred to WP5.1B**: Unifying `PlannerAgent`/`PublisherPlannerAgent`/`OutlineGeneratorService`, unifying `WriterAgent`/`PublisherWriterAgent`, retiring legacy adapters, adding `AIJob` workflow checkpoints, and refactoring `useContentStudio.ts`.
