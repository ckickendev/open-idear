"use client";

import { AlertCircle, Loader2, RotateCw, X } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";

interface ImageUploadCardProps {
  fileName: string;
  previewUrl: string;
  error?: string;
  onRetry: () => void;
  onDismiss: () => void;
}

const buttonClass =
  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer " +
  "bg-[var(--color-editor-surface)] text-[var(--color-editor-text)] border border-[var(--color-editor-border)] " +
  "hover:bg-[var(--color-editor-elevated)] transition-colors focus-visible:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-[var(--color-editor-accent)]";

/** Stands in for an image that is still uploading, or that failed to upload. */
export function ImageUploadCard({
  fileName,
  previewUrl,
  error,
  onRetry,
  onDismiss,
}: ImageUploadCardProps) {
  const { t } = useTranslation();

  return (
    <div className="relative my-6 overflow-hidden rounded-xl border border-[var(--color-editor-border)] select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={previewUrl} alt="" className="editor-image__upload-preview" />
      <div
        role={error ? "alert" : "status"}
        className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center"
      >
        <div className="flex max-w-full items-center gap-2 rounded-lg bg-[var(--color-editor-surface)] px-3 py-1.5 text-xs text-[var(--color-editor-text)] shadow-sm">
          {error ? (
            <AlertCircle size={14} className="shrink-0 text-red-500" />
          ) : (
            <Loader2 size={14} className="shrink-0 animate-spin" />
          )}
          <span className="truncate">
            {error || t("editor.image.uploading", { name: fileName })}
          </span>
        </div>
        {error && (
          <div className="flex gap-2">
            <button type="button" onClick={onRetry} className={buttonClass}>
              <RotateCw size={12} />
              {t("editor.image.retry")}
            </button>
            <button type="button" onClick={onDismiss} className={buttonClass}>
              <X size={12} />
              {t("editor.image.remove")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
