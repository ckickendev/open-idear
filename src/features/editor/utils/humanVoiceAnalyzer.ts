// =============================================================================
//  HUMAN-VOICE EDITORIAL QUALITY ANALYZER (SPRINT 3)
//  src/features/editor/utils/humanVoiceAnalyzer.ts
//
//  Fast, deterministic, client-side linter that scans a TipTap document for:
//   1. Robotic AI clichés ("delve into", "fork in the road", "landscape", etc.)
//   2. Raw-LLM ASCII-art boxes/trees inside code blocks (+---+, ├──, ----->)
//   3. Walls of text (long paragraphs)
//   4. Weak openings ("In today's world...", "Trong bối cảnh...")
//   5. Repeated patterns (paragraphs or sections built the same way)
//   6. Sections without a number, example, table, image or code
//
//  Returns exact ProseMirror { from, to } ranges so the UI can jump directly
//  to any flagged block or rewrite it in-place with 1 click.
// =============================================================================

import type { Editor } from "@tiptap/core";

type EditorNode = Editor["state"]["doc"];

export type HumanVoiceIssueKind = 
  | "ai_cliche"
  | "ascii_art"
  | "wall_of_text"
  | "weak_opening"
  | "repeated_pattern"
  | "no_example";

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
  { regex: /\b(?:furthermore|moreover)\b/i, phrase: "furthermore / moreover" },
  { regex: /thời đại (?:công nghệ )?(?:4\.0|số)/i, phrase: "thời đại công nghệ 4.0" },
  { regex: /ngày càng phát triển/i, phrase: "ngày càng phát triển" },
  { regex: /không thể phủ nhận/i, phrase: "không thể phủ nhận" },
  { regex: /đóng (?:một )?vai trò (?:vô cùng |rất |cực kỳ )?quan trọng/i, phrase: "đóng vai trò quan trọng" },
  { regex: /hãy cùng (?:chúng tôi |mình )?(?:khám phá|tìm hiểu)/i, phrase: "hãy cùng khám phá" },
  { regex: /bên cạnh đó/i, phrase: "bên cạnh đó" },
  { regex: /tóm lại/i, phrase: "tóm lại" },
  { regex: /có thể nói/i, phrase: "có thể nói" },
];

const WEAK_OPENING_PATTERNS = [
  /^in (?:today['’]?s|the (?:world|realm|age|era) of|an era|recent years|this (?:article|guide|post))/i,
  /^(?:nowadays|these days|when (?:evaluating|it comes to)|with the (?:rise|rapid|growing|advent)|over the (?:past|last))\b/i,
  /^as [^.,]{3,70} (?:continues?|surges?|grows?|evolves?|advances?|becomes?|rises?)\b/i,
  /^this (?:article|guide|post)\b/i,
  /^trong (?:thời đại|bối cảnh|thế giới|kỷ nguyên|những năm|bài viết)/i,
  /^(?:ngày nay|hiện nay|bài viết này)/i,
  /^(?:cùng )?với sự (?:phát triển|bùng nổ|ra đời|gia tăng)/i,
];

const EXAMPLE_PATTERN =
  /\d|\b(?:for example|for instance|e\.g\.|say you|say your|imagine|suppose|picture this)\b|ví dụ|chẳng hạn|giả sử|tưởng tượng|như khi bạn/i;
/** Endings and FAQ do not need an example of their own */
const CLOSING_HEADING_PATTERN =
  /conclusion|verdict|bottom line|final|takeaway|summary|faq|frequently asked|kết luận|tổng kết|chốt|lời kết|câu hỏi/i;
const VIETNAMESE_PATTERN = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;

const EXAMPLE_NODE_TYPES = /table|image|figure|codeblock|chart|video/i;
const MIN_WORDS_TO_NEED_EXAMPLE = 80;
/** Vietnamese puts a space between syllables, so the same sentence counts more words */
const wordLimit = (text: string, english: number, vietnamese: number): number =>
  VIETNAMESE_PATTERN.test(text) ? vietnamese : english;

const PENALTY: Record<HumanVoiceIssueKind, number> = {
  ascii_art: 20,
  ai_cliche: 10,
  weak_opening: 10,
  wall_of_text: 8,
  repeated_pattern: 6,
  no_example: 5,
};

const ASCII_ART_PATTERNS = [
  /\+[-=]{4,}\+/,
  /[├└│┌┐┘┤┬┴┼]{2,}/,
  /\|[^\n]{8,}\|\s*$/m,
  /-{4,}>/,
];

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

interface Block {
  node: EditorNode;
  text: string;
  pos: number;
}

interface Section {
  heading: Block | null;
  blocks: Block[];
}

type NewIssue = Omit<HumanVoiceIssue, "id" | "excerpt" | "from" | "to">;

/** Finds problems in how the article is built, which a single paragraph cannot show. */
function findStructureIssues(doc: EditorNode, add: (block: Block, issue: NewIssue) => void): void {
  const sections: Section[] = [{ heading: null, blocks: [] }];
  doc.forEach((node, pos) => {
    const block: Block = { node, pos, text: (node.textContent || "").trim() };
    if (node.type.name === "heading" && Number(node.attrs?.level) <= 2) {
      sections.push({ heading: block, blocks: [] });
    } else if (block.text || EXAMPLE_NODE_TYPES.test(node.type.name)) {
      sections[sections.length - 1].blocks.push(block);
    }
  });
  const paragraphs = sections
    .flatMap((section) => section.blocks)
    .filter((block) => block.node.type.name === "paragraph" && block.text.length >= 25);

  // Weak opening
  const opening = paragraphs[0];
  if (opening) {
    const firstSentence = opening.text.split(/[.!?…](?:\s|$)/, 1)[0];
    if (WEAK_OPENING_PATTERNS.some((pattern) => pattern.test(opening.text))) {
      add(opening, {
        kind: "weak_opening",
        label: "Weak opening",
        detail: "Start with a situation, decision, cost or question the reader recognises.",
        canHumanize: true,
      });
    } else if (countWords(firstSentence) > wordLimit(firstSentence, 35, 48)) {
      add(opening, {
        kind: "weak_opening",
        label: `Long first sentence (${countWords(firstSentence)} words)`,
        detail: "A short first sentence pulls the reader in.",
        canHumanize: true,
      });
    }
  }

  // Paragraphs that start with the same words
  const byStart = new Map<string, Block[]>();
  for (const block of paragraphs) {
    const start = block.text.toLowerCase().split(/\s+/).slice(0, wordLimit(block.text, 2, 3)).join(" ").replace(/[.,:;!?"“”]/g, "");
    byStart.set(start, [...(byStart.get(start) ?? []), block]);
  }
  const tooOften = Math.max(3, Math.ceil(paragraphs.length * 0.15));
  for (const [start, blocks] of byStart) {
    if (blocks.length < tooOften) continue;
    add(blocks[blocks.length - 1], {
      kind: "repeated_pattern",
      label: `${blocks.length} paragraphs start with "${start}"`,
      detail: "Start some of them differently.",
      canHumanize: true,
    });
  }

  const bodySections = sections.filter((section) => section.heading && section.blocks.length > 0);

  // Sections that all end with a callout, or that are all built from the same blocks
  const endsWithCallout = bodySections.filter(
    (section) => section.blocks[section.blocks.length - 1].node.type.name === "blockquote"
  );
  if (endsWithCallout.length >= 3 && endsWithCallout.length >= bodySections.length * 0.75) {
    const last = endsWithCallout[endsWithCallout.length - 1];
    add(last.blocks[last.blocks.length - 1], {
      kind: "repeated_pattern",
      label: `${endsWithCallout.length} sections end with a callout`,
      detail: "Keep the callouts that add something and remove the others.",
      canHumanize: false,
    });
  } else {
    const shapes = bodySections.map((section) => section.blocks.map((block) => block.node.type.name).join(">"));
    const repeatsAt = shapes.findIndex(
      (shape, i) => i >= 2 && shape === shapes[i - 1] && shape === shapes[i - 2] && new Set(shape.split(">")).size > 1
    );
    if (repeatsAt !== -1) {
      add(bodySections[repeatsAt].heading!, {
        kind: "repeated_pattern",
        label: "3 sections in a row are built the same way",
        detail: "Change the order or drop a block in one of them.",
        canHumanize: false,
      });
    }
  }

  // Sections that stay abstract
  for (const { heading, blocks } of bodySections) {
    const text = blocks.map((block) => block.text).join(" ");
    const isConcrete =
      EXAMPLE_PATTERN.test(text) || blocks.some((block) => EXAMPLE_NODE_TYPES.test(block.node.type.name));
    if (isConcrete || CLOSING_HEADING_PATTERN.test(heading!.text) || countWords(text) < MIN_WORDS_TO_NEED_EXAMPLE) continue;
    add(heading!, {
      kind: "no_example",
      label: "Section without an example",
      detail: "Add a number, a comparison or a real situation. Your own experience works best.",
      canHumanize: false,
    });
  }
}

export function analyzeHumanVoice(editor: Editor | null): HumanVoiceReport {
  if (!editor) {
    return { score: 100, grade: "natural", issues: [] };
  }

  const issues: HumanVoiceIssue[] = [];
  let idx = 0;

  findStructureIssues(editor.state.doc, (block, issue) => {
    issues.push({
      ...issue,
      id: `${issue.kind}_${idx++}`,
      excerpt: block.text.slice(0, 100),
      from: block.pos + 1,
      to: block.pos + block.node.nodeSize - 1,
    });
  });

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

      // 2. Check walls of text
      const words = countWords(text);
      if (words > wordLimit(text, 95, 130)) {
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
  const penalty = issues.reduce((sum, issue) => sum + PENALTY[issue.kind], 0);

  const score = Math.max(15, Math.min(100, 100 - penalty));
  const grade: HumanVoiceReport["grade"] =
    score >= 85 ? "natural" : score >= 65 ? "polish" : "robotic";

  return { score, grade, issues };
}
