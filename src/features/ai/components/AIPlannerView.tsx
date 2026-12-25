"use client";

import { toast } from "sonner";
import React, { useState } from "react";
import { Sparkles, BookOpen, Copy, Check, X, FileText } from "lucide-react";
import { type PlannerResponse } from "../api/ai.api";
import AIErrorBanner from "./AIErrorBanner";
import AIProgressIndicator from "./AIProgressIndicator";
import { useTranslation } from "@/app/hook/useTranslation";

interface AIPlannerViewProps {
  readonly plan: (payload: any) => Promise<void>;
  readonly writeStream: (options: any, onChunk: (t: string) => void, onComplete: () => void) => Promise<void>;
  readonly cancelWriting: () => void;
  readonly isRunning: boolean;
  readonly isWriting: boolean;
  readonly outline: PlannerResponse | null;
  readonly error: string | null;
  readonly clear: () => void;
  readonly onApplyTitle: (title: string) => void;
  readonly onStartWriting: (instructions: string) => void;
  readonly initialTopic?: string;
  readonly language?: "en" | "vi";
  readonly onClose?: () => void;
}

export const AIPlannerView: React.FC<AIPlannerViewProps> = ({
  plan,
  writeStream,
  cancelWriting,
  isRunning,
  isWriting,
  outline,
  error,
  clear,
  onApplyTitle,
  onStartWriting,
  initialTopic = "",
  language = "en",
  onClose,
}) => {
  const { t } = useTranslation();
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [lastPayload, setLastPayload] = useState<any>(null);
  const [secondsElapsed, setSecondsElapsed] = useState(0);

  // Form states
  const [topic, setTopic] = useState(initialTopic);
  const [audience, setAudience] = useState("developers");
  const [tone, setTone] = useState("informative");
  const [length, setLength] = useState("medium");
  const [goal, setGoal] = useState("educate and provide practical examples");
  const [category, setCategory] = useState("programming");
  const [instructions, setInstructions] = useState("");

  // Track elapsed time for progress bar
  React.useEffect(() => {
    let interval: NodeJS.Timeout | undefined;
    if (isRunning || isWriting) {
      setSecondsElapsed(0);
      interval = setInterval(() => {
        setSecondsElapsed((prev) => prev + 1);
      }, 1000);
    } else {
      setSecondsElapsed(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isRunning, isWriting]);

  // Persist form fields so other AI modals (e.g. PublishByAI) can copy from planner
  React.useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(
          "ai_planner_last_form",
          JSON.stringify({
            topic,
            audience,
            tone,
            length,
            goal,
            category,
            instructions,
            updatedAt: Date.now(),
          })
        );
      } catch (_) {}
    }
  }, [topic, audience, tone, length, goal, category, instructions]);

  // Also persist generated outline info if present
  React.useEffect(() => {
    if (outline && typeof window !== "undefined") {
      try {
        localStorage.setItem(
          "ai_planner_last_outline",
          JSON.stringify({
            title: outline.title,
            category: outline.category,
            audience,
            tone,
            length,
            goal,
            updatedAt: Date.now(),
          })
        );
      } catch (_) {}
    }
  }, [outline, audience, tone, length, goal]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    const payload = { topic, audience, tone, length, goal, category, language };
    setLastPayload(payload);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(
          "ai_planner_last_form",
          JSON.stringify({ ...payload, instructions, updatedAt: Date.now() })
        );
      } catch (_) {}
    }
    plan(payload);
  };

  const handleCopyOutline = async () => {
    if (!outline) return;
    const items = outline.outline || [];
    const outlineText = items
      .map((item) => `${item.level === 3 ? "  " : ""}- ${item.title}: ${item.description}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(outlineText);
      toast.success("Outline copied");
      setCopiedIndex(-1);
      setTimeout(() => setCopiedIndex(null), 2000);
    } catch {
      toast.error("Could not copy the outline");
    }
  };

  const isRateLimit = !!error && (error.toLowerCase().includes("rate limit") || error.includes("429"));

  const handleRetry = () => {
    if (lastPayload) {
      plan(lastPayload);
    }
  };

  return (
    <div className="w-full flex flex-col gap-6 text-[var(--color-editor-text)]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--color-editor-border)] pb-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[var(--color-editor-accent)]" />
          <h2 className="text-base font-semibold">{t("editor.ai_planner.title")}</h2>
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--color-editor-elevated)] border border-[var(--color-editor-border)] text-[var(--color-editor-secondary)] flex items-center gap-1">
            {language === "vi" ? "🇻🇳 Tiếng Việt" : "🇺🇸 English"}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {(outline || error || isRunning || isWriting) && (
            <button
              type="button"
              onClick={clear}
              className="text-xs text-[var(--color-editor-secondary)] hover:text-[var(--color-editor-text)] transition-colors cursor-pointer px-2 py-0.5 rounded hover:bg-[var(--color-editor-elevated)] border border-[var(--color-editor-border)]/60"
              title={t("editor.ai_planner.reset")}
            >
              {t("editor.ai_planner.reset")}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-[var(--color-editor-secondary)] hover:text-[var(--color-editor-text)] hover:bg-[var(--color-editor-elevated)] transition-colors cursor-pointer"
              aria-label="Close AI Planner"
              title="Close panel"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <AIErrorBanner
          errorMessage={error}
          isRateLimit={isRateLimit}
          retryDelaySeconds={isRateLimit ? 5 : 0}
          onRetry={handleRetry}
        />
      )}

      {/* ─── Planning Form ────────────────────────────────────────────────── */}
      {!outline && !isRunning && !isWriting && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-[var(--color-editor-secondary)]">
              {t("editor.ai_planner.topic_label")}
            </label>
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={t("editor.ai_planner.topic_placeholder")}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] focus:outline-none focus:border-[var(--color-editor-accent)] transition-all"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[var(--color-editor-secondary)]">
                {t("editor.ai_planner.audience_label")}
              </label>
              <input
                type="text"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                placeholder={t("editor.ai_planner.audience_placeholder")}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] focus:outline-none focus:border-[var(--color-editor-accent)]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[var(--color-editor-secondary)]">
                {t("editor.ai_planner.tone_label")}
              </label>
              <input
                type="text"
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                placeholder={t("editor.ai_planner.tone_placeholder")}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] focus:outline-none focus:border-[var(--color-editor-accent)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[var(--color-editor-secondary)]">
                {t("editor.ai_planner.length_label")}
              </label>
              <input
                type="text"
                value={length}
                onChange={(e) => setLength(e.target.value)}
                placeholder={t("editor.ai_planner.length_placeholder")}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] focus:outline-none focus:border-[var(--color-editor-accent)]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[var(--color-editor-secondary)]">
                {t("editor.ai_planner.category_label")}
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder={t("editor.ai_planner.category_placeholder")}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] focus:outline-none focus:border-[var(--color-editor-accent)]"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-[var(--color-editor-secondary)]">
              {t("editor.ai_planner.goal_label")}
            </label>
            <textarea
              rows={2}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder={t("editor.ai_planner.goal_placeholder")}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] focus:outline-none focus:border-[var(--color-editor-accent)] resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={!topic.trim()}
            className="w-full flex items-center justify-center gap-2 py-2 px-4 rounded-lg bg-[var(--color-editor-accent)] text-white hover:bg-[var(--color-editor-accent-hover)] transition-all cursor-pointer font-medium disabled:opacity-50 disabled:cursor-not-allowed text-sm shadow-md"
          >
            <Sparkles className="w-4 h-4" />
            {t("editor.ai_planner.generate_btn")}
          </button>
        </form>
      )}

      {/* ─── Loading state (Planning) ────────────────────────────────────── */}
      {isRunning && (
        <AIProgressIndicator
          statusText="Assembling Outline Plan..."
          maxDurationEstimateSeconds={30}
          secondsElapsed={secondsElapsed}
        />
      )}

      {/* ─── Loading state (Writing / Drafting Stream) ────────────────────── */}
      {isWriting && (
        <div className="space-y-4">
          <AIProgressIndicator
            statusText="Drafting Article Body (Streaming content)..."
            maxDurationEstimateSeconds={120}
            secondsElapsed={secondsElapsed}
          />
          <button
            onClick={cancelWriting}
            className="w-full flex items-center justify-center gap-1.5 py-2 border border-red-500/20 text-red-500 rounded-lg hover:bg-red-500/10 cursor-pointer transition-all text-xs"
          >
            <X className="w-3.5 h-3.5" />
            Cancel Writing
          </button>
        </div>
      )}

      {/* ─── Result outline display ────────────────────────────────────────── */}
      {outline && !isWriting && (
        <div className="flex flex-col gap-5 animate-[slide-up_0.2s_ease-out]">
          {/* Metadata Block */}
          <div className="flex flex-col gap-2 p-4 rounded-lg bg-[var(--color-editor-elevated)] border border-[var(--color-editor-border)]">
            <h3 className="text-sm font-bold leading-tight">{outline.title}</h3>
            
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="text-2xs font-semibold tracking-wider uppercase bg-[var(--color-editor-accent)]/10 text-[var(--color-editor-accent)] px-2 py-0.5 rounded-full">
                {outline.difficulty}
              </span>
              <span className="flex items-center gap-1 text-xs text-[var(--color-editor-secondary)]">
                <BookOpen className="w-3.5 h-3.5" />
                {outline.estimatedReadingTime} {t("editor.seo_sidebar.stat_min")}
              </span>
            </div>

            <button
              onClick={() => onApplyTitle(outline.title)}
              className="mt-3 text-left self-start text-xs font-semibold text-[var(--color-editor-accent)] hover:underline cursor-pointer"
            >
              {t("editor.ai_planner.use_title")}
            </button>
          </div>

          {/* Keywords */}
          {outline.keywords && outline.keywords.length > 0 && (
            <div className="flex flex-col gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-editor-secondary)]">
                {t("editor.ai_planner.target_keywords")}
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {(outline.keywords || []).map((kw, i) => (
                  <span key={i} className="text-xs bg-[var(--color-editor-border)]/40 text-[var(--color-editor-secondary)] px-2.5 py-1 rounded-md">
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Outline Tree */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-editor-secondary)]">
                {t("editor.ai_planner.outline_structure")}
              </h4>
              <button
                onClick={handleCopyOutline}
                className="flex items-center gap-1.5 text-xs text-[var(--color-editor-accent)] hover:underline cursor-pointer"
              >
                {copiedIndex === -1 ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>{t("editor.ai_planner.copied")}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{t("editor.ai_planner.copy_outline")}</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-col border-l-2 border-[var(--color-editor-border)] pl-3 gap-4">
              {(outline.outline || []).map((item, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col gap-1 ${item.level === 3 ? "pl-4 border-l border-dashed border-[var(--color-editor-border)]" : ""}`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-2xs font-bold text-[var(--color-editor-secondary)]">
                      H{item.level}
                    </span>
                    <h5 className="text-xs font-semibold">{item.title}</h5>
                  </div>
                  <p className="text-[11px] text-[var(--color-editor-secondary)] leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Additional Instructions & Article Trigger */}
          <div className="flex flex-col gap-3 pt-4 border-t border-[var(--color-editor-border)]">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[var(--color-editor-secondary)]">
                {t("editor.ai_planner.additional_instructions")}
              </label>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder={t("editor.ai_planner.instructions_placeholder")}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] focus:outline-none focus:border-[var(--color-editor-accent)] resize-none"
              />
            </div>

            <button
              onClick={() => onStartWriting(instructions)}
              className="w-full flex items-center justify-center gap-2 py-2 px-4 rounded-lg bg-[var(--color-editor-accent)] text-white hover:bg-[var(--color-editor-accent-hover)] transition-all cursor-pointer font-medium text-sm shadow-md"
            >
              <FileText className="w-4 h-4" />
              {t("editor.ai_planner.start_writing")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
