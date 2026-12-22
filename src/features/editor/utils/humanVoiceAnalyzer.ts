// =============================================================================
//  HUMAN-VOICE EDITORIAL QUALITY ANALYZER (SPRINT 3)
//  src/features/editor/utils/humanVoiceAnalyzer.ts
//
//  Fast, deterministic, client-side linter that scans a TipTap document for:
//   1. Robotic AI clichés ("delve into", "fork in the road", "landscape", etc.)
//   2. Raw-LLM ASCII-art boxes/trees inside code blocks (+---+, ├──, ----->)
//   3. Walls of text (paragraphs > 95 words)
//
//  Returns exact ProseMirror { from, to } ranges so the UI can jump directly
//  to any flagged block or rewrite it in-place with 1 click.
// =============================================================================

import type { Editor } from "@tiptap/core";

export type HumanVoiceIssueKind = "ai_cliche" | "ascii_art" | "wall_of_text";

export interface HumanVoiceIssue {
  id: string;
  kind: HumanVoiceIssueKind;
  label: string;
  detail: string;
  excerpt: string;
  from: number;
  to: number;
  canHumanize: boolean;
}

export interface HumanVoiceReport {
  score: number;
  grade: "natural" | "polish" | "robotic";
  issues: HumanVoiceIssue[];
}

const AI_CLICHE_PATTERNS: Array<{ regex: RegExp; phrase: string }> = [
  { regex: /\btransitioned\s+from\b/i, phrase: "transitioned from" },
  { regex: /\bclear\s+fork\s+in\s+the\s+road\b/i, phrase: "clear fork in the road" },
  { regex: /\bdefinitive\s+industry\s+standard\b/i, phrase: "definitive industry standard" },
  { regex: /\bmassive\s+installed\s+base\b/i, phrase: "massive installed base" },
  { regex: /\bin\s+today'?s\s+fast[- ]paced\b/i, phrase: "in today's fast-paced" },
  { regex: /\bdelve\s+into\b/i, phrase: "delve into" },
  { regex: /\bgame[- ]changer\b/i, phrase: "game-changer" },
  { regex: /\btestament\s+to\b/i, phrase: "testament to" },
  { regex: /\bit\s+is\s+worth\s+noting\b/i, phrase: "it is worth noting" },
  { regex: /\bin\s+conclusion\b/i, phrase: "in conclusion" },
  { regex: /\bparadigm\s+shift\b/i, phrase: "paradigm shift" },
  { regex: /\bever[- ]evolving\s+(?:landscape|world|ecosystem)\b/i, phrase: "ever-evolving landscape" },
  { regex: /\bunlock\s+the\s+full\s+potential\b/i, phrase: "unlock the full potential" },
  { regex: /\brealm\s+of\b/i, phrase: "realm of" },
  { regex: /\bnavigating\s+the\s+(?:complex|landscape)\b/i, phrase: "navigating the landscape" },
  { regex: /\bcutting[- ]edge\b/i, phrase: "cutting-edge" },
  { regex: /\bhardware\s+landscape\b/i, phrase: "hardware landscape" },
];

const ASCII_ART_PATTERNS = [
  /\+[-=]{4,}\+/,
  /[├└│┌┐┘┤┬┴┼]{2,}/,
  /\|[^\n]{8,}\|\s*$/m,
  /-{4,}>/,
];

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function analyzeHumanVoice(editor: Editor | null): HumanVoiceReport {
  if (!editor) {
    return { score: 100, grade: "natural", issues: [] };
  }

  const issues: HumanVoiceIssue[] = [];
  let idx = 0;

  editor.state.doc.descendants((node, pos) => {
    const from = pos + 1;
    const to = pos + node.nodeSize - 1;

    if (node.type.name === "codeBlock") {
      const lang = String(node.attrs?.language || "").toLowerCase();
      if (lang === "mermaid") return false;
      const text = node.textContent || "";
      const hasAsciiArt = ASCII_ART_PATTERNS.some((re) => re.test(text));
      if (hasAsciiArt) {
        issues.push({
          id: `ascii_${idx++}`,
          kind: "ascii_art",
          label: "ASCII-art box in code block",
          detail: "Replace with a Markdown Comparison Table or Mermaid Diagram.",
          excerpt: text.trim().split(/\r?\n/).slice(0, 2).join(" ").slice(0, 90),
          from: pos,
          to: pos + node.nodeSize,
          canHumanize: false,
        });
      }
      return false;
    }

    if (node.type.name === "paragraph") {
      const text = (node.textContent || "").trim();
      if (text.length < 25) return false;

      // 1. Check AI clichés
      const matchedPhrases: string[] = [];
      for (const { regex, phrase } of AI_CLICHE_PATTERNS) {
        if (regex.test(text)) {
          matchedPhrases.push(phrase);
        }
      }
      if (matchedPhrases.length > 0) {
        issues.push({
          id: `cliche_${idx++}`,
          kind: "ai_cliche",
          label: `AI phrasing: "${matchedPhrases[0]}"`,
          detail:
            matchedPhrases.length > 1
              ? `Also flagged: ${matchedPhrases.slice(1).join(", ")}`
              : "Rewrite in direct, natural human voice.",
          excerpt: text.slice(0, 100),
          from,
          to,
          canHumanize: true,
        });
      }

      // 2. Check walls of text (> 95 words)
      const words = countWords(text);
      if (words > 95) {
        issues.push({
          id: `wall_${idx++}`,
          kind: "wall_of_text",
          label: `Dense paragraph (${words} words)`,
          detail: "Split into 2 shorter paragraphs or tighten for scannability.",
          excerpt: text.slice(0, 100),
          from,
          to,
          canHumanize: true,
        });
      }
      return false;
    }

    return true;
  });

  // Score calculation: start at 100, deduct per issue
  let penalty = 0;
  for (const issue of issues) {
    if (issue.kind === "ascii_art") penalty += 20;
    else if (issue.kind === "ai_cliche") penalty += 10;
    else if (issue.kind === "wall_of_text") penalty += 8;
  }

  const score = Math.max(15, Math.min(100, 100 - penalty));
  const grade: HumanVoiceReport["grade"] =
    score >= 85 ? "natural" : score >= 65 ? "polish" : "robotic";

  return { score, grade, issues };
}
