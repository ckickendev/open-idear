# Existing Content Workflow Analysis (Sprint 0)

> **Scope**: End-to-end verification of `Topic → Ideas → Selection → Content Brief → Outline → Article → Editor → Review → Publish` across OpenIdear's actual frontend (`open-trash-tech`) and backend (`open-trash-tech-be`) implementations.

---

## 1. End-to-End Workflow Topology

Today, OpenIdear does **not** have one unified pipeline; instead, it has **three distinct entry paths** that converge at the TipTap Editor (`/create`) and `POST /post/public`:

```mermaid
flowchart TD
    subgraph PathA["Path A: AI Content Studio (/management/content-studio)"]
        T1["1. Topic + Goal + Locale"] -->|"POST /ai/v1/content-studio/ideas"| I1["2. Ideas + Content Intelligence"]
        I1 -->|"Zustand selectedIdeaIds[]"| S1["3. Idea Selection (Multi-tab)"]
        S1 -->|"POST /ai/v1/content-studio/brief"| B1["4. Content Brief"]
        B1 -->|"POST /ai/v1/content-studio/outline"| O1["5. Content Outline"]
        O1 -->|"Client converts Outline -> PlannerOutline"| W1["6. POST /ai/v1/writer/stream (SSE)"]
        W1 -->|"POST /ai/v1/structure + POST /ai/v1/images/search"| D1["7. POST /post/create (Draft, published:false)"]
    end

    subgraph PathB["Path B: In-Editor AI Planner (/create)"]
        T2["Topic + Audience + Tone + Length"] -->|"POST /ai/v1/planner"| P2["PlannerOutline"]
        P2 -->|"POST /ai/v1/writer or /writer/stream"| W2["Markdown + visualSuggestions"]
        W2 -->|"toEditorHtml + injectImagePlaceholders"| E1
    end

    subgraph PathC["Path C: AI Publisher / One-Click"]
        T3["Topic + Audience"] -->|"POST /ai/v1/publisher/one-click"| PO["PublisherOrchestrator (Plan->Write->SEO->Cover->Validate)"]
        PO -->|"Saves Post (published:false) + ArticleVersion v1.0"| D3["MongoDB Draft"]
        T3b["Topic"] -->|"POST /ai/v1/publisher/generate"| PG["PublisherPipelineWorkflow (Stateless)"]
        PG --> E1
    end

    D1 -->|"/create?id=postId&locale=..."| E1["8. TipTap Editor (EditorShell)"]
    D3 -->|"/create?id=draftId"| E1
    E1 -->|"Copilot / Visual Assistant / Translate / Internal Links"| RV["9. Review & Preflight (Smart Publish + Checklist)"]
    RV -->|"Human Approval: POST /post/public"| PUB["10. Published Post + PostTranslation + ISR Revalidation"]
```

---

## 2. Stage-by-Stage Transition Audit

| Transition | Primary Implementation | Current Status | What Works | What Is Broken, Degraded, or Missing |
| :--- | :--- | :---: | :--- | :--- |
| **1. Topic → Content Intelligence & Ideas** | `useContentStudio.generateIdeas()` -> `POST /ai/v1/content-studio/ideas` -> `IdeaGeneratorService` + `ContentInventoryService` | **Partially Working** *(Degraded)* | Generates 5–20 structured `ContentIdea` cards (`title`, `hook`, `contentType`, `difficulty`, `searchIntent`, `keywords`, `contentRole`), supports `en`/`vi`, and persists state in `contentStudioStore`. | 1. **Inventory blindness**: `ContentInventoryService` queries `isPublished` / `status: "published"` / `isDeleted` (`content-inventory.service.ts:49-52`), matching **0 real `Post` docs**.<br>2. **Hardcoded PC Hardware mocks** injected when topic matches `/gpu\|hardware\|cpu\|ram/i`.<br>3. `OptionalAuthMiddleware` allows unauthenticated calls.<br>4. Client "fallback" `api.post("/api/ai/content-studio/ideas")` hits the same Express server (`localhost:5001`), not Next.js, and on failure silently injects hardcoded client fallback ideas. |
| **2. Ideas → Selection** | `useContentStudioStore` (`selectedIdeaIds`, `activeIdeaIndex`, `createCustomIdea`) | **Working** *(Client-only)* | Multi-idea selection, custom idea creation, next-logical-article badge, duplicate risk badge, and multi-idea tab switching in Brief/Outline steps. | Selection state exists **only in browser storage** (`Zustand` + `localStorage`); cannot be shared across devices/team members or resumed on another machine, and batch/queue drafting of multiple selected ideas is manual one-at-a-time. |
| **3. Selection → Content Brief** | `useContentStudio.proceedToBrief()` -> `POST /ai/v1/content-studio/brief` -> `BriefGeneratorService` | **Working** *(Bypassing Prompt/Schema infra)* | Seeds immediate reactive defaults, calls Gemini (`fast`) in `en` or `vi`, and lets the author edit `targetAudience[]`, `tone`, `length`, `category`, and `objective`. | 1. `BriefGeneratorService` uses inline prompt strings instead of `src/ai/prompts/content-studio-brief.v1.md` and skips `ContentBriefSchema` Zod validation.<br>2. Brief does not include target primary/secondary keywords, competitor/inventory differentiators, or `BrandVoice` selection. |
| **4. Content Brief → Outline** | `useContentStudio.proceedToOutline()` -> `POST /ai/v1/content-studio/outline` -> `OutlineGeneratorService` | **Working** *(Schema split)* | Generates `ContentOutline` (`title`, `introduction`, `sections` with `purpose` & `keyPoints`, `conclusion`, `faq`), pre-generates outlines for sibling selected ideas, and supports full UI editing/reordering (`ContentOutlineEditor.tsx`). | 1. **Three incompatible outline schemas** exist across the repo: `ContentOutline` (Content Studio), `PlannerOutline` (`POST /ai/v1/planner`), and `PublisherPlan` (`POST /ai/v1/publisher`).<br>2. `OutlineGeneratorService` skips `ContentOutlineSchema` validation in `aiExecutionFacade`. |
| **5. Outline → Article** | `useContentStudio.generateArticle()` -> client-side `PlannerResponse` mapping -> `POST /ai/v1/writer/stream` -> `POST /ai/v1/structure` | **Partially Working** *(Key gaps)* | Streams raw Markdown chunks via SSE (`WriterAgent.executeStream` + `writer.v2.md`), supports cooperative `AbortController` cancellation, and parses Markdown into `blocks-v1` via `ContentStructureService`. | 1. **Client-orchestrated multi-call chain**: Frontend orchestrates 4 sequential network calls (`/writer/stream` -> `/structure` -> `/images/search` -> `/post/create`). If the browser tab closes mid-stream, progress is lost.<br>2. **Silent fake-article fallback**: If `/writer/stream` errors or returns `< 150` chars (`useContentStudio.ts:798-843`), the client **silently synthesizes a stub article** repeating `"Practical insights, benchmarks, and actionable technical recommendations."` under every bullet and marks the stage `"completed"`!<br>3. **Lost Visual Suggestions**: Because `/writer/stream` uses `writer.v2.md` (raw text), `visualSuggestions` are never generated or injected as `image-placeholder` nodes.<br>4. Single-shot 8,192-token limit can truncate `Long` / `Deep Dive` (3,500–5,000 word) briefs. |
| **6. Article → Editor Handoff** | `postApi.createPost()` (`POST /post/create`) + `sessionStorage`/`localStorage` (`content_studio_draft`) -> `/create?id=...&locale=...` | **Partially Working** *(Metadata loss)* | Creates a MongoDB draft with `published: false`, `contentVersion: "blocks-v1"`, `blocks`, `markdown`, `category` (auto-resolved to ObjectId), `tags` (auto-upserted), and `PostTranslation` for `locale`, then opens `/create` in current or new tab. | 1. **Cover Image Dropped on Save**: `useContentStudio.ts:927` sends `image: resolvedCoverImage` (a URL string), which `PostController.create` (`controllers/post.controller.js:188`) **completely ignores** (and `Post.image` expects a `Media` ObjectId, while `hero.image.src` was not populated).<br>2. **`aiContext` Lost**: `Post.aiContext` (`plannerOutput`, `writerOutput`, `generation`) is **not sent** by `useContentStudio`, breaking lineage back to the Idea/Brief/Outline.<br>3. **No Initial `ArticleVersion` Created**: `PostService.addPost` does not create `ArticleVersion` v1.0 (`source: "ai"`), unlike `oneClickPublish`. |
| **7. Editor Enrichment (Inline AI, Visuals, Links, Translation)** | TipTap v3 (`EditorShell`) + `/api/editor/action` + `/ai/v1/visuals/*` + `/ai/v1/internal-link` + `/ai/v1/translate` | **Partially Working** | TipTap editing, autosave (`PATCH /post/update`), inline Copilot (`continue`, `improve`, `rewrite`, `shorten`, `expand`, `example`), AI Visual Classifier & Batch Visuals modal (author checklist approval), stock search/import, EN<->VI translation, and version history rollback work. | 1. `BrandVoice` profiles created via `/ai/v1/brand-voice` have **zero effect** on any AI output.<br>2. `/ai/v1/image/generate` & `/ai/v1/image/edit` crash (`req.user._id`).<br>3. `/ai/v1/diagram/generate` fails Zod validation on `sequence`/`er`/`class` diagrams.<br>4. `/ai/v1/internal-link` scans an unranked `.limit(30)` slice of posts. |
| **8. Editor → Review (Preflight & Smart Publish)** | `PublishDrawer` / `PublishingPanel` -> `POST /api/smart-publish/fill` (`SmartPublishWorkflow`) & `POST /api/publishing/task` (`PublishingEngine`) | **Working** *(Fragmented)* | `SmartPublishWorkflow` concurrently generates SEO description, tags, category, slug, read time, cover image suggestion, and deterministic SEO score; `PublishingEngine` runs `metadata` (11-point check), `review`, `seo`, and `category` tasks. | 1. **Two separate review UIs/APIs** (`SmartPublish` in `features/publish/` vs `PublishingEngine` in `features/editor/`) duplicate SEO/category/metadata logic.<br>2. **No Fact-Checking or AEO Readiness Check** exists in preflight.<br>3. `SmartPublish` inline prompts ignore article `locale` (`vi` drafts receive English prompt instructions).<br>4. Global 5 RPM `ProactiveRateLimiter` throttles concurrent `SmartPublish` + `PublishingEngine` parallel task bursts! |
| **9. Review → Publish** | Human clicks Publish in `PublishDrawer` -> `POST /post/public` (`PostController.public` -> `PostService.publicPost`) | **Working** | Strict author ownership check (`post.author === req.userInfo._id`), sets `published: true` on `Post` and locale-specific `PostTranslation`, resolves category/tags/cover, and triggers Next.js on-demand ISR revalidation. **AI never auto-publishes.** | 1. Dead method `publishingApi.publishPost()` in `src/features/editor/api/publishing.api.ts:29` points to non-existent `PUT /api/posts/${id}`.<br>2. Publishing does not automatically snapshot a new immutable `ArticleVersion` unless `POST /articles/:id/version` is called separately. |

---

## 3. Deep-Dive Comparison: AI Writer vs AI Planner vs AI Publish Flows

### 3.1 Three Outline / Plan Contracts Currently in Production

| Flow | Endpoint | Schema Location | Shape Summary | Compatible with `WriterAgent`? |
| :--- | :--- | :--- | :--- | :---: |
| **AI Planner** | `POST /ai/v1/planner` | `ai/agent/planner.schema.ts` (`PlannerSchema`) | `{ title, difficulty, estimatedReadingTime, keywords[], outline: [{ title, description, level: 2\|3 }] }` | **Yes (Native)** |
| **Content Studio Outline** | `POST /ai/v1/content-studio/outline` | `ai/content-studio/schemas.ts` (`ContentOutlineSchema`) | `{ title, introduction, sections: [{ id, heading, purpose, keyPoints[] }], conclusion, faq: [{ question, answerDirection }] }` | **No** *(Converted manually in frontend `useContentStudio.ts:676`)* |
| **Publisher Planner** | `POST /ai/v1/publisher` & `/one-click` | `ai/agent/publisher/publisherPlanner.schema.ts` | `{ title, intent, targetWordCount, keywords[], sections: [{ heading, keyPoints[] }] }` | **No** *(Uses separate `PublisherWriterAgent`)* |

### 3.2 Three AI Publish Flows Currently in Production

| Flow | Endpoint | Agents / Services Used | Persists Draft to DB? | Generates Cover Image? | Creates `ArticleVersion`? | Critical Findings |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **1. Publisher Generate** | `POST /ai/v1/publisher/generate` | `PlannerAgent` -> `WriterAgent` (`v1` JSON) -> `ContentStructureService` | No (returns JSON to client) | No (returns `visualSuggestions`) | No | Drops `language`/`locale` in `AIController.publisherGenerate`; clean reuse of core `PlannerAgent` + `WriterAgent`. |
| **2. Multi-Agent / One-Click Publisher** | `POST /ai/v1/publisher` & `/ai/v1/publisher/one-click` | `PublisherOrchestrator` (`PublisherPlannerAgent` -> `PublisherWriterAgent` -> `PublisherSEOAgent` -> `PublisherCoverImageService` -> `PublisherValidatorAgent`) | `/publisher`: No<br>`/one-click`: **Yes (`published: false`)** | Yes (stock search broken -> Pollinations fallback -> `Media` doc) | `/one-click`: **Yes (`v1.0`, `source: "ai"`)** | `createContext()` drops `userId` & `coverSource`; stock search call throws `TypeError`; `/one-click` omits `category`, `tags`, `aiContext`, and `PostTranslation`. |
| **3. Smart Publish + Preflight** | `POST /api/smart-publish/fill` & `POST /api/publishing/task` | `SmartPublishWorkflow` (3 LLM + 4 deterministic tasks) & `PublishingEngine` (4 tasks) | No (returns suggestions for `PublishDrawer`) | Suggests existing/stock cover via `AssetResolverService` | No | Operates post-editor on saved draft `articleId`; `ProactiveRateLimiter` (global 5 RPM) stalls when 3+ parallel LLM tasks fire simultaneously. |

---

## 4. Key Workflow Integration Requirements for the Target Engine

1. **Preserve Human Approval Gate**: Every AI authoring path (`Content Studio`, `In-Editor Writer`, `One-Click Publisher`) already enforces `published: false` and routes through manual human review before `POST /post/public`. This invariant must remain non-negotiable.
2. **Eliminate Silent Fake-Content Fallback**: When `/ai/v1/writer/stream` fails, the system must retry or surface a recoverable error / resumable checkpoint — **never** silently save placeholder bullet-point filler text disguised as a completed article.
3. **Unify Plan/Outline -> Writer Handoff on the Backend**: Provide a canonical `ContentPlan` / `OutlineAdapter` on the backend so Content Studio, Planner, and Publisher all feed the same `WriterAgent` (including section-by-section mode for long articles and `VisualClassifierService` placeholder enrichment for streamed articles).
4. **Persist Full Editorial Lineage (`Post.aiContext` + `ArticleVersion` + Cover Hero)**: Ensure draft creation from Content Studio and One-Click Publisher consistently populates `Post.aiContext` (`idea`, `brief`, `outline`, `brandVoiceId`, `runId`), `hero.image`, `PostTranslation`, and `ArticleVersion` (`version: "1.0"`, `source: "ai"`).
