// The one place that builds and places image nodes, so every way of adding an
// image keeps its alt text, caption, credit and media id.

import type { Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Selection, type EditorState, type Transaction } from "@tiptap/pm/state";

export type ImageSize = "small" | "medium";

export interface ImageDetails {
  src: string;
  alt?: string;
  mediaId?: string;
  caption?: string;
  author?: string;
  attributionUrl?: string;
  provider?: string;
}

export type ImageTarget =
  /** After the block that holds the cursor */
  | { type: "cursor" }
  /** Swap the image or placeholder at `pos`. `src` finds the image again if it moved. */
  | { type: "replace"; pos: number; src?: string };

/** Sent by the image toolbar, handled by EditorShell. */
export const IMAGE_ACTION_EVENT = "editor-image-action";

export interface ImageActionDetail {
  action: "replace" | "edit";
  pos: number;
  src: string;
  mediaId?: string;
}

export function buildImageAttrs(image: ImageDetails): Record<string, string> {
  const attrs: Record<string, string> = { src: image.src, alt: image.alt || "" };
  if (image.mediaId) attrs["data-media-id"] = image.mediaId;
  if (image.caption) attrs.caption = image.caption;
  if (image.author) {
    attrs.title = `Photo by ${image.author}${image.provider ? ` on ${image.provider}` : ""}`;
  }
  if (image.attributionUrl) attrs["data-attribution-url"] = image.attributionUrl;
  if (image.provider) attrs["data-provider"] = image.provider;
  return attrs;
}

/**
 * Records an image's real size, so the article page can reserve its space before
 * it loads. This is not an edit by the author: it adds no undo step and does not
 * mark the article as changed; the size is stored with the next save.
 */
export function recordImageSize(editor: Editor, pos: number, src: string, width: number, height: number): void {
  const attrs = editor.state.doc.nodeAt(pos)?.attrs;
  if (!attrs || attrs.src !== src || !(width > 0) || !(height > 0)) return;
  if (attrs.width || attrs.height) return;
  editor.view.dispatch(
    editor.state.tr
      .setNodeAttribute(pos, "width", width)
      .setNodeAttribute(pos, "height", height)
      .setMeta("addToHistory", false)
      .setMeta("preventUpdate", true),
  );
}

/** Turns a Media Library asset into image details. */
export function mediaAssetToImage(media: {
  _id?: string;
  mimeType?: string;
  altText?: string;
  urls?: { original?: string; webp?: string };
}): ImageDetails {
  // The webp copy of a GIF is a single still frame
  const isGif = media.mimeType === "image/gif";
  const src = (isGif ? media.urls?.original : media.urls?.webp) || media.urls?.original || "";
  return { src, alt: media.altText || "", mediaId: media._id };
}

/** Finds the image with this `src` that is nearest to `pos`. */
export function findImagePos(doc: ProseMirrorNode, pos: number, src?: string): number | null {
  if (!src) {
    const node = pos >= 0 && pos < doc.content.size ? doc.nodeAt(pos) : null;
    return node?.type.name === "image" ? pos : null;
  }
  let best: number | null = null;
  doc.descendants((node, nodePos) => {
    if (node.type.name !== "image" || node.attrs.src !== src) return;
    if (best === null || Math.abs(nodePos - pos) < Math.abs(best - pos)) best = nodePos;
  });
  return best;
}

/** The section heading and the text just before and after the image at `pos`. */
export function textAroundImage(doc: ProseMirrorNode, pos: number): string {
  const index = doc.resolve(pos).index(0);
  let heading = "";
  let before = "";
  let after = "";
  for (let i = index - 1; i >= 0 && !heading; i--) {
    const block = doc.child(i);
    if (block.type.name === "heading") heading = block.textContent;
    else before ||= block.textContent.trim();
  }
  for (let i = index + 1; i < doc.childCount && !after; i++) {
    const block = doc.child(i);
    if (block.type.name === "heading") break;
    after = block.textContent.trim();
  }
  return [heading, before.slice(-600), after.slice(0, 600)].filter(Boolean).join("\n");
}

/** The end of the top-level block that holds `pos`. */
export function blockEndAt(doc: ProseMirrorNode, pos: number): number {
  const $pos = doc.resolve(Math.max(0, Math.min(pos, doc.content.size)));
  return $pos.depth === 0 ? $pos.pos : $pos.after(1);
}

/**
 * Inserts a block at a top-level position. An empty paragraph just before it is
 * used up, so adding an image on a new line leaves no gap. Returns its position.
 */
export function insertBlockAt(tr: Transaction, node: ProseMirrorNode, pos: number): number {
  const before = tr.doc.resolve(pos).nodeBefore;
  const useEmptyLine = before?.type.name === "paragraph" && before.content.size === 0;
  const at = useEmptyLine ? pos - before.nodeSize : pos;
  tr.replaceWith(at, pos, node);
  return at;
}

/**
 * Puts the text cursor after the block at `pos`, never on it: typing while an
 * image is selected would delete the image.
 */
export function moveCursorAfter(tr: Transaction, pos: number): void {
  const after = pos + (tr.doc.nodeAt(pos)?.nodeSize ?? 0);
  if (!Selection.findFrom(tr.doc.resolve(after), 1, true)) {
    tr.insert(after, tr.doc.type.schema.nodes.paragraph.create());
  }
  const next = Selection.findFrom(tr.doc.resolve(after), 1, true);
  if (next) tr.setSelection(next);
}

/** Inserts a block after the one that holds the cursor. */
export function placeBlockAtCursor(
  state: EditorState,
  node: ProseMirrorNode,
): { tr: Transaction; pos: number } {
  const tr = state.tr;
  const pos = insertBlockAt(tr, node, blockEndAt(state.doc, state.selection.to));
  moveCursorAfter(tr, pos);
  return { tr, pos };
}

export function placeImage(
  state: EditorState,
  image: ImageDetails,
  target: ImageTarget,
): { tr: Transaction; pos: number } {
  const imageType = state.schema.nodes.image;
  const attrs = buildImageAttrs(image);

  if (target.type === "replace") {
    const pos = findImagePos(state.doc, target.pos, target.src);
    if (pos !== null) {
      // Keep the author's caption and size; the old picture's credit must go
      const old = state.doc.nodeAt(pos)!.attrs;
      const next = imageType.create({
        ...attrs,
        caption: attrs.caption || old.caption,
        "data-size": old["data-size"],
      });
      return { tr: state.tr.replaceWith(pos, pos + 1, next), pos };
    }
    const placeholder =
      target.pos >= 0 && target.pos < state.doc.content.size ? state.doc.nodeAt(target.pos) : null;
    if (placeholder?.type.name === "imagePlaceholder") {
      const end = target.pos + placeholder.nodeSize;
      return {
        tr: state.tr.replaceWith(target.pos, end, imageType.create(attrs)),
        pos: target.pos,
      };
    }
  }

  return placeBlockAtCursor(state, imageType.create(attrs));
}

/** Adds or swaps an image in the editor. Returns where it ended up. */
export function insertImage(editor: Editor, image: ImageDetails, target: ImageTarget): number {
  const { tr, pos } = placeImage(editor.state, image, target);
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
  return pos;
}

/**
 * Points an image at its edited version. Alt, caption, credit and size stay,
 * because it is still the same picture. Returns false when the image is gone.
 */
export function swapEditedImage(
  editor: Editor,
  target: { pos: number; src: string },
  edited: ImageDetails,
): boolean {
  const { state } = editor;
  const pos = findImagePos(state.doc, target.pos, target.src);
  if (pos === null) return false;
  editor.view.dispatch(
    state.tr.setNodeMarkup(pos, undefined, {
      ...state.doc.nodeAt(pos)!.attrs,
      src: edited.src,
      "data-media-id": edited.mediaId ?? null,
      width: null,
      height: null,
    }),
  );
  return true;
}
