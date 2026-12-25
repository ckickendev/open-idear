// Shows a card in the article while a pasted or dropped image uploads.
// The card is a decoration, not a node, so it is never saved with the article.

import { Extension, type Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { ReactRenderer } from "@tiptap/react";
import { ImageUploadCard } from "../components/ImageUploadCard";
import {
  blockEndAt,
  buildImageAttrs,
  insertBlockAt,
  moveCursorAfter,
  type ImageDetails,
} from "../utils/editorImage";

interface UploadItem {
  id: string;
  fileName: string;
  previewUrl: string;
  /** Set when the upload failed */
  error?: string;
  onRetry: () => void;
  onDismiss: () => void;
}

type UploadMeta =
  | { type: "add"; item: UploadItem; pos: number }
  | { type: "fail"; id: string; error: string }
  | { type: "retry"; id: string }
  | { type: "remove"; id: string };

const uploadKey = new PluginKey<DecorationSet>("imageUpload");

function createCard(editor: Editor, item: UploadItem, pos: number): Decoration {
  let renderer: ReactRenderer | null = null;
  return Decoration.widget(
    pos,
    () => {
      renderer = new ReactRenderer(ImageUploadCard, { editor, props: { ...item } });
      return renderer.element;
    },
    {
      // After the cursor side, so later cards stay below images already inserted
      side: 1,
      key: `${item.id}:${item.error ? "error" : "uploading"}`,
      item,
      stopEvent: () => true,
      ignoreSelection: true,
      destroy: () => renderer?.destroy(),
    },
  );
}

function findCard(set: DecorationSet | undefined, id: string): Decoration | undefined {
  return set?.find(undefined, undefined, (spec) => spec.item?.id === id)[0];
}

/** True when the whole document was swapped, e.g. another post was opened. */
export function replacesWholeDoc(tr: Transaction): boolean {
  let whole = false;
  tr.mapping.maps.forEach((map, index) => {
    const size = tr.docs[index].content.size;
    map.forEach((from, to) => {
      if (from === 0 && to === size) whole = true;
    });
  });
  return whole;
}

export const ImageUploadExtension = Extension.create({
  name: "imageUpload",

  addProseMirrorPlugins() {
    const { editor } = this;
    return [
      new Plugin<DecorationSet>({
        key: uploadKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, previous) {
            const meta = tr.getMeta(uploadKey) as UploadMeta | undefined;
            // Without this, a card at the very end would move into the next post
            if (!meta && tr.docChanged && replacesWholeDoc(tr)) return DecorationSet.empty;

            const set = previous.map(tr.mapping, tr.doc);
            if (!meta) return set;
            if (meta.type === "add") {
              return set.add(tr.doc, [createCard(editor, meta.item, meta.pos)]);
            }
            const card = findCard(set, meta.id);
            if (!card) return set;
            const rest = set.remove([card]);
            if (meta.type === "remove") return rest;
            const item = {
              ...(card.spec.item as UploadItem),
              error: meta.type === "fail" ? meta.error : undefined,
            };
            return rest.add(tr.doc, [createCard(editor, item, card.from)]);
          },
        },
        props: {
          decorations: (state) => uploadKey.getState(state),
        },
      }),
    ];
  },
});

function send(editor: Editor, meta: UploadMeta) {
  if (editor.isDestroyed) return;
  editor.view.dispatch(editor.state.tr.setMeta(uploadKey, meta).setMeta("addToHistory", false));
}

/** True while an image is uploading or waits for a retry. */
export function hasPendingImageUploads(editor: Editor | null): boolean {
  if (!editor || editor.isDestroyed) return false;
  return (uploadKey.getState(editor.state)?.find().length ?? 0) > 0;
}

function isEmptyParagraph(node: ProseMirrorNode | null | undefined): boolean {
  return node?.type.name === "paragraph" && node.content.size === 0;
}

function finishUpload(editor: Editor, id: string, image: ImageDetails) {
  const { state } = editor;
  const card = findCard(uploadKey.getState(state), id);
  if (!card) return; // The author removed the card or opened another post

  const tr = state.tr.setMeta(uploadKey, { type: "remove", id } satisfies UploadMeta);
  const { $from, empty } = state.selection;
  // Only move the cursor if it still waits on the line the image takes over
  const cursorWaits =
    empty && $from.depth === 1 && isEmptyParagraph($from.parent) && $from.after(1) === card.from;

  const node = state.schema.nodes.image.create(buildImageAttrs(image));
  const pos = insertBlockAt(tr, node, blockEndAt(state.doc, card.from));
  if (cursorWaits) moveCursorAfter(tr, pos);
  editor.view.dispatch(tr);
}

/**
 * Uploads files one by one, so they land in the order they were picked.
 * `upload` must throw an error with a readable message when it fails.
 */
export async function uploadImagesIntoEditor(
  editor: Editor,
  files: File[],
  pos: number,
  upload: (file: File) => Promise<ImageDetails>,
): Promise<void> {
  const cardPos = blockEndAt(editor.state.doc, pos);

  const jobs = files.map((file) => {
    const id = crypto.randomUUID();
    const previewUrl = URL.createObjectURL(file);

    const run = async () => {
      try {
        const image = await upload(file);
        if (!editor.isDestroyed) finishUpload(editor, id, image);
        URL.revokeObjectURL(previewUrl);
      } catch (err) {
        send(editor, {
          type: "fail",
          id,
          error: err instanceof Error ? err.message : "Upload failed",
        });
      }
    };

    send(editor, {
      type: "add",
      pos: cardPos,
      item: {
        id,
        fileName: file.name,
        previewUrl,
        onRetry: () => {
          send(editor, { type: "retry", id });
          void run();
        },
        onDismiss: () => {
          send(editor, { type: "remove", id });
          URL.revokeObjectURL(previewUrl);
        },
      },
    });
    return run;
  });

  for (const run of jobs) await run();
}
