// =============================================================================
//  BUILD TABLE OF CONTENTS
//  src/features/article/utils/buildTableOfContents.ts
//
//  Extracts H2/H3 heading blocks from ArticleBlock[] and produces a normalized
//  list of TOC items whose IDs exactly match the rendered DOM ids produced by
//  ArticleRenderer's ArticleHeading component.
//
//  ID CONTRACT (critical — must stay in sync with ArticleRenderer):
//  ─────────────────────────────────────────────────────────────────
//  ArticleRenderer renders heading DOM elements with:
//    id="block-{block.id}"
//
//  This utility produces TOC item ids that are the SAME string:
//    id = "block-" + block.id        (e.g. "block-a3f2…")
//
//  The `text` field is used only for display; slugification is NOT used
//  for id generation because the heading's DOM id is already stable (UUID).
//
//  Duplicate label handling:
//  ─────────────────────────
//  Because ids come from UUIDs they are inherently unique.
//  The displayText is deduplicated only for the `text` field (no impact on ids).
//
//  Usage:
//    import { buildTableOfContents } from "@/features/article/utils/buildTableOfContents";
//    const tocItems = buildTableOfContents(blocks);
// =============================================================================

import type { ArticleBlock } from "../types/article.types.ts";
import {
  resolveCanonicalArticleContent,
  type CanonicalArticleContentInput,
} from "./resolveCanonicalArticleContent.ts";

function slugifyHtmlHeadingForToc(text: string, index: number = 0): string {
  if (!text) return `heading-${index}`;
  const cleanText = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
  return cleanText ? `heading-${cleanText}` : `heading-${index}`;
}

// ─── Public Types ─────────────────────────────────────────────────────────────

/**
 * A single item in the Table of Contents.
 *
 * `id` matches the DOM element id rendered by ArticleRenderer for heading blocks:
 *   DOM element: <h2 id="block-{block.id}">
 *   This field:  id = "block-{block.id}"
 */
export interface TableOfContentsItem {
  /** DOM id of the target heading element. Format: "block-{uuid}" */
  id: string;
  /** Human-readable heading text. */
  text: string;
  /** 2 = H2 (major section), 3 = H3 (sub-section). H1 is never included. */
  level: 2 | 3;
}

// ─── Utility ──────────────────────────────────────────────────────────────────

/**
 * Extracts H2 and H3 heading blocks from an ArticleBlock array and returns
 * an ordered array of TableOfContentsItems.
 *
 * Returns an empty array if:
 * - blocks is null/undefined/empty
 * - blocks contains no heading blocks
 * - all heading blocks are level 1 (H1 is excluded by design)
 *
 * @param blocks - The ArticleBlock array from a blocks-v1 post.
 */
export function buildTableOfContents(
  blocks: ArticleBlock[] | null | undefined
): TableOfContentsItem[] {
  if (!blocks || blocks.length === 0) return [];

  const items: TableOfContentsItem[] = [];

  for (const block of blocks) {
    if (block.type !== "heading") continue;
    // Only H2 and H3; H1 is reserved for the article title
    if (block.level !== 2 && block.level !== 3) continue;

    // Clean leading markdown hash artifacts and excessive whitespace
    let cleanText = (block.content || "").replace(/^#+\s*/, "").trim();
    if (!cleanText) continue;

    // Defensive guard: truncate excessively long headings to prevent TOC overflow
    if (cleanText.length > 120) {
      cleanText = cleanText.slice(0, 117).trim() + "…";
    }

    items.push({
      // ID must match the rendered DOM id: ArticleRenderer uses `id="block-${block.id}"`
      id: `block-${block.id}`,
      text: cleanText,
      level: block.level,
    });
  }

  return items;
}

/**
 * Extracts H2/H3 Table of Contents items from sanitized HTML so anchor IDs
 * match `HtmlRenderer` (`buildSanitizedHtmlSegments(..., slugifyHeading)`) 1:1.
 */
export function buildTableOfContentsFromHtml(html: string): TableOfContentsItem[] {
  if (!html || !html.trim()) return [];

  const items: TableOfContentsItem[] = [];
  let headingCount = 0;
  const headingRegex = /<(h[1-6])([^>]*)>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;

  while ((match = headingRegex.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const attrs = match[2] || "";
    const innerHtml = match[3] || "";

    const existingIdMatch = attrs.match(/\bid=["']([^"']+)["']/i);
    const plainText = innerHtml
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .trim();

    const resolvedId = existingIdMatch
      ? existingIdMatch[1]
      : slugifyHtmlHeadingForToc(plainText, headingCount++).replace(/[^A-Za-z0-9_-]/g, "");

    if ((tag === "h2" || tag === "h3") && plainText) {
      const displayText =
        plainText.length > 120 ? `${plainText.slice(0, 117).trim()}…` : plainText;
      items.push({
        id: resolvedId || `section-${headingCount}`,
        text: displayText,
        level: tag === "h2" ? 2 : 3,
      });
    }
  }

  return items;
}

/**
 * Canonical TOC builder aligned with `resolveCanonicalArticleContent` (`S2-INT-04`):
 * - Uses sanitized HTML headings when HTML (or Markdown) is the active render source.
 * - Uses `ArticleBlock[]` headings only when structured blocks are the active render source.
 */
export function buildCanonicalTableOfContents(
  input: CanonicalArticleContentInput | null | undefined
): TableOfContentsItem[] {
  const plan = resolveCanonicalArticleContent(input);
  if (plan.mode === "blocks" && plan.blocks) {
    return buildTableOfContents(plan.blocks);
  }
  if (plan.mode === "html" && plan.html) {
    return buildTableOfContentsFromHtml(plan.html);
  }
  return [];
}
