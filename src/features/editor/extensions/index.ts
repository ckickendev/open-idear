import type { Extensions } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import ImageExtension from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyleKit } from "@tiptap/extension-text-style";
import FileHandler from "@tiptap/extension-file-handler";
import {
  Table,
  TableRow,
  TableHeader,
  TableCell,
} from "@tiptap/extension-table";
import type { Editor } from "@tiptap/react";

import { HardBreakExtension } from "./hardBreak";
import { SelectionExtension } from "./selection";
import { RawHtmlExtension } from "./rawHtml";
import { ImagePlaceholderExtension } from "./imagePlaceholder";
import { ProductEmbedExtension } from "./productEmbed";

// ─── Types ──────────────────────────────────────────────────────────────────

interface ImageDropCallbacks {
  /** Called when images are dropped/pasted. Should upload to CDN and return URL. */
  onImageFile?: (file: File, pos: number, editor: Editor) => void;
}

interface ExtensionBundleOptions {
  placeholder?: string;
  imageCallbacks?: ImageDropCallbacks;
}

// ─── Extension Bundle Factory ───────────────────────────────────────────────

/**
 * Creates the standard set of Tiptap extensions for the OpenIdear editor.
 *
 * Centralizes all extension configuration in one place so the editor hook
 * doesn't need to know about individual extension setup.
 */
export function createEditorExtensions(
  options: ExtensionBundleOptions = {},
): Extensions {
  const { placeholder = "Start writing your ideas...", imageCallbacks } =
    options;

  return [
    StarterKit.configure({
      codeBlock: {
        exitOnArrowDown: true,
        exitOnTripleEnter: true,
        defaultLanguage: "plaintext",
        HTMLAttributes: {
          class: "my-code-block",
        },
      },
      paragraph: {
        HTMLAttributes: {
          class: "",
        },
      },
      link: {
        openOnClick: false,
        HTMLAttributes: {
          class: "editor-link",
        },
      },
      underline: {
        HTMLAttributes: {
          class: "underline",
        },
      },
    }),
    TextStyleKit.configure({
      color: {
        types: ["textStyle"],
      },
    }),
    HardBreakExtension,
    SelectionExtension,
    ImageExtension.extend({
      addAttributes() {
        return {
          ...this.parent?.(),
          "data-media-id": {
            default: null,
            parseHTML: (element) => element.getAttribute("data-media-id"),
            renderHTML: (attributes) => {
              if (!attributes["data-media-id"]) return {};
              return { "data-media-id": attributes["data-media-id"] };
            },
          },
          "data-attribution-url": {
            default: null,
            parseHTML: (element) => element.getAttribute("data-attribution-url"),
            renderHTML: (attributes) => {
              if (!attributes["data-attribution-url"]) return {};
              return { "data-attribution-url": attributes["data-attribution-url"] };
            },
          },
          "data-provider": {
            default: null,
            parseHTML: (element) => element.getAttribute("data-provider"),
            renderHTML: (attributes) => {
              if (!attributes["data-provider"]) return {};
              return { "data-provider": attributes["data-provider"] };
            },
          },
          caption: {
            default: null,
            parseHTML: (element) => element.getAttribute("data-caption") || element.getAttribute("caption"),
            renderHTML: (attributes) => {
              if (!attributes.caption) return {};
              return { "data-caption": attributes.caption };
            },
          },
        };
      },
    }).configure({
      inline: false,
      allowBase64: false, // ← Never store base64 in editor state
      HTMLAttributes: {
        class: "max-w-full rounded-xl",
      },
    }),
    Placeholder.configure({
      placeholder,
    }),
    TextAlign.configure({
      types: ["heading", "paragraph", "tableCell", "tableHeader"],
    }),
    Table.configure({
      resizable: false,
      HTMLAttributes: {
        class: "tiptap-table",
      },
    }),
    TableRow,
    TableHeader,
    TableCell,
    RawHtmlExtension,
    ImagePlaceholderExtension,
    ProductEmbedExtension,
    FileHandler.configure({
      allowedMimeTypes: [
        "image/png",
        "image/jpeg",
        "image/gif",
        "image/webp",
      ],
      onDrop: (currentEditor, files, pos) => {
        if (imageCallbacks?.onImageFile) {
          files.forEach((file) => {
            imageCallbacks.onImageFile!(file, pos, currentEditor);
          });
        }
      },
      onPaste: (currentEditor, files, htmlContent) => {
        if (htmlContent) return false;
        if (imageCallbacks?.onImageFile) {
          const pos = currentEditor.state.selection.anchor;
          files.forEach((file) => {
            imageCallbacks.onImageFile!(file, pos, currentEditor);
          });
        }
      },
    }),
  ];
}

// Re-export individual extensions for direct use
export { HardBreakExtension } from "./hardBreak";
export { SelectionExtension } from "./selection";
export { RawHtmlExtension } from "./rawHtml";
export { ImagePlaceholderExtension } from "./imagePlaceholder";
export { ProductEmbedExtension } from "./productEmbed";

