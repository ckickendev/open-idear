"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import type { Editor } from "@tiptap/core";
import {
  CheckCircle2,
  AlertTriangle,
  MessageSquareHeart,
  Crosshair,
  Loader2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { runEditorAction } from "@/features/editor/api/editorAction.api";
import {
  analyzeHumanVoice,
  type HumanVoiceIssue,
  type HumanVoiceIssueKind,
} from "../utils/humanVoiceAnalyzer";

const KEEP_FACTS = "Keep every fact, number and name. Do not add facts, numbers or personal experiences.";

const HUMANIZE_INSTRUCTIONS: Partial<Record<HumanVoiceIssueKind, string>> = {
  ai_cliche: `Rewrite this paragraph so it sounds naturally human and direct. Remove stock phrases and use active voice. ${KEEP_FACTS}`,
  wall_of_text: `Tighten this dense paragraph into 2-3 short, natural sentences. ${KEEP_FACTS}`,
  weak_opening: `This paragraph opens the article. Rewrite it so the first sentence is short and names a situation, decision, cost or question the reader recognises. Do not start with the state of the industry or with what the article will do. ${KEEP_FACTS}`,
  repeated_pattern: `Several paragraphs in this article start with the same words as this one. Rewrite it so it starts and flows differently. ${KEEP_FACTS}`,
};

interface HumanVoiceBadgeProps {
  editor: Editor | null;
  contentVersion: number;
  editorLocale: "en" | "vi";
  category?: string;
}

/**
 * Compact Human-Voice Quality Gate pill rendered inside WriterMetricsBar.
 * Flags AI phrasing, weak openings, repeated patterns, sections without an
 * example, ASCII-art boxes and dense paragraphs, with Locate and Humanize.
 */
export function HumanVoiceBadge({
  editor,
  contentVersion,
  editorLocale,
  category,
}: HumanVoiceBadgeProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [humanizingId, setHumanizingId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const report = useMemo(() => {
    void contentVersion;
    return analyzeHumanVoice(editor);
  }, [editor, contentVersion]);

  useEffect(() => {
    if (!isOpen) return;
    const onOutsideClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutsideClick);
    return () => document.removeEventListener("mousedown", onOutsideClick);
  }, [isOpen]);

  if (!editor) return null;

  const handleLocate = (issue: HumanVoiceIssue) => {
    try {
      const docSize = editor.state.doc.content.size;
      const safeFrom = Math.max(0, Math.min(issue.from, docSize));
      const safeTo = Math.max(safeFrom, Math.min(issue.to, docSize));
      editor
        .chain()
        .focus()
        .setTextSelection({ from: safeFrom, to: safeTo })
        .scrollIntoView()
        .run();
    } catch {
      toast.error("Could not jump to this block — it may have been edited.");
    }
  };

  const handleHumanizeIssue = async (issue: HumanVoiceIssue) => {
    if (!issue.canHumanize) {
      handleLocate(issue);
      return;
    }

    const docSize = editor.state.doc.content.size;
    const safeFrom = Math.max(0, Math.min(issue.from, docSize));
    const safeTo = Math.max(safeFrom, Math.min(issue.to, docSize));
    const currentText = editor.state.doc.textBetween(safeFrom, safeTo).trim();
    if (!currentText) return;

    setHumanizingId(issue.id);
    try {
      const res = await runEditorAction({
        action: "improve",
        locale: editorLocale,
        context: {
          selectedText: currentText,
          instruction: HUMANIZE_INSTRUCTIONS[issue.kind] ?? HUMANIZE_INSTRUCTIONS.ai_cliche,
          audience: category || "Developers",
          tone: "conversational and human",
          locale: editorLocale,
          targetLanguage: editorLocale,
        },
      });

      const improved = res.data?.data?.improvedText;
      if (res.data?.status === "success" && typeof improved === "string" && improved.trim()) {
        editor
          .chain()
          .focus()
          .insertContentAt({ from: safeFrom, to: safeTo }, improved.trim())
          .run();
        toast.success("Paragraph humanized!");
      } else {
        toast.error(res.message || "Could not humanize this paragraph.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to humanize paragraph.");
    } finally {
      setHumanizingId(null);
    }
  };

  const badgeTone =
    report.grade === "natural"
      ? "text-emerald-600 dark:text-emerald-400"
      : report.grade === "polish"
        ? "text-amber-600 dark:text-amber-400"
        : "text-rose-600 dark:text-rose-400";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className={`flex items-center gap-1.5 text-[11px] font-medium transition-opacity hover:opacity-80 cursor-pointer ${badgeTone}`}
        title="Human Voice Check: AI phrasing, weak openings, repeated patterns and sections without an example"
      >
        {report.grade === "natural" ? (
          <CheckCircle2 size={12} />
        ) : (
          <AlertTriangle size={12} />
        )}
        <span className="tabular-nums">
          Human {report.score}%
          {report.issues.length > 0 ? ` (${report.issues.length})` : ""}
        </span>
      </button>

      {isOpen && (
        <div className="absolute bottom-full right-0 mb-3 w-80 sm:w-96 rounded-xl border border-[var(--color-editor-border)] bg-[var(--color-editor-surface)] shadow-2xl z-50 overflow-hidden animate-[fade-in_0.12s_ease-out]">
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--color-editor-border)]/70 bg-[var(--color-editor-elevated)]/60">
            <div className="flex items-center gap-2">
              <MessageSquareHeart size={14} className="text-rose-500" />
              <span className="text-xs font-semibold text-[var(--color-editor-text)]">
                Human Voice Check
              </span>
              <span className={`text-[11px] font-bold tabular-nums ${badgeTone}`}>
                {report.score}/100
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-md text-[var(--color-editor-muted)] hover:text-[var(--color-editor-text)] cursor-pointer"
              aria-label="Close Human Voice Check"
            >
              <X size={13} />
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto p-3 space-y-2 custom-scrollbar">
            {report.issues.length === 0 ? (
              <div className="py-6 text-center space-y-1">
                <CheckCircle2 size={20} className="mx-auto text-emerald-500" />
                <p className="text-xs font-medium text-[var(--color-editor-text)]">
                  Reads naturally human
                </p>
                <p className="text-[11px] text-[var(--color-editor-muted)]">
                  No AI phrasing, weak opening, repeated patterns or abstract sections found.
                </p>
              </div>
            ) : (
              report.issues.map((issue) => (
                <div
                  key={issue.id}
                  className="p-3 rounded-lg border border-[var(--color-editor-border)]/70 bg-[var(--color-editor-bg)]/60 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[var(--color-editor-text)]">
                        {issue.label}
                      </p>
                      <p className="text-2xs text-[var(--color-editor-muted)]">
                        {issue.detail}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleLocate(issue)}
                        className="p-1.5 rounded-md text-[var(--color-editor-secondary)] hover:text-[var(--color-editor-text)] hover:bg-[var(--color-editor-elevated)] transition-colors cursor-pointer"
                        title="Jump to block in editor"
                      >
                        <Crosshair size={12} />
                      </button>
                      {issue.canHumanize && (
                        <button
                          type="button"
                          onClick={() => handleHumanizeIssue(issue)}
                          disabled={humanizingId === issue.id}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-2xs font-semibold bg-[var(--color-editor-accent)] text-white hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
                        >
                          {humanizingId === issue.id ? (
                            <Loader2 size={11} className="animate-spin" />
                          ) : (
                            <MessageSquareHeart size={11} />
                          )}
                          <span>Humanize</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-2xs text-[var(--color-editor-secondary)] line-clamp-2 italic bg-[var(--color-editor-elevated)]/60 px-2 py-1 rounded">
                    “{issue.excerpt}…”
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
