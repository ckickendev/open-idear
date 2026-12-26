# OpenIdear Project Guide

A map of the whole OpenIdear system, frontend and backend, for any agent or developer fixing a bug or adding a feature.

- **Start here:** section 1 (safety), section 2 (what the system is), then section 3 (where to look for your task).
- **Rules** for writing frontend code are in [CLAUDE.md](CLAUDE.md). This guide says where things are and how they connect.
- **Checked against the code on 2026-12-22.** If this guide and the code disagree, trust the code and fix the guide.

---

## 1. Read before you run anything

1. **The production database is named `test`.** A Mongo URL with no database name also resolves to `test`. Treat any backend `.env` as pointing at live data until you have checked it.
2. **These backend tests connect to the real `MONGO_URL`:** `globalSearch`, `hotPosts.db`, `aiUsage`, `articleVersioning`, `bilingualPost`. Do not run them against production. Section 9 shows how to run the others offline.
3. **Backend scripts named `migrate:*`, `rollback:*` and `cleanup:*` change data.** Run the `:dry` variant first where there is one, and get the owner's approval before the real one.
4. **Never commit or print `.env` values.** Refer to variables by name only.
5. **Check `git status` in both repos first.** More than one agent works here, and there is often uncommitted work. Do not revert or reformat files you did not change.

---

## 2. What the system is

OpenIdear is a bilingual (English and Vietnamese) publishing platform with four product areas:

| Area | What users do |
|---|---|
| **Articles** | Write in a rich editor with AI help, publish per language, read, comment, save to collections |
| **Courses** | Build a curriculum, upload video, enrol, learn with an AI tutor and quizzes |
| **Shop** | Browse PC hardware and send a purchase inquiry (there is no online payment in the shop) |
| **Admin** | Manage all of the above at `/management` |

It lives in two sibling repositories:

| | Frontend | Backend |
|---|---|---|
| Folder | `open-idear` (docs also call it `open-trash-tech`) | `../open-idear-be` (docs also call it `open-trash-tech-be`) |
| Stack | Next.js 15 App Router, React 19, TypeScript, Tailwind v4, TipTap v3, Zustand, TanStack Query | Node, Express 4, Mongoose 9, JavaScript, with TypeScript for AI code (run through `ts-node`) |
| Dev port | 3000 | 5001 |
| Production | Vercel | Windows home server (primary) and Render (backup), one shared MongoDB Atlas database |

```mermaid
flowchart LR
  Browser -->|pages| Next[Next.js frontend]
  Browser -->|axios + JWT| API[Express backend]
  Next -->|serverFetch, SSR| API
  Next -->|/api/ai/content-studio proxy| API
  API --> Mongo[(MongoDB)]
  API --> LLM[Gemini / Anthropic]
  API --> Cloudinary[Cloudinary images]
  API --> Bunny[Bunny Stream video]
  API --> PayOS[payOS course payments]
  Browser -->|direct TUS upload| Bunny
```

### Run it locally

```bash
# backend
cd open-idear-be && npm install && npm run dev     # http://localhost:5001/health
# frontend
cd open-idear && npm install && npm run dev        # http://localhost:3000
```

The frontend needs `NEXT_PUBLIC_API_URL=http://localhost:5001`. Without it, calls go to a hosted Render URL.

---

## 3. Where to look for your task

Frontend paths are relative to `src/`. Backend paths are relative to `../open-idear-be/`.

| Task | Frontend | Backend |
|---|---|---|
| Editor behaviour | `features/editor/components/EditorShell.tsx` | `controllers/post.controller.js` |
| Toolbar, title, publish drawer | `app/(editor)/create/` | same |
| Custom editor block | `features/editor/extensions/` and its `*View.tsx` | allowed nodes in `utils/articleContract.js` |
| Guide blocks, `/` menu, templates | `features/editor/utils/guideBlocks.ts`, `features/editor/constants/blockMenu.ts` | none |
| Autosave | `features/autosave/hooks/useAutoSave.ts`, `features/editor/utils/studioHandoff.ts` | `PATCH /post/update` |
| Publish or unpublish | `features/publish/hooks/usePublishPost.ts` | `services/post.services.js` (`publicPost`, `updateStatusPost`) |
| Article page | `app/(marketing)/post/[slug]/page.tsx` **and** `app/(marketing)/vi/post/[slug]/page.tsx` | `getPostBySlug` |
| Article rendering | `features/article/` | `ai/content/contentStructure.service.ts` |
| Version history | `features/article/versioning/` | `services/articleVersion.services.js` |
| Content Studio | `features/content-studio/`, `app/(dashboard)/management/content-studio/` | `ai/content-studio/`, `ai/workflow/` |
| Rewrite, improve, continue | `EditorBubbleCopilot.tsx`, `useBlockActions.ts` | `controllers/editor.controller.js`, `ai/workflow/editing.workflow.ts` |
| Images and visuals for articles | `features/ai-visual/`, `BatchVisualsModal.tsx`, `AIImageModal.tsx`, `ImagePlaceholderView.tsx` | `ai/visual-intelligence/`, `services/batchVisual.service.ts`, `services/imageSearch*` |
| Translation | `features/editor/hooks/useEditorTranslation.ts` | `ai/workflow/translation.workflow.ts` |
| AI prompt wording | none | `src/ai/prompts/*.md` |
| AI model choice | `store/useAIModel.ts`, `features/ai/components/FixedAIModelDock.tsx` | `ai/config/models.ts` |
| Claude connector (MCP) | `features/connector/`, shown in `profile/settings` | `controllers/connector.controller.js`, `services/connector*.services.js` |
| Media library | `features/media-library/` | `controllers/mediaAsset.controller.js` (`/media/v2`) |
| Login and session | `features/auth/`, `lib/api/axios.ts`, `store/AuthenticationStore.ts` | `controllers/auth.controller.js`, `middlewares/auth.middleware.js` |
| Course builder | `app/(dashboard)/management/course/[id]/curriculum/page.tsx` | `services/course.services.js` |
| Lesson player, tutor, quiz | `app/(learn)/courses/[slug]/learn/[lessonSlug]/page.tsx` | `controllers/courseIntelligence.controller.js`, `services/tutor.services.js` |
| Video upload and playback | `store/useVideoUploadStore.ts`, `lib/bunnyTusUploader.ts`, `components/video/` | `services/bunnyStream.*.js` |
| Cart and checkout | `store/CartStore.ts`, `app/(marketing)/checkout/page.tsx` | `services/payment.services.js` |
| Shop storefront | `features/shop/components/catalog/`, `detail/` | `services/shopProduct.services.js` |
| Shop inquiries | `features/shop/components/admin/OrderManagement.tsx` | `services/shopOrder.services.js` |
| Search | `features/search/` | `services/globalSearch.services.js` |
| SEO and metadata | `features/seo/`, `app/sitemap.ts` | `normalizeSeoMetadata` in `utils/articleContract.js` |
| UI text and translations | `app/locales/en.ts`, `app/locales/vi.ts` | none |
| Theme and colours | `app/globals.css`, `styles/editor.css`, `styles/editorial.css` | none |

---

## 4. Frontend structure

```
src/
├── app/          Pages and route groups (URL structure)
├── features/     Business logic by domain: api/, components/, hooks/, types/, utils/, store/
├── components/   Shared UI: ui/ (base), admin/, common/, profile/, video/, authen/
├── lib/          API clients, sanitizer, server auth, uploader
├── store/        Global Zustand stores
├── providers/    Theme, TanStack Query, toasts (mounted in app/layout.tsx)
├── styles/       editor.css (writing), editorial.css (reading)
└── middleware.ts Sets x-locale and x-pathname headers, NEXT_LOCALE cookie
```

The import alias `@/` means `src/`.

### 4.1 Pages

| Route group | Layout | Pages |
|---|---|---|
| `(marketing)` | Header and Footer | `/`, `/post/[slug]`, `/post/[slug]/version/[version]`, `/recently-post`, `/top10ideas`, `/category/[slug]`, `/series`, `/series/[slug]`, `/collection/[idOrSlug]`, `/search`, `/courses`, `/courses/[slug]`, `/courses/search`, `/my-learning`, `/checkout`, `/shop`, `/shop/[slug]`, `/help`, `/profile/*` |
| `(marketing)/vi` | same | `/vi`, `/vi/post/[slug]`, `/vi/recently-post` (the only Vietnamese routes) |
| `(editor)` | none | `/create` (`?id=<postId>&locale=vi` opens an existing post) |
| `(learn)` | none | `/courses/[slug]/learn/[lessonSlug]` |
| `(dashboard)` | client-side admin check | `/management`, `/management/content-studio`, `/management/my-courses`, `/management/course/[id]/curriculum` |
| `(auth)` | minimal | `/authen/confirm_register`, `/authen/reset-password-link` |
| no group | root | `/app/dashboard/ai` (AI usage), `/403` |

`/management` is a single page that switches tabs in local state. To add an admin tab, add an entry to `menuItems` and a `case` in `app/(dashboard)/management/page.tsx`.

### 4.2 Next.js API routes (`app/api/`)

| Route | Purpose |
|---|---|
| `ai/content-studio/{ideas,brief,outline,intelligence}` | Validate with Zod, then proxy to the backend with the user's token |
| `ai/media-metadata` | Calls Gemini directly for alt text and tags |
| `image_upload` | Signs Cloudinary uploads |
| `revalidate` | Clears cached pages. Needs `WEBHOOK_SECRET` |

Shared helpers are in `lib/ai/serverAuth.ts`: token check, proxy, safe image URL check, secret redaction.

### 4.3 Calling the backend

| Where you are | Use | Behaviour |
|---|---|---|
| Client component | `api` from `@/lib/api/axios` | Adds the token and `x-locale`. **Never throws.** Check `res.success`, then read `res.data` or `res.message` |
| Server component | `serverFetch` from `@/lib/api/serverFetch` | Cached by tag, 1 hour by default. **Never throws.** Returns `{ data, status, ok }` |
| Streaming | `fetch`, as in `aiApi.runWriterStream` | Throws. Add the token yourself |

- Put calls in `features/<domain>/api/*.api.ts`, not inside components.
- A `try/catch` around `api.*` will not catch HTTP errors.
- Only the prefixes in `NEXT_INTERNAL_API_PREFIXES` (`lib/api/axios.ts`) go to Next.js. Other `/api/...` paths, such as `/api/editor/action`, go to Express. Add new Next.js API routes to that list.

### 4.4 Feature modules

| Module | Main parts |
|---|---|
| `editor` | `EditorShell` (composes everything), `usePostEditor`, extensions, `EditorSidePanels` (one right panel at a time), `EditorBubbleCopilot`, `BlockActionMenu`, `BatchVisualsModal`, `AIImageModal`, `AssetPickerDrawer`, `HumanVoiceBadge`, `Sprint4ReviewSidebar` (fact-check and answer-engine report), `SEOScoreSidebar` |
| `ai` | API clients, planner, image and diagram panels, `AIGenerationModal`, `AIPublisherPanel`, usage dashboard |
| `ai-visual` | Types, API client and ranking for image search, generation, batch runs and telemetry |
| `content-studio` | Four steps: ideas, brief, outline, writing. State in `store/contentStudioStore.ts`, logic in `hooks/useContentStudio.ts` |
| `article` | Reader: `ArticleRenderer`, `EditorialLayout`, `TableOfContents`, `ArticleMeta`, block components, `versioning/` |
| `autosave` | `useAutoSave` |
| `publish` | `usePublishPost` is live. Most other components are not mounted (section 8) |
| `media-library` | The current library: `MediaLibraryModal`, `MediaDetailPanel`, upload, folders |
| `preview` | `LivePreviewSystem` inside the editor |
| `ideas` | `post.api.ts`, home feed blocks, admin post table |
| `series` | Series **and courses**: `course.api.ts`, `payment.api.ts`, `course.types.ts`, admin tables |
| `shop` | `api/shopPublic.api.ts`, `api/shopAdmin.api.ts`, storefront, admin, `embed/ArticleProductEmbed` |
| `reading` | Reading position tracking and the resume toast |
| `collections` | Saved-article collections |
| `search` | `CommandPalette`, `HeaderSearchDropdown`, result cards |
| `seo` | `buildPostMetadata`, JSON-LD schema builders, `useContentMetrics` |
| `auth`, `users`, `categories`, `topics` | Forms, admin tables and API clients |

### 4.5 Shared components

| Folder | Use for |
|---|---|
| `components/ui/` | Base controls: button, dialog, dropdown-menu, input, card, table, tooltip, skeleton |
| `components/admin/` | Admin tables: `AdminPagination`, `AdminSearchInput`, `ConfirmDialog`, `StatusBadge`, `TableSkeleton`, `EmptyState` |
| `components/common/` | `Logo`, `Loading`, `LinkCustom`, `PaginationComponent`, `Dialog`, `ConfirmHost` |
| `components/profile/` | Profile layout, stat cards, skeletons |
| `components/video/` | `BunnyPlayer`, `VideoUploadDock` |
| `components/` root | `Header`, `Footer`, `Banner`, `DiscoverySidebar`, `LanguageSelector`, `ArticleLocaleSync` |

**UI rules**

- Never show invented numbers, ratings or promises. When the backend has no value, hide the element.
- Server components show translated text with `<T k="..." />` from `components/common/T`. Client components use `useTranslation()`.
- Colours: `primary` (blue) is the only brand colour; violet marks AI features. Pair `bg-primary` with `text-primary-foreground`, never `text-white`, because dark mode uses a light blue. Use `text-muted-foreground` for secondary text.
- Smallest text size is `text-2xs` (11px).
- Home and article sections use `SectionHeader` (or `ScrollRow` for a sideways row) from `components/common/`, and the post card `ideas/components/recently_post/Article.tsx`. A section with nothing to show is left out. Rows never move on their own.
- Courses and series have one card each: `features/series/components/CourseCard.tsx` and `SeriesCard.tsx`. Work out prices with `getCoursePricing` and video length with `getCourseSeconds` (`features/series/utils/courseDisplay.ts`), so every page shows the same figures. When a server page cannot reach the backend, show `LoadError`, not an empty list.
- The article pages (`post/[slug]` and `vi/post/[slug]`) and `courses/[slug]` must not export `generateStaticParams`: the root layout reads `headers()`, and an empty list makes every such page answer 500 in production.
- Every user action that can succeed or fail ends with a toast (`toast` from `sonner`), next to any inline message. `api.*` never throws, so show the error toast when `res.success` is false; a `catch` alone stays silent. Get the reason with `getErrorMessage()` from `lib/feedback.ts`. Before a full page reload use `flashToast()`. Reader-facing texts are under `feedback` in `en.ts` and `vi.ts`.
- Ask before destructive actions with `await confirmAction({ ... })` from `components/common/ConfirmHost`, not `window.confirm`.
- Icon-only buttons need an `aria-label` (shared strings are under `a11y` in `en.ts` and `vi.ts`). If a `div` must be clickable, spread `pressable(handler)` from `lib/a11y.ts`.

### 4.6 Global state

| Store | Holds |
|---|---|
| `AuthenticationStore` | Current user, login dialog state |
| `CartStore` | Course cart |
| `useLanguage` | Active language and alternate URLs |
| `useVideoUploadStore` | Background video uploads |
| `useAIModel` | Selected AI model (new, see section 8) |
| `LoadingStore`, `useInstruction` | Loading overlay, editor onboarding |

Article content is **not** in a store. The TipTap editor instance is the only source of truth while writing.

---

## 5. Backend structure

```
open-idear-be/
├── index.js        Startup: checks env, registers AI providers, creates controllers, starts the worker
├── functions/      appServer.js: middleware order, CORS, errors, DB connection, shutdown
├── controllers/    Routes and request validation, one class per domain
├── services/       Business logic
├── models/         Mongoose schemas
├── middlewares/    Auth and rate limits
├── utils/          articleContract, asyncHandler, sanitizeError, aiInputValidation, cache
├── ai/             AI platform (section 6)
├── src/ai/prompts/ Prompt files
├── tests/          Plain Node test scripts (no Jest)
└── scripts/, deploy/, docs/
```

A request goes: `appServer` middleware → controller route → auth and rate limit → handler in `asyncHandler` → service → model. Errors thrown from `exceptions/` become JSON as `{ error, status, code? }`.

### 5.1 Authentication

| Middleware | Effect |
|---|---|
| `AuthMiddleware` | Requires a valid token and active account. Sets `req.userInfo = { _id, role }` |
| `AdminMiddleware` | Same, and requires role `1` |
| `OptionalAuthMiddleware` | Attaches the user if a valid token is present |

The token is an HS256 JWT sent as `Authorization: Bearer`, with the `access_token` cookie as fallback. The browser keeps it in `localStorage` and a cookie. A login proves who the user is, not what they own: **check ownership in the handler or service** on every write.

### 5.2 API map

There are 325 registered routes, counting aliases. Each controller lists its own in `initController`, near the end of the file.

| Prefix | Controller | Covers |
|---|---|---|
| `/auth`, `/user` | `auth`, `user` | Register, login, profile, reset password, admin user management |
| `/post` | `post` | Article create, update, publish, feeds, trash |
| `/articles` | `article` | Version history, snapshots, rollback |
| `/comments`, `/like`, `/sub`, `/notification` | same names | Social features |
| `/category`, `/topic`, `/tag`, `/courseCategory` | same names | Taxonomy |
| `/series`, `/collections`, `/reading` | `series`, `collection`, `readingProgress` | Grouping and reading progress |
| `/course`, `/enrollment`, `/learning` | `course`, `enrollment`, `mastery` | Courses, progress, mastery scores |
| `/ai/course` | `courseIntelligence` | Lesson analysis, quizzes, tutor |
| `/cart`, `/checkout`, `/payment` | `cart`, `payment` | Course purchase |
| `/ai/v1` | `ai` | Planner, writer, translate, publisher, images, visuals, Content Studio, jobs, models |
| `/api/editor/action` | `editor` | Editor copilot actions |
| `/mcp`, `/connector/key` | `connector` | Claude connector and its personal keys |
| `/api/growth/task`, `/api/publishing/task`, `/api/smart-publish/fill` | `growth`, `publishing`, `smartPublish` | FAQ, comparison, metadata helpers |
| `/api/ai/usage` | `aiUsage` | Usage and cost |
| `/media` | `media` | Image upload, Bunny video, webhook |
| `/media/v2` | `mediaAsset` | Media library |
| `/assets` | `asset` | Older asset store |
| `/shop/products`, `/shop/categories`, `/shop/orders`, `/shop/analytics` | `shop*` | Shop |
| `/search` | `search` | Global search |
| `/support`, `/contributions` | `supportTicket`, `contribution` | Help inbox and suggestions |
| `/health`, `/ping`, `/health/ready` | `health` | Health checks |

Response shapes are not uniform. Some return `{ status, data }`, some `{ success, data }`, and some a named key such as `{ post }`. Read the handler before you use one.

### 5.3 Data model

| Group | Models | Notes |
|---|---|---|
| Articles | `post`, `post_translation`, `articleVersion`, `category`, `tag`, `series`, `comment` | See section 7.1 |
| People | `user`, `sub`, `notification`, `like` | |
| Reading | `readingProgress`, `collection`, `collectionItem` | |
| Courses | `course` → `chapter` → `lesson`, `enrollment`, `payment`, `review` | Lesson video is a `media` document |
| Learning AI | `lesson_intelligence`, `knowledge_check`, `knowledge_check_attempt`, `tutor_session`, `tutor_message`, `learning_evidence`, `objective_mastery` | |
| Media | `media` (uploads and video), `media_asset` and `media_folder` (library), `asset` (AI and stock images) | Three separate collections. Check which id you hold |
| Shop | `shop_product`, `shop_category`, `ShopOrder`, `ShopAnalyticsEvent` | |
| AI and operations | `connector_key`, `ai_job`, `AIUsage`, `brand_voice`, `VisualAnalytics`, `distributed_lock` | |
| Help | `support_ticket`, `contribution` | |

- Most models use soft delete through `del_flag`. Filter it in new queries.
- Production has `autoIndex: false`. A new index in a schema does **not** exist in production until someone creates it.
- Some models have both `.js` and `.ts` files. Keep the two in step.

---

## 6. AI platform (`ai/` in the backend)

```mermaid
flowchart LR
  C[Controller] --> W[Workflow or orchestrator]
  W --> A[Agent extends BaseAgent]
  A --> F[ExecutionFacade]
  F --> P[Prompt file]
  F --> G[Concurrency, retry, fallback, usage log]
  G --> V[Provider: Gemini or Anthropic]
```

| Folder | Role |
|---|---|
| `agent/` | One class per job: planner, outline, writer, translator, research, fact check, answer-engine optimizer, copilot, SEO, diagram |
| `workflow/` | Multi-step runs. `contentGeneration.orchestrator.ts` is the main article path; `workflowJobProcessor.ts` runs it as a background job with checkpoints |
| `execution/` | `facade.ts`: the single entry for model calls. Applies limits, retries, fallback and telemetry |
| `provider/` | Provider clients and registry |
| `config/models.ts` | Aliases `fast`, `quality`, `writer`, `vision`, `default`, the model menu, fallback chains, and `RETIRED_MODELS` (old ids mapped to replacements) |
| `prompt/` | Loads `src/ai/prompts/<name>.<version>.md` |
| `feature/ai-feature.registry.ts` | Known AI features. `/api/editor/action` rejects unregistered actions |
| `content-studio/` | Ideas, brief and outline generators, with Zod schemas |
| `research/` | Web search, safe fetch, evidence and fact-check validation |
| `visual-intelligence/` | Decides which visual a section needs |

**Rules to keep**

- Call models through an agent or the facade, never a provider SDK directly. Otherwise limits, retries and cost tracking are skipped.
- Pass `userId`, locale, brand voice and `AbortSignal` through every step.
- Do not invent fallback content when a provider fails. Return the error.
- AI output is always a draft (`published: false`). A person publishes.
- Visuals below 0.70 confidence become `NO_VISUAL`. Batch runs reuse an image at similarity 0.75 or higher.

**Change the AI models:** edit `ai/config/models.ts`, add the rate in `ai/telemetry/costCalculator.ts`, and update the offline list in the frontend's `store/useAIModel.ts`. When Google retires a model, add it to `RETIRED_MODELS`. The menu applies to Content Studio, the article writer and editor actions. Gemini Carbon needs billing on the API key; without it, authors see a message saying so.

**Add an editor AI action:** write `src/ai/prompts/<name>.v1.md`, register the id in `ai/feature/ai-feature.registry.ts`, handle it in `ai/workflow/editing.workflow.ts`, then call `runEditorAction` (`features/editor/api/editorAction.api.ts`) from `useBlockActions.ts` or `EditorBubbleCopilot.tsx`. It adds the chosen model.

---

## 7. Key flows and their rules

### 7.1 Writing and publishing an article

1. `/create` mounts `EditorAuthGate`, then `EditorShell`.
2. Typing marks the post dirty. `useAutoSave` saves after 3 seconds: `POST /post/create` the first time, then `PATCH /post/update`.
3. Publishing calls `POST /post/public` with the category, image, description and **locale**.
4. The reader loads `/post/getPostBySlug/:slug?locale=...`.

**Rules**

- **Each language is separate.** `post` holds shared fields; `post_translation` holds title, slug, content and published state per locale. Always pass the locale. `post.published` is true if any translation is published.
- **HTML wins.** `content` (HTML) is the authoritative body, even when `contentVersion` is `blocks-v1`. `blocks` and `markdown` are fallbacks. The order is decided in `features/article/utils/resolveCanonicalArticleContent.ts`.
- **Sanitize on both sides.** Frontend: `lib/security/sanitizeHtml.ts`. Backend: `utils/articleContract.js`. A new custom tag or attribute must be allowed in **both**, or it disappears on save or display.
- **No base64 images** in the editor. Upload first, then insert the URL.
- Change the English and Vietnamese article pages together. They are separate files.

### 7.2 Content Studio

Topic → ideas → brief → outline → writing → open in editor. The first three steps go through the Next.js proxy. Writing calls the backend, which can run as a job that the frontend polls at `/ai/v1/jobs/:jobId`. The finished draft reaches the editor through `studioHandoff.ts` and `content_studio_draft*` keys in browser storage.

- **Two writing prompts, one voice.** `writer.v2.md` is the normal streaming path. `writer.v1.md` is used when research, fact-check or AEO is on. Section "2b. HUMAN VOICE" must be the same text in both; `tests/writerVoice.test.js` checks this.
- **No template ideas.** If the AI returns no usable ideas, the backend retries once, then returns an error that the page shows with a "Try again" button.
- **Planning uses Helium.** Ideas, briefs and outlines go through `ai/content-studio/planning-execution.ts`, which switches to Flash Lite when Helium's daily quota runs out. On Google's free tier that quota is only 20 requests a day, shared with article writing. `WriterAgent` also switches to Flash Lite when the chosen model has no quota. If Claude is chosen and its key is rejected, Helium takes over. Both use `ai/execution/modelFallback.ts`, and the page tells the author which model is writing. A rejected Gemini key still stops with an error.
- **Angle and format.** The brief holds an `angle` (reader, question, opinion, surprise) and a `format`. The structure for each format is in `content-studio-outline.v1.md`. To add a format, change that prompt, `content-studio-brief.v1.md`, `ARTICLE_FORMATS` (backend) and `FORMAT_OPTIONS` (frontend).
- **Knowledge, not a diary.** Every OpenIdear article explains a subject in a neutral voice, without "I", "mình" or "tôi". The rule is in the brief, outline, writer and editor prompts, and `tests/writerVoice.test.js` checks the writer prompts.
- **Depth.** The outline has 5 to 7 sections for a medium article. `lengthDirective()` in `writer.agent.ts` gives the writer a word target for each section.
- **Planned pictures.** The outline gives 2 to 4 sections a `visual` (`diagram`, `screenshot` or `photo`). The writer draws diagrams as `mermaid` blocks. `utils/plannedImages.ts` turns the others into placeholders in the editor, where the author picks or approves the picture.
- **Your Input.** `brief.authorInput` is the author's facts, results or prices. Articles use them as neutral evidence, not as a personal story. It goes to the brief, outline and writer prompts, which must use it and add nothing to it. The AI never writes this field, and regenerating the brief keeps it. "Fill everything with AI" only puts lines with blanks (`___`) in an empty box; `utils/authorInput.ts` removes unfinished lines before anything is sent to the AI.
- **Writing style.** Authors save up to three example articles per language in Profile Settings (`features/writing-style/`, backend `/writing-style`, collection `writing_styles`). `writingStyle.services.js` adds excerpts to the writer and outline prompts for articles in the same language. The examples pass on style only, never facts or stories.
- **Editor pass.** With "Edit the draft after writing" on (the default), a second AI edits the finished draft: `ai/content-studio/article-editor.ts` and `content-studio-editor.v1.md`. It uses the author's selected model, or Helium, and changes model in the same way as the writer. Code and images are taken out first, and each edited section is checked for lost or invented numbers, links, tables and first-person claims. A section that loses more than a quarter of its words (`MIN_KEPT`) also fails. A section that fails keeps its draft text, so the pass can never lose an article. The stream sends `stage: "editing"` and then `edit`.
- **Broken streams.** Gemini stops in the middle of an article when it is overloaded (the SDK used to report this as "Failed to parse stream"). With `resumeOnBreak`, `executeStream` sends only finished blocks and continues after the last one (`ai/execution/streamResume.ts`). Use it only for Markdown text.
- **Human Voice score.** `humanVoiceAnalyzer.ts` runs in the browser without AI. It flags stock phrases (English and Vietnamese), weak openings, repeated patterns, sections without an example, dense paragraphs and ASCII art.
- **Choices before writing.** The outline returns `titleOptions` and `openingOptions`. The author's choice is saved in `title` and `opening`, and the article starts with that opening word for word. A new field in the brief or outline must also be added to the schemas, `utils/aiInputValidation.js` and the Next.js proxy, or it is dropped.
- **Search description and cover.** The outline also returns `seoDescription` (complete sentences, 160 characters at most) and `coverQuery` (English keywords). The draft has no cover: the publish drawer searches with `coverQuery` and the author picks the picture. Never set a stock photo as the cover automatically. A chosen photo is copied to Cloudinary first (`/ai/v1/images/import`), and its `author`, `license` and `attributionUrl` are saved in `hero.image` and shown under the cover. In `EditorShell.tsx`, always change `imagePublic` and `coverCredit` together. Older outlines without `seoDescription` use the introduction, shortened by `toShortDescription` in `studioHandoff.ts`.

### 7.3 Images in articles

`POST /ai/v1/visuals/classify` picks one of seven types: `SEARCH_IMAGE`, `GENERATE_IMAGE`, `DIAGRAM`, `SCREENSHOT`, `CHART`, `CODE_VISUAL`, `NO_VISUAL`. The author reviews a preview and approves it before anything is inserted. Stock images are imported to Cloudinary with their licence and credit. Insert through `editorAnchorUtils.ts`, which handles positions and duplicates.

**Editing.** `ImageNodeView.tsx` shows the caption field and the toolbar (size, alt, replace, edit with AI). Build and place image nodes only with `utils/editorImage.ts`, so alt, caption, credit and media id are never dropped. Pasted files upload to the Media Library; `extensions/imageUpload.ts` shows a card meanwhile, which is not part of the saved article.

**Reading.** `promoteImagesToFigures` in `lib/security/sanitizeHtml.ts` turns those attributes into a `<figure>`. A new image attribute must be allowed there **and** in the backend's `utils/articleContract.js`, or it is lost.

**Guide blocks.** Callouts, checklists, numbered steps and two article templates are in `utils/guideBlocks.ts`. Authors add them by typing `/` (`SlashMenu.tsx`) or with "Add block"; both read `constants/blockMenu.ts`. They are plain HTML with class names, styled in `styles/guideBlocks.css`, which also draws the callout label in the article's language. `toEditorHtml` turns labelled Markdown quotes (`> **Tip:**`) and task lists into these blocks, so the labels in the writer prompts must match `LABELS`. Articles saved earlier keep their quotes. Readers can tick checklist items; the ticks stay in their browser. `GuideCheckNotice.tsx` lists unreplaced `[[template text]]` and missing parts before publishing. It only advises.

**Tables and code** on the article page are styled in `styles/articleBlocks.css`. The editor preview uses `features/preview/styles/preview.css`, which the article page does not load.

**Before publishing,** `ImageCheckNotice.tsx` lists images that do not load, are very small, have no alt text, or are empty slots. It only advises.

**Smaller images.** The editor records each image's real `width` and `height` when it loads. The article page uses them to reserve space, and `lib/images/responsiveImage.ts` offers phones smaller copies made by Cloudinary, Unsplash or Pexels from the URL. Older articles get their sizes the next time they are saved in the editor.

**AI alt text and captions.** `POST /ai/v1/images/describe` looks at one image and returns suggestions. `ImageTextSuggestion.tsx` lets the author edit them; nothing changes until they press Use. Only images on our own Cloudinary account and the stock sites listed in `imageImport.service.ts` can be opened.

**When AI cannot make an image,** the backend answers 503 with `IMAGE_QUOTA_EXCEEDED` or `IMAGE_PROVIDER_UNAVAILABLE`, and the editor offers image search. Never replace a failed AI image with a drawn or stock picture.

**Mermaid diagrams** are saved as code blocks with the language `mermaid`. `features/diagram/renderMermaid.ts` draws them for the article, preview, editor and AI diagram panel. If the code has a mistake, the code is shown.

**Translation** freezes `<img>` tags but sends the caption and alt text along (`ai/workflow/translationChunker.ts`). Text inside Mermaid code is not translated.

**AI editing** only accepts the author's own `media_asset`. `utils/articleImageAssets.ts` copies other images into the library first.

### 7.4 Course video

`POST /media/bunny/upload-signature` → the browser uploads straight to Bunny over TUS → `POST /media/bunny/save` → a Bunny webhook marks it `ready` → playback uses a short-lived signed URL after an enrolment check. Cloudflare Stream is retired; its remaining routes are legacy.

### 7.5 Shop inquiry

Order status moves only along `ALLOWED_TRANSITIONS` in `models/shopOrder.schema.js`:

`inquiry_received → contacted → awaiting_customer_confirmation → confirmed → completed`, and any state before `completed` can go to `cancelled`.

The server sets prices, limits quantity to 1–50, and uses an idempotency key to stop duplicate inquiries. Change stock only through the service, because it tracks `stockQuantity` and `reservedQuantity` together.

### 7.6 Two backends, one database

The primary runs background workers; the backup must not. This is set by `INSTANCE_ROLE` and `ENABLE_BACKGROUND_WORKERS`, both required in production. Any new scheduled job must take a lease from `distributedLock.services.js`. Rate limits and `utils/cache.js` are in memory, so they are per process.

### 7.7 Refreshing cached pages

Public pages cache backend data for up to an hour. After a successful change, the backend calls `POST {ROOT_FRONTEND}/api/revalidate`, signed with `WEBHOOK_SECRET`. This is done by the `revalidateOnSuccess("<model>")` middleware in `utils/revalidateFrontend.js`. Add it to any new route that changes public posts, courses, series or categories. If `WEBHOOK_SECRET` is missing, nothing breaks, but pages stay old until the cache expires.

### 7.8 Paying for courses

Paid courses are bought through payOS. `POST /course/enroll` and demo checkout only accept orders that cost nothing. For local testing, set `ALLOW_DEMO_PAYMENT=true` on the backend and `NEXT_PUBLIC_ALLOW_DEMO_PAYMENT=true` on the frontend. The backend ignores the switch when `NODE_ENV=production`. Always work out prices with `getEffectivePrice` in `utils/coursePricing.js`.

### 7.9 Languages

- UI text: `useTranslation()` and `t("key")`. Edit `app/locales/en.ts` and `vi.ts`. The `.json` files beside them are not loaded by the app.
- Content language: the URL (`/vi/...`) in pages, and the `x-locale` header or `locale` parameter in API calls. A `locale` in the query or body wins over `x-locale` in the post endpoints, because the header only holds the interface language. When you save or publish an article, always send its own `locale`.

### 7.10 Claude connector

Authors can write in their own Claude account (claude.ai) and save drafts here. Claude calls `POST /mcp` on the backend with a personal key from `/profile/settings`. No Claude API key is involved.

- **Tools:** `search_articles`, `get_article`, `create_draft`, `update_draft`. Do not add a publish or delete tool: a person publishes.
- **Limits:** a key reaches published articles and its owner's drafts only. `update_draft` refuses an article that is published in any language, and refuses an edit made from an old version.
- **Keys:** one per user, stored as a hash in `connector_keys`. Creating a new key replaces the old one.
- **Setup:** the backend must be on public HTTPS, because claude.ai cannot reach `localhost`. The URL shown in settings comes from `BACKEND_URL`. In Claude, add a custom connector, choose the **API key** sign-in method, and paste the key.
- **Test:** `tests/connector.test.js` runs offline.

---

## 8. Known problems and traps

### Confirmed bugs

| Problem | Where |
|---|---|
| `postApi.getRecentlyPosts` calls a missing route. It has no callers; the real route is `/post/getRecentlyData` | `features/ideas/api/post.api.ts` |

### Work in progress on 2026-12-22 (uncommitted in both repos)

An AI model selector: `GET /ai/v1/models`, an Anthropic provider, `useAIModel.ts` and `FixedAIModelDock.tsx`. The backend also has new image search providers and chart generation. Check `git log` to see whether this has landed. New backend files are imported by existing ones, so commit them together.

### Traps

- Mongoose 9 does not pass `next` to `pre` hooks. Return or throw instead; calling `next()` makes every save fail.
- **Root layout reads `headers()`**, so pages render on each request even where `generateStaticParams` exists. Caching comes from `serverFetch`, not static pages.
- **In development the `/management` page opens without an admin account.** Test admin access with a real non-admin user or a production build. The backend is what enforces it.
- **The build skips lint** (`ignoreDuringBuilds`), and `npm run lint` already reports many errors. Do not add new ones, and do not clean up unrelated files.
- **Backend type-check already fails** with about 190 errors. The app runs with `transpileOnly`, so type errors do not stop it. Compare the count before and after your change.
- **On Windows, `AGENTS.md` and `.claude/skills/*` may be plain text files** holding only a path, because they are symlinks. The real files are `CLAUDE.md` and `.agents/skills/*/SKILL.md`.
- **Reports in `docs/` and the repo root are history.** They describe the code on the day they were written. `README.md` is also out of date on the stack.

### Code that no page uses

**Keep article pages light.** Published articles are sanitized on the server (`features/article/components/HTMLRenderer.tsx`), so readers do not download `sanitize-html`. On article pages, import files directly instead of from `@/features/article` or `@/features/article/versioning`, and use `lib/security/safeUrl.ts` in browser code. `SanitizedHtmlView` has two modes: `reader` for published articles and `preview` for the editor, which blocks links.

Unused files, imports and npm packages were removed on 2026-12-23. One file is kept on purpose: no page imports `features/editor/api/publishing.api.ts`, but `wp43StudioEditorHandoff.test.ts` reads its source.


---

## 9. How to check your work

### Frontend

```bash
npx tsc --noEmit --skipLibCheck     # must pass (it did on 2026-12-22)
npm test                            # every frontend test file
npm run test:editor                 # editor and locale content
npm run test:sprint5                # bilingual hardening
npm run test:bilingual              # locale routing and SEO
npm run test:multilingual-ai        # AI in two languages
npm run test:sprint3                # Bunny upload
npm run test:shop                   # shop
```

More tests sit in `features/*/__tests__` and `lib/**/__tests__`. `npm test` runs all of them and understands `@/` imports (`scripts/test-resolve.mjs`).

### Backend

Tests are plain Node scripts. Disable real services first, because values already in the shell override `.env`:

```bash
# Git Bash, from open-idear-be
export MONGO_URL="mongodb://127.0.0.1:1/offline" NODE_ENV=test GEMINI_API_KEY= ANTHROPIC_API_KEY= OPENAI_API_KEY=
node -r ts-node/register tests/<name>.test.js
```

Result on 2026-12-23, run this way in a copy without `.env`: 79 of 82 files passed.

| Failing test | Cause |
|---|---|
| `globalSearch.test.js`, `hotPosts.db.test.js` | Need a database |
| `aiIllustrationGeneration.test.ts` | Needs an image API key |

### Fixing a bug

1. Find the area in section 3 and check the lists in section 8.
2. Confirm that a page really uses the file.
3. For API problems, compare the call in `features/*/api` with the route in the controller's `initController`.
4. Fix the cause. If the API contract changes, update both repos.
5. Run the checks above. For articles, test English and Vietnamese. For UI, test light and dark themes.

### Adding a feature

1. **Backend:** schema (export it in `models/index.js`) → service (`services/index.js`) → controller. Register a new controller in **both** `controllers/index.js` and the list in `index.js`.
2. Choose the auth middleware, check ownership, validate input, and add a rate limiter if it calls AI.
3. **Frontend:** types and API client in `features/<domain>/`, then hook, component and page.
4. Add UI text to both `en.ts` and `vi.ts`.
5. Add a test next to similar ones, and update this guide if the map changed.

---

## 10. Environment variables

Names only. The full deployment list is in `../open-idear-be/docs/DUAL_BACKEND_DEPLOYMENT.md`.

**Frontend**

| Variable | Needed for |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend address (`API_URL` overrides it in Next.js API routes) |
| `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SITE_URL` | Links, SEO, sitemap |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Signed image uploads |
| `GEMINI_API_KEY` | `/api/ai/media-metadata` only |
| `WEBHOOK_SECRET` | `/api/revalidate`. Must match the backend value |

**Backend**

| Variable | Needed for |
|---|---|
| `MONGO_URL`, `SECRET_KEY`, `CORS_ALLOW_ORIGINS` | Always required |
| `JWT_EXPIRED`, `JWT_REFRESH_EXPIRED`, `ROOT_FRONTEND`, `BACKEND_URL`, `INSTANCE_ROLE`, `ENABLE_BACKGROUND_WORKERS` | Required when `NODE_ENV=production` |
| `GEMINI_API_KEY`; optional `ANTHROPIC_API_KEY`, `AI_WRITER_PROVIDER` | AI features |
| `WEBHOOK_SECRET` | Refreshing cached frontend pages. Must match the frontend value |
| `CLOUDINARY_*` | Images |
| `BUNNY_STREAM_*` | Video |
| `PAYOS_*` | Course payments |
| `UNSPLASH_ACCESS_KEY`, `PEXELS_API_KEY`, `PIXABAY_API_KEY` | Stock image search |
| `TAVILY_API_KEY` | Web research |
| `SHOP_CRON_SECRET` | Scheduled release of expired stock reservations |
| `AI_CONCURRENCY_*`, `AI_RATE_LIMIT_*` | Optional limit tuning |

---

## 11. More detail

| Topic | Document |
|---|---|
| Frontend coding rules | [CLAUDE.md](CLAUDE.md) |
| Editor blocks | [.agents/skills/tiptap-node-views/SKILL.md](.agents/skills/tiptap-node-views/SKILL.md) |
| AI visuals | [.agents/skills/ai-visual-assistant/SKILL.md](.agents/skills/ai-visual-assistant/SKILL.md) |
| UI patterns | [.agents/skills/next15-modern-ui/SKILL.md](.agents/skills/next15-modern-ui/SKILL.md) |
| Verification | [.agents/skills/frontend-verification/SKILL.md](.agents/skills/frontend-verification/SKILL.md) |
| Writing an article | [.agents/skills/write-article/SKILL.md](.agents/skills/write-article/SKILL.md) |
| Caching | [docs/OPENIDEAR_ISR_AND_COLD_START_ARCHITECTURE_GUIDE.md](docs/OPENIDEAR_ISR_AND_COLD_START_ARCHITECTURE_GUIDE.md) |
| Shop decisions | [docs/SHOP_ARCHITECTURE_DECISIONS.md](docs/SHOP_ARCHITECTURE_DECISIONS.md) |
| AI design history | [docs/ai/](docs/ai/) |
| Deployment | `../open-idear-be/docs/DUAL_BACKEND_DEPLOYMENT.md` |
