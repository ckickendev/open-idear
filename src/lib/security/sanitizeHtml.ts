// =============================================================================
//  CENTRALIZED HTML & URL SANITIZATION BOUNDARY (S2-INT-01)
//  src/lib/security/sanitizeHtml.ts
//
//  Defense-in-depth AST-based HTML sanitization powered by `sanitize-html`.
//  Zero `@/` path aliases or browser-only globals so Next.js 15 SSR, Client
//  Components, and Node `--experimental-strip-types` security tests run the
//  exact same rendering pipeline.
// =============================================================================

import sanitizeHtmlLib from "sanitize-html";
import { marked } from "marked";
import { headingHtmlToText } from "../utils/slugifyHeading.ts";
import { sanitizeSafeUrl } from "./safeUrl.ts";
import { articleImageSources, type ArticleImageSize } from "../images/responsiveImage.ts";

export { sanitizeSafeUrl };

const ALLOWED_TIPTAP_NODE_TYPES = new Set([
  "image-placeholder",
  "product-card",
  "product-embed",
]);

/** Same sizes as open-idear-be/utils/articleContract.js. No value means full width. */
const ALLOWED_IMAGE_SIZES = new Set(["small", "medium"]);

const SAFE_COLOR_REGEX =
  /^(?:#[0-9a-fA-F]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(?:0|1|0?\.\d+)\s*\)|hsl\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*\)|[a-zA-Z]{3,20})$/;

const SAFE_TEXT_ALIGN_REGEX = /^(?:left|right|center|justify)$/;

const COMMON_GLOBAL_ATTRS = [
  "id",
  "class",
  "title",
  "dir",
  "lang",
  "role",
  "aria-label",
  "aria-hidden",
];

const ARTICLE_SANITIZE_OPTIONS: sanitizeHtmlLib.IOptions = {
  allowedTags: [
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "p",
    "br",
    "hr",
    "div",
    "span",
    "figure",
    "figcaption",
    "details",
    "summary",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "del",
    "mark",
    "sub",
    "sup",
    "small",
    "kbd",
    "code",
    "pre",
    "blockquote",
    "ul",
    "ol",
    "li",
    "a",
    "img",
    "table",
    "thead",
    "tbody",
    "tfoot",
    "tr",
    "th",
    "td",
    "caption",
    "colgroup",
    "col",
  ],
  disallowedTagsMode: "discard",
  allowedAttributes: {
    "*": COMMON_GLOBAL_ATTRS,
    h1: [...COMMON_GLOBAL_ATTRS, "style"],
    h2: [...COMMON_GLOBAL_ATTRS, "style"],
    h3: [...COMMON_GLOBAL_ATTRS, "style"],
    h4: [...COMMON_GLOBAL_ATTRS, "style"],
    h5: [...COMMON_GLOBAL_ATTRS, "style"],
    h6: [...COMMON_GLOBAL_ATTRS, "style"],
    p: [...COMMON_GLOBAL_ATTRS, "style"],
    span: [...COMMON_GLOBAL_ATTRS, "style"],
    a: [...COMMON_GLOBAL_ATTRS, "href", "target", "rel"],
    img: [
      ...COMMON_GLOBAL_ATTRS,
      "src",
      "alt",
      "width",
      "height",
      "loading",
      "decoding",
      "data-media-id",
      "data-attribution-url",
      "data-provider",
      "data-caption",
      "data-size",
      "data-unsafe-remove",
    ],
    ol: [...COMMON_GLOBAL_ATTRS, "start", "type", "reversed"],
    code: [...COMMON_GLOBAL_ATTRS, "data-language"],
    pre: [...COMMON_GLOBAL_ATTRS, "data-language"],
    th: [...COMMON_GLOBAL_ATTRS, "colspan", "rowspan", "scope", "align", "style"],
    td: [...COMMON_GLOBAL_ATTRS, "colspan", "rowspan", "scope", "align", "style"],
    col: [...COMMON_GLOBAL_ATTRS, "span", "width"],
    colgroup: [...COMMON_GLOBAL_ATTRS, "span", "width"],
    details: [...COMMON_GLOBAL_ATTRS, "open"],
    div: [
      ...COMMON_GLOBAL_ATTRS,
      "style",
      "data-type",
      // ImagePlaceholderExtension attributes
      "data-id",
      "data-heading",
      "data-search-query",
      "data-image-prompt",
      "data-alt",
      "data-position",
      "data-visual-type",
      "data-confidence",
      "data-reason",
      "data-recommended-action",
      // ProductEmbedExtension attributes
      "data-product-id",
      "data-contextual-label",
      "data-layout",
      "data-embed-id",
    ],
  },
  allowedStyles: {
    "*": {
      color: [SAFE_COLOR_REGEX],
      "text-align": [SAFE_TEXT_ALIGN_REGEX],
    },
  },
  allowedSchemes: ["http", "https"],
  allowedSchemesAppliedToAttributes: ["href", "src"],
  allowProtocolRelative: false,
  enforceHtmlBoundary: true,
  transformTags: {
    a: (_tagName, attribs) => {
      const nextAttribs: Record<string, string> = { ...attribs };
      const safeHref = sanitizeSafeUrl(attribs.href, { allowHashAnchor: true });
      if (safeHref) {
        nextAttribs.href = safeHref;
      } else {
        delete nextAttribs.href;
      }

      if (nextAttribs.target && nextAttribs.target !== "_blank" && nextAttribs.target !== "_self") {
        delete nextAttribs.target;
      }

      if (
        nextAttribs.target === "_blank" ||
        (safeHref && /^https?:\/\//i.test(safeHref))
      ) {
        nextAttribs.rel = "noopener noreferrer";
      }

      return { tagName: "a", attribs: nextAttribs };
    },
    img: (_tagName, attribs) => {
      const nextAttribs: Record<string, string> = { ...attribs };
      delete nextAttribs["data-unsafe-remove"];
      const safeSrc = sanitizeSafeUrl(attribs.src, { allowHashAnchor: false });
      if (!safeSrc) {
        return {
          tagName: "img",
          attribs: { "data-unsafe-remove": "1" },
        };
      }
      nextAttribs.src = safeSrc;
      const safeCredit = sanitizeSafeUrl(attribs["data-attribution-url"]);
      if (safeCredit) {
        nextAttribs["data-attribution-url"] = safeCredit;
      } else {
        delete nextAttribs["data-attribution-url"];
      }
      if (!ALLOWED_IMAGE_SIZES.has(attribs["data-size"])) {
        delete nextAttribs["data-size"];
      }
      return { tagName: "img", attribs: nextAttribs };
    },
    div: (_tagName, attribs) => {
      const nextAttribs: Record<string, string> = { ...attribs };
      const dataType = nextAttribs["data-type"];
      if (!dataType || !ALLOWED_TIPTAP_NODE_TYPES.has(dataType)) {
        for (const key of Object.keys(nextAttribs)) {
          if (key.startsWith("data-")) {
            delete nextAttribs[key];
          }
        }
      }
      return { tagName: "div", attribs: nextAttribs };
    },
  },
  exclusiveFilter: (frame) => {
    if (frame.tag === "img" && frame.attribs["data-unsafe-remove"] === "1") {
      return true;
    }
    return false;
  },
};

const INLINE_SANITIZE_OPTIONS: sanitizeHtmlLib.IOptions = {
  ...ARTICLE_SANITIZE_OPTIONS,
  allowedTags: [
    "span",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "del",
    "mark",
    "sub",
    "sup",
    "small",
    "kbd",
    "code",
    "a",
    "br",
  ],
};

/**
 * Sanitizes full article / TipTap / version HTML before rendering.
 * Preserves headings, paragraphs, formatting, lists, links, images, tables,
 * blockquotes, code blocks, and supported custom TipTap atomic NodeViews,
 * while stripping scripts, event handlers, active embeds, SVG/math XSS,
 * unsafe styles, and dangerous URL protocols.
 */
export function sanitizeArticleHtml(dirtyHtml: unknown): string {
  if (typeof dirtyHtml !== "string" || !dirtyHtml.trim()) {
    return "";
  }
  return sanitizeHtmlLib(dirtyHtml, ARTICLE_SANITIZE_OPTIONS);
}

/**
 * Sanitizes inline HTML fragments (headings, list items, image captions).
 */
export function sanitizeInlineHtml(dirtyHtml: unknown): string {
  if (typeof dirtyHtml !== "string" || !dirtyHtml.trim()) {
    return "";
  }
  return sanitizeHtmlLib(dirtyHtml, INLINE_SANITIZE_OPTIONS);
}

// ─── Shared Pure Rendering Pipelines (Used by Components & Security Tests) ──

export interface SanitizedHtmlSegment {
  type: "html" | "product-embed";
  content?: string;
  productId?: string;
  contextualLabel?: string;
  layout?: "card" | "compact";
  embedId?: string;
}

function defaultSlugifyHeading(text: string, fallbackIndex: number): string {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
  return base ? `${base}-${fallbackIndex}` : `section-${fallbackIndex}`;
}

const CREDIT_PARAGRAPH_REGEX =
  /^\s*<p[^>]*>\s*(?:<em>)?\s*(?:photo by|image by|taken by|source:|nguồn:)/i;

/**
 * Lets images load late, and lets phones pick a smaller copy. The input must
 * already be sanitized. `src` stays the original, which the lightbox shows.
 */
export function addResponsiveSources(sanitizedHtml: string): string {
  return sanitizedHtml.replace(/<img\b[^>]*>/gi, (img: string) => {
    const attr = (name: string) => img.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1] || "";
    const sources = articleImageSources(
      attr("src").replace(/&amp;/g, "&"),
      /^\d+$/.test(attr("width")) && attr("height") ? Number(attr("width")) : undefined,
      (attr("data-size") || null) as ArticleImageSize,
    );
    const added = [
      attr("loading") ? "" : 'loading="lazy"',
      attr("decoding") ? "" : 'decoding="async"',
      sources ? `srcset="${sources.srcSet.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"` : "",
      sources?.sizes ? `sizes="${sources.sizes}"` : "",
    ].filter(Boolean);
    return added.length ? img.replace(/^<img/i, `<img ${added.join(" ")}`) : img;
  });
}

/**
 * Turns article images that carry a caption, a credit or a size into a `<figure>`.
 * The input must already be sanitized: attribute values are escaped there, so
 * they can be reused as text. Other images are left as they are.
 */
export function promoteImagesToFigures(sanitizedHtml: string): string {
  return sanitizedHtml.replace(
    /<p>\s*(<img\b[^>]*>)\s*<\/p>|<img\b[^>]*>/gi,
    (match: string, imgInParagraph: string | undefined, offset: number, whole: string) => {
      const img = imgInParagraph || match;
      const attr = (name: string) =>
        (img.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1] || "").trim();

      const caption = attr("data-caption");
      const size = attr("data-size");
      const creditUrl = attr("data-attribution-url");
      const title = attr("title");
      const provider = attr("data-provider");

      let credit = "";
      if (/^(?:photo|image) by /i.test(title)) credit = title;
      else if (creditUrl) credit = provider ? `Source: ${provider}` : "Source";

      // Older articles hold the credit as text, in the caption or the next paragraph
      if (
        credit &&
        (caption.toLowerCase().includes(credit.toLowerCase()) ||
          CREDIT_PARAGRAPH_REGEX.test(whole.slice(offset + match.length, offset + match.length + 200)))
      ) {
        credit = "";
      }

      if (!caption && !credit && !size) return match;

      const creditHtml = credit
        ? `<span class="article-figure__credit">${
            creditUrl
              ? `<a href="${creditUrl}" target="_blank" rel="noopener noreferrer">${credit}</a>`
              : credit
          }</span>`
        : "";
      const captionHtml =
        caption || creditHtml
          ? `<figcaption>${[caption, creditHtml].filter(Boolean).join(" ")}</figcaption>`
          : "";
      const sizeClass = size ? ` article-figure--${size}` : "";
      return `<figure class="article-figure${sizeClass}">${img}${captionHtml}</figure>`;
    }
  );
}

/**
 * Canonical rendering pipeline for `HtmlRenderer` / `HTMLRenderer`:
 * 1. Sanitizes untrusted stored HTML once via `sanitizeArticleHtml`.
 * 2. Wraps `<table>` in `.responsive-table-wrapper`.
 * 3. Injects safe heading anchor IDs.
 * 4. Splits validated `product-card` / `product-embed` segments.
 */
export function buildSanitizedHtmlSegments(
  rawHtml: string,
  slugifyFn: (text: string, index: number) => string = defaultSlugifyHeading
): SanitizedHtmlSegment[] {
  const sanitized = sanitizeArticleHtml(rawHtml);
  if (!sanitized) {
    return [
      {
        type: "html",
        content: "<p class='text-gray-400 italic'>No content written yet.</p>",
      },
    ];
  }

  let parsed = sanitized.replace(
    /<table([^>]*)>([\s\S]*?)<\/table>/g,
    '<div class="responsive-table-wrapper"><table class="preview-table"$1>$2</table></div>'
  );
  parsed = promoteImagesToFigures(addResponsiveSources(parsed));

  let headingCount = 0;
  parsed = parsed.replace(
    /<(h[1-6])([^>]*)>([\s\S]*?)<\/\1>/gi,
    (match, tag, attrs, innerText) => {
      if (/\bid=["']/i.test(attrs)) {
        return match;
      }
      const cleanText = headingHtmlToText(innerText);
      const safeId = slugifyFn(cleanText, headingCount++).replace(/[^A-Za-z0-9_-]/g, "");
      return `<${tag}${attrs} id="${safeId || `section-${headingCount}`}">${innerText}</${tag}>`;
    }
  );

  const embedRegex =
    /<div\s+[^>]*data-type=["'](?:product-card|product-embed)["'][^>]*>(?:<\/div>)?/gi;
  const segments: SanitizedHtmlSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = embedRegex.exec(parsed)) !== null) {
    if (match.index > lastIndex) {
      const textBefore = parsed.substring(lastIndex, match.index);
      if (textBefore.trim()) {
        segments.push({ type: "html", content: textBefore });
      }
    }

    const tagStr = match[0];
    const idMatch =
      tagStr.match(/data-product-id=["']([^"']*)["']/i) ||
      tagStr.match(/data-id=["']([^"']*)["']/i);
    const labelMatch = tagStr.match(/data-contextual-label=["']([^"']*)["']/i);
    const layoutMatch = tagStr.match(/data-layout=["']([^"']*)["']/i);
    const embedIdMatch = tagStr.match(/data-embed-id=["']([^"']*)["']/i);

    const productId = idMatch ? idMatch[1] : "";
    if (productId) {
      const rawLayout = layoutMatch?.[1];
      segments.push({
        type: "product-embed",
        productId,
        contextualLabel: labelMatch ? labelMatch[1] : undefined,
        layout: rawLayout === "compact" ? "compact" : "card",
        embedId: embedIdMatch ? embedIdMatch[1] : undefined,
      });
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < parsed.length) {
    const remaining = parsed.substring(lastIndex);
    if (remaining.trim()) {
      segments.push({ type: "html", content: remaining });
    }
  }

  return segments.length > 0 ? segments : [{ type: "html", content: parsed }];
}

function promoteStandaloneImagesToFigures(htmlStr: string): string {
  if (!htmlStr) return "";

  let html = htmlStr.replace(
    /<p>\s*(<img[^>]+>)\s*(?:<br\s*\/?>)?\s*(?:<em>(.*?)<\/em>)?\s*<\/p>/gi,
    (_match, imgTag: string, caption?: string) => {
      let enhancedImg = imgTag;
      if (!enhancedImg.includes("class=")) {
        enhancedImg = enhancedImg.replace(
          "<img",
          '<img class="ed-image__img" loading="lazy" decoding="async"'
        );
      }
      return `<figure class="ed-image my-8"><div class="ed-image__wrap">${enhancedImg}</div>${
        caption ? `<figcaption class="ed-image__caption">${caption}</figcaption>` : ""
      }</figure>`;
    }
  );

  html = html.replace(
    /<p>\s*(<img[^>]+>)\s*<\/p>/gi,
    (_match, imgTag: string) => {
      let enhancedImg = imgTag;
      if (!enhancedImg.includes("class=")) {
        enhancedImg = enhancedImg.replace(
          "<img",
          '<img class="ed-image__img" loading="lazy" decoding="async"'
        );
      }
      return `<figure class="ed-image my-8"><div class="ed-image__wrap">${enhancedImg}</div></figure>`;
    }
  );

  return html;
}

/**
 * Renders and sanitizes a `blocks-v1` paragraph block (`ArticleRenderer`).
 */
export function renderSanitizedParagraphBlockHtml(markdownOrHtml: string): string {
  if (!markdownOrHtml || !markdownOrHtml.trim()) return "";
  const rawHtml = marked.parse(markdownOrHtml, { async: false, breaks: true, gfm: true }) as string;
  const sanitized = sanitizeArticleHtml(rawHtml);
  return promoteStandaloneImagesToFigures(sanitized);
}

/**
 * Renders and sanitizes an inline Markdown/HTML string (`ArticleRenderer` headings, lists, captions).
 */
export function renderSanitizedInlineBlockHtml(markdownOrHtml: string): string {
  if (!markdownOrHtml || !markdownOrHtml.trim()) return "";
  const rawInline = marked.parseInline(markdownOrHtml, { async: false, breaks: true, gfm: true }) as string;
  return sanitizeInlineHtml(rawInline);
}

/**
 * Renders and sanitizes a version snapshot preview (`VersionDiffViewer`).
 * If the snapshot is plain Markdown (not HTML), parses via `marked` first and then sanitizes.
 */
export function renderSanitizedVersionPreviewHtml(snapshotContent: string): string {
  if (!snapshotContent || !snapshotContent.trim()) return "";
  const isBlockHtmlDocument =
    /^\s*<(?:p|h[1-6]|div|ul|ol|table|blockquote|pre|figure|details|hr)\b/i.test(
      snapshotContent
    );
  const rawHtml = isBlockHtmlDocument
    ? snapshotContent
    : (marked.parse(snapshotContent, { async: false, breaks: true, gfm: true }) as string);
  return sanitizeArticleHtml(rawHtml);
}
