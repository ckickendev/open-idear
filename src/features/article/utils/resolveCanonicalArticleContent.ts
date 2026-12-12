// =============================================================================
//  CANONICAL ARTICLE CONTENT RESOLUTION (S2-INT-04)
//  src/features/article/utils/resolveCanonicalArticleContent.ts
//
//  Single source of truth for resolving which article representation to render
//  across Public Article Reader (/post/[slug], /vi/post/[slug]), Version Snapshot
//  Reader (/post/[slug]/version/[version]), Table of Contents, and Draft Preview.
//
//  Precedence Contract:
//    1. Authoritative Rich HTML (`htmlContent` / `post.content`) — when valid,
//       rich HTML survives centralized P0 sanitization (`sanitizeArticleHtml`)
//       with meaningful visible text or rich media/table/NodeView elements.
//       Takes precedence even when `contentVersion === "blocks-v1"` so human
//       TipTap edits are never shadowed by stale initial AI blocks.
//    2. Legacy Structured Blocks (`blocks`) — when no valid rich HTML exists
//       and `blocks` contains at least one valid typed `ArticleBlock`.
//    3. Legacy Markdown (`markdownContent`, or non-HTML Markdown stored in
//       `htmlContent`) — parsed via `marked` and sanitized through the existing
//       centralized P0 `sanitizeArticleHtml` pipeline.
//    4. Empty Fallback — returns `{ mode: "empty", html: "", blocks: null }`.
//
//  Invariant: `html` and `blocks` are mutually exclusive in the returned plan
//  so HTML and blocks can NEVER be rendered together.
// =============================================================================

import type { ArticleBlock, ContentVersion } from "../types/article.types.ts";
import {
  sanitizeArticleHtml,
  renderSanitizedParagraphBlockHtml,
} from "../../../lib/security/sanitizeHtml.ts";
import {
  isRichHtmlContent,
  stripHtmlToPlainText,
} from "../../editor/utils/studioHandoff.ts";

export interface CanonicalArticleContentInput {
  contentVersion?: ContentVersion | string | null;
  htmlContent?: string | null;
  markdownContent?: string | null;
  blocks?: ArticleBlock[] | null;
}

export interface CanonicalArticleRenderPlan {
  readonly mode: "html" | "blocks" | "empty";
  readonly source: "html" | "blocks" | "markdown" | "empty";
  readonly html: string;
  readonly blocks: ArticleBlock[] | null;
}

const MEANINGFUL_NON_TEXT_ELEMENT_REGEX = /<(?:img|table|hr)\b/i;
const MEANINGFUL_NODEVIEW_REGEX =
  /data-type=["'](?:image-placeholder|product-card|product-embed)["']/i;

/**
 * Checks whether an ALREADY-SANITIZED HTML string contains meaningful renderable
 * article content (visible text, safe images, tables, horizontal rules, or
 * supported TipTap custom NodeViews) rather than an empty `<p></p>` stub or
 * stripped-out XSS payload.
 */
export function hasMeaningfulSanitizedHtml(sanitizedHtml: string): boolean {
  if (!sanitizedHtml || !sanitizedHtml.trim()) {
    return false;
  }
  if (stripHtmlToPlainText(sanitizedHtml).length > 0) {
    return true;
  }
  if (MEANINGFUL_NON_TEXT_ELEMENT_REGEX.test(sanitizedHtml)) {
    return true;
  }
  if (MEANINGFUL_NODEVIEW_REGEX.test(sanitizedHtml)) {
    return true;
  }
  return false;
}

/**
 * Resolves the authoritative rendering plan for an article or version snapshot.
 * Reuses the centralized P0 HTML sanitizer (`sanitizeArticleHtml`) without
 * mutating database documents or introducing a second sanitizer.
 */
export function resolveCanonicalArticleContent(
  input: CanonicalArticleContentInput | null | undefined
): CanonicalArticleRenderPlan {
  if (!input || typeof input !== "object") {
    return { mode: "empty", source: "empty", html: "", blocks: null };
  }

  const rawHtml = typeof input.htmlContent === "string" ? input.htmlContent : "";
  const rawMarkdown =
    typeof input.markdownContent === "string" ? input.markdownContent : "";

  // 1. Authoritative Rich HTML (`post.content` from TipTap / HTML editor)
  if (rawHtml.trim() && isRichHtmlContent(rawHtml)) {
    const sanitizedHtml = sanitizeArticleHtml(rawHtml);
    if (hasMeaningfulSanitizedHtml(sanitizedHtml)) {
      return {
        mode: "html",
        source: "html",
        html: sanitizedHtml,
        blocks: null,
      };
    }
  }

  // 2. Legacy Structured Blocks (`blocks-v1` posts without valid rich HTML)
  const validBlocks = Array.isArray(input.blocks)
    ? input.blocks.filter(
        (b): b is ArticleBlock =>
          Boolean(
            b &&
              typeof b === "object" &&
              typeof (b as ArticleBlock).type === "string"
          )
      )
    : [];

  if (validBlocks.length > 0) {
    return {
      mode: "blocks",
      source: "blocks",
      html: "",
      blocks: validBlocks,
    };
  }

  // 3. Legacy Markdown (`post.markdown`, or non-HTML Markdown/plain text in `post.content`)
  const markdownCandidate = rawMarkdown.trim()
    ? rawMarkdown
    : rawHtml.trim() && !isRichHtmlContent(rawHtml)
      ? rawHtml
      : "";

  if (markdownCandidate) {
    const sanitizedMarkdownHtml =
      renderSanitizedParagraphBlockHtml(markdownCandidate);
    if (hasMeaningfulSanitizedHtml(sanitizedMarkdownHtml)) {
      return {
        mode: "html",
        source: "markdown",
        html: sanitizedMarkdownHtml,
        blocks: null,
      };
    }
  }

  // 4. Safe Empty Fallback
  return {
    mode: "empty",
    source: "empty",
    html: "",
    blocks: null,
  };
}
