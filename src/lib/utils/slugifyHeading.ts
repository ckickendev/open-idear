// Shared by the article page, its table of contents and the editor. Heading ids
// must match in all three, or table of contents links stop working.

/**
 * Converts heading text to clean, URL-safe slug ID.
 * Handles Vietnamese accents and special characters gracefully.
 */
export function slugifyHeading(text: string, index: number = 0): string {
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

/** Heading HTML -> the text a reader sees ("Q&amp;A" -> "Q&A"). */
export function headingHtmlToText(innerHtml: string): string {
  return innerHtml
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, "&")
    .trim();
}
