"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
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
import { api } from "@/lib/api/axios";
import {
  analyzeHumanVoice,
  type HumanVoiceIssue,
} from "../utils/humanVoiceAnalyzer";

interface HumanVoiceBadgeProps {
  editor: Editor | null;
  contentVersion: number;
  editorLocale: "en" | "vi";
  category?: string;
}

/**
 * Compact Human-Voice Quality Gate pill rendered inside WriterMetricsBar.
 * Flags AI clichés, ASCII-art boxes, and dense walls of text with 1-click
 * Locate and 1-click Humanize actions.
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
      const res = await api.post("/api/editor/action", {
        action: "improve",
        locale: editorLocale,
        context: {
          selectedText: currentText,
          instruction:
            issue.kind === "wall_of_text"
              ? "Tighten this dense paragraph into crisp, natural human prose (2–3 short sentences max) while keeping all key facts."
              : "Rewrite this paragraph to sound naturally human and direct. Remove robotic AI clichés (like 'landscape', 'transitioned from X to Y', 'fork in the road', 'delve into'), use active voice, and keep every factual detail accurate.",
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
        toast.error("Could not humanize this paragraph.");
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
        title="Human Voice Check — flags AI clichés, ASCII boxes, and walls of text"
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

          <div className="max-h-72 overflow-y-auto p-2.5 space-y-2 custom-scrollbar">
            {report.issues.length === 0 ? (
              <div className="py-6 text-center space-y-1">
                <CheckCircle2 size={20} className="mx-auto text-emerald-500" />
                <p className="text-xs font-medium text-[var(--color-editor-text)]">
                  Reads naturally human
                </p>
                <p className="text-[11px] text-[var(--color-editor-muted)]">
                  No AI clichés, ASCII-art boxes, or dense walls of text detected.
                </p>
              </div>
            ) : (
              report.issues.map((issue) => (
                <div
                  key={issue.id}
                  className="p-2.5 rounded-lg border border-[var(--color-editor-border)]/70 bg-[var(--color-editor-bg)]/60 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[var(--color-editor-text)]">
                        {issue.label}
                      </p>
                      <p className="text-[10px] text-[var(--color-editor-muted)]">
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
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold bg-[var(--color-editor-accent)] text-white hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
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
                  <p className="text-[10px] text-[var(--color-editor-secondary)] line-clamp-2 italic bg-[var(--color-editor-elevated)]/60 px-2 py-1 rounded">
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
