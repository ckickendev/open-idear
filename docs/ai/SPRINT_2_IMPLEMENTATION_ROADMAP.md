# Sprint 2 Implementation Roadmap — OpenIdear AI Content Engine

**Audit Date**: 2026-12-07  
**Baseline**: Sprint 1 (WP1–WP3.4) complete and preserved untouched  
**Constraints**: Reuse existing Express/Mongoose/Next.js 15/TipTap v3 architecture; zero DB migrations; zero Redis/queues/new frameworks; human-in-the-loop publishing (`published: false` for all AI drafts) strictly enforced.

---

## 1. Recommended Execution Order & Dependency Analysis

### Recommended Order: **Security Hotfixes → WP4.1 → WP4.2 → WP4.3**

1. **WP4.1 — Content Inventory & Security Query Fixes (First)**
   - *Why first*: Smallest blast radius, removes fabricated PC hardware mocks, fixes P0 `SearchPostTool` cross-user draft leakage and ReDoS, and makes `ContentInventoryService` + `InternalLinkAgent` query real `published: true, del_flag: 0` articles.
   - *Unblocks*: WP4.2 prompt testing on real inventory contexts and WP4.3 Content Studio end-to-end article generation with authentic internal link suggestions.
   - *Bundle P0/P1 Auth Fixes*: Patching `PostController.changePublicManager` and `PostController.restorePost` ownership checks alongside `SearchPostTool` closes all newly discovered authorization gaps immediately.

2. **WP4.2 — Prompt Governance & BrandVoice (Second)**
   - *Why second*: Repairs `BrandVoice` end-to-end (`AIController` forwarding + `ExecutionFacade` system-constraint injection), makes `ExecutionFacade.execute()` respect frontmatter `temperature`/`maxTokens`, fixes missing `publisher.v1.md` crash, hardens `PromptBuilder`, and routes `DiagramAgent` / `SmartPublishTasks` / Studio fallbacks through `PromptRegistry`.
   - *Feeds WP4.3*: Guarantees Studio outline/writer, Smart Publish metadata, and Editor Copilot outputs follow governed prompts and BrandVoice before entering the Editor handoff.

3. **WP4.3 — Studio → Editor → Publish Handoff (Third)**
   - *Why third*: Addresses the most complex multi-layer data integrity issues across Next.js (`useContentStudio`, `EditorShell`, `useAutoSave`, `publishing.api.ts`) and Express (`PostController`, `PostService`, `ArticleVersionService`, `AIController.oneClickPublish`). Building on clean WP4.1 inventory and WP4.2 prompts enables full end-to-end testing from Studio idea → draft → Editor → autosave → reload → human publish.

### Parallelizable Work
- **Frontend TipTap Round-Trip Fix** (`resolvePostEditorContent` HTML precedence & `getCurrentArticleMarkdown` removal/replacement in `EditorShell.tsx`) has **zero backend dependency on WP4.1/WP4.2** and can be developed in parallel with WP4.1 if desired.
- **Security Hotfixes** (`SearchPostTool`, `PostController.changePublicManager`, `PostController.restorePost`) are independent 10–20 line patches that can land before or at the start of WP4.1.

---

## 2. Work Package Execution Matrix

| WP | Target Files (Verified) | Minimal Scope | Acceptance Criteria | Test Strategy | Status |
|---|---|---|---|---|---|
| **WP4.1** | **Backend**:<br>- `ai/content-studio/content-inventory.service.ts`<br>- `ai/content-studio/idea-generator.ts`<br>- `ai/agent/internalLink.agent.ts`<br>- `ai/tool/builtin/index.ts`<br>- `services/post.services.js`<br>*(Optional security bundle)*:<br>- `controllers/post.controller.js` | - Query `{ published: true, del_flag: 0 }` + `.populate("category", "name slug").populate("tags", "name slug")` + `.limit(200)`.<br>- Optional `PostTranslation` locale overlay.<br>- Delete all 7 fake PC hardware mocks & fabricated slugs; return honest empty inventory.<br>- Escape regex & enforce `published: true, del_flag: 0` in `SearchPostTool`.<br>- Fix `getLastestPostByUser` (`author`) & `getPostByUser` (`del_flag: 0`).<br>- Add ownership/admin check on `changePublicManager` & `restorePost`. | 1. Empty DB returns `hasInventory: false`, `publishedCount: 0`, `internalLinkOpportunities: []` for ALL topics.<br>2. Seeded published posts appear with real tag names (not ObjectIds); drafts/deleted posts excluded.<br>3. `SearchPostTool` rejects ReDoS/regex metacharacters safely and never returns `published: false`.<br>4. Non-owners get `403` on `changePublicManager` & `restorePost`. | - New backend test suite `tests/wp41ContentInventory.test.js` (mocked Mongoose queries + real service logic).<br>- Re-run Sprint 1 suite to verify zero regressions. | **CONDITIONAL GO** |
| **WP4.2** | **Backend**:<br>- `ai/execution/facade.ts`<br>- `ai/prompt/builder.ts`<br>- `ai/agent/diagram.agent.ts`<br>- `ai/workflow/smartPublish.tasks.ts`<br>- `ai/content-studio/*-generator.ts`<br>- `controllers/ai.controller.js`<br>- `ai/usage/sink/mongoAIUsage.sink.ts`<br>- `src/ai/prompts/` (add/fix `publisher.v1.md` or deprecate `PublisherAgent`; clean test fixtures/dead templates) | - Wire explicit `brandVoice` / `brandVoiceId` (ownership-checked) through `AIController` → `ExecutionFacade` system constraints (without injecting Vietnamese default into non-BrandVoice requests).<br>- Honor `promptDef.metadata.temperature` & `maxTokens` in `ExecutionFacade.execute()`.<br>- Warn/validate missing `{var}` placeholders & delimit user inputs in `PromptBuilder`.<br>- Migrate `DiagramAgent`, `SmartPublishTasks` (with `userId`), and Studio fallbacks to `PromptRegistry`.<br>- Do not coerce empty `promptVersion` on `"custom"` calls to `"v1"`. | 1. User-selected `BrandVoice` profile visibly shapes generated system prompt.<br>2. Frontmatter `temperature`/`maxTokens` apply in `execute()` when un-overridden.<br>3. Every registered agent's `promptName` resolves cleanly on disk.<br>4. `DiagramAgent` & `SmartPublishTasks` log real `promptName`/`promptVersion` & `userId`. | - New backend test suite `tests/wp42PromptGovernance.test.js` (registry resolution sweep across all agents, `BrandVoice` injection, frontmatter metadata, `PromptBuilder` missing vars). | **CONDITIONAL GO** |
| **WP4.3** | **Backend**:<br>- `controllers/post.controller.js`<br>- `services/post.services.js`<br>- `controllers/ai.controller.js` (`oneClickPublish`)<br>- `services/articleVersion.services.js`<br>**Frontend**:<br>- `src/features/content-studio/hooks/useContentStudio.ts`<br>- `src/features/editor/components/EditorShell.tsx`<br>- `src/features/editor/api/publishing.api.ts` | - Fix `EditorShell.tsx`: stop overwriting HTML with lossy regex markdown on autosave & prefer HTML `post.content` on reload.<br>- Forward & persist `image` (cover URL / `hero.image.src`), `markdown`, `description`, full `text`, `aiContext`, `seo` on `POST /post/create` & `addPost()`.<br>- Keep `content_studio_draft` in `sessionStorage` only when DB save fails; prevent duplicate submissions.<br>- Add `PostTranslation` creation to `oneClickPublish()` and `PostTranslation` sync to `ArticleVersionService`.<br>- Fix or remove dead `PUT /api/posts/${id}`. | 1. Studio draft opens in `/create?id=...` with title, full HTML, cover image, description, tags, category, `aiContext`, accurate `readtime`, and `published: false`.<br>2. Links, `<strong>`, `<pre><code>`, `<table>`, `<ol>`, `<blockquote>`, `imagePlaceholder`, and `productEmbed` survive autosave + hard page reload intact.<br>3. `oneClickPublish` and `rollbackVersion` keep `Post` and `PostTranslation` synchronized.<br>4. Zero AI paths set `published: true`. | - Backend integration/unit tests `tests/wp43StudioEditorHandoff.test.js`.<br>- Frontend tests in `src/features/editor/__tests__/` for round-trip HTML preservation & cover/metadata retention.<br>- Mandatory `npx tsc --noEmit --skipLibCheck` + `npm run lint` + `npm run build` on frontend. | **CONDITIONAL GO** |

---

## 3. Open Design Decisions Required Before Implementation Starts

Before beginning WP4.1 / WP4.2 / WP4.3 implementation, please confirm these 5 decisions:

1. **Security Ownership Hotfixes Scope**: Bundle the `SearchPostTool` draft-leak/ReDoS fix and `PostController.changePublicManager` / `restorePost` ownership checks into **WP4.1** immediately? *(Recommended: Yes)*
2. **Default `BrandVoice` Behavior (WP4.2)**: `DEFAULT_BRAND_VOICE` currently hardcodes `language: "Vietnamese"`. Should BrandVoice constraints be injected **only when the user/caller explicitly supplies a `brandVoice` or `brandVoiceId`**, rather than forcing Vietnamese defaults onto English requests? *(Recommended: Yes)*
3. **Dead Prompt Files & Missing `publisher.v1.md` (WP4.2)**: Should we remove dead `ai/prompt/templates/*.prompts.js`, relocate/remove `src/ai/prompts/writer/section/` test fixtures out of the production prompt folder, and either delete unused `PublisherAgent` or add `src/ai/prompts/publisher.v1.md`? *(Recommended: Clean dead files + confirm whether `PublisherAgent` is still needed)*
4. **Authoritative Editor Content Format (WP4.3)**: Once an AI draft enters TipTap (`EditorShell.tsx`), should TipTap HTML (`content`) be the authoritative edited representation (with `post.markdown` stored either read-only from initial generation or updated via a lossless HTML→Markdown serializer instead of regex stripping)? *(Recommended: Make HTML `content` authoritative in `resolvePostEditorContent()` and remove lossy regex markdown generation during autosave)*
5. **Content Studio Cover Image Persistence (WP4.3)**: On `POST /post/create` from Content Studio, should an external stock image URL be stored directly on `hero.image.src` (fast, zero network upload risk) or ingested into the `Media` collection (`post.image`)? *(Recommended: Support persisting `hero.image.src` + `image` string/Media fallback cleanly on `addPost()` as `publicPost()` already handles at `post.services.js:887-911`)*
