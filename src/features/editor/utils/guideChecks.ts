// What to look at in a how-to guide before publishing. Only advice: none of
// these problems stops the author.

import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { HINT_PATTERN, STEP_HEADING_PATTERN } from "./guideBlocks";

/** Fewer numbered steps than this is not treated as a guide */
const MIN_STEPS = 3;

export type GuideProblemKind =
  | "hint"
  | "step_order"
  | "step_picture"
  | "summary"
  | "needs"
  | "check"
  | "trouble";

export interface GuideProblem {
  kind: GuideProblemKind;
  /** The first place it was found */
  pos: number;
  count: number;
}

export interface GuideReport {
  steps: number;
  problems: GuideProblem[];
}

/** Every [[text to replace]] in the article. */
export function findHints(doc: ProseMirrorNode): { from: number; to: number }[] {
  const hints: { from: number; to: number }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.spec.code) return false;
    if (!node.isTextblock) return true;
    // A stand-in character for line breaks keeps text offsets equal to positions
    const text = node.textBetween(0, node.content.size, undefined, "\ufffc");
    for (const match of text.matchAll(HINT_PATTERN)) {
      const from = pos + 1 + match.index;
      hints.push({ from, to: from + match[0].length });
    }
    return false;
  });
  return hints;
}

const stepNumber = (node: ProseMirrorNode): number | null => {
  const match = node.type.name === "heading" && node.textContent.trim().match(STEP_HEADING_PATTERN);
  return match ? Number(match[1]) : null;
};

/** The number for a step added at `pos`: one more than the last step above it. */
export function nextStepNumber(doc: ProseMirrorNode, pos: number): number {
  let last = 0;
  doc.forEach((node, offset) => {
    if (offset < pos) last = stepNumber(node) ?? last;
  });
  return last + 1;
}

const PICTURES = new Set(["image", "codeBlock", "table"]);
const TROUBLE_HEADING =
  /troubleshoot|go(?:es)? wrong|problem|does(?:n't| not) work|sự cố|trục trặc|khắc phục|xử lý lỗi|lỗi thường gặp/iu;

export function checkGuide(doc: ProseMirrorNode): GuideReport {
  const blocks: { node: ProseMirrorNode; pos: number }[] = [];
  doc.forEach((node, pos) => blocks.push({ node, pos }));

  const problems: GuideProblem[] = [];
  const report = (kind: GuideProblemKind, positions: number[]) => {
    if (positions.length > 0) problems.push({ kind, pos: positions[0], count: positions.length });
  };

  report("hint", findHints(doc).map(({ from }) => from));

  const steps = blocks.flatMap(({ node, pos }, index) => {
    const number = stepNumber(node);
    return number === null ? [] : [{ index, pos, number, level: node.attrs.level as number }];
  });
  if (steps.length < MIN_STEPS) return { steps: steps.length, problems };

  // Numbering may start again at 1, for example in a second list of steps
  report(
    "step_order",
    steps
      .filter(({ number }, i) => number !== 1 && number !== (steps[i - 1]?.number ?? 0) + 1)
      .map(({ pos }) => pos),
  );

  const bodyOf = (step: (typeof steps)[number]) => {
    const rest = blocks.slice(step.index + 1);
    const end = rest.findIndex(({ node }) => node.type.name === "heading" && node.attrs.level <= step.level);
    return end === -1 ? rest : rest.slice(0, end);
  };
  const contains = (nodes: ProseMirrorNode[], test: (node: ProseMirrorNode) => boolean) =>
    nodes.some((node) => {
      let found = test(node);
      node.descendants((child) => {
        found ||= test(child);
        return !found;
      });
      return found;
    });
  const isCallout = (variant: string) => (node: ProseMirrorNode) =>
    node.type.name === "callout" && node.attrs.variant === variant;

  report(
    "step_picture",
    steps
      .filter((step) => !contains(bodyOf(step).map(({ node }) => node), (node) => PICTURES.has(node.type.name)))
      .map(({ pos }) => pos),
  );

  const all = blocks.map(({ node }) => node);
  const beforeSteps = all.slice(0, steps[0].index);
  const first = [steps[0].pos];
  if (!contains(beforeSteps, isCallout("summary"))) report("summary", first);
  if (!contains(beforeSteps, (node) => node.type.name === "bulletList" && node.attrs.checklist === true)) {
    report("needs", first);
  }
  if (!contains(all, isCallout("check"))) report("check", first);
  if (!all.some((node) => node.type.name === "heading" && TROUBLE_HEADING.test(node.textContent))) {
    report("trouble", [steps[steps.length - 1].pos]);
  }
  return { steps: steps.length, problems };
}
