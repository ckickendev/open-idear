"use client";

import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import { CheckCircle2, ImageOff, Loader2 } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import {
  collectArticleImages,
  findImageProblems,
  measureImage,
  type ArticleImage,
  type ImageProblem,
} from "../utils/imageChecks";

interface CheckedImage extends ArticleImage {
  readonly problems: ImageProblem[];
}

interface ImageCheckNoticeProps {
  readonly editor: Editor;
  readonly onOpenImage: (image: ArticleImage) => void;
}

/** Lists images worth a second look before publishing. It never blocks publishing. */
export default function ImageCheckNotice({ editor, onOpenImage }: ImageCheckNoticeProps) {
  const { t } = useTranslation();
  const [results, setResults] = useState<CheckedImage[] | null>(null);

  useEffect(() => {
    let active = true;
    const check = async () => {
      const images = collectArticleImages(editor.state.doc);
      const sources = [...new Set(images.map((image) => image.src).filter(Boolean))];
      const widths = new Map(
        await Promise.all(sources.map(async (src) => [src, await measureImage(src)] as const)),
      );
      if (!active) return;
      setResults(
        images.map((image) => ({
          ...image,
          problems: findImageProblems(image, widths.get(image.src)),
        })),
      );
    };
    void check();
    // The AI publisher can rewrite the article while the drawer is open
    const recheck = () => void check();
    editor.on("update", recheck);
    return () => {
      active = false;
      editor.off("update", recheck);
    };
  }, [editor]);

  if (results?.length === 0) return null;

  const flagged = results?.filter((image) => image.problems.length > 0) ?? [];

  return (
    <section
      aria-labelledby="image-check-title"
      className="rounded-xl border border-[var(--color-editor-border)] p-4 text-sm text-[var(--color-editor-text)]"
    >
      <h3 id="image-check-title" className="font-semibold">
        {t("editor.image_check.title")}
      </h3>
      <p role="status" className="mt-1 flex items-start gap-2 text-xs text-[var(--color-editor-secondary)]">
        {!results ? (
          <>
            <Loader2 size={14} className="mt-0.5 shrink-0 animate-spin" aria-hidden="true" />
            {t("editor.image_check.checking")}
          </>
        ) : flagged.length === 0 ? (
          <>
            <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            {t("editor.image_check.all_good", { count: results.length })}
          </>
        ) : (
          t("editor.image_check.found", { count: flagged.length })
        )}
      </p>

      {flagged.length > 0 && (
        <ul className="mt-3 space-y-2">
          {flagged.map((image) => (
            <li key={image.pos}>
              <button
                type="button"
                onClick={() => onOpenImage(image)}
                className="flex w-full items-center gap-3 rounded-lg p-1.5 text-left hover:bg-[var(--color-editor-elevated)] focus-visible:outline-2 focus-visible:outline-[var(--color-editor-accent)] cursor-pointer"
              >
                {image.src && !image.problems.includes("broken") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={image.src} alt="" className="h-10 w-14 shrink-0 rounded object-cover" />
                ) : (
                  <span className="flex h-10 w-14 shrink-0 items-center justify-center rounded bg-[var(--color-editor-elevated)]">
                    <ImageOff size={16} aria-hidden="true" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  {image.alt && <span className="block truncate text-xs font-medium">{image.alt}</span>}
                  {image.problems.map((problem) => (
                    <span key={problem} className="block text-xs text-amber-700 dark:text-amber-300">
                      {t(`editor.image_check.${problem}`)}
                    </span>
                  ))}
                </span>
                <span className="shrink-0 text-xs font-medium text-[var(--color-editor-accent)]">
                  {t("editor.image_check.open")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
