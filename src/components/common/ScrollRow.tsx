"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import SectionHeader, { type SectionHeaderProps } from "./SectionHeader";

const arrowClass =
  "hidden size-9 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-accent disabled:cursor-default disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex";

/**
 * A titled row of cards that scrolls sideways. The arrows show only when there is
 * more to see, and nothing moves on its own.
 */
export default function ScrollRow({ children, ...header }: Omit<SectionHeaderProps, "children"> & {
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const rowRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const row = rowRef.current;
    if (!row) return;
    const start = row.scrollLeft <= 4;
    const end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 4;
    setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  }, []);

  useEffect(() => {
    measure();
    const row = rowRef.current;
    if (!row) return;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, [measure, children]);

  const move = (direction: 1 | -1) => {
    const row = rowRef.current;
    if (!row) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollBy({ left: direction * row.clientWidth * 0.8, behavior: reduced ? "auto" : "smooth" });
  };

  return (
    <>
      <SectionHeader {...header}>
        {!(edges.start && edges.end) && (
          <>
            <button
              type="button"
              className={arrowClass}
              onClick={() => move(-1)}
              disabled={edges.start}
              aria-label={t("component.scrollRow.previous", "Scroll back")}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={arrowClass}
              onClick={() => move(1)}
              disabled={edges.end}
              aria-label={t("component.scrollRow.next", "Scroll forward")}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </>
        )}
      </SectionHeader>
      {/* The padding keeps focus rings and shadows from being cut off */}
      <div
        ref={rowRef}
        onScroll={measure}
        className="scrollbar-hide -mx-1 flex snap-x scroll-px-1 gap-5 overflow-x-auto px-1 py-1"
      >
        {children}
      </div>
    </>
  );
}
