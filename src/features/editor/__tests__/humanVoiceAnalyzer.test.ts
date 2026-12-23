// Run: node --experimental-strip-types src/features/editor/__tests__/humanVoiceAnalyzer.test.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Schema } from "@tiptap/pm/model";
import { analyzeHumanVoice } from "../utils/humanVoiceAnalyzer.ts";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "text*" },
    heading: { group: "block", content: "text*", attrs: { level: { default: 2 } } },
    blockquote: { group: "block", content: "paragraph+" },
    codeBlock: { group: "block", content: "text*", attrs: { language: { default: "" } } },
    text: {},
  },
});
const h = (text: string) => schema.node("heading", { level: 2 }, [schema.text(text)]);
const p = (text: string) => schema.node("paragraph", null, [schema.text(text)]);
const quote = (text: string) => schema.node("blockquote", null, [p(text)]);
const code = (text: string) => schema.node("codeBlock", { language: "bash" }, [schema.text(text)]);

const analyze = (...blocks: ReturnType<typeof p>[]) => {
  const doc = schema.node("doc", null, blocks);
  const report = analyzeHumanVoice({ state: { doc } } as never);
  return { ...report, doc, kinds: report.issues.map((issue) => issue.kind) };
};
const abstract = "This part stays general and never shows the reader what it means in practice at home. ".repeat(5).trim();
const good = "Your cart is full and one drive costs twice as much.";

describe("Human Voice score", () => {
  it("leaves a natural article alone", () => {
    const report = analyze(p(good), h("Speed"), p("Say you copy a 50 GB game. The faster drive saves a minute."), h("Price"), p("Gen 4 costs half as much today."));
    assert.deepEqual([report.score, report.issues], [100, []]);
  });

  it("flags weak openings in both languages, only at the start", () => {
    for (const text of [
      "In today's world, storage matters to everyone.",
      "As demand for fast storage continues to grow, buyers are confused.",
      "This guide will explain which drive to buy.",
      "Trong bối cảnh công nghệ thay đổi, ổ cứng rất đáng quan tâm.",
      "Ngày nay, ai cũng cần một chiếc ổ cứng nhanh.",
      `You ${"really ".repeat(36)}need a drive.`,
    ]) {
      assert.deepEqual(analyze(p(text)).kinds, ["weak_opening"], text);
      assert.deepEqual(analyze(p(good), p(text)).kinds, [], `not an opening: ${text}`);
    }
  });

  it("flags Vietnamese stock phrases", () => {
    const report = analyze(p("Bạn đang phân vân giữa hai ổ cứng?"), p("Không thể phủ nhận tốc độ đóng vai trò quan trọng ở đây."));
    assert.deepEqual(report.kinds, ["ai_cliche"]);
  });

  it("flags paragraphs that start alike", () => {
    const report = analyze(p(good), p("If you play games, buy Gen 4."), p("If you edit video, buy Gen 5."), p("If you only browse, buy neither."));
    assert.deepEqual(report.kinds, ["repeated_pattern"]);
    assert.match(report.issues[0].label, /3 paragraphs start with "if you"/);
    assert.equal(report.doc.textBetween(report.issues[0].from, report.issues[0].to), "If you only browse, buy neither.");
  });

  it("flags sections that are built alike", () => {
    const callouts = ["Speed", "Heat", "Price"].flatMap((name, i) => [h(name), p(`${name} depends on 2 things here.`), quote(`Label ${i}: pick what you need today.`)]);
    assert.deepEqual(analyze(p(good), ...callouts).kinds, ["repeated_pattern"]);
    const sameShape = ["Speed", "Heat", "Price"].flatMap((name) => [h(name), code("run 1"), p(`${name} depends on 2 things here.`)]);
    assert.deepEqual(analyze(p(good), ...sameShape).kinds, ["repeated_pattern"]);
  });

  it("flags long sections without an example, but not a conclusion", () => {
    const report = analyze(p(good), h("Speed"), p(abstract), h("Kết luận"), p(abstract.replace("This part", "The end")));
    assert.deepEqual(report.kinds, ["no_example"]);
    assert.equal(report.issues[0].canHumanize, false);
    assert.equal(report.doc.textBetween(report.issues[0].from, report.issues[0].to), "Speed");
    assert.deepEqual(analyze(p(good), h("Speed"), p(abstract), code("ls")).kinds, []);
    assert.deepEqual(analyze(p(good), h("Speed"), p(`${abstract} Ví dụ, bạn mở một game nặng.`)).kinds, []);
  });

  it("allows longer paragraphs in Vietnamese", () => {
    const text = `Bạn ${"chọn ổ ".repeat(55)}.`;
    assert.deepEqual(analyze(p(text.replace("Bạn", "Bạn mua."))).kinds, []);
    assert.deepEqual(analyze(p(`Bạn mua. ${"chọn ổ ".repeat(70)}`)).kinds, ["wall_of_text"]);
  });
});
