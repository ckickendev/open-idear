"use client";

import React from "react";
import { Editor, useEditorState } from "@tiptap/react";
import { useTranslation } from "@/app/hook/useTranslation";
import {
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  List,
  ListOrdered,
  ListChecks,
  Lightbulb,
  Quote,
  Code,
  Minus,
  ShoppingBag,
} from "lucide-react";

interface ToolbarProps {
  editor: Editor | null;
  onInsertProduct?: () => void;
}

interface ToolbarButtonProps {
  onClick: () => void;
  isActive?: boolean;
  title: string;
  children: React.ReactNode;
}

const ToolbarButton: React.FC<ToolbarButtonProps> = ({
  onClick,
  isActive,
  title,
  children,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`p-1.5 sm:p-2 rounded-lg transition-all duration-200 cursor-pointer shrink-0 ${
      isActive
        ? "bg-[var(--color-editor-accent)]/15 text-[var(--color-editor-accent)] shadow-[0_0_0_1px_var(--color-editor-accent)]/20"
        : "text-[var(--color-editor-secondary)] hover:text-[var(--color-editor-text)] hover:bg-[var(--color-editor-elevated)]"
    }`}
    title={title}
    aria-label={title}
    aria-pressed={isActive}
  >
    {children}
  </button>
);

const Divider = () => (
  <div className="w-px h-5 bg-gradient-to-b from-transparent via-[var(--color-editor-border)] to-transparent mx-1 sm:mx-1.5 flex-shrink-0" />
);

const GroupLabel = ({ children }: { children: React.ReactNode }) => (
  <span className="sr-only">
    {children}
  </span>
);

const Toolbar: React.FC<ToolbarProps> = ({ editor, onInsertProduct }) => {
  const { t } = useTranslation();
  // TipTap does not render again when the cursor moves, so the pressed buttons would go stale
  useEditorState({ editor, selector: ({ transactionNumber }) => transactionNumber });
  if (!editor) return null;

  const iconSize = 16;

  return (
    <div
      className="w-fit max-w-full mx-auto flex items-center justify-center gap-0.5 sm:gap-1 px-2.5 sm:px-3 py-1 bg-[var(--color-editor-surface)]/80 border border-[var(--color-editor-border)]/70 rounded-xl shadow-2xs overflow-x-auto scrollbar-none scrollbar-hide no-scrollbar overscroll-x-contain"
      style={{
        scrollbarWidth: "none",
        msOverflowStyle: "none",
      }}
      role="toolbar"
      aria-label="Formatting toolbar"
    >
      {/* Text formatting */}
      <GroupLabel>Format</GroupLabel>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleBold().run()}
        isActive={editor.isActive("bold")}
        title="Bold (⌘B)"
      >
        <Bold size={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleItalic().run()}
        isActive={editor.isActive("italic")}
        title="Italic (⌘I)"
      >
        <Italic size={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleUnderline().run()}
        isActive={editor.isActive("underline")}
        title="Underline (⌘U)"
      >
        <Underline size={iconSize} />
      </ToolbarButton>

      <Divider />

      {/* Alignment */}
      <GroupLabel>Align</GroupLabel>
      <ToolbarButton
        onClick={() => editor.chain().focus().setTextAlign("left").run()}
        isActive={editor.isActive({ textAlign: "left" })}
        title="Align left"
      >
        <AlignLeft size={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().setTextAlign("center").run()}
        isActive={editor.isActive({ textAlign: "center" })}
        title="Align center"
      >
        <AlignCenter size={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().setTextAlign("right").run()}
        isActive={editor.isActive({ textAlign: "right" })}
        title="Align right"
      >
        <AlignRight size={iconSize} />
      </ToolbarButton>

      <Divider />

      {/* Lists */}
      <GroupLabel>Lists</GroupLabel>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        isActive={editor.isActive("bulletList", { checklist: false })}
        title="Bullet list"
      >
        <List size={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        isActive={editor.isActive("orderedList")}
        title="Numbered list"
      >
        <ListOrdered size={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleChecklist().run()}
        isActive={editor.isActive("bulletList", { checklist: true })}
        title={t("editor.blocks.checklist.label")}
      >
        <ListChecks size={iconSize} />
      </ToolbarButton>

      <Divider />

      {/* Block elements */}
      <GroupLabel>Block</GroupLabel>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
        isActive={editor.isActive("blockquote")}
        title="Blockquote (⌘⇧B)"
      >
        <Quote size={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() =>
          editor.isActive("callout")
            ? editor.chain().focus().unsetCallout().run()
            : editor.chain().focus().setCallout("tip").run()
        }
        isActive={editor.isActive("callout")}
        title={t("editor.blocks.callout.label")}
      >
        <Lightbulb size={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        isActive={editor.isActive("codeBlock")}
        title="Code block (⌘⇧C)"
      >
        <Code size={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
        title="Horizontal rule"
      >
        <Minus size={iconSize} />
      </ToolbarButton>

      <Divider />

      {/* Heading shortcuts */}
      <GroupLabel>Heading</GroupLabel>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        isActive={editor.isActive("heading", { level: 1 })}
        title="Heading 1 (⌘⌥1)"
      >
        <span className="text-xs font-bold">H1</span>
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        isActive={editor.isActive("heading", { level: 2 })}
        title="Heading 2 (⌘⌥2)"
      >
        <span className="text-xs font-bold">H2</span>
      </ToolbarButton>
      <ToolbarButton
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        isActive={editor.isActive("heading", { level: 3 })}
        title="Heading 3 (⌘⌥3)"
      >
        <span className="text-xs font-bold">H3</span>
      </ToolbarButton>

      {onInsertProduct && (
        <>
          <Divider />
          <GroupLabel>Shop</GroupLabel>
          <ToolbarButton
            onClick={onInsertProduct}
            title="Insert Shop Product Embed"
          >
            <ShoppingBag size={iconSize} className="text-emerald-500" />
          </ToolbarButton>
        </>
      )}
    </div>
  );
};

export default Toolbar;
