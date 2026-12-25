// URL validation without the HTML sanitizer, so browser code can use it
// without downloading `sanitize-html`.

const BLOCKED_PROTOCOLS = [
  "javascript:",
  "vbscript:",
  "data:",
  "file:",
  "blob:",
  "about:",
];

const SAFE_HASH_ANCHOR_REGEX = /^#[A-Za-z0-9_.:-]+$/;

const MAX_URL_LENGTH = 2048;

/**
 * Validates a URL for `<a href>`, `<img src>`, lightbox images, and CTA links.
 * Allows only `https://`, `http://`, safe root-relative `/path` (rejecting `//` and `/\`),
 * and optional `#anchor` fragments for intra-article links.
 * Returns `""` when unsafe or malformed.
 */
export function sanitizeSafeUrl(
  rawUrl: unknown,
  options: { allowHashAnchor?: boolean } = {}
): string {
  if (typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return "";

  // Reject ASCII control characters (e.g. "java\tscript:", "\x00javascript:")
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    return "";
  }

  const normalizedProbe = trimmed.replace(/\s+/g, "").toLowerCase();
  if (BLOCKED_PROTOCOLS.some((proto) => normalizedProbe.startsWith(proto))) {
    return "";
  }

  // Optional intra-document anchor links (#section-1)
  if (options.allowHashAnchor && trimmed.startsWith("#")) {
    return SAFE_HASH_ANCHOR_REGEX.test(trimmed) ? trimmed : "";
  }

  // Reject protocol-relative "//evil.com" and browser-normalized "/\evil.com"
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\") || trimmed.startsWith("\\")) {
    return "";
  }

  // Allow safe root-relative paths "/post/my-slug", "/uploads/hero.webp"
  if (trimmed.startsWith("/")) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return trimmed;
    }
    return "";
  } catch {
    return "";
  }
}
