// =============================================================================
//  EDITOR HTML & DRAFT HELPERS
//  src/features/editor/utils/editorHtmlHelpers.ts
//
//  Pure helpers extracted from EditorShell for HTML formatting, legacy block
//  conversion, Content Studio draft storage, and preview markdown extraction.
// =============================================================================

import { calloutHtml, isCalloutVariant } from "./guideBlocks.ts";

export function formatHtml(html: string): string {
  if (!html) return "";
  let formatted = html.replace(/>\s*</g, ">\n<");
  const indent = 2;
  const lines = formatted.split("\n");
  let indentLevel = 0;

  formatted = lines
    .map((line: string) => {
      if (line.match(/^<\//)) {
        indentLevel = Math.max(0, indentLevel - 1);
      }
      const indentation = " ".repeat(indentLevel * indent);
      const indentedLine = indentation + line;
      if (line.match(/<[^/][^>]*[^/]>$/)) {
        indentLevel++;
      }
      return indentedLine;
    })
    .join("\n");

  return formatted;
}

export function isMongoObjectId(id?: string | null): boolean {
  return typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id);
}

export function convertBlocksToHtml(blocks: any[]): string {
  if (!Array.isArray(blocks) || blocks.length === 0) return "";
  return blocks
    .map((block) => {
      switch (block.type) {
        case "heading": {
          const level = block.level === 3 ? 3 : 2;
          return `<h${level}>${block.content || ""}</h${level}>`;
        }
        case "paragraph": {
          return `<p>${block.content || ""}</p>`;
        }
        case "code": {
          const lang = block.language ? ` class="language-${block.language}"` : "";
          return `<pre><code${lang}>${block.code || ""}</code></pre>`;
        }
        case "list": {
          const tag = block.style === "ordered" ? "ol" : "ul";
          const items = (block.items || []).map((it: string) => `<li>${it}</li>`).join("");
          return `<${tag}>${items}</${tag}>`;
        }
        case "image": {
          return `<img src="${block.src || ""}" alt="${block.alt || ""}" />`;
        }
        case "quote": {
          return `<blockquote><p>${block.content || ""}</p></blockquote>`;
        }
        case "callout": {
          const title = block.title ? `<strong>${block.title}</strong>: ` : "";
          const variant = isCalloutVariant(block.variant) ? block.variant : "info";
          return calloutHtml(variant, `<p>${title}${block.content || ""}</p>`);
        }
        case "faq": {
          const faqTitle = block.title || "Frequently Asked Questions";
          const items = (block.items || [])
            .map((it: any) => `<h3>${it.question || ""}</h3><p>${it.answer || ""}</p>`)
            .join("");
          return `<h2>${faqTitle}</h2>${items}`;
        }
        default:
          return block.content ? `<p>${block.content}</p>` : "";
      }
    })
    .join("\n");
}

export function getStudioDraftRaw(draftToken?: string | null): string | null {
  if (typeof window === "undefined") return null;
  try {
    if (draftToken) {
      return (
        sessionStorage.getItem(`content_studio_draft_${draftToken}`) ||
        localStorage.getItem(`content_studio_draft_${draftToken}`)
      );
    }
    return (
      sessionStorage.getItem("content_studio_draft") ||
      localStorage.getItem("content_studio_draft")
    );
  } catch {
    return null;
  }
}

export function clearStudioDraft(draftToken?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (draftToken) {
      sessionStorage.removeItem(`content_studio_draft_${draftToken}`);
      localStorage.removeItem(`content_studio_draft_${draftToken}`);
    }
  } catch {}
  try {
    sessionStorage.removeItem("content_studio_draft");
  } catch {}
  try {
    localStorage.removeItem("content_studio_draft");
  } catch {}
}

export function htmlToPreviewMarkdown(html: string): string {
  if (!html || !html.trim() || html === "<p></p>") return "";
  return html
    .replace(/\r\n/g, "\n")
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n\n# $1\n\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n\n## $1\n\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n\n### $1\n\n")
    .replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, "\n\n#### $1\n\n")
    .replace(/<h5[^>]*>([\s\S]*?)<\/h5>/gi, "\n\n##### $1\n\n")
    .replace(/<h6[^>]*>([\s\S]*?)<\/h6>/gi, "\n\n###### $1\n\n")
    .replace(/<img[^>]*src="([^"]*)"[^>]*alt="([^"]*)"[^>]*>/gi, "\n\n![$2]($1)\n\n")
    .replace(/<img[^>]*alt="([^"]*)"[^>]*src="([^"]*)"[^>]*>/gi, "\n\n![$1]($2)\n\n")
    .replace(/<img[^>]*src="([^"]*)"[^>]*>/gi, "\n\n![]($1)\n\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "* $1\n")
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, "$1\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/([^\n])\s*(#{1,6}\s+[^\n]+)/g, "$1\n\n$2")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
