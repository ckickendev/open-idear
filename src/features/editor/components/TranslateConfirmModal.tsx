"use client";

import React from "react";
import { Sparkles } from "lucide-react";

interface TranslateConfirmModalProps {
  isOpen: boolean;
  language: string;
  editorLocale: "en" | "vi";
  onCancel: () => void;
  onConfirm: () => void;
}

export function TranslateConfirmModal({
  isOpen,
  language,
  editorLocale,
  onCancel,
  onConfirm,
}: TranslateConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 shrink-0">
            <Sparkles size={20} />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {language === "vi"
                ? "Dịch toàn bộ bài viết bằng AI"
                : "Translate Entire Draft with AI"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {editorLocale === "vi"
                ? "English (EN) → Tiếng Việt (VI)"
                : "Tiếng Việt (VI) → English (EN)"}
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {language === "vi"
            ? `Toàn bộ tiêu đề, mô tả và tất cả các đoạn văn, tiêu đề phụ trong bài viết sẽ được AI dịch sang ${editorLocale === "vi" ? "Tiếng Việt" : "Tiếng Anh"}. Nội dung bản nháp hiện tại sẽ được thay thế.`
            : `All headings, paragraphs, and descriptions will be translated into ${editorLocale === "vi" ? "Vietnamese" : "English"} by AI. The current draft content will be overwritten.`}
        </p>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            id="cancel-translate-btn"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
          >
            {language === "vi" ? "Hủy" : "Cancel"}
          </button>
          <button
            type="button"
            id="confirm-translate-btn"
            onClick={onConfirm}
            className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 rounded-xl shadow-md shadow-amber-500/20 transition-all cursor-pointer"
          >
            <Sparkles size={16} />
            <span>{language === "vi" ? "Dịch ngay" : "Translate Now"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
