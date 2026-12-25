// Renders the HTML of a published article. This is a server component on purpose:
// sanitizing here keeps `sanitize-html` out of the reader's browser.

import SanitizedHtmlView from "@/features/preview/components/SanitizedHtmlView";
import {
  buildSanitizedHtmlSegments,
  type SanitizedHtmlSegment,
} from "@/lib/security/sanitizeHtml";
import { slugifyHeading } from "@/lib/utils/slugifyHeading";

export interface HTMLRendererProps {
  /** Raw HTML or legacy content string */
  readonly html: string;
  /** Optional dark theme flag */
  readonly isDark?: boolean;
}

const EMPTY: SanitizedHtmlSegment[] = [
  {
    type: "html",
    content: "<p class='text-muted-foreground italic'>No content available.</p>",
  },
];

export default function HTMLRenderer({ html, isDark = false }: HTMLRendererProps) {
  const segments = html?.trim() ? buildSanitizedHtmlSegments(html, slugifyHeading) : EMPTY;
  return <SanitizedHtmlView segments={segments} isDark={isDark} mode="reader" />;
}
