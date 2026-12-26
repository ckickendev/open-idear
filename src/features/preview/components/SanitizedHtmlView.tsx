"use client";

// =============================================================================
//  SANITIZED HTML VIEW
//  src/features/preview/components/SanitizedHtmlView.tsx
//
//  Shows HTML that was already sanitized. Do not import `sanitizeHtml` here:
//  published articles use this file, and it would send the sanitizer to readers.
//
//  - "reader" (published articles): links work normally.
//  - "preview" (editor): links are blocked so the author does not leave the page.
//
//  Design Decisions:
//  - Event delegation is used for image clicks and link hovers to minimize
//    the number of event listeners in the DOM tree, optimizing performance.
//  - Intercepts code blocks to render a copy button and formatting.
//  - Draws Mermaid code blocks as pictures; the code stays if drawing fails.
//  - Intercepts images to render in a fullscreen lightbox modal.
// =============================================================================

import { toast } from "sonner";
import { useState, useRef, useEffect, useMemo } from "react";
import { X } from "lucide-react";
import "@/styles/articleFigure.css";
import "@/styles/articleBlocks.css";
import "@/styles/articleDiagram.css";
import "@/styles/guideBlocks.css";
import { useTranslation } from "@/app/hook/useTranslation";
import {
  createDiagramFigure,
  isPageDark,
  onPageThemeChange,
  renderMermaid,
} from "@/features/diagram/renderMermaid";
import { ArticleProductEmbed } from "@/features/shop/components/embed/ArticleProductEmbed";
import { sanitizeSafeUrl } from "@/lib/security/safeUrl";
import type { SanitizedHtmlSegment } from "@/lib/security/sanitizeHtml";

interface SanitizedHtmlViewProps {
  readonly segments: readonly SanitizedHtmlSegment[];
  readonly isDark: boolean;
  readonly mode: "reader" | "preview";
}

export default function SanitizedHtmlView({ segments, isDark, mode }: SanitizedHtmlViewProps) {
  const { t } = useTranslation();
  const diagramLabel: string = t("diagram.label");
  const containerRef = useRef<HTMLDivElement | null>(null);

  // React writes the HTML again whenever this object is a new one. Keeping it
  // stable saves the diagrams and Copy buttons added below from being wiped.
  const htmlProps = useMemo(
    () => segments.map((segment) => ({ __html: segment.content || "" })),
    [segments],
  );

  // Lightbox State
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  // Link Hover Preview State
  const [hoverLink, setHoverLink] = useState<{
    url: string;
    text: string;
    x: number;
    y: number;
  } | null>(null);

  // ─── Event Delegation & Interaction Interceptors ────────────────────────────
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Helper to extract clean attributes
    const handleContainerClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;

      // 1. Intercept Image clicks for Lightbox
      const isLinkedImage = mode === "reader" && Boolean(target.closest("a"));
      if (target.tagName === "IMG" && !isLinkedImage) {
        e.preventDefault();
        const src = target.getAttribute("src");
        // Diagrams are data URLs made by this page, not by the article
        const safeSrc = target.closest(".article-diagram") ? src : sanitizeSafeUrl(src);
        if (safeSrc) setLightboxImage(safeSrc);
      }

      // 2. Intercept copy code blocks button clicks
      const copyBtn = target.closest(".copy-code-btn");
      if (copyBtn) {
        e.preventDefault();
        const blockId = copyBtn.getAttribute("data-block-id");
        const codeElement = container.querySelector(`#code-block-${blockId}`);
        if (codeElement) {
          const textToCopy = codeElement.textContent || "";
          navigator.clipboard.writeText(textToCopy).then(() => {
            const originalText = copyBtn.textContent;
            copyBtn.textContent = "Copied!";
            setTimeout(() => {
              copyBtn.textContent = originalText;
            }, 2000);
            toast.success("Copied");
          }).catch(() => toast.error("Could not copy. Select the text and copy it yourself."));
        }
      }

      // 3. Intercept link navigation to avoid breaking editor flow
      const link = target.closest("a");
      if (link && mode === "reader") {
        // Let the browser follow the link; other sites open in a new tab
        const isExternal =
          /^https?:$/.test(link.protocol) && link.host !== window.location.host;
        if (isExternal) {
          link.target = "_blank";
          link.rel = "noopener noreferrer";
        }
      } else if (link) {
        e.preventDefault();
        const safeHref = sanitizeSafeUrl(link.getAttribute("href"), {
          allowHashAnchor: true,
        });
        if (!safeHref) return;
        if (safeHref.startsWith("#")) {
          const anchorTarget = container.querySelector(safeHref);
          if (anchorTarget) {
            anchorTarget.scrollIntoView({ behavior: "smooth" });
          }
          return;
        }
        const isInternal =
          safeHref.startsWith("/") || safeHref.includes(window.location.host);

        // Show notification or inline status instead of redirecting
        if (isInternal) {
          toast.info("Links to this site do not open in the preview.", { description: safeHref });
        } else {
          window.open(safeHref, "_blank", "noopener,noreferrer");
        }
      }
    };

    // 4. Link Hover Events
    const handleMouseOver = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const link = target.closest("a");
      if (link) {
        const safeHref = sanitizeSafeUrl(link.getAttribute("href"), {
          allowHashAnchor: true,
        });
        if (!safeHref) return;
        const isInternal =
          safeHref.startsWith("/") || safeHref.includes(window.location.host);

        if (isInternal) {
          const rect = link.getBoundingClientRect();
          setHoverLink({
            url: safeHref,
            text: link.textContent || "Internal Link",
            x: rect.left + window.scrollX,
            y: rect.bottom + window.scrollY + 8,
          });
        }
      }
    };

    const handleMouseOut = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("a")) {
        setHoverLink(null);
      }
    };

    container.addEventListener("click", handleContainerClick);
    if (mode === "preview") {
      container.addEventListener("mouseover", handleMouseOver);
      container.addEventListener("mouseout", handleMouseOut);
    }

    return () => {
      container.removeEventListener("click", handleContainerClick);
      container.removeEventListener("mouseover", handleMouseOver);
      container.removeEventListener("mouseout", handleMouseOut);
    };
  }, [mode]);

  // Post-render addition of Copy buttons to TiP-Tap pre/code structures
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Query all code blocks
    const preBlocks = container.querySelectorAll("pre");
    preBlocks.forEach((pre, index) => {
      // Ensure we don't duplicate buttons
      if (pre.querySelector(".copy-code-container")) return;

      const code = pre.querySelector("code");
      const blockId = `block-${index}`;
      if (code) {
        code.setAttribute("id", `code-block-${blockId}`);
      }

      // Create overlay copy button wrapper
      const btnWrapper = document.createElement("div");
      btnWrapper.className = "copy-code-container";
      
      const button = document.createElement("button");
      button.type = "button";
      button.className = "copy-code-btn";
      button.setAttribute("data-block-id", blockId);
      button.setAttribute("title", "Copy Code");
      button.innerHTML = `
        <span class="btn-copy-label">Copy</span>
      `;

      btnWrapper.appendChild(button);
      pre.insertBefore(btnWrapper, pre.firstChild);
    });
  }, [segments]);

  // Readers can tick the items of a checklist. The ticks stay on this device.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mode !== "reader") return;
    const items = Array.from(container.querySelectorAll<HTMLElement>(".guide-checklist > li"));
    if (items.length === 0) return;

    const storageKey = `checklist:${window.location.pathname}`;
    let ticked = new Set<string>();
    try {
      ticked = new Set(JSON.parse(localStorage.getItem(storageKey) || "[]"));
    } catch {
      // Storage can be blocked. Ticking still works until the page is closed.
    }
    const boxes = items.map((item) => {
      const text = item.textContent?.trim() ?? "";
      const box = document.createElement("input");
      box.type = "checkbox";
      box.className = "guide-checklist__box";
      box.setAttribute("aria-label", text);
      box.checked = ticked.has(text);
      box.addEventListener("change", () => {
        if (box.checked) ticked.add(text);
        else ticked.delete(text);
        try {
          localStorage.setItem(storageKey, JSON.stringify([...ticked]));
        } catch {
          // See above
        }
      });
      item.prepend(box);
      return box;
    });
    return () => boxes.forEach((box) => box.remove());
  }, [segments, mode]);

  // Mermaid code blocks become pictures
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const blocks = Array.from(
      container.querySelectorAll<HTMLElement>("pre > code.language-mermaid"),
    );
    if (blocks.length === 0) return;

    let run = 0;
    const figures = new Map<HTMLElement, HTMLElement>();
    const drawAll = () => {
      const current = ++run;
      // The preview has its own light/dark switch; readers follow the site
      const dark = mode === "reader" ? isPageDark() : isDark;
      for (const code of blocks) {
        const pre = code.parentElement!;
        renderMermaid(code.textContent ?? "", dark).then(
          (picture) => {
            if (current !== run) return;
            const figure = createDiagramFigure(picture, diagramLabel);
            figures.get(pre)?.remove();
            figures.set(pre, figure);
            pre.before(figure);
            pre.classList.add("has-diagram");
          },
          () => undefined, // keep showing the code
        );
      }
    };

    drawAll();
    const stopThemeWatch = mode === "reader" ? onPageThemeChange(drawAll) : undefined;
    return () => {
      run++;
      stopThemeWatch?.();
      figures.forEach((figure, pre) => {
        figure.remove();
        pre.classList.remove("has-diagram");
      });
    };
  }, [segments, mode, isDark, diagramLabel]);

  return (
    <div
      className={`html-renderer-root ${isDark ? "preview-dark" : "preview-light"} ${mode === "reader" ? "is-reader" : ""}`}
    >
      {/* Content Canvas Container */}
      <div
        ref={containerRef}
        className="preview-content-prose prose max-w-none"
      >
        {segments.map((segment, idx) => {
          if (segment.type === "product-embed" && segment.productId) {
            return (
              <ArticleProductEmbed
                key={`embed-${segment.productId}-${idx}`}
                productId={segment.productId}
                contextualLabel={segment.contextualLabel}
                layout={segment.layout}
                embedId={segment.embedId}
              />
            );
          }
          return (
            <div
              key={`html-${idx}`}
              dangerouslySetInnerHTML={htmlProps[idx]}
            />
          );
        })}
      </div>

      {/* Real-time Link Hover Preview Overlay */}
      {hoverLink && (
        <div
          className="absolute z-50 bg-[var(--color-editor-surface)] text-[var(--color-editor-text)] border border-[var(--color-editor-border)] shadow-xl rounded-lg p-3 text-[11px] max-w-xs animate-[fade-in_0.15s_ease-out]"
          style={{ left: hoverLink.x, top: hoverLink.y }}
        >
          <div className="font-semibold text-cyan-500 flex items-center gap-1">
            <span>Internal Link</span>
          </div>
          <p className="text-[var(--color-editor-muted)] mt-1 truncate">{hoverLink.url}</p>
          <p className="italic text-2xs text-gray-500 mt-1">Hovers show routes. Normal clicks are blocked in Editor preview.</p>
        </div>
      )}

      {/* Fullscreen Lightbox Modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 animate-[fade-in_0.2s_ease-out]"
          onClick={() => setLightboxImage(null)}
        >
          <button aria-label="Close"
            type="button"
            className="absolute top-4 right-4 text-white/70 hover:text-white transition-colors cursor-pointer"
            onClick={() => setLightboxImage(null)}
          >
            <X size={24} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxImage}
            alt="Preview Lightbox"
            className="max-h-full max-w-full object-contain rounded-lg shadow-2xl animate-[zoom-in_0.2s_ease-out]"
          />
        </div>
      )}
    </div>
  );
}
