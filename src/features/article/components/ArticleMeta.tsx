// =============================================================================
//  ARTICLE META
//  src/features/article/components/ArticleMeta.tsx
//
//  Presentation-only component. No API calls, no global state, no side effects.
//
//  Renders the editorial article header:
//    1. Category eyebrow  (optional)
//    2. Article title      <h1>
//    3. Description        (optional)
//    4. Author identity    (avatar + name + role)
//    5. Publication meta   (date · updated date · reading time)
//    6. Tags               (optional)
//
//  Design decisions:
//  - Server Component by default — no interactivity needed; no "use client".
//  - All visual styling uses existing .ed-* classes from editorial.css.
//    New classes added in this file's companion CSS block follow the same
//    ed-article-meta__* BEM convention.
//  - Avatar fallback: initials-based SVG — no external service, no new dep.
//  - Dates use <time datetime="..."> for semantics + machine readability.
//  - Color-independent active states (text + underline, not color alone).
//  - Tags omitted when array is absent or empty — no placeholder rendering.
// =============================================================================

import React from "react";
import type { CoverCredit } from "@/lib/utils/postImage";
import Link from "next/link";
import { Calendar, Clock } from "lucide-react";
import { normalizeArticleTags } from "../utils/normalizeArticleTags";
import { fixedBoxSources } from "@/lib/images/responsiveImage";

// ─── Props ────────────────────────────────────────────────────────────────────

export interface ArticleMetaAuthor {
  /** Display name shown beneath the avatar. */
  name: string;
  /** Username for profile linking. */
  username?: string;
  /** Absolute or relative URL to the author avatar image. */
  avatarUrl?: string;
  /** Job title / role shown below the name (e.g. "Software Engineer"). */
  role?: string;
}

export interface ArticleMetaProps {
  /**
   * Category label displayed as an eyebrow above the title.
   */
  category?: string;

  /** The article title. Rendered as <h1>. Required. */
  title: string;

  /** Short description / excerpt shown below the title. */
  description?: string;

  /** Author identity block. Omitted entirely when absent. */
  author?: ArticleMetaAuthor;

  /**
   * ISO 8601 publication date string (e.g. "2026-08-24T15:00:00Z").
   */
  publishedAt?: string;

  /**
   * ISO 8601 date of last update.
   */
  updatedAt?: string;

  /**
   * Final display reading time in minutes.
   */
  readingTimeMinutes?: number;

  /**
   * Optional tag strings shown below the metadata row.
   */
  tags?: unknown;

  /**
   * Featured cover image rendered in high-end editorial frame below author bar.
   */
  coverImage?: {
    url?: string;
    description?: string;
    credit?: CoverCredit | null;
  };

  /**
   * Version action button or pill (e.g. History v1.0).
   */
  versionAction?: React.ReactNode;

  /**
   * Inline actions toolbar (Like, Save, Comment, Share).
   */
  actions?: React.ReactNode;

  /**
   * Active locale ("en" | "vi"). Defaults to "en".
   */
  locale?: "en" | "vi";
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Format an ISO timestamp to a human-readable date string. */
function formatDate(iso: string, locale: "en" | "vi" = "en"): string {
  try {
    const localeString = locale === "vi" ? "vi-VN" : "en-US";
    return new Date(iso).toLocaleDateString(localeString, {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

/** Check if image caption is a generic placeholder like "Uploaded Image". */
function isGenericCaption(desc?: string): boolean {
  if (!desc) return true;
  const lower = desc.trim().toLowerCase();
  return (
    lower === "uploaded image" ||
    lower === "image" ||
    lower === "untitled" ||
    lower === "null" ||
    lower === "undefined"
  );
}

/**
 * Generates a simple initials-based avatar as an inline SVG data URI.
 */
function getInitialsAvatar(name: string): string {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const hue = ((name.charCodeAt(0) ?? 65) * 37) % 360;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44">
  <circle cx="22" cy="22" r="22" fill="hsl(${hue},55%,48%)"/>
  <text x="22" y="28" text-anchor="middle" font-size="16" font-family="system-ui,sans-serif" font-weight="600" fill="white">${initials}</text>
</svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function ArticleMeta({
  category,
  title,
  description,
  author,
  publishedAt,
  updatedAt,
  readingTimeMinutes,
  tags,
  coverImage,
  versionAction,
  actions,
  locale = "en",
}: ArticleMetaProps) {
  const displayTags = normalizeArticleTags(tags);
  // The editor uses the title as alt text, which is not worth repeating as a caption
  const caption = coverImage?.description?.trim();
  const coverCaption = caption && caption !== title.trim() && !isGenericCaption(caption) ? caption : null;
  const credit = coverImage?.credit;
  const creditName = credit?.author || credit?.license || (locale === "vi" ? "Nguồn" : "Source");

  return (
    <header className="ed-article-meta">
      {/* ── 1. Eyebrow Metadata Row ────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3.5 text-xs text-muted-foreground mb-4">
        {category && (
          <span
            className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary"
            aria-label={`Category: ${category}`}
          >
            {category}
          </span>
        )}

        {publishedAt && (
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Calendar size={13} className="text-muted-foreground/80 shrink-0" />
            <time dateTime={publishedAt}>{formatDate(publishedAt, locale)}</time>
          </span>
        )}

        {readingTimeMinutes !== undefined && (
          <>
            <span
              className="inline-flex items-center gap-1.5 font-medium"
              aria-label={locale === "vi" ? `Thời gian đọc ước tính: ${readingTimeMinutes} phút` : `Estimated reading time: ${readingTimeMinutes} minutes`}
            >
              <Clock size={13} className="text-muted-foreground/80 shrink-0" />
              {readingTimeMinutes} {locale === "vi" ? "phút đọc" : "min read"}
            </span>
          </>
        )}

        {versionAction && (
          <>
            <div className="inline-flex items-center">{versionAction}</div>
          </>
        )}
      </div>

      {/* ── 2. Article Title ────────────────────────────────────────────────── */}
      <h1 className="mb-4 max-w-4xl text-balance text-3xl font-extrabold leading-[1.18] tracking-tight text-foreground wrap-break-word sm:text-4xl md:text-5xl">
        {title}
      </h1>

      {/* ── 3. Description / Excerpt ────────────────────────────────────────── */}
      {description && (
        <p className="text-base sm:text-lg md:text-xl text-muted-foreground leading-relaxed max-w-3xl mb-6">
          {description}
        </p>
      )}

      {/* ── 4. Author Identity & Inline Actions Toolbar ──────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 py-4 border-y border-border mb-8">
        {author && (
          <Link
            href={`/profile/${author.username || author.name}`}
            className="flex items-center gap-3 group hover:opacity-90 transition-opacity cursor-pointer"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={author.avatarUrl ?? getInitialsAvatar(author.name)}
              alt={author.avatarUrl ? `${author.name}'s avatar` : ""}
              aria-hidden={!author.avatarUrl}
              className="w-11 h-11 rounded-full object-cover ring-2 ring-border/60 group-hover:ring-primary shrink-0 shadow-xs transition-all"
              width={44}
              height={44}
              loading="eager"
            />
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors leading-snug">
                {author.name}
              </span>
              {author.role && (
                <span className="text-xs text-muted-foreground leading-tight">
                  {author.role}
                </span>
              )}
            </div>
          </Link>
        )}

        {actions && <div className="flex items-center flex-wrap gap-2">{actions}</div>}
      </div>

      {/* ── 5. Featured Cover Image ──────────────────────────────────────────── */}
      {coverImage?.url && (
        <div className="mb-8">
          <div className="relative w-full aspect-[16/9] overflow-hidden rounded-xl border border-border/60">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              {...fixedBoxSources(coverImage.url, "(max-width: 1100px) 100vw, 1060px")}
              src={coverImage.url}
              alt={title}
              className="w-full h-full object-cover"
              loading="eager"
            />
          </div>
          {coverCaption && (
            <p className="text-xs text-muted-foreground text-center italic mt-2.5">{coverCaption}</p>
          )}
          {credit && (
            <p className="text-xs text-muted-foreground text-center mt-2.5">
              {locale === "vi" ? "Ảnh: " : "Photo: "}
              {credit.attributionUrl ? (
                <a
                  href={credit.attributionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 hover:text-foreground focus-visible:ring-2 rounded-sm"
                >
                  {creditName}
                </a>
              ) : (
                creditName
              )}
              {credit.author && credit.license && ` · ${credit.license}`}
            </p>
          )}
        </div>
      )}

      {/* ── 6. Tags ─────────────────────────────────────────────────────────── */}
      {displayTags.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label={locale === "vi" ? "Thẻ" : "Tags"}>
          {displayTags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-muted text-muted-foreground"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}
    </header>
  );
}
