# OpenIdear Sprint 3 — Phase 0 Implementation Report (Critical Cleanup)

**Date**: 2026-12-10  
**Scope**: Narrow Sprint 3 Phase 0 cleanup (`S2-INT-06`, `S2-INT-08`, and `WriterAgent` concurrency safety).  
**WP5.1A Status**: **NOT STARTED** (strictly scoped to Phase 0).

---

## 1. Status Summary

| Item | Status | Summary |
| :--- | :--- | :--- |
| **S2-INT-06** (TipTap Table Extension) | **RESOLVED** | Installed `@tiptap/extension-table@^3.35.2` (TipTap v3 unified table bundle), registered `Table`, `TableRow`, `TableHeader`, `TableCell` and table-cell `TextAlign` in `extensions/index.ts`, and enabled safe `style` (`text-align`/`color` only) on `th`/`td` in `sanitizeHtml.ts`. |
| **S2-INT-08** (Fake Content Studio Fallbacks) | **RESOLVED** | Removed all hardcoded PC hardware ideas, fake slugs (`what-is-vram`, `rtx-3060-vs-4060-vs-5060`, `gaming-cpu-guide`), fake briefs, fake 3-section outlines, duplicate-route retries, and silent outline-boilerplate draft fabrication; replaced with structured, secret-redacted `ContentStudioApiError`. |
| **WriterAgent Concurrency Bug** | **RESOLVED** | Removed mutable instance property `private currentOutlineHeadings` from `ai/agent/writer.agent.ts`; moved outline heading validation into strictly per-execution local variables inside `execute()`. |

---

## 2. Root Causes, Fixes & Before/After Behavior

### Phase 0A — `S2-INT-06`: TipTap Table Extension Registration
- **Root Cause**: `open-trash-tech/src/features/editor/extensions/index.ts` registered `StarterKit` and custom nodes without `@tiptap/extension-table`, causing ProseMirror to drop `<table>`/`<tr>`/`<th>`/`<td>` nodes when loading or saving table HTML. Additionally, `src/lib/security/sanitizeHtml.ts` allowed deprecated HTML4 `align` on `th`/`td` but omitted `style`, which stripped TipTap's `style="text-align: ..."` from table cells.
- **Dependency Addition**: Added `@tiptap/extension-table` (`^3.35.2`, matching the project's `@tiptap/*` v3 ecosystem — single package exporting `Table`, `TableRow`, `TableHeader`, and `TableCell`).
- **Before**: Loading a table into TipTap flattened cells into plain paragraphs on save; `style="text-align: ..."` on `<th>`/`<td>` was stripped during sanitization.
- **After**: `createEditorExtensions()` registers `Table.configure({ resizable: false, HTMLAttributes: { class: "tiptap-table" } })`, `TableRow`, `TableHeader`, `TableCell`, and `TextAlign.configure({ types: ["heading", "paragraph", "tableCell", "tableHeader"] })`. `sanitizeHtml.ts` permits `style` on `th`/`td` strictly constrained by existing `allowedStyles["*"]` (`color` and `text-align` regexes only). Tables preserve rows, headers, cells, `colspan`, `rowspan`, and alignment through TipTap edit/reload, P0 sanitization, and `resolveCanonicalArticleContent`.

### Phase 0B — `S2-INT-08`: Remove Fake Content Studio Fallbacks
- **Root Cause**: `src/features/content-studio/api/contentStudio.api.ts` caught all API errors across `generateIdeas`, `getContentIntelligence`, `generateBrief`, and `generateOutline` — first silently retrying a second route (`/api/ai/content-studio/*`) and then returning hardcoded PC hardware articles/slugs (`getStrategicFallback`), fabricated briefs, or a hardcoded 3-section outline. In addition, `src/features/content-studio/hooks/useContentStudio.ts` silently assembled a boilerplate Markdown article from the outline when `/ai/v1/writer/stream` failed or returned `< 150` chars, and fired success toasts after failed regenerations.
- **Before**: `401`, `403`, `429`, `503`, and network errors were masked as fake generated content or swallowed, hiding rate-limit and auth failures and double-hitting endpoints.
- **After**:
  - Created pure transport-injectable `src/features/content-studio/api/contentStudioClient.ts` (re-exported by `contentStudio.api.ts`) with `ContentStudioApiError`, `toContentStudioApiError`, and `sanitizeContentStudioErrorMessage`.
  - Calls only the canonical `/ai/v1/content-studio/*` endpoint once (no silent duplicate-route retries).
  - Classifies errors cleanly: `401` (`UNAUTHORIZED`, non-retryable), `403` (`FORBIDDEN`, non-retryable), `429` (`RATE_LIMITED`, retryable), `503` (`SERVICE_UNAVAILABLE`, retryable), network failure (`NETWORK_ERROR`, retryable), other `4xx`/`5xx` (`API_ERROR`). Redacts tokens, API keys, DB URIs, and stack frames.
  - Updated `useContentStudio.ts` to rethrow stream failures and reject empty/truncated drafts (`< 50` chars) with a clean stage error and toast while keeping `currentOutline`, `currentBrief`, retry actions, and legitimate user-authored draft offline recovery (`content_studio_draft_${token}`) intact.

### Phase 0C — `WriterAgent` Concurrency Safety
- **Root Cause**: `open-trash-tech-be/ai/agent/writer.agent.ts` stored `private currentOutlineHeadings: string[] = [];` on the `WriterAgent` instance, written before `super.execute()` and read later in `validate()`. Concurrent executions on a shared instance could overwrite each other's headings mid-flight.
- **Before**: Shared `WriterAgent` instances suffered race conditions under concurrent requests.
- **After**: Removed `private currentOutlineHeadings` completely. `WriterAgent.execute()` computes `const expectedHeadings` locally per invocation, runs `super.execute(input, options)` (which validates Zod `WriterSchema` and non-empty markdown via stateless `validate()`), and verifies heading preservation against the local `expectedHeadings`. No global state, no artificial serialization, and full preservation of `ExecutionFacade` governance.

---

## 3. Files Changed

### Frontend (`open-trash-tech`)
- `package.json`, `package-lock.json` *(modified)*: Added `@tiptap/extension-table@^3.35.2`.
- `src/features/editor/extensions/index.ts` *(modified)*: Registered `Table`, `TableRow`, `TableHeader`, `TableCell` and extended `TextAlign` to `tableCell`/`tableHeader`.
- `src/lib/security/sanitizeHtml.ts` *(modified)*: Added `"style"` to `th` and `td` allowed attributes (strictly bounded by existing `allowedStyles`).
- `src/features/content-studio/api/contentStudioClient.ts` *(created)*: Pure Content Studio API client & structured error classifier.
- `src/features/content-studio/api/contentStudio.api.ts` *(modified)*: Thin wrapper binding `api.post` to `createContentStudioApi`; removed all fake fallbacks.
- `src/features/content-studio/hooks/useContentStudio.ts` *(modified)*: Removed silent outline-boilerplate draft fallback; fixed error propagation and regeneration toasts.
- `src/features/editor/__tests__/sprint3Phase0Cleanup.test.ts` *(created)*: 8 deterministic tests for `S2-INT-06` and `S2-INT-08`.

### Backend (`open-trash-tech-be`)
- `ai/agent/writer.agent.ts` *(modified)*: Eliminated mutable `currentOutlineHeadings` instance state.
- `tests/sprint3Phase0WriterConcurrency.test.js` *(created)*: 5 deterministic concurrency/cancellation/sequential tests for `WriterAgent`.

---

## 4. Governance & Security Confirmation

- Sprint 1 retry policy, per-user rate limiting, concurrency limiting, and secondary path hardening remain untouched and green.
- Sprint 2 centralized HTML sanitization (`S2-INT-01`), public visibility & private-field stripping (`S2-INT-02`), bilingual isolation (`S2-INT-05`), `ContentBrief.targetAudience` contract (`S2-INT-03`), canonical article rendering (`S2-INT-04`), and human-approval-only publishing (`published: false`) remain intact and verified.
- Remaining limitations: `useContentStudio.ts` retains 7 pre-existing unrelated ESLint errors on untouched lines; `S2-INT-07`, `S2-INT-09`, and `S2-INT-10` remain intentionally deferred outside Phase 0.
