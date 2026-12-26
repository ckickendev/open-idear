import { Node } from "@tiptap/core";
import { isCalloutVariant, type CalloutVariant } from "../utils/guideBlocks";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    callout: {
      /** Puts the selected blocks in a callout, or changes the kind of the current one */
      setCallout: (variant: CalloutVariant) => ReturnType;
      /** Takes the text out of the callout */
      unsetCallout: () => ReturnType;
    };
  }
}

/** A coloured box for a tip, warning, check and so on. The label comes from styles/guideBlocks.css. */
export const CalloutExtension = Node.create({
  name: "callout",
  group: "block",
  content: "(paragraph | bulletList | orderedList | codeBlock | image)+",
  defining: true,

  addAttributes() {
    return {
      variant: {
        default: "tip",
        rendered: false,
        parseHTML: (element) => {
          const variant = element.className.match(/guide-callout--([a-z]+)/)?.[1];
          return isCalloutVariant(variant) ? variant : "info";
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: "div.guide-callout" }];
  },

  renderHTML({ node }) {
    return ["div", { class: `guide-callout guide-callout--${node.attrs.variant}`, role: "note" }, 0];
  },

  addCommands() {
    return {
      setCallout:
        (variant) =>
        ({ editor, commands }) =>
          editor.isActive(this.name)
            ? commands.updateAttributes(this.name, { variant })
            : commands.wrapIn(this.name, { variant }),
      unsetCallout:
        () =>
        ({ commands }) =>
          commands.lift(this.name),
    };
  },
});
