import type { Extensions } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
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
import { ArticleImageExtension } from "./articleImage";
import { ImageUploadExtension } from "./imageUpload";
import { ImagePlaceholderExtension } from "./imagePlaceholder";
import { ProductEmbedExtension } from "./productEmbed";
import { MermaidPreviewExtension } from "./mermaidPreview";
import { CalloutExtension } from "./callout";
import { ChecklistExtension } from "./checklist";
import { TemplateHintExtension } from "./templateHint";
import en from "@/app/locales/en";
import vi from "@/app/locales/vi";
import { useLanguageStore } from "@/store/useLanguage";

// ─── Types ──────────────────────────────────────────────────────────────────

interface ImageDropCallbacks {
  /** Called when images are dropped/pasted. Should upload them and insert the URLs. */
  onImageFiles?: (files: File[], pos: number, editor: Editor) => void;
}

interface ExtensionBundleOptions {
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
  const { imageCallbacks } = options;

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
    ArticleImageExtension,
    ImageUploadExtension,
    Placeholder.configure({
      placeholder: ({ editor, node }) => {
        const { blocks } = (useLanguageStore.getState().lang === "vi" ? vi : en).editor;
        if (node.type.name === "heading") return blocks.heading_hint;
        return editor.isEmpty ? blocks.start_hint : blocks.slash_hint;
      },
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
    CalloutExtension,
    ChecklistExtension,
    TemplateHintExtension,
    MermaidPreviewExtension.configure({
      getTexts: () => (useLanguageStore.getState().lang === "vi" ? vi : en).diagram,
    }),
    FileHandler.configure({
      allowedMimeTypes: [
        "image/png",
        "image/jpeg",
        "image/gif",
        "image/webp",
      ],
      onDrop: (currentEditor, files, pos) => {
        imageCallbacks?.onImageFiles?.(files, pos, currentEditor);
      },
      onPaste: (currentEditor, files, htmlContent) => {
        if (htmlContent) return false;
        imageCallbacks?.onImageFiles?.(
          files,
          currentEditor.state.selection.to,
          currentEditor,
        );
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

