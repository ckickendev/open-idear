"use client";

import React, { useEffect, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import { RefreshCw, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import {
  IMAGE_ACTION_EVENT,
  moveCursorAfter,
  recordImageSize,
  textAroundImage,
  type ImageActionDetail,
  type ImageSize,
} from "../utils/editorImage";
import { ImageTextSuggestion } from "./ImageTextSuggestion";

const SIZES: { value: ImageSize | null; label: string; titleKey: string }[] = [
  { value: "small", label: "S", titleKey: "editor.image.size_small" },
  { value: "medium", label: "M", titleKey: "editor.image.size_medium" },
  { value: null, label: "L", titleKey: "editor.image.size_full" },
];

const MAX_ALT = 250;
const MAX_CAPTION = 300;

/** An article image with a caption field, and a toolbar while it is selected. */
export function ImageNodeView({
  node,
  editor,
  getPos,
  selected,
  updateAttributes,
  deleteNode,
}: NodeViewProps) {
  const { t } = useTranslation();
  const attrs = node.attrs;
  const src = (attrs.src as string) || "";
  const alt = (attrs.alt as string) || "";
  const caption = (attrs.caption as string) || "";
  const size = (attrs["data-size"] as ImageSize | null) || null;
  const credit = /^(?:photo|image) by /i.test(attrs.title || "")
    ? (attrs.title as string)
    : attrs["data-attribution-url"]
      ? `Source: ${attrs["data-provider"] || attrs["data-attribution-url"]}`
      : "";

  // The caption keeps its own text while typing, so input methods such as
  // Vietnamese Telex are not interrupted by editor updates.
  const [captionDraft, setCaptionDraft] = useState(caption);
  const captionFocused = useRef(false);
  useEffect(() => {
    if (!captionFocused.current) setCaptionDraft(caption);
  }, [caption]);

  // Selecting a stretch of text that contains images must not open a toolbar on each
  const isActive = selected && editor.state.selection instanceof NodeSelection;
  const [altDraft, setAltDraft] = useState<string | null>(null);
  const [suggestContext, setSuggestContext] = useState<string | null>(null);
  useEffect(() => {
    if (isActive) return;
    setAltDraft(null);
    setSuggestContext(null);
  }, [isActive]);

  const setSize = (value: ImageSize | null) => {
    const pos = getPos();
    if (typeof pos !== "number") return;
    // An attribute step keeps the image selected, so the toolbar stays open
    editor.view.dispatch(editor.state.tr.setNodeAttribute(pos, "data-size", value));
  };

  const saveAlt = () => {
    const pos = getPos();
    if (altDraft === null || typeof pos !== "number") return;
    editor.view.dispatch(editor.state.tr.setNodeAttribute(pos, "alt", altDraft.trim()));
    setAltDraft(null);
    editor.view.focus();
  };

  const toggleSuggestions = () => {
    const pos = getPos();
    if (typeof pos !== "number") return;
    setSuggestContext((open) => (open === null ? textAroundImage(editor.state.doc, pos) : null));
  };

  const applySuggestion = (values: { alt?: string; caption?: string }) => {
    const pos = getPos();
    if (typeof pos !== "number") return;
    const tr = editor.state.tr;
    for (const [name, value] of Object.entries(values)) {
      if (value) tr.setNodeAttribute(pos, name, value);
    }
    editor.view.dispatch(tr);
  };

  const closeSuggestions = () => {
    setSuggestContext(null);
    editor.view.focus();
  };

  // EditorCanvas marks the article's language, which can differ from the menus
  const articleLocale = () =>
    editor.view.dom.closest("[lang]")?.getAttribute("lang")?.startsWith("vi") ? "vi" : "en";

  const requestAction = (action: ImageActionDetail["action"]) => {
    const pos = getPos();
    if (typeof pos !== "number") return;
    window.dispatchEvent(
      new CustomEvent<ImageActionDetail>(IMAGE_ACTION_EVENT, {
        detail: { action, pos, src, mediaId: attrs["data-media-id"] || undefined },
      }),
    );
  };

  const leaveCaption = () => {
    const pos = getPos();
    if (typeof pos !== "number") return;
    const tr = editor.state.tr;
    moveCursorAfter(tr, pos);
    editor.view.dispatch(tr);
    editor.view.focus();
  };

  // Buttons must not take focus: that would close the toolbar
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();

  return (
    <NodeViewWrapper as="figure" className="editor-image" data-size={size ?? undefined}>
      <div className="editor-image__frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          title={attrs.title || undefined}
          data-drag-handle
          onLoad={(e) => {
            const pos = getPos();
            const { naturalWidth, naturalHeight } = e.currentTarget;
            if (typeof pos === "number") recordImageSize(editor, pos, src, naturalWidth, naturalHeight);
          }}
        />

        {isActive && editor.isEditable && (
          <div
            role="toolbar"
            aria-label={t("editor.image.toolbar")}
            className="editor-image__toolbar"
            contentEditable={false}
          >
            {altDraft === null ? (
              <>
                {SIZES.map((option) => (
                  <button
                    key={option.label}
                    type="button"
                    onMouseDown={keepFocus}
                    onClick={() => setSize(option.value)}
                    aria-pressed={size === option.value}
                    aria-label={t(option.titleKey)}
                    title={t(option.titleKey)}
                  >
                    {option.label}
                  </button>
                ))}
                <span className="editor-image__divider" />
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={() => setAltDraft(alt)}
                  title={alt || t("editor.image.alt_missing")}
                >
                  {!alt && <span className="editor-image__dot" aria-hidden="true" />}
                  Alt
                </button>
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={toggleSuggestions}
                  aria-expanded={suggestContext !== null}
                  title={t("editor.image.suggest_title")}
                >
                  <Sparkles size={13} />
                  {t("editor.image.suggest")}
                </button>
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={() => requestAction("replace")}
                >
                  <RefreshCw size={13} />
                  {t("editor.image.replace")}
                </button>
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={() => requestAction("edit")}
                >
                  <Wand2 size={13} />
                  {t("editor.image.edit_ai")}
                </button>
                <span className="editor-image__divider" />
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={() => deleteNode()}
                  aria-label={t("editor.image.delete")}
                  title={t("editor.image.delete")}
                >
                  <Trash2 size={13} />
                </button>
              </>
            ) : (
              <>
                <input
                  autoFocus
                  value={altDraft}
                  maxLength={MAX_ALT}
                  onChange={(e) => setAltDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === "Enter") {
                      e.preventDefault();
                      saveAlt();
                    } else if (e.key === "Escape") {
                      e.stopPropagation();
                      setAltDraft(null);
                      editor.view.focus();
                    }
                  }}
                  aria-label={t("editor.image.alt_label")}
                  placeholder={t("editor.image.alt_placeholder")}
                />
                <button type="button" onMouseDown={keepFocus} onClick={saveAlt}>
                  {t("editor.image.save")}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {isActive && suggestContext !== null && (
        <ImageTextSuggestion
          key={src}
          request={{ imageUrl: src, locale: articleLocale(), context: suggestContext }}
          current={{ alt, caption }}
          onApply={applySuggestion}
          onClose={closeSuggestions}
        />
      )}

      {/* The hidden copy in data-value makes the field as tall as its text */}
      <div className="editor-image__caption" data-value={captionDraft}>
        <textarea
          rows={1}
          value={captionDraft}
          maxLength={MAX_CAPTION}
          readOnly={!editor.isEditable}
          onFocus={() => {
            captionFocused.current = true;
          }}
          onBlur={() => {
            captionFocused.current = false;
            setCaptionDraft(caption);
          }}
          onChange={(e) => {
            // A caption is one line of text, however many rows it takes up
            const value = e.target.value.replace(/[\r\n]+/g, " ");
            setCaptionDraft(value);
            updateAttributes({ caption: value || null });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              leaveCaption();
            }
          }}
          aria-label={t("editor.image.caption_label")}
          placeholder={t("editor.image.caption_placeholder")}
        />
      </div>
      {credit && <p className="editor-image__credit">{credit}</p>}
    </NodeViewWrapper>
  );
}
