"use client";

import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import { CheckCircle2 } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import { checkGuide, type GuideReport } from "../utils/guideChecks";

interface GuideCheckNoticeProps {
  readonly editor: Editor;
  readonly onOpen: (pos: number) => void;
}

/** Lists what a how-to guide still misses before publishing. It never blocks publishing. */
export default function GuideCheckNotice({ editor, onOpen }: GuideCheckNoticeProps) {
  const { t } = useTranslation();
  const [report, setReport] = useState<GuideReport>(() => checkGuide(editor.state.doc));

  useEffect(() => {
    const recheck = () => setReport(checkGuide(editor.state.doc));
    recheck();
    editor.on("update", recheck);
    return () => {
      editor.off("update", recheck);
    };
  }, [editor]);

  const isGuide = report.steps >= 3;
  if (!isGuide && report.problems.length === 0) return null;

  return (
    <section
      aria-labelledby="guide-check-title"
      className="rounded-xl border border-[var(--color-editor-border)] p-4 text-sm text-[var(--color-editor-text)]"
    >
      <h3 id="guide-check-title" className="font-semibold">
        {t(isGuide ? "editor.guide_check.title" : "editor.guide_check.title_text")}
      </h3>
      {report.problems.length === 0 ? (
        <p role="status" className="mt-1 flex items-start gap-2 text-xs text-[var(--color-editor-secondary)]">
          <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          {t("editor.guide_check.all_good", { count: report.steps })}
        </p>
      ) : (
        <>
          <p role="status" className="mt-1 text-xs text-[var(--color-editor-secondary)]">
            {t("editor.guide_check.found")}
          </p>
          <ul className="mt-2 space-y-1">
            {report.problems.map(({ kind, pos, count }) => (
              <li key={kind}>
                <button
                  type="button"
                  onClick={() => onOpen(pos)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg p-1.5 text-left text-xs hover:bg-[var(--color-editor-elevated)] focus-visible:outline-2 focus-visible:outline-[var(--color-editor-accent)] cursor-pointer"
                >
                  <span className={kind === "hint" ? "font-medium text-amber-700 dark:text-amber-300" : ""}>
                    {t(`editor.guide_check.${kind}`, { count })}
                  </span>
                  <span className="shrink-0 font-medium text-[var(--color-editor-accent)]">
                    {t("editor.guide_check.open")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
