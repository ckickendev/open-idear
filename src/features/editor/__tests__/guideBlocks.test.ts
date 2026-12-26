// Guide blocks: Markdown to callouts, templates, step numbers, the check before
// publishing, and that both sanitizers keep the blocks.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { getSchema } from "@tiptap/core";
import ImageExtension from "@tiptap/extension-image";
import StarterKit from "@tiptap/starter-kit";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { toEditorHtml } from "../../ai/utils/contentTransformer.ts";
import { sanitizeArticleHtml } from "../../../lib/security/sanitizeHtml.ts";
import { BLOCK_MENU, filterBlocks } from "../constants/blockMenu.ts";
import { CalloutExtension } from "../extensions/callout.ts";
import { ChecklistExtension } from "../extensions/checklist.ts";
import { CALLOUT_VARIANTS, HINT_PATTERN, guideBlockHtml, type InsertableBlock } from "../utils/guideBlocks.ts";
import { checkGuide, findHints, nextStepNumber } from "../utils/guideChecks.ts";
import { placeBlocksAtCursor } from "../utils/insertBlocks.ts";
import en from "../../../app/locales/en.ts";
import vi from "../../../app/locales/vi.ts";

const schema = getSchema([
  StarterKit, ImageExtension, Table, TableRow, TableHeader, TableCell, CalloutExtension, ChecklistExtension,
]);
const text = (value: string) => (value ? [{ type: "text", text: value }] : []);
const p = (value = "") => ({ type: "paragraph", content: text(value) });
const h = (level: number, value: string) => ({ type: "heading", attrs: { level }, content: text(value) });
const callout = (variant: string, value = "x") => ({ type: "callout", attrs: { variant }, content: [p(value)] });
const checklist = { type: "bulletList", attrs: { checklist: true }, content: [{ type: "listItem", content: [p("Screwdriver")] }] };
const code = { type: "codeBlock", content: text("npm i") };
const doc = (...content: object[]) => schema.nodeFromJSON({ type: "doc", content });
const kinds = (...content: object[]) => checkGuide(doc(...content)).problems.map(({ kind, count }) => `${kind}:${count}`);

test("labelled quotes become callouts in both languages, real quotes stay", () => {
  assert.equal(
    toEditorHtml("> **Tip:** use a tray.").trim(),
    '<div class="guide-callout guide-callout--tip" role="note"><p>Use a tray.</p></div>',
  );
  assert.match(toEditorHtml("> **Chốt lại:** đủ dùng."), /guide-callout--takeaway" role="note"><p>Đủ dùng\.<\/p>/);
  assert.match(toEditorHtml("> **Bottom line**: enough."), /--takeaway.*<p>Enough\.<\/p>/);
  assert.match(toEditorHtml("> [!WARNING]\n> Unplug it."), /--warning.*<p>Unplug it\.<\/p>/);
  assert.match(toEditorHtml("> **Check:**\n>\n> - fans spin\n> - logo shows"), /--check" role="note"><ul>/);
  for (const quote of ["> Simple is better.", "> **Linus:** talk is cheap.", "> **Tip:**"]) {
    assert.match(toEditorHtml(quote), /^<blockquote>/, quote);
  }
  assert.match(toEditorHtml("```html\n<blockquote><p><strong>Tip:</strong> a</p></blockquote>\n```"), /^<pre>/);
});

test("task lists become checklists, other lists stay", () => {
  const html = toEditorHtml("- [ ] Screwdriver\n- [x] Tray\n\ntext\n\n- plain");
  assert.match(html, /<ul class="guide-checklist">\s*<li>Screwdriver<\/li>\s*<li>Tray<\/li>/);
  assert.match(html, /<ul>\s*<li>plain/);
  assert.ok(!html.includes("<input"));
});

const TEMPLATES: InsertableBlock[] = [
  "callout", "warning", "check", "takeaway", "summary", "checklist", "step", "troubleshooting",
  "comparison", "pros_cons", "faq", "cta", "guide_template", "buying_template",
];

test("the reader's sanitizer keeps every block unchanged", () => {
  for (const locale of ["en", "vi"] as const) {
    for (const type of TEMPLATES) {
      const html = guideBlockHtml(type, locale);
      assert.equal(sanitizeArticleHtml(html), html, `${type} ${locale}`);
      assert.ok(html.match(HINT_PATTERN), `${type} ${locale} needs text to replace`);
    }
  }
});

const contract = path.resolve(import.meta.dirname, "../../../../../open-idear-be/utils/articleContract.js");
test("the backend's sanitizer keeps every block unchanged", { skip: !existsSync(contract) }, () => {
  // In its own process: the hook that loads our TypeScript breaks the backend's require()
  const script = `let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () =>
    process.stdout.write(JSON.stringify(JSON.parse(s).map(require(process.argv[1]).sanitizeArticleHtml))));`;
  const blocks = TEMPLATES.map((type) => guideBlockHtml(type, "vi"));
  const output = execFileSync(process.execPath, ["-e", script, contract], { input: JSON.stringify(blocks), encoding: "utf8" });
  assert.deepEqual(JSON.parse(output), blocks);
});

test("every block in the menu has a name in both languages", () => {
  const names = (locale: typeof en | typeof vi) => locale.editor.blocks as unknown as Record<string, { label?: string; description?: string }>;
  for (const { type } of BLOCK_MENU) {
    for (const locale of [en, vi]) assert.ok(names(locale)[type]?.label && names(locale)[type]?.description, type);
  }
  for (const variant of CALLOUT_VARIANTS) assert.ok(en.editor.callout[variant] && vi.editor.callout[variant]);
});

test("the menu finds blocks without Vietnamese marks", () => {
  const t = (key: string) =>
    key.split(".").reduce<unknown>((value, part) => (value as Record<string, unknown>)[part], vi) as string;
  assert.equal(filterBlocks("buoc", t)[0].type, "step");
  assert.equal(filterBlocks("Cảnh", t)[0].type, "warning");
  assert.ok(filterBlocks("so sanh", t).some(({ type }) => type === "comparison"));
  assert.deepEqual(filterBlocks("usr/bin", t), []);
});

test("blocks go after the cursor's block, use up an empty line and select the first hint", () => {
  const place = (cursor: number, ...content: object[]) => {
    const start = EditorState.create({ doc: doc(...content) });
    const state = start.apply(start.tr.setSelection(TextSelection.create(start.doc, cursor)));
    const block = doc(h(3, "Step 1: [[Do it]]"), p("[[Why]]"));
    return state.apply(placeBlocksAtCursor(state, block.children));
  };
  const outline = (state: EditorState) => state.doc.children.map((node) => node.textContent);
  const between = place(2, p("one"), p("two"));
  assert.deepEqual(outline(between), ["one", "Step 1: [[Do it]]", "[[Why]]", "two"]);
  assert.equal(between.doc.textBetween(between.selection.from, between.selection.to), "[[Do it]]");
  assert.deepEqual(outline(place(6, p("one"), p(), p("two"))), ["one", "Step 1: [[Do it]]", "[[Why]]", "two"]);
});

test("the next step number follows the steps above the cursor", () => {
  const guide = doc(h(3, "Bước 1: Mở vỏ"), p("a"), h(3, "Bước 2: Lắp RAM"), p("b"));
  assert.equal(nextStepNumber(guide, guide.content.size), 3);
  assert.equal(nextStepNumber(guide, guide.child(0).nodeSize + 1), 2);
  assert.equal(nextStepNumber(doc(p("a")), 2), 1);
});

test("hint positions are right after a line break", () => {
  const withBreak = schema.nodeFromJSON({
    type: "doc",
    content: [{ type: "paragraph", content: [...text("a"), { type: "hardBreak" }, ...text("b [[c]]")] }],
  });
  const [hint] = findHints(withBreak);
  assert.equal(withBreak.textBetween(hint.from, hint.to), "[[c]]");
  assert.deepEqual(findHints(doc({ type: "codeBlock", content: text("[[ -f x ]]") })), []);
});

test("a complete guide has no problems, a bare one lists what is missing", () => {
  const step = (n: number, ...body: object[]) => [h(3, `Step ${n}: Do it`), p("how"), ...body];
  assert.deepEqual(
    kinds(callout("summary"), checklist, ...step(1, code), ...step(2, code, callout("check")), ...step(3, code), h(2, "If something goes wrong")),
    [],
  );
  assert.deepEqual(kinds(...step(1), ...step(3, code), p("[[later]]"), ...step(4)), [
    "hint:1", "step_order:1", "step_picture:2", "summary:1", "needs:1", "check:1", "trouble:1",
  ]);
});

test("other articles are only checked for template text", () => {
  assert.deepEqual(kinds(h(2, "Why RAM matters"), p("text")), []);
  assert.deepEqual(kinds(h(2, "Step 1: Only one"), p("[[x]] and [[y]]")), ["hint:2"]);
});
