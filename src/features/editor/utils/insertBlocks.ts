import type { Editor } from "@tiptap/core";
import { DOMParser as ProseMirrorDOMParser, Fragment, type Node as ProseMirrorNode } from "@tiptap/pm/model";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { blockEndAt } from "./editorImage";
import { findHints } from "./guideChecks";

/**
 * Inserts blocks after the one that holds the cursor. An empty line under the
 * cursor is used up. Then the first [[text to replace]] is selected, so the
 * author can type at once.
 */
export function placeBlocksAtCursor(
  state: EditorState,
  nodes: readonly ProseMirrorNode[],
  at: number = state.selection.to,
): Transaction {
  const { tr } = state;
  const end = blockEndAt(state.doc, at);
  const line = state.doc.resolve(end).nodeBefore;
  const from = line?.type.name === "paragraph" && line.content.size === 0 ? end - line.nodeSize : end;
  const content = Fragment.from([...nodes]);
  tr.replaceWith(from, end, content);

  const to = from + content.size;
  const hint = findHints(tr.doc).find((h) => h.from >= from && h.to <= to);
  tr.setSelection(
    hint
      ? TextSelection.create(tr.doc, hint.from, hint.to)
      : TextSelection.near(tr.doc.resolve(from + 1)),
  );
  return tr.scrollIntoView();
}

/** `html` must come from our own templates, not from outside. */
export function insertHtmlAtCursor(editor: Editor, html: string, at?: number): void {
  const holder = new DOMParser().parseFromString(html, "text/html").body;
  const parsed = ProseMirrorDOMParser.fromSchema(editor.schema).parse(holder);
  editor.view.dispatch(placeBlocksAtCursor(editor.state, parsed.children, at));
  editor.view.focus();
}
