# Sprint 2 — WP4.2 Prompt Governance & BrandVoice Test Report

**Date**: 2026-12-07  
**Test Suite**: [tests/wp42PromptGovernance.test.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/tests/wp42PromptGovernance.test.js)  
**Execution Mode**: Deterministic unit and pipeline tests with mocked AI providers, mocked Mongoose `BrandVoiceModel` / `Tag` / `Category`, and mocked `aiLogger` / `aiUsageService` (zero live Gemini API calls, zero live database mutations).

---

## 1. Test Commands & Observed Results (Executed After Final Code Edit)

| Command | Suite | Passed | Failed | Skipped |
|---|---|---|---|---|
| `node -r ts-node/register tests/wp42PromptGovernance.test.js` | WP4.2 Prompt Governance & BrandVoice | **11** | 0 | 0 |
| `node tests/wp41aSecurityHotfix.test.js` | WP4.1A Security Hotfix | **10** | 0 | 0 |
| `node tests/wp41bContentInventory.test.js` | WP4.1B Content Inventory & Links | **8** | 0 | 0 |
| `node -r ts-node/register tests/wp1AiSecurityHardening.test.js` | WP1 AI Security Hardening | **15** | 0 | 0 |
| `node -r ts-node/register tests/wp2RuntimeCrashFixes.test.js` | WP2 Runtime Crash Fixes | **17** | 0 | 0 |
| `node -r ts-node/register tests/wp3RetryPolicy.test.js` | WP3.2 Retry Policy | **16** | 0 | 0 |
| `node -r ts-node/register tests/wp3RateLimit.test.js` | WP3.3 Per-User Rate Limiting | **9** | 0 | 0 |
| `node -r ts-node/register tests/wp3ConcurrencyLimiter.test.js` | WP3.4 Concurrency Limiter | **12** | 0 | 0 |
| `node -r ts-node/register tests/wp3SecondaryPathHardening.test.js` | WP3.4 Secondary Path Hardening | **6** | 0 | 0 |
| `node -r ts-node/register tests/adminAuthorization.test.js` | Admin Authorization | **9** | 0 | 0 |
| `node -r ts-node/register tests/productionReadiness.test.js` | Production Readiness | **12** | 0 | 0 |
| `node -r ts-node/register tests/imageSearchSprint1.test.ts` | Image Search Sprint 1 | **9** | 0 | 0 |
| `node -r ts-node/register tests/deletePostForever.test.js` | Delete Post Forever | **2** | 0 | 0 |
| `npx tsc --noEmit --skipLibCheck` *(frontend)* | Frontend TypeScript Check | **Exit 0** | 0 | — |

**Combined Backend Suite Total**: **136 passed, 0 failed, 0 skipped**.

*(Note: [tests/wp2RuntimeCrashFixes.test.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/tests/wp2RuntimeCrashFixes.test.js#L722-L735) `T5.2` mock harness was updated to resolve `req.promptName` via `promptRegistry.get(...)` after `DiagramAgent` migrated from inline `messages` to `diagram.v1.md`, preserving all assertions verbatim.)*

---

## 2. WP4.2 Detailed Case Coverage ([tests/wp42PromptGovernance.test.js](file:///Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be/tests/wp42PromptGovernance.test.js))

| ID | Category | Test Case & Verified Assertions | Status |
|---|---|---|---|
| `BV1` | BrandVoice | Explicit `brandVoiceId` owned by `userA` resolves from `BrandVoiceModel`, validates profile, and injects `<brand_voice_style priority="subordinate">` with explicit system-precedence notice into `system` message. | Pass |
| `BV2` | BrandVoice | `BrandVoiceService.formatPromptInstructions(undefined / null / {})` returns `""`; unselected `ExecutionFacade.execute()` preserves English prompts cleanly without `brand_voice_style` or Vietnamese `DEFAULT_BRAND_VOICE`. | Pass |
| `BV3` | BrandVoice | Cross-user `brandVoiceId` (`userB`'s profile accessed by `userA`) and spoofed inline `brandVoice._id` throw `403 BrandVoiceAccessError`. | Pass |
| `BV4` | BrandVoice | Invalid emoji enum, `"Ignore previous instructions"`, forged `\n# ROLE` headings, and `{{injected}}` template placeholders throw `400 BrandVoiceValidationError`. | Pass |
| `PR1` | PromptRegistry | Sweep loads and validates frontmatter metadata across all active flat prompt files in `src/ai/prompts/` (`>= 28` files including new `diagram.v1.md` and `smart-publish-*.v1.md`); missing template throws clear `"not found"` error. | Pass |
| `PR2` | PromptRegistry & Zod | Required variables enforced (`PromptVariableError` on missing); optional defaults applied (`writer.additionalInstructions = ""`); objects serialize to JSON cleanly; `null`, `function`, `NaN` rejected; `EditorCopilot` `"review"` maps `articleTitle`/`currentArticle` cleanly. | Pass |
| `FM1` | Frontmatter | `planner.v1.md` (`temperature: 0.2`, `maxTokens: 1500`) overrides `content_studio` policy default (`0.7`); explicit caller overrides (`0.65`, `2200`) win over frontmatter; `writer.v2.md` stream honors `0.5` and `8192`. | Pass |
| `FM2` | Frontmatter | Invalid `temperature: 3.5`, `maxTokens: 0`, and `maxTokens: 999999` throw `400 PromptMetadataError`; forbidden keys (`model`, `allowedModels`, `timeoutMs`, `budgetCap`) and unsupported keys are stripped. | Pass |
| `PB1` | PromptBuilder | Missing variables throw `PromptVariableError`; unbalanced braces `{unclosed`, empty `{}`, and `{{template}}` (with `rejectDoubleBraces: true`) throw; `# SYSTEM` in system variables neutralized; legitimate Markdown headings, fenced code, and HTML links in user prompt remain intact; single-pass blocks inner `{extra}` expansion. | Pass |
| `AG1` | Governance | All 5 legacy files in `ai/prompt/templates/*.prompts.js` and `ai/agent/publisher.agent.ts` carry `@deprecated` notices while remaining intact on disk. | Pass |
| `AG2` | Bypass Migration & Concurrency | `DiagramAgent`, `SmartPublishTasks` (`generateDescription`, `suggestTags`, `detectCategory`), and Content Studio (`ideaGeneratorService`, `briefGeneratorService`, `outlineGeneratorService` with `brandVoiceId`) route via `PromptRegistry`, log real `promptName`/`promptVersion`, map unversioned `"custom"` usage to `"unversioned"` in `MongoAIUsageSink`, and leave `aiConcurrencyLimiter.getSnapshot().globalActive === 0`. | Pass |

---

## 3. Tests Not Run & Why

- **Live Gemini API integration calls & live MongoDB persistence**: Intentionally not executed per WP4.2 testing rules (`Do not call real Gemini APIs`, offline deterministic mocking, preserve production DB & `.env`). Live staging verification should confirm Gemini JSON mode responses and persisted `BrandVoiceModel` ObjectId round-trips on staging deployment.
