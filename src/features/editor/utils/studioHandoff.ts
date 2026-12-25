// =============================================================================
//  OPENIDEAR — CONTENT STUDIO → EDITOR HANDOFF & AUTOSAVE QUEUE UTILITIES
//  src/features/editor/utils/studioHandoff.ts
//
//  Pure TypeScript helpers (zero DOM/Next/alias dependencies) so both React hooks
//  and Node `--experimental-strip-types` test suites execute identical logic.
// =============================================================================

export type PostLocale = "en" | "vi";

export type SaveStatus =
  | "idle"
  | "unsaved"
  | "saving"
  | "saved"
  | "error"
  | "conflict";

const RICH_HTML_TAG_REGEX =
  /<(?:p|h[1-6]|ul|ol|li|blockquote|pre|code|table|thead|tbody|tr|th|td|img|a|strong|em|u|s|div|figure|figcaption|hr)\b[^>]*>/i;

const BLOCKED_URL_PROTOCOLS = [
  "javascript:",
  "data:",
  "vbscript:",
  "file:",
  "blob:",
  "about:",
];

/**
 * Returns true when string contains canonical HTML / TipTap NodeView tags.
 * Ensures rich HTML containing `#` inside `<pre><code>` is never misclassified as Markdown.
 */
export function isRichHtmlContent(value?: unknown): boolean {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return RICH_HTML_TAG_REGEX.test(trimmed);
}

/**
 * Returns true when string contains canonical HTML / TipTap NodeView tags AND
 * has meaningful visible text or safe rich elements (not an empty `<p></p>` stub
 * or script/unsafe-only markup).
 */
export function hasMeaningfulRichHtml(value?: unknown): boolean {
  if (!isRichHtmlContent(value)) return false;
  const raw = (value as string).trim();
  const withoutActiveTags = raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object[\s\S]*?<\/object>/gi, "")
    .replace(/<svg[\s\S]*?<\/svg>/gi, "");

  if (!withoutActiveTags.trim() || !isRichHtmlContent(withoutActiveTags)) {
    return false;
  }

  if (stripHtmlToPlainText(withoutActiveTags).length > 0) {
    return true;
  }

  if (/<(?:table|hr)\b/i.test(withoutActiveTags)) {
    return true;
  }

  if (/data-type=["'](?:image-placeholder|product-card|product-embed)["']/i.test(withoutActiveTags)) {
    return true;
  }

  const imgMatches = withoutActiveTags.match(/<img\b[^>]*>/gi) || [];
  for (const imgTag of imgMatches) {
    const srcMatch = imgTag.match(/\bsrc\s*=\s*(?:["']([^"']*)["']|([^\s>]+))/i);
    const candidateSrc = srcMatch ? (srcMatch[1] ?? srcMatch[2] ?? "") : "";
    if (isSafeImageUrl(candidateSrc)) {
      return true;
    }
  }

  return false;
}
/**
 * Converts HTML or Markdown into clean plain text for full-article indexing & readtime.
 */
export function stripHtmlToPlainText(value?: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";

  return trimmed
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-zA-Z0-9_-]*/g, " "))
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Validates HTTP(S) or root-relative URLs while rejecting dangerous protocols.
 */
export function isSafeImageUrl(url?: unknown): boolean {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return false;

  const probe = trimmed.replace(/\s+/g, "").toLowerCase();
  if (BLOCKED_URL_PROTOCOLS.some((p) => probe.startsWith(p))) {
    return false;
  }
  if (trimmed.startsWith("//")) return false;
  if (trimmed.startsWith("/")) return true;

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export interface ResolvedEditorContent {
  html: string;
  markdown: string;
  source: "html" | "markdown" | "blocks" | "empty";
}

/**
 * Resolves TipTap HTML content using canonical precedence:
 * 1. Authoritative rich HTML (`post.content`) ALWAYS wins when present.
 * 2. Legacy Markdown fallback (`post.markdown`).
 * 3. Legacy structured blocks fallback (`post.blocks`).
 * 4. Plain/Markdown string stored inside `post.content`.
 */
export interface PostContentSource {
  content?: string | null;
  markdown?: string | null;
  blocks?: unknown[] | null;
}

export function resolvePostEditorContent(
  post: PostContentSource | null | undefined,
  convertMarkdown: (md: string) => string,
  convertBlocks?: (blocks: unknown[]) => string
): ResolvedEditorContent {
  if (!post || typeof post !== "object") {
    return { html: "", markdown: "", source: "empty" };
  }

  const rawContent = typeof post.content === "string" ? post.content : "";
  const rawMarkdown = typeof post.markdown === "string" ? post.markdown : "";

  // 1. Authoritative rich HTML content (preserves links, code blocks, tables, NodeViews, inline formatting)
  if (rawContent.trim() && hasMeaningfulRichHtml(rawContent)) {
    return {
      html: rawContent,
      markdown: rawMarkdown,
      source: "html",
    };
  }

  // 2. Legacy / Markdown-only fallback
  if (rawMarkdown.trim()) {
    return {
      html: convertMarkdown(rawMarkdown),
      markdown: rawMarkdown,
      source: "markdown",
    };
  }

  // 3. Structured blocks fallback
  if (Array.isArray(post.blocks) && post.blocks.length > 0 && convertBlocks) {
    const htmlFromBlocks = convertBlocks(post.blocks);
    if (htmlFromBlocks) {
      return { html: htmlFromBlocks, markdown: "", source: "blocks" };
    }
  }

  // 4. Raw Markdown or plain string stored in post.content (skip empty/invalid HTML stubs)
  if (rawContent.trim() && !isRichHtmlContent(rawContent)) {
    if (/^\s*#{1,6}\s+/m.test(rawContent)) {
      return {
        html: convertMarkdown(rawContent),
        markdown: rawContent,
        source: "markdown",
      };
    }
    return {
      html: rawContent,
      markdown: "",
      source: "html",
    };
  }

  return { html: "", markdown: "", source: "empty" };
}

/** Shortens text for search results without stopping in the middle of a sentence or word. */
export function toShortDescription(text: string, max = 160): string {
  const clean = text.replace(/[#*`_]/g, "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const sentences = clean.slice(0, max + 1).match(/^.*[.!?…](?=\s)/)?.[0] ?? "";
  // A very short first sentence says too little on its own
  if (sentences.length >= max / 3) return sentences;
  const words = clean.slice(0, max - 1).replace(/\s+\S*$/, "").replace(/[\s,;:–-]+$/, "");
  return `${words}…`;
}

/** The English keywords that Content Studio saved for the cover search, if any. */
export function getCoverQuery(aiContext: Record<string, unknown> | null | undefined): string | undefined {
  const planner = aiContext?.plannerOutput as { outline?: { coverQuery?: unknown } } | undefined;
  const query = planner?.outline?.coverQuery;
  return typeof query === "string" && query.trim() ? query.trim() : undefined;
}

export interface BuildStudioDraftPayloadInput {
  title: string;
  editorHtml: string;
  articleMarkdown: string;
  description?: string;
  category?: string;
  tags?: string[];
  coverImage?: string | null;
  blocks?: unknown[];
  locale?: PostLocale;
  topic?: string;
  idea?: {
    id?: string;
    title?: string;
    hook?: string;
    contentType?: string;
    targetAudience?: string;
    difficulty?: string;
    searchIntent?: string;
    keywords?: string[];
  } | null;
  brief?: {
    targetAudience?: string[];
    tone?: string;
    length?: string;
    category?: string;
    objective?: string;
  } | null;
  outline?: {
    title?: string;
    introduction?: string;
    conclusion?: string;
    coverQuery?: string;
    sections?: Array<{ heading?: string; purpose?: string; keyPoints?: string[] }>;
  } | null;
  wordCount?: number;
  estimatedReadingTime?: number;
  researchReport?: unknown;
  factCheckReport?: unknown;
  aeoReport?: unknown;
  reviewRequired?: boolean;
}

/**
 * Builds canonical CreatePostPayload from AI Content Studio outputs.
 * Always computes full-article plain text, safe cover hero metadata, SEO metadata,
 * and sanitized aiContext provenance — and ALWAYS sets `published: false`.
 */
export function buildStudioDraftPayload(input: BuildStudioDraftPayloadInput) {
  const cleanTitle = (input.title || "Untitled").trim();
  const cleanDesc = (input.description || "").trim().slice(0, 320);
  const fullPlainText = stripHtmlToPlainText(input.editorHtml || input.articleMarkdown);
  const wordCount =
    input.wordCount ?? (fullPlainText ? fullPlainText.split(/\s+/).filter(Boolean).length : 0);
  const estimatedReadingTime =
    input.estimatedReadingTime ?? (wordCount > 0 ? Math.max(1, Math.ceil(wordCount / 225)) : 1);

  const safeCover =
    input.coverImage && isSafeImageUrl(input.coverImage) ? input.coverImage.trim() : null;

  const cleanTags = Array.isArray(input.tags)
    ? input.tags.map((t) => String(t || "").trim()).filter(Boolean)
    : [];

  const hasBlocks = Array.isArray(input.blocks) && input.blocks.length > 0;
  const contentVersion: "blocks-v1" | "html-v1" = hasBlocks ? "blocks-v1" : "html-v1";

  const seo = {
    metaTitle: cleanTitle.slice(0, 160),
    metaDescription: cleanDesc || toShortDescription(fullPlainText),
    keywords: cleanTags.slice(0, 25),
  };

  const hasResearchReport =
    Boolean(input.researchReport) && typeof input.researchReport === "object";
  const hasFactCheckReport =
    Boolean(input.factCheckReport) && typeof input.factCheckReport === "object";
  const hasAeoReport =
    Boolean(input.aeoReport) && typeof input.aeoReport === "object";
  const factCheckForcesReview =
    hasFactCheckReport &&
    (input.factCheckReport as Record<string, unknown>).reviewRequired === true;
  const effectiveReviewRequired = factCheckForcesReview
    ? true
    : typeof input.reviewRequired === "boolean"
      ? input.reviewRequired
      : undefined;

  const aiContext = {
    plannerOutput: {
      source: "content-studio",
      topic: input.topic || "",
      ideaTitle: input.idea?.title || cleanTitle,
      hook: input.idea?.hook || "",
      contentType: input.idea?.contentType || "",
      targetAudience: input.idea?.targetAudience || "",
      searchIntent: input.idea?.searchIntent || "",
      brief: input.brief || undefined,
      outline: input.outline || undefined,
    },
    writerOutput: {
      wordCount,
      estimatedReadingTime,
    },
    generation: {
      generatedAt: new Date().toISOString(),
    },
    ...(hasResearchReport
      ? { researchReport: input.researchReport as Record<string, unknown> }
      : {}),
    ...(hasFactCheckReport
      ? { factCheckReport: input.factCheckReport as Record<string, unknown> }
      : {}),
    ...(hasAeoReport
      ? { aeoReport: input.aeoReport as Record<string, unknown> }
      : {}),
    ...(effectiveReviewRequired !== undefined
      ? { reviewRequired: effectiveReviewRequired }
      : {}),
  };

  const hero = {
    title: cleanTitle,
    subtitle: cleanDesc,
    image: {
      src: safeCover || "",
      alt: cleanTitle,
    },
  };

  return {
    title: cleanTitle,
    text: fullPlainText,
    content: input.editorHtml,
    markdown: input.articleMarkdown,
    contentVersion,
    blocks: hasBlocks ? input.blocks : undefined,
    description: cleanDesc,
    category: input.category || "Technology",
    tags: cleanTags.length > 0 ? cleanTags : ["technology"],
    image: safeCover || undefined,
    hero,
    seo,
    aiContext,
    published: false as const,
    locale: (input.locale === "vi" ? "vi" : "en") as PostLocale,
  };
}

// ─── AutoSave Queue Controller ──────────────────────────────────────────────

export interface AutoSaveSnapshot {
  title: string;
  html: string;
  text: string;
  markdown?: string;
  description?: string;
  contentVersion?: "html-v1" | "blocks-v1";
  blocks?: unknown[];
  aiContext?: Record<string, unknown>;
  hero?: Record<string, unknown>;
  seo?: Record<string, unknown>;
}

export interface AutoSaveTransportResponse {
  success: boolean;
  message?: string;
  data?: {
    post?: {
      _id?: string;
    };
  };
}

export interface AutoSaveTransport {
  updatePost: (payload: Record<string, unknown>) => Promise<AutoSaveTransportResponse>;
  createPost: (payload: Record<string, unknown>) => Promise<AutoSaveTransportResponse>;
}

export function computeAutoSaveHash(
  content: { title: string; html: string },
  locale: string = "en"
): string {
  return `${locale}::${content.title}::${content.html}`;
}

export interface AutoSaveResult {
  outcome: "saved" | "skipped" | "error" | "stale" | "created";
  postId?: string | null;
  errorMessage?: string;
  isAutoSave: boolean;
}

/**
 * Deterministic single-flight autosave state machine with:
 * - Monotonic sequence counter to discard out-of-order/stale responses
 * - Coalesced re-save queue if a save is triggered while another request is in flight
 * - Single-flight post-creation lock so rapid edits on a new draft never create duplicate posts
 */
export class AutoSaveQueueController {
  private postId: string | null;
  private locale: string;
  private lastSavedHash: string = "";
  private latestSeq: number = 0;
  private inFlightPromise: Promise<AutoSaveResult> | null = null;
  private pendingResave: { isAutoSave: boolean } | null = null;
  private getSnapshot: () => AutoSaveSnapshot;
  private transport: AutoSaveTransport;
  private onStateChange?: (state: {
    status: SaveStatus;
    lastSavedAt?: Date | null;
    postId?: string | null;
  }) => void;

  constructor(params: {
    postId: string | null;
    locale?: string;
    getSnapshot: () => AutoSaveSnapshot;
    transport: AutoSaveTransport;
    onStateChange?: (state: {
      status: SaveStatus;
      lastSavedAt?: Date | null;
      postId?: string | null;
    }) => void;
  }) {
    this.postId = params.postId;
    this.locale = params.locale || "en";
    this.getSnapshot = params.getSnapshot;
    this.transport = params.transport;
    this.onStateChange = params.onStateChange;
  }

  setPostId(postId: string | null) {
    this.postId = postId;
  }

  getPostId(): string | null {
    return this.postId;
  }

  setLocale(locale: string) {
    this.locale = locale || "en";
  }

  resetHash(newHash?: string) {
    if (newHash !== undefined) {
      this.lastSavedHash = newHash;
    } else {
      const snap = this.getSnapshot();
      this.lastSavedHash = computeAutoSaveHash(snap, this.locale);
    }
    this.onStateChange?.({ status: "idle" });
  }

  getLastSavedHash(): string {
    return this.lastSavedHash;
  }

  isInFlight(): boolean {
    return this.inFlightPromise !== null;
  }

  async performSave(isAutoSave: boolean): Promise<AutoSaveResult> {
    if (this.inFlightPromise) {
      // Coalesce concurrent trigger; manual save takes precedence over background auto-save
      this.pendingResave = {
        isAutoSave: this.pendingResave ? this.pendingResave.isAutoSave && isAutoSave : isAutoSave,
      };
      return this.inFlightPromise;
    }

    const executeLoop = async (autoFlag: boolean): Promise<AutoSaveResult> => {
      const snap = this.getSnapshot();
      const currentPostId = this.postId;
      const currentLocale = this.locale;

      // Empty title guard
      if (!snap.title || !snap.title.trim()) {
        return {
          outcome: "skipped",
          postId: currentPostId,
          errorMessage: "Please enter a title before saving.",
          isAutoSave: autoFlag,
        };
      }

      // Skip identical unchanged state on existing posts
      const hash = computeAutoSaveHash(snap, currentLocale);
      if (hash === this.lastSavedHash && currentPostId) {
        return {
          outcome: "skipped",
          postId: currentPostId,
          isAutoSave: autoFlag,
        };
      }

      const seq = ++this.latestSeq;
      this.onStateChange?.({ status: "saving" });

      try {
        if (currentPostId) {
          const res = await this.transport.updatePost({
            postId: currentPostId,
            locale: currentLocale,
            title: snap.title,
            text: snap.text,
            content: snap.html,
            ...(snap.description !== undefined ? { description: snap.description } : {}),
            ...(snap.markdown !== undefined ? { markdown: snap.markdown } : {}),
            ...(snap.contentVersion !== undefined ? { contentVersion: snap.contentVersion } : {}),
            ...(snap.blocks !== undefined ? { blocks: snap.blocks } : {}),
            ...(snap.aiContext !== undefined ? { aiContext: snap.aiContext } : {}),
            ...(snap.hero !== undefined ? { hero: snap.hero } : {}),
            ...(snap.seo !== undefined ? { seo: snap.seo } : {}),
          });

          if (seq !== this.latestSeq) {
            return { outcome: "stale", postId: currentPostId, isAutoSave: autoFlag };
          }

          if (res.success) {
            this.lastSavedHash = hash;
            this.onStateChange?.({ status: "saved", lastSavedAt: new Date() });
            return { outcome: "saved", postId: currentPostId, isAutoSave: autoFlag };
          }

          this.onStateChange?.({ status: "error" });
          return {
            outcome: "error",
            postId: currentPostId,
            errorMessage: res.message || "Error updating post",
            isAutoSave: autoFlag,
          };
        } else {
          const res = await this.transport.createPost({
            title: snap.title,
            locale: currentLocale,
            text: snap.text,
            content: snap.html,
            ...(snap.description !== undefined ? { description: snap.description } : {}),
            ...(snap.markdown !== undefined ? { markdown: snap.markdown } : {}),
            ...(snap.contentVersion !== undefined ? { contentVersion: snap.contentVersion } : {}),
            ...(snap.blocks !== undefined ? { blocks: snap.blocks } : {}),
            ...(snap.aiContext !== undefined ? { aiContext: snap.aiContext } : {}),
            ...(snap.hero !== undefined ? { hero: snap.hero } : {}),
            ...(snap.seo !== undefined ? { seo: snap.seo } : {}),
          });

          if (seq !== this.latestSeq) {
            return { outcome: "stale", postId: res?.data?.post?._id || null, isAutoSave: autoFlag };
          }

          if (res.success && res.data?.post?._id) {
            this.postId = res.data.post._id;
            this.lastSavedHash = hash;
            this.onStateChange?.({
              status: "saved",
              lastSavedAt: new Date(),
              postId: this.postId,
            });
            return {
              outcome: "created",
              postId: this.postId,
              isAutoSave: autoFlag,
            };
          }

          this.onStateChange?.({ status: "error" });
          return {
            outcome: "error",
            postId: null,
            errorMessage: res.message || "Error creating post",
            isAutoSave: autoFlag,
          };
        }
      } catch (err: unknown) {
        if (seq !== this.latestSeq) {
          return { outcome: "stale", postId: this.postId, isAutoSave: autoFlag };
        }
        const message = (err as { message?: string })?.message || "Failed to save post";
        this.onStateChange?.({ status: "error" });
        return {
          outcome: "error",
          postId: currentPostId,
          errorMessage: message,
          isAutoSave: autoFlag,
        };
      }
    };

    this.inFlightPromise = (async () => {
      let lastResult = await executeLoop(isAutoSave);
      while (this.pendingResave) {
        const nextPending = this.pendingResave;
        this.pendingResave = null;
        lastResult = await executeLoop(nextPending.isAutoSave);
      }
      return lastResult;
    })().finally(() => {
      this.inFlightPromise = null;
    });

    return this.inFlightPromise;
  }
}
