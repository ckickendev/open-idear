"use client";

import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { useTranslation } from "@/app/hook/useTranslation";
import { CALLOUT_VARIANTS, type CalloutVariant } from "../utils/guideBlocks";

const buttonClass =
  "shrink-0 cursor-pointer rounded-md px-2 py-1 text-xs text-[var(--color-editor-secondary)] hover:bg-[var(--color-editor-elevated)] hover:text-[var(--color-editor-text)] focus-visible:outline-2 focus-visible:outline-[var(--color-editor-accent)]";

/** Controls for the table or callout that holds the cursor. Empty elsewhere. */
export default function BlockContextBar({ editor }: { readonly editor: Editor }) {
  const { t } = useTranslation();
  const { inTable, variant } = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      inTable: current.isActive("table"),
      variant: current.isActive("callout")
        ? (current.getAttributes("callout").variant as CalloutVariant)
        : null,
    }),
  });

  if (!inTable && !variant) return null;

  const run = (command: "addRowAfter" | "addColumnAfter" | "deleteRow" | "deleteColumn" | "deleteTable") => () =>
    editor.chain().focus()[command]().run();

  return (
    <div
      role="toolbar"
      aria-label={t(inTable ? "editor.table.toolbar" : "editor.callout.toolbar")}
      className="pointer-events-auto mx-auto flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-[var(--color-editor-border)]/70 bg-[var(--color-editor-surface)] px-2 py-1 shadow-md"
    >
      {inTable ? (
        <>
          <button type="button" className={buttonClass} onClick={run("addRowAfter")}>{t("editor.table.add_row")}</button>
          <button type="button" className={buttonClass} onClick={run("addColumnAfter")}>{t("editor.table.add_column")}</button>
          <button type="button" className={buttonClass} onClick={run("deleteRow")}>{t("editor.table.delete_row")}</button>
          <button type="button" className={buttonClass} onClick={run("deleteColumn")}>{t("editor.table.delete_column")}</button>
          <button type="button" className={buttonClass} onClick={run("deleteTable")}>{t("editor.table.delete_table")}</button>
        </>
      ) : (
        <>
          {CALLOUT_VARIANTS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === variant}
              onClick={() => editor.chain().focus().setCallout(name).run()}
              className={`${buttonClass} ${
                name === variant ? "bg-[var(--color-editor-elevated)] font-semibold text-[var(--color-editor-text)]" : ""
              }`}
            >
              {t(`editor.callout.${name}`)}
            </button>
          ))}
          <button type="button" className={buttonClass} onClick={() => editor.chain().focus().unsetCallout().run()}>
            {t("editor.callout.remove")}
          </button>
        </>
      )}
    </div>
  );
}
