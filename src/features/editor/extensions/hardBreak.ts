import { Extension } from "@tiptap/core";

/**
 * Custom hard break extension.
 *
 * Shift+Enter inserts a soft line break (<br>) while Enter preserves
 * standard TipTap block splitting (paragraphs, headings, lists, blockquotes, tables).
 */
export const HardBreakExtension = Extension.create({
  name: "customHardBreak",

  addKeyboardShortcuts() {
    return {
      "Shift-Enter": () => {
        if (this.editor.isActive("codeBlock")) {
          return false;
        }
        return this.editor.commands.setHardBreak();
      },
    };
  },
});
