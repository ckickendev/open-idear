// Article images: placing and swapping them in the editor, keeping their
// details through AI redrafts, and showing caption, credit and size to readers.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Schema, type Node as ProseMirrorNode } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import {
  findImagePos,
  mediaAssetToImage,
  placeImage,
  swapEditedImage,
  textAroundImage,
  type ImageTarget,
} from "../utils/editorImage.ts";
import { restoreImageDetails } from "../utils/editorImagePreservation.ts";
import { buildSanitizedHtmlSegments } from "../../../lib/security/sanitizeHtml.ts";
import { unwrapEnvelope } from "../../../lib/api/unwrapEnvelope.ts";

const nullable = (names: string[]) =>
  Object.fromEntries(names.map((name) => [name, { default: null }]));

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "text*" },
    imagePlaceholder: { group: "block", atom: true },
    image: {
      group: "block",
      attrs: nullable([
        "src", "alt", "title", "width", "height", "caption",
        "data-media-id", "data-attribution-url", "data-provider", "data-size",
      ]),
    },
    text: {},
  },
});
const p = (text = "") => schema.nodes.paragraph.create(null, text ? schema.text(text) : null);
const img = (attrs: Record<string, string>) => schema.nodes.image.create(attrs);
const names = (doc: ProseMirrorNode) =>
  doc.children.map((n) => (n.type.name === "paragraph" ? `p:${n.textContent}` : n.type.name));

function stateWith(blocks: ProseMirrorNode[], cursor = 1) {
  const doc = schema.nodes.doc.create(null, blocks);
  const state = EditorState.create({ doc });
  return state.apply(state.tr.setSelection(TextSelection.near(doc.resolve(cursor))));
}
const place = (state: EditorState, target: ImageTarget, src = "https://x/new.png") => {
  const { tr, pos } = placeImage(state, { src, alt: "New" }, target);
  return { state: state.apply(tr), pos };
};

test("an image goes after the paragraph with the cursor and never splits it", () => {
  const { state, pos } = place(stateWith([p("hello"), p("world")], 3), { type: "cursor" });
  assert.deepEqual(names(state.doc), ["p:hello", "image", "p:world"]);
  assert.equal(state.doc.nodeAt(pos)?.attrs.src, "https://x/new.png");
  assert.equal(state.selection.$from.parent.textContent, "world");
});

test("an image on an empty line takes that line, and the cursor moves below", () => {
  const { state } = place(stateWith([p("a"), p()], 4), { type: "cursor" });
  assert.deepEqual(names(state.doc), ["p:a", "image", "p:"]);
  assert.ok(state.selection instanceof TextSelection);
});

test("replacing an image keeps caption and size but drops the old credit", () => {
  const old = img({
    src: "https://x/old.png", alt: "Old", caption: "My caption", "data-size": "small",
    title: "Photo by A", "data-attribution-url": "https://a",
  });
  // The position is stale on purpose: the author typed above the image meanwhile
  const { state } = place(stateWith([p("abc"), old]), {
    type: "replace", pos: 0, src: "https://x/old.png",
  });
  const attrs = state.doc.child(1).attrs;
  assert.equal(attrs.src, "https://x/new.png");
  assert.equal(attrs.alt, "New");
  assert.equal(attrs.caption, "My caption");
  assert.equal(attrs["data-size"], "small");
  assert.equal(attrs.title, null);
  assert.equal(attrs["data-attribution-url"], null);
});

test("a placeholder is swapped in place", () => {
  const state = stateWith([p("a"), schema.nodes.imagePlaceholder.create(), p("b")]);
  assert.deepEqual(names(place(state, { type: "replace", pos: 3 }).state.doc), ["p:a", "image", "p:b"]);
});

test("replacing something that is gone falls back to the cursor", () => {
  const { state } = place(stateWith([p("a"), p("b")]), { type: "replace", pos: 3, src: "https://x/gone" });
  assert.deepEqual(names(state.doc), ["p:a", "image", "p:b"]);
});

test("the nearest of two equal images is found", () => {
  const same = { src: "https://x/a.png" };
  const doc = stateWith([img(same), p("abc"), img(same)]).doc;
  assert.equal(findImagePos(doc, 5, same.src), 6);
  assert.equal(findImagePos(doc, 1, same.src), 0);
  assert.equal(findImagePos(doc, 1, "https://x/none"), null);
});

test("an AI edit changes the file only", () => {
  let state = stateWith([
    img({ src: "https://x/a.png", alt: "Alt", caption: "Cap", title: "Photo by A", "data-media-id": "1" }),
  ]);
  const view = { dispatch: (tr: Parameters<EditorState["apply"]>[0]) => { state = state.apply(tr); } };
  const editor = { get state() { return state; }, view } as unknown as Parameters<typeof swapEditedImage>[0];
  const target = { pos: 0, src: "https://x/a.png" };
  assert.equal(swapEditedImage(editor, target, { src: "https://x/b.png", mediaId: "2", alt: "Cropped — a" }), true);
  const { src, alt, caption, title } = state.doc.child(0).attrs;
  assert.deepEqual({ src, alt, caption, title }, { src: "https://x/b.png", alt: "Alt", caption: "Cap", title: "Photo by A" });
  assert.equal(swapEditedImage(editor, target, { src: "https://x/c.png" }), false);
});

test("a GIF keeps its animated original", () => {
  const urls = { original: "o.gif", webp: "w.webp" };
  assert.equal(mediaAssetToImage({ mimeType: "image/gif", urls }).src, "o.gif");
  assert.equal(mediaAssetToImage({ mimeType: "image/png", urls }).src, "w.webp");
});

test("caption, size and media id survive an AI redraft", () => {
  const html = restoreImageDetails('<p>x</p><img src="https://x/a.png?a=1&amp;b=2" alt="A">', [
    { src: "https://x/a.png?a=1&b=2", alt: "A", caption: 'Say "hi" $& <b>', size: "medium", mediaId: "42", sectionIndex: 0 },
  ]);
  assert.ok(html.includes('data-caption="Say &quot;hi&quot; $&amp; &lt;b&gt;"'), html);
  assert.ok(html.includes('data-size="medium"') && html.includes('data-media-id="42"'));
});

const render = (html: string) =>
  buildSanitizedHtmlSegments(html).map((segment) => segment.content).join("");

test("readers see caption, credit link and size", () => {
  const html = render(
    '<img src="https://x/a.png" alt="A" title="Photo by Ann on unsplash" data-caption="A fast SSD" data-attribution-url="https://unsplash.com/p" data-size="small">',
  );
  assert.ok(html.startsWith('<figure class="article-figure article-figure--small">'), html);
  assert.ok(html.includes("<figcaption>A fast SSD "));
  assert.ok(html.includes('<a href="https://unsplash.com/p" target="_blank" rel="noopener noreferrer">Photo by Ann on unsplash</a>'));
});

test("captions and credits cannot inject markup", () => {
  const html = render(
    '<img src="https://x/a.png" data-caption="&lt;script&gt;alert(1)&lt;/script&gt;" data-attribution-url="javascript:alert(1)" data-size="x&quot; onload=&quot;y">',
  );
  assert.ok(!/<script|javascript:|onload/i.test(html), html);
  assert.ok(html.includes("&lt;script&gt;"));
});

test("a plain image is untouched, and a written credit is not repeated", () => {
  assert.ok(!render('<img src="https://x/a.png" alt="A">').includes("<figure"));
  const credited = '<img src="https://x/a.png" title="Photo by Ann">';
  assert.ok(render(credited).includes("article-figure__credit"));
  assert.ok(!render(`${credited}<p><em>Photo by Ann on unsplash</em></p>`).includes("article-figure__credit"));
});

test("the backend envelope is unwrapped once", () => {
  const ok = { success: true, status: 200 };
  assert.deepEqual(unwrapEnvelope({ ...ok, data: { status: "success", data: { media: [] } } }).data, { media: [] });
  assert.deepEqual(unwrapEnvelope({ ...ok, data: { media: [] } }).data, { media: [] });
  assert.equal(unwrapEnvelope({ success: false, status: 500, data: null }).data, null);
});

test("AI gets the section around the image, not the next section", () => {
  const withHeading = new Schema({
    nodes: {
      doc: { content: "block+" },
      heading: { group: "block", content: "text*" },
      paragraph: { group: "block", content: "text*" },
      image: { group: "block" },
      text: {},
    },
  });
  const node = (type: string, text?: string) =>
    withHeading.nodes[type].create(null, text ? withHeading.text(text) : null);
  const doc = withHeading.nodes.doc.create(null, [
    node("heading", "Cache"), node("paragraph", "Far"), node("paragraph", "Near"),
    node("image"), node("paragraph"), node("heading", "Queue"), node("paragraph", "Other"),
  ]);
  let pos = -1;
  doc.descendants((n, p) => { if (n.type.name === "image") pos = p; });
  assert.equal(textAroundImage(doc, pos), "Cache\nNear");
});
