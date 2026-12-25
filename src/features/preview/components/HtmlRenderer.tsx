"use client";

// Editor preview: sanitizes the draft in the browser as the author types.
// Published articles use features/article/components/HTMLRenderer instead.

import { useMemo } from "react";
import { slugifyHeading } from "@/lib/utils/slugifyHeading";
import { buildSanitizedHtmlSegments } from "@/lib/security/sanitizeHtml";
import SanitizedHtmlView from "./SanitizedHtmlView";

interface HtmlRendererProps {
  readonly html: string;
  readonly isDark: boolean;
}

export default function HtmlRenderer({ html, isDark }: HtmlRendererProps) {
  // Sanitize untrusted HTML first, then split it into HTML and product embeds
  const segments = useMemo(
    () => buildSanitizedHtmlSegments(html, slugifyHeading),
    [html],
  );

  return <SanitizedHtmlView segments={segments} isDark={isDark} mode="preview" />;
}
