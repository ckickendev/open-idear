"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import type { Editor } from "@tiptap/react";
import { toast } from "sonner";
import { postApi } from "@/features/ideas/api/post.api";
import { aiApi } from "@/features/ai/api/ai.api";
import { toEditorHtml } from "@/features/ai/utils/contentTransformer";
import { resolvePostEditorContent } from "../utils/studioHandoff";
import { convertBlocksToHtml } from "../utils/editorHtmlHelpers";

interface UseEditorTranslationOptions {
  postId: string | null;
  editorLocale: "en" | "vi";
  editor: Editor | null;
  title: string;
  language: string;
  t: (key: string, params?: Record<string, string>) => string;
  onApplyTitle: (title: string) => void;
  onApplyDescription: (description: string) => void;
  onApplyMarkdown: (markdown: string) => void;
  onMarkDirty: () => void;
  onSave: () => Promise<unknown>;
}

/**
 * Manages AI-assisted EN <-> VI draft translation, overwrite confirmation,
 * and unmounted-safe delayed autosave after applying translated content.
 */
export function useEditorTranslation({
  postId,
  editorLocale,
  editor,
  title,
  language,
  t,
  onApplyTitle,
  onApplyDescription,
  onApplyMarkdown,
  onMarkDirty,
  onSave,
}: UseEditorTranslationOptions) {
  const [isTranslating, setIsTranslating] = useState(false);
  const [showTranslateConfirmModal, setShowTranslateConfirmModal] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const executeTranslation = useCallback(async () => {
    if (!postId) {
      toast.error(t("editor.banner.save_original_first"));
      return;
    }

    const sourceLocale = editorLocale === "vi" ? "en" : "vi";
    const sourceLabel =
      sourceLocale === "en"
        ? language === "vi"
          ? "Tiếng Anh"
          : "English"
        : language === "vi"
          ? "Tiếng Việt"
          : "Vietnamese";
    const targetLabel =
      editorLocale === "vi"
        ? language === "vi"
          ? "Tiếng Việt"
          : "Vietnamese"
        : language === "vi"
          ? "Tiếng Anh"
          : "English";

    setIsTranslating(true);
    try {
      const resPost = await postApi.getPostToEdit(postId, sourceLocale);
      if (!resPost.success || !resPost.data?.post) {
        toast.error(t("editor.banner.could_not_retrieve", { source: sourceLabel }));
        return;
      }

      const src = resPost.data.post;
      const resolved = resolvePostEditorContent(src, toEditorHtml, convertBlocksToHtml);
      const sourceContent = resolved.markdown || src.markdown || src.content || "";
      if (!sourceContent.trim() && !src.title?.trim()) {
        toast.error(t("editor.banner.no_content", { source: sourceLabel }));
        return;
      }

      let transData: any = null;
      try {
        const res = await aiApi.translateArticle({
          title: src.title || "",
          content: sourceContent,
          description: src.description || "",
          sourceTitle: src.title || "",
          sourceContent,
          sourceDescription: src.description || "",
          sourceLocale,
          targetLocale: editorLocale,
        });

        if (res.success) {
          transData = (res.data as any)?.data || res.data;
        }
      } catch (err: any) {
        console.warn("AI translation error:", err);
      }

      if (!transData) {
        toast.error("Failed to translate article.");
        return;
      }

      const {
        title: transTitle,
        description: transDesc,
        content: transContent,
      } = transData;
      if (transTitle) {
        onApplyTitle(transTitle);
      }
      if (transDesc) {
        onApplyDescription(transDesc);
      }
      if (transContent) {
        onApplyMarkdown(transContent);
        if (editor) {
          const html = toEditorHtml(transContent);
          editor.commands.setContent(html);
        }
      }

      onMarkDirty();
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        onSave();
      }, 400);
      toast.success(t("editor.banner.translated_success", { target: targetLabel }));
    } catch (err: any) {
      const msg =
        err.response?.data?.message || err.message || "Failed to translate article.";
      toast.error(msg);
    } finally {
      setIsTranslating(false);
    }
  }, [
    postId,
    editorLocale,
    editor,
    language,
    t,
    onApplyTitle,
    onApplyDescription,
    onApplyMarkdown,
    onMarkDirty,
    onSave,
  ]);

  const handleTranslateFromSource = useCallback(
    (force: boolean = false) => {
      if (!postId) {
        toast.error(t("editor.banner.save_original_first"));
        return;
      }
      const currentText = (editor ? editor.getText() : "").trim();
      if (!force && (currentText.length > 0 || title.trim().length > 0)) {
        setShowTranslateConfirmModal(true);
        return;
      }
      executeTranslation();
    },
    [postId, editor, title, t, executeTranslation],
  );

  return {
    isTranslating,
    showTranslateConfirmModal,
    setShowTranslateConfirmModal,
    executeTranslation,
    handleTranslateFromSource,
  };
}
