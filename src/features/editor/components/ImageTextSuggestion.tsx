"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import { aiApi, type ImageTextRequest } from "@/features/ai/api/ai.api";

type Field = "alt" | "caption";

const FIELDS: { name: Field; labelKey: string; max: number }[] = [
  { name: "alt", labelKey: "editor.image.alt_label", max: 250 },
  { name: "caption", labelKey: "editor.image.caption_label", max: 300 },
];

interface ImageTextSuggestionProps {
  readonly request: ImageTextRequest;
  /** What the image has now, so the author sees what would be replaced */
  readonly current: Record<Field, string>;
  readonly onApply: (values: Partial<Record<Field, string>>) => void;
  readonly onClose: () => void;
}

/** AI suggestions for alt text and caption. Nothing changes until the author applies them. */
export function ImageTextSuggestion({
  request,
  current,
  onApply,
  onClose,
}: ImageTextSuggestionProps) {
  const { t } = useTranslation();
  // Kept from the moment the panel opened: applying a caption must not ask again
  const [sentRequest] = useState(request);
  const [attempt, setAttempt] = useState(0);
  const [drafts, setDrafts] = useState<Partial<Record<Field, string>> | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void aiApi.describeImage(sentRequest, controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      const { alt, caption } = res.data ?? {};
      if (res.success && (alt || caption)) {
        setDrafts({ ...(alt ? { alt } : {}), ...(caption ? { caption } : {}) });
      } else {
        setErrorKey(
          res.code === "IMAGE_NOT_READABLE"
            ? "editor.image.suggest_unreadable"
            : res.code === "RATE_LIMIT_EXCEEDED"
              ? "editor.image.suggest_too_many"
              : "editor.image.suggest_failed",
        );
      }
    });
    return () => controller.abort();
  }, [sentRequest, attempt]);

  const retry = () => {
    setErrorKey(null);
    setAttempt((n) => n + 1);
  };

  const apply = (names: Field[]) => {
    if (!drafts) return;
    const values: Partial<Record<Field, string>> = {};
    const rest = { ...drafts };
    for (const name of names) {
      values[name] = drafts[name]?.trim();
      delete rest[name];
    }
    onApply(values);
    if (Object.keys(rest).length === 0) onClose();
    else setDrafts(rest);
  };

  const shown = FIELDS.filter((field) => drafts?.[field.name] !== undefined);

  return (
    <div
      role="group"
      aria-label={t("editor.image.suggest_title")}
      className="editor-image__suggest"
      contentEditable={false}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
        e.stopPropagation();
        onClose();
      }}
    >
      {!drafts && !errorKey && (
        <p role="status" className="editor-image__suggest-status">
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          {t("editor.image.suggest_loading")}
        </p>
      )}

      {errorKey && <p role="alert">{t(errorKey)}</p>}

      {shown.map(({ name, labelKey, max }) => (
        <div key={name} className="editor-image__suggest-field">
          <label>
            <span>{t(labelKey)}</span>
            <textarea
              rows={2}
              value={drafts?.[name] ?? ""}
              maxLength={max}
              onChange={(e) => {
                // Alt text and captions are single lines
                const value = e.target.value.replace(/\n/g, " ");
                setDrafts((old) => ({ ...old, [name]: value }));
              }}
            />
          </label>
          {current[name] && (
            <p className="editor-image__suggest-current">
              {t("editor.image.suggest_replaces", { text: current[name] })}
            </p>
          )}
          {shown.length > 1 && (
            <button type="button" disabled={!drafts?.[name]?.trim()} onClick={() => apply([name])}>
              {t(`editor.image.suggest_use_${name}`)}
            </button>
          )}
        </div>
      ))}

      <div className="editor-image__suggest-actions">
        <button type="button" onClick={onClose}>
          {t("editor.image.suggest_dismiss")}
        </button>
        {errorKey && errorKey !== "editor.image.suggest_unreadable" && (
          <button type="button" data-primary onClick={retry}>
            {t("editor.image.retry")}
          </button>
        )}
        {shown.length > 0 && (
          <button
            type="button"
            data-primary
            disabled={shown.some(({ name }) => !drafts?.[name]?.trim())}
            onClick={() => apply(shown.map(({ name }) => name))}
          >
            {t(shown.length > 1 ? "editor.image.suggest_use_both" : `editor.image.suggest_use_${shown[0].name}`)}
          </button>
        )}
      </div>
    </div>
  );
}
