"use client";

// =============================================================================
//  TABLE OF CONTENTS
//  src/features/article/components/TableOfContents.tsx
//
//  Renders a navigable list of article headings. Client-only because it
//  requires browser APIs (IntersectionObserver, history, scrollTo).
//
//  Props:
//    items   — Array of TableOfContentsItem produced by buildTableOfContents().
//    variant — "desktop" (sidebar) | "mobile" (accordion). Defaults to "desktop".
//
//  Active heading tracking:
//    IntersectionObserver watches each heading element.
//    The topmost heading that has passed the reading threshold becomes active.
//    rootMargin "-80px 0px -60% 0px" excludes content below the reading midpoint
//    and accounts for a ~80px sticky site header.
//
//  ID contract:
//    Each item.id is "block-{uuid}" — matches ArticleRenderer DOM ids exactly.
//    TOC anchor hrefs are "#block-{uuid}".
//
//  Click behavior:
//    1. preventDefault() — no browser jump
//    2. scrollToHeading() — smooth scroll with header offset
//    3. history.replaceState() — update URL hash without reload
//    4. setActiveId() — update active state immediately
//
//  Hash on load:
//    useEffect reads window.location.hash on mount and scrolls to the target
//    after a short delay to let the layout stabilize.
//
//  Reduced motion:
//    Respects prefers-reduced-motion. When true, scroll behavior is "instant".
//
//  Mobile variant:
//    Wraps items in a <details> element.
//    Clicking a TOC item closes the accordion via ref.current.removeAttribute("open").
// =============================================================================

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlignLeft } from "lucide-react";
import type { TableOfContentsItem } from "../utils/buildTableOfContents";
import { useTranslation } from "@/app/hook/useTranslation";

// ─── Constants ────────────────────────────────────────────────────────────────

/** Height of the sticky site header in pixels. Used for scroll offset. */
const HEADER_OFFSET = 88;

// ─── Props ────────────────────────────────────────────────────────────────────

export interface TableOfContentsProps {
  /** Ordered heading items from buildTableOfContents(). */
  items: TableOfContentsItem[];
  /**
   * "desktop" → plain nav list (used in the sticky sidebar).
   * "mobile"  → wrapped in a <details> accordion.
   */
  variant?: "desktop" | "mobile";
}

// ─── Scroll Helper ────────────────────────────────────────────────────────────

function getReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function scrollToHeading(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;

  const behavior: ScrollBehavior = getReducedMotion() ? "instant" : "smooth";
  const distance = () => el.getBoundingClientRect().top - HEADER_OFFSET - 8;
  window.scrollBy({ top: distance(), behavior });

  // Lazy images that load on the way push the heading further down, so the position is
  // corrected once the page has stopped, unless the reader has taken over.
  const controller = new AbortController();
  const { signal } = controller;
  const stop = () => controller.abort();
  for (const type of ["wheel", "touchstart", "keydown", "pointerdown"]) {
    window.addEventListener(type, stop, { signal, passive: true });
  }
  let lastY = -1;
  let checks = 0;
  const settle = () => {
    if (signal.aborted) return;
    const moving = window.scrollY !== lastY;
    lastY = window.scrollY;
    if (!moving && Math.abs(distance()) > 4) {
      window.scrollBy({ top: distance(), behavior: "instant" });
    }
    if (++checks < 20) window.setTimeout(settle, 150);
    else stop();
  };
  window.setTimeout(settle, 150);
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function TableOfContents({
  items,
  variant = "desktop",
}: TableOfContentsProps) {
  const { t } = useTranslation();
  const [activeId, setActiveId] = useState<string>("");
  const detailsRef = useRef<HTMLDetailsElement>(null);

  const listRef = useRef<HTMLOListElement>(null);

  const idSet = useMemo(() => new Set(items.map((i) => i.id)), [items]);

  // ── Active heading: the last one that has passed under the site header ────

  useEffect(() => {
    if (items.length === 0) return;
    let frame: number | null = null;

    const update = () => {
      frame = null;
      let current = "";
      for (const { id } of items) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (el.getBoundingClientRect().top > HEADER_OFFSET + 40) break;
        current = id;
      }
      setActiveId(current);
    };
    const onScroll = () => {
      frame ??= requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [items]);

  // Keep the active line visible inside a long list, without moving the page
  useEffect(() => {
    const list = listRef.current;
    if (variant !== "desktop" || !list) return;
    if (!activeId) {
      list.scrollTop = 0;
      return;
    }
    const link = list.querySelector<HTMLElement>('[aria-current="true"]');
    if (!link) return;
    const box = list.getBoundingClientRect();
    const line = link.getBoundingClientRect();
    if (line.top < box.top + 24 || line.bottom > box.bottom - 24) {
      list.scrollTop += line.top - box.top - box.height / 2;
    }
  }, [activeId, variant]);

  // ── Hash on mount — scroll to anchor if URL contains a hash ──────────────

  useEffect(() => {
    const hash = window.location.hash.slice(1); // strip leading "#"
    if (hash && idSet.has(hash)) {
      // Short delay so the layout has painted before we measure positions
      const timer = setTimeout(() => {
        scrollToHeading(hash);
        setActiveId(hash);
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [idSet]);

  // ── popstate — browser back/forward hash navigation ───────────────────────

  useEffect(() => {
    function handlePopState() {
      const hash = window.location.hash.slice(1);
      if (hash && idSet.has(hash)) {
        scrollToHeading(hash);
        setActiveId(hash);
      }
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [idSet]);

  // ── Click handler ─────────────────────────────────────────────────────────

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
      e.preventDefault();
      // Close the mobile accordion first: it sits above the heading, so its height
      // would otherwise be part of the measured position
      detailsRef.current?.removeAttribute("open");
      scrollToHeading(id);
      // Update URL hash without triggering a page reload
      history.replaceState(null, "", `#${id}`);
      setActiveId(id);
    },
    []
  );

  // ── Empty state ───────────────────────────────────────────────────────────

  if (items.length === 0) return null;

  // ── TOC item list (shared by both variants) ───────────────────────────────

  const tocList = (
    <ol
      ref={listRef}
      className="ed-toc__list relative min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]"
    >
      {items.map((item) => {
        const isActive = item.id === activeId;
        const isH3 = item.level === 3;

        return (
          <li key={item.id} className="ed-toc__item">
            <a
              href={`#${item.id}`}
              className={`block border-l-2 py-1.5 leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                variant === "mobile" ? "min-h-11 content-center text-sm" : "text-[13px]"
              } ${
                isActive
                  ? "border-primary font-medium text-primary"
                  : "border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground"
              } ${isH3 ? "pl-7" : "pl-4"}`}
              onClick={(e) => handleClick(e, item.id)}
              aria-current={isActive ? "true" : undefined}
            >
              {item.text}
            </a>
          </li>
        );
      })}
    </ol>
  );

  // ── Desktop variant ───────────────────────────────────────────────────────

  if (variant === "desktop") {
    return (
      <nav
        className="ed-toc flex min-h-0 w-full flex-col"
        aria-label={t("component.article.toc", "Table of Contents")}
      >
        <p className="mb-3 text-sm font-semibold text-foreground">
          {t("component.article.toc", "Table of Contents")}
        </p>
        {tocList}
      </nav>
    );
  }

  // ── Mobile variant — <details> accordion ─────────────────────────────────

  return (
    <details
      ref={detailsRef}
      className="ed-toc-accordion"
    >
      <summary className="ed-toc-accordion__trigger cursor-pointer select-none">
        <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <AlignLeft className="size-4 text-primary" aria-hidden="true" />
          {t("component.article.toc", "Table of Contents")}
          <span className="text-xs font-normal text-muted-foreground">
            ({items.length})
          </span>
        </span>
        {/* Chevron icon — CSS handles rotation via details[open] */}
        <svg
          className="ed-toc-accordion__chevron text-muted-foreground"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="ed-toc-accordion__body">
        <nav aria-label={t("component.article.toc", "Table of Contents")}>{tocList}</nav>
      </div>
    </details>
  );
}
