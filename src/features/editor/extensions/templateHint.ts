import { Extension } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { findHints } from "../utils/guideChecks";

const key = new PluginKey<DecorationSet>("templateHint");

const decorate = (doc: ProseMirrorNode) =>
  DecorationSet.create(
    doc,
    findHints(doc).map(({ from, to }) => Decoration.inline(from, to, { class: "template-hint" })),
  );

/** Marks [[text to replace]]. A click selects all of it, so typing replaces it. */
export const TemplateHintExtension = Extension.create({
  name: "templateHint",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key,
        state: {
          init: (_, { doc }) => decorate(doc),
          apply: (tr, old) => (tr.docChanged ? decorate(tr.doc) : old),
        },
        props: {
          decorations: (state) => key.getState(state),
          handleClick: (view, pos) => {
            const hint = findHints(view.state.doc).find(({ from, to }) => pos > from && pos < to);
            if (!hint || !view.state.selection.empty) return false;
            view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, hint.from, hint.to)));
            return true;
          },
        },
      }),
    ];
  },
});
