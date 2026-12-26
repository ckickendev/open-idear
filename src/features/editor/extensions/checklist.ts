import { Extension, wrappingInputRule } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    checklist: {
      toggleChecklist: () => ReturnType;
    };
  }
}

/** A bullet list with boxes. Readers can tick them; see SanitizedHtmlView. Typing "[] " starts one. */
export const ChecklistExtension = Extension.create({
  name: "checklist",

  addGlobalAttributes() {
    return [
      {
        types: ["bulletList"],
        attributes: {
          checklist: {
            default: false,
            parseHTML: (element) => element.classList.contains("guide-checklist"),
            renderHTML: (attributes) => (attributes.checklist ? { class: "guide-checklist" } : {}),
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      toggleChecklist:
        () =>
        ({ editor, chain }) => {
          if (editor.isActive("bulletList", { checklist: true })) return chain().toggleBulletList().run();
          if (editor.isActive("bulletList")) {
            return chain().updateAttributes("bulletList", { checklist: true }).run();
          }
          return chain().toggleBulletList().updateAttributes("bulletList", { checklist: true }).run();
        },
    };
  },

  addInputRules() {
    return [
      wrappingInputRule({
        find: /^\s*\[\s?\]\s$/,
        type: this.editor.schema.nodes.bulletList,
        getAttributes: () => ({ checklist: true }),
      }),
    ];
  },
});
