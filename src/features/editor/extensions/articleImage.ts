import ImageExtension from "@tiptap/extension-image";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { ImageNodeView } from "../components/ImageNodeView";

/** Keeps an attribute under the same name in the document and in the HTML. */
function dataAttribute(name: string) {
  return {
    default: null,
    parseHTML: (element: HTMLElement) => element.getAttribute(name),
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes[name] ? { [name]: attributes[name] } : {},
  };
}

/**
 * The article image: caption, credit, size and media id on top of the TipTap
 * image. New attributes must also be allowed in lib/security/sanitizeHtml.ts
 * and in the backend's utils/articleContract.js, or they are lost on save.
 */
export const ArticleImageExtension = ImageExtension.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      "data-media-id": dataAttribute("data-media-id"),
      "data-attribution-url": dataAttribute("data-attribution-url"),
      "data-provider": dataAttribute("data-provider"),
      // "small" or "medium"; empty means full width
      "data-size": dataAttribute("data-size"),
      caption: {
        default: null,
        parseHTML: (element) =>
          element.getAttribute("data-caption") || element.getAttribute("caption"),
        renderHTML: (attributes) =>
          attributes.caption ? { "data-caption": attributes.caption } : {},
      },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageNodeView);
  },
}).configure({
  inline: false,
  allowBase64: false, // ← Never store base64 in editor state
  HTMLAttributes: {
    class: "max-w-full rounded-xl",
  },
});
