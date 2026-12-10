"use client";

// =============================================================================
//  ARTICLE RENDERER
//  src/features/article/components/ArticleRenderer.tsx
//
//  Master renderer that maps ArticleBlock[] → React components.
//
//  Sprint 3.4 Improvements:
//  - Inline HTML markup rendering in paragraphs, headings, and lists.
//  - Responsive image optimization with async decoding and lazy loading.
//  - Accessible heading anchor links with hover/focus state.
//  - Smooth block rhythm and consistent typography.
// =============================================================================

import React from "react";
import "@/styles/editorial.css";
import type { ArticleBlock, ContentVersion } from "../types/article.types";

// ─── Block Component Imports ───────────────────────────────────────────────

import ArticleCallout from "./ArticleCallout";
import ArticleCodeBlock from "./ArticleCodeBlock";
import ArticleComparisonTable from "./ArticleComparisonTable";
import ArticleFAQ from "./ArticleFAQ";
import ArticleCTA from "./ArticleCTA";
import ArticleQuote from "./ArticleQuote";
import { ArticleProductEmbed } from "@/features/shop/components/embed/ArticleProductEmbed";

// ─── Props ────────────────────────────────────────────────────────────────

interface ArticleRendererProps {
  /**
   * Content version discriminator from the post document.
   * - "blocks-v1"    → render blocks[] with typed components
   * - "html-v1"      → render legacy htmlContent with HtmlRenderer
   * - undefined/null → treated as "html-v1" for backwards compatibility
   */
  contentVersion?: ContentVersion | null;

  /**
   * Structured article blocks. Required when contentVersion === "blocks-v1".
   */
  blocks?: ArticleBlock[] | null;

  /**
   * Authoritative TipTap HTML content string (`post.content`).
   * Takes canonical precedence over stale `blocks` when valid rich HTML is present (`S2-INT-04`).
   */
  htmlContent?: string | null;

  /**
   * Optional auxiliary/legacy Markdown content string (`post.markdown`).
   * Used only when neither valid rich HTML nor structured `blocks` exist.
   */
  markdownContent?: string | null;

  /**
   * Whether the parent container uses the dark theme.
   * Forwarded to HtmlRenderer for HTML rendering.
   */
  isDark?: boolean;
}

import {
  renderSanitizedInlineBlockHtml,
  renderSanitizedParagraphBlockHtml,
  sanitizeSafeUrl,
} from "@/lib/security/sanitizeHtml";

// ─── Inline Primitive Renderers ───────────────────────────────────────────

function ArticleParagraph({ content, id }: { content: string; id: string }) {
  const parsedHtml = React.useMemo(() => {
    return renderSanitizedParagraphBlockHtml(content);
  }, [content]);

  return (
    <div
      id={`block-${id}`}
      className="ed-paragraph-block"
      dangerouslySetInnerHTML={{ __html: parsedHtml }}
    />
  );
}

function ArticleHeading({
  level,
  content,
  id,
}: {
  level: 2 | 3;
  content: string;
  id: string;
}) {
  const anchorHref = `#block-${id}`;
  const parsedContent = React.useMemo(() => {
    return renderSanitizedInlineBlockHtml(content);
  }, [content]);

  const cleanLabel = content.replace(/<[^>]*>/g, "").replace(/[#*`_~]/g, "");

  const anchor = (
    <a
      href={anchorHref}
      className="ed-heading-anchor__link"
      aria-label={`Link to section: ${cleanLabel}`}
      tabIndex={0}
    >
      #
    </a>
  );

  const Tag = level === 2 ? "h2" : "h3";

  return (
    <Tag id={`block-${id}`} className="ed-heading-anchor">
      {anchor}
      <span dangerouslySetInnerHTML={{ __html: parsedContent }} />
    </Tag>
  );
}

function ArticleImage({
  block,
}: {
  block: Extract<ArticleBlock, { type: "image" }>;
}) {
  const safeSrc = React.useMemo(() => sanitizeSafeUrl(block.src), [block.src]);
  const captionHtml = React.useMemo(() => {
    return block.caption ? renderSanitizedInlineBlockHtml(block.caption) : null;
  }, [block.caption]);

  if (!safeSrc) {
    return null;
  }

  return (
    <figure id={`block-${block.id}`} className="ed-image">
      <div className="ed-image__wrap">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={safeSrc}
          alt={block.alt || ""}
          width={block.width}
          height={block.height}
          className="ed-image__img"
          loading="lazy"
          decoding="async"
        />
      </div>
      {captionHtml && (
        <figcaption
          className="ed-image__caption"
          dangerouslySetInnerHTML={{ __html: captionHtml }}
        />
      )}
    </figure>
  );
}

function ArticleList({
  block,
}: {
  block: Extract<ArticleBlock, { type: "list" }>;
}) {
  const Tag = block.style === "ordered" ? "ol" : "ul";
  return (
    <Tag id={`block-${block.id}`}>
      {block.items.map((item, i) => (
        <li
          key={i}
          dangerouslySetInnerHTML={{
            __html: renderSanitizedInlineBlockHtml(item),
          }}
        />
      ))}
    </Tag>
  );
}

// ─── Unknown Block Fallback ────────────────────────────────────────────────

function UnknownBlock({ type }: { type: string }) {
  if (process.env.NODE_ENV !== "production") {
    console.warn(`[ArticleRenderer] Unknown block type: "${type}". Block will not render.`);
  }
  return null;
}

// ─── Single Block Dispatcher ──────────────────────────────────────────────

function ArticleBlockItem({ block }: { block: ArticleBlock }) {
  switch (block.type) {
    case "paragraph":
      return <ArticleParagraph content={block.content} id={block.id} />;
    case "heading":
      return <ArticleHeading level={block.level} content={block.content} id={block.id} />;
    case "image":
      return <ArticleImage block={block} />;
    case "code":
      return <ArticleCodeBlock block={block} />;
    case "callout":
      return <ArticleCallout block={block} />;
    case "comparison":
      return <ArticleComparisonTable block={block} />;
    case "faq":
      return <ArticleFAQ block={block} />;
    case "cta":
      return <ArticleCTA block={block} />;
    case "quote":
      return <ArticleQuote block={block} />;
    case "list":
      return <ArticleList block={block} />;
    case "product_card":
      return (
        <ArticleProductEmbed
          productId={block.productId}
          contextualLabel={block.contextualLabel}
          layout={block.layout}
          embedId={block.id}
        />
      );
    default:
      return <UnknownBlock type={(block as ArticleBlock).type} />;
  }
}

import HTMLRenderer from "./HTMLRenderer";
import { resolveCanonicalArticleContent } from "../utils/resolveCanonicalArticleContent";

// ─── Main Renderer ─────────────────────────────────────────────────────────

export default function ArticleRenderer({
  contentVersion,
  blocks,
  htmlContent = "",
  markdownContent = "",
  isDark = false,
}: ArticleRendererProps) {
  const renderPlan = React.useMemo(
    () =>
      resolveCanonicalArticleContent({
        contentVersion,
        blocks,
        htmlContent,
        markdownContent,
      }),
    [contentVersion, blocks, htmlContent, markdownContent]
  );

  // ── Structured Block Branch (only when no authoritative rich HTML is present) ──
  if (renderPlan.mode === "blocks" && renderPlan.blocks && renderPlan.blocks.length > 0) {
    return (
      <article className="article-blocks-renderer" aria-label="Article content">
        {renderPlan.blocks.map((block) => (
          <ArticleBlockItem key={block.id} block={block} />
        ))}
      </article>
    );
  }

  // ── Authoritative Rich HTML / Sanitized Markdown / Empty Branch ───────────
  return <HTMLRenderer html={renderPlan.html} isDark={isDark} />;
}
