"use client";

// =============================================================================
//  OPENIDEAR — SPRINT 4 ADVISORY RESEARCH, FACT-CHECK & AEO REVIEW SIDEBAR
//  src/features/editor/components/Sprint4ReviewSidebar.tsx
//
//  Governance invariants:
//  - Displays all 5 FactCheck classifications verbatim (`supported`,
//    `contradicted`, `insufficient_evidence`, `conflicting`, `not_verifiable`).
//  - Displays explicit AEO heuristic disclaimer (never implies AEO proves
//    factual accuracy).
//  - Revision suggestions are strictly advisory (copyable text only — never
//    silently mutates TipTap HTML/Markdown or auto-publishes drafts).
// =============================================================================

import { toast } from "sonner";
import { useState } from "react";
import {
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  BookOpen,
  Gauge,
  ExternalLink,
  Copy,
  Check,
  X,
  Info,
} from "lucide-react";
import type { Sprint4FactCheckClassification } from "@/features/article/types/article.types";
import {
  CANONICAL_FACT_CHECK_CLASSIFICATIONS,
  FACT_CHECK_CLASSIFICATION_META,
  type Sprint4ReviewViewModel,
} from "../utils/sprint4ReviewModel";

interface Sprint4ReviewSidebarProps {
  model: Sprint4ReviewViewModel;
  onClose: () => void;
}

const TONE_BADGE_CLASSES: Record<
  "emerald" | "rose" | "amber" | "orange" | "slate",
  string
> = {
  emerald:
    "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  rose: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  amber:
    "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  orange:
    "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30",
  slate:
    "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
};

function ClassificationIcon({
  classification,
}: {
  classification: Sprint4FactCheckClassification;
}) {
  switch (classification) {
    case "supported":
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />;
    case "contradicted":
      return <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />;
    case "conflicting":
      return <AlertTriangle className="w-3.5 h-3.5 text-orange-500 shrink-0" />;
    case "insufficient_evidence":
      return <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
    case "not_verifiable":
      return <HelpCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
  }
}

export function Sprint4ReviewSidebar({
  model,
  onClose,
}: Sprint4ReviewSidebarProps) {
  const [activeTab, setActiveTab] = useState<"fact-check" | "aeo" | "research">(
    model.defaultTab
  );
  const [selectedClassification, setSelectedClassification] = useState<
    Sprint4FactCheckClassification | "all"
  >("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopySuggestion = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success("Suggestion copied");
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      toast.error("Could not copy the suggestion");
    }
  };

  const filteredClaims =
    selectedClassification === "all"
      ? model.factCheck.claims
      : model.factCheck.claims.filter(
          (c) => c.classification === selectedClassification
        );

  return (
    <div className="flex flex-col h-full bg-[var(--color-editor-bg)] text-[var(--color-editor-text)]">
      {/* Drawer Header */}
      <div className="px-4 py-3.5 border-b border-[var(--color-editor-border)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {model.reviewRequired ? (
            <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
          )}
          <div className="min-w-0">
            <h3 className="text-xs font-bold tracking-wide uppercase truncate">
              AI Grounding & Review
            </h3>
            <p className="text-[11px] text-[var(--color-editor-muted)] truncate">
              Advisory findings • Human approval required
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI review panel"
          className="p-1.5 rounded-lg text-[var(--color-editor-muted)] hover:text-[var(--color-editor-text)] hover:bg-[var(--color-editor-elevated)] focus-visible:ring-2 focus-visible:ring-[var(--color-editor-accent)] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Editorial Review Gate Banner */}
      {model.reviewRequired && (
        <div className="mx-4 mt-3 p-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2.5 shrink-0">
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold">Editorial Review Required</p>
            <p className="text-[11px] opacity-90 leading-relaxed">
              This draft contains claims or grounding gaps that require human
              verification before publishing. Suggestions below are advisory and
              never auto-applied.
            </p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="px-4 pt-3 pb-2 border-b border-[var(--color-editor-border)] flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab("fact-check")}
          className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--color-editor-accent)] ${
            activeTab === "fact-check"
              ? "bg-[var(--color-editor-accent)] text-white shadow-xs"
              : "bg-[var(--color-editor-elevated)] text-[var(--color-editor-muted)] hover:text-[var(--color-editor-text)]"
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>Fact-Check</span>
          {model.factCheck.available && (
            <span className="text-2xs px-1.5 py-0.2 rounded-full bg-black/15 dark:bg-white/15">
              {model.factCheck.counts.total}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("aeo")}
          className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--color-editor-accent)] ${
            activeTab === "aeo"
              ? "bg-[var(--color-editor-accent)] text-white shadow-xs"
              : "bg-[var(--color-editor-elevated)] text-[var(--color-editor-muted)] hover:text-[var(--color-editor-text)]"
          }`}
        >
          <Gauge className="w-3.5 h-3.5 shrink-0" />
          <span>AEO</span>
          {model.aeo.available && model.aeo.overallScore !== null && (
            <span className="text-2xs px-1.5 py-0.2 rounded-full bg-black/15 dark:bg-white/15">
              {model.aeo.overallScore}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("research")}
          className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--color-editor-accent)] ${
            activeTab === "research"
              ? "bg-[var(--color-editor-accent)] text-white shadow-xs"
              : "bg-[var(--color-editor-elevated)] text-[var(--color-editor-muted)] hover:text-[var(--color-editor-text)]"
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span>Sources</span>
          {model.research.available && (
            <span className="text-2xs px-1.5 py-0.2 rounded-full bg-black/15 dark:bg-white/15">
              {model.research.retrievedCount}
            </span>
          )}
        </button>
      </div>

      {/* Scrollable Tab Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
        {/* ── TAB 1: FACT-CHECK ─────────────────────────────────────────── */}
        {activeTab === "fact-check" && (
          <>
            {!model.factCheck.available ? (
              <div className="p-4 rounded-xl border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] text-xs text-[var(--color-editor-muted)]">
                Fact-Check analysis was not run for this draft. Review claims
                manually against authoritative sources before publishing.
              </div>
            ) : (
              <>
                {model.factCheck.summary && (
                  <p className="text-xs text-[var(--color-editor-muted)] leading-relaxed">
                    {model.factCheck.summary}
                  </p>
                )}

                {/* All 5 Canonical Classifications Summary Chips */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedClassification("all")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                      selectedClassification === "all"
                        ? "border-[var(--color-editor-accent)] bg-[var(--color-editor-accent)]/15 text-[var(--color-editor-text)]"
                        : "border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] text-[var(--color-editor-muted)]"
                    }`}
                  >
                    All ({model.factCheck.counts.total})
                  </button>
                  {CANONICAL_FACT_CHECK_CLASSIFICATIONS.map((cls) => {
                    const meta = FACT_CHECK_CLASSIFICATION_META[cls];
                    const count = model.factCheck.counts[cls];
                    const isSelected = selectedClassification === cls;
                    return (
                      <button
                        key={cls}
                        type="button"
                        onClick={() => setSelectedClassification(cls)}
                        title={meta.advisoryDescription}
                        className={`px-2 py-1 rounded-lg text-[11px] font-medium border transition-all cursor-pointer ${
                          TONE_BADGE_CLASSES[meta.tone]
                        } ${isSelected ? "ring-2 ring-[var(--color-editor-accent)]" : "opacity-85 hover:opacity-100"}`}
                      >
                        {meta.label}: {count}
                      </button>
                    );
                  })}
                </div>

                {model.factCheck.additionalResearchRequired && (
                  <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs space-y-1">
                    <p className="font-semibold text-amber-700 dark:text-amber-300">
                      Additional Research Recommended
                    </p>
                    {model.factCheck.additionalResearchTopics.length > 0 && (
                      <ul className="list-disc list-inside text-[11px] text-[var(--color-editor-muted)] space-y-0.5">
                        {model.factCheck.additionalResearchTopics.map(
                          (topic, idx) => (
                            <li key={idx}>{topic}</li>
                          )
                        )}
                      </ul>
                    )}
                  </div>
                )}

                {/* Claim Cards */}
                <div className="space-y-2.5">
                  {filteredClaims.length === 0 ? (
                    <p className="text-xs text-[var(--color-editor-muted)] italic py-2">
                      No claims in this classification filter.
                    </p>
                  ) : (
                    filteredClaims.map((claim) => (
                      <div
                        key={claim.claimId}
                        className="p-3 rounded-xl border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                              TONE_BADGE_CLASSES[claim.tone]
                            }`}
                          >
                            <ClassificationIcon
                              classification={claim.classification}
                            />
                            <span>{claim.classificationLabel}</span>
                          </span>
                          <span className="text-2xs font-mono text-[var(--color-editor-muted)]">
                            {claim.claimId}
                          </span>
                        </div>

                        <p className="text-xs font-medium leading-relaxed">
                          {claim.claimText}
                        </p>

                        {claim.locationHint && (
                          <p className="text-[11px] text-[var(--color-editor-muted)]">
                            Section: {claim.locationHint}
                          </p>
                        )}

                        {claim.evidenceExplanation && (
                          <p className="text-[11px] text-[var(--color-editor-muted)] leading-relaxed">
                            {claim.evidenceExplanation}
                          </p>
                        )}

                        {claim.uncertaintyNote && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300/90 leading-relaxed">
                            Note: {claim.uncertaintyNote}
                          </p>
                        )}

                        {claim.referencedSourceIds.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            <span className="text-2xs text-[var(--color-editor-muted)]">
                              Sources:
                            </span>
                            {claim.referencedSourceIds.map((srcId) => (
                              <span
                                key={srcId}
                                className="px-1.5 py-0.5 rounded bg-[var(--color-editor-bg)] border border-[var(--color-editor-border)] text-2xs font-mono"
                              >
                                {srcId}
                              </span>
                            ))}
                          </div>
                        )}

                        {claim.revisionSuggestion && (
                          <div className="mt-1.5 p-2.5 rounded-lg bg-[var(--color-editor-bg)] border border-[var(--color-editor-border)] space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-2xs font-bold uppercase tracking-wider text-[var(--color-editor-muted)]">
                                Advisory Revision Suggestion
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopySuggestion(
                                    claim.claimId,
                                    claim.revisionSuggestion!
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-2xs font-medium border border-[var(--color-editor-border)] hover:bg-[var(--color-editor-elevated)] transition-colors cursor-pointer"
                              >
                                {copiedId === claim.claimId ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-500" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                            </div>
                            <p className="text-[11px] leading-relaxed">
                              {claim.revisionSuggestion}
                            </p>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {model.factCheck.limitations.length > 0 && (
                  <div className="p-3 rounded-xl border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] space-y-1">
                    <p className="text-[11px] font-semibold">Limitations</p>
                    <ul className="list-disc list-inside text-[11px] text-[var(--color-editor-muted)] space-y-0.5">
                      {model.factCheck.limitations.map((lim, idx) => (
                        <li key={idx}>{lim}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* ── TAB 2: AEO READINESS ──────────────────────────────────────── */}
        {activeTab === "aeo" && (
          <>
            {/* Mandatory Factual Disclaimer */}
            <div className="p-3 rounded-xl border border-blue-500/30 bg-blue-500/10 text-xs flex items-start gap-2">
              <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <p className="text-[11px] text-blue-800 dark:text-blue-200 leading-relaxed">
                {model.aeo.disclaimer}
              </p>
            </div>

            {!model.aeo.available ? (
              <div className="p-4 rounded-xl border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] text-xs text-[var(--color-editor-muted)]">
                AEO readiness analysis was not run for this draft.
              </div>
            ) : (
              <>
                <div className="p-3.5 rounded-xl border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] text-[var(--color-editor-muted)] block">
                      Heuristic Structural Score
                    </span>
                    <span className="text-xl font-bold">
                      {model.aeo.overallScore ?? "—"}
                      <span className="text-xs font-normal text-[var(--color-editor-muted)]">
                        /100
                      </span>
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold border border-[var(--color-editor-border)] bg-[var(--color-editor-bg)]">
                    {model.aeo.status.replace(/_/g, " ")}
                  </span>
                </div>

                {model.aeo.summary && (
                  <p className="text-xs text-[var(--color-editor-muted)] leading-relaxed">
                    {model.aeo.summary}
                  </p>
                )}

                {/* Dimension Breakdown (distinguishing assessed vs Not Assessed) */}
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-editor-muted)]">
                    Dimension Breakdown
                  </h4>
                  {model.aeo.dimensions.map((dim) => (
                    <div
                      key={dim.key}
                      className="p-2.5 rounded-xl border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold">{dim.label}</span>
                        <span
                          className={`font-mono text-[11px] px-1.5 py-0.5 rounded ${
                            dim.assessed
                              ? "bg-[var(--color-editor-bg)] font-semibold"
                              : "bg-slate-500/15 text-[var(--color-editor-muted)] italic"
                          }`}
                        >
                          {dim.displayValue}
                        </span>
                      </div>
                      {dim.explanation && (
                        <p className="text-[11px] text-[var(--color-editor-muted)] leading-relaxed">
                          {dim.explanation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {/* Advisory Revision Suggestions */}
                {model.aeo.revisionSuggestions.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-editor-muted)]">
                      Advisory Structural Suggestions
                    </h4>
                    {model.aeo.revisionSuggestions.map((sug) => (
                      <div
                        key={sug.suggestionId}
                        className="p-3 rounded-xl border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-2xs font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--color-editor-bg)] border border-[var(--color-editor-border)]">
                            {sug.priority} priority
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopySuggestion(
                                sug.suggestionId,
                                sug.advisoryEdit
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-2xs font-medium border border-[var(--color-editor-border)] hover:bg-[var(--color-editor-bg)] transition-colors cursor-pointer"
                          >
                            {copiedId === sug.suggestionId ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-500" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        {sug.targetSection && (
                          <p className="text-[11px] font-medium">
                            Target: {sug.targetSection}
                          </p>
                        )}
                        <p className="text-[11px] leading-relaxed">
                          {sug.advisoryEdit}
                        </p>
                        {sug.rationale && (
                          <p className="text-[11px] text-[var(--color-editor-muted)]">
                            Why: {sug.rationale}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {model.aeo.limitations.length > 0 && (
                  <div className="p-3 rounded-xl border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] space-y-1">
                    <p className="text-[11px] font-semibold">Limitations</p>
                    <ul className="list-disc list-inside text-[11px] text-[var(--color-editor-muted)] space-y-0.5">
                      {model.aeo.limitations.map((lim, idx) => (
                        <li key={idx}>{lim}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* ── TAB 3: RESEARCH SOURCES ───────────────────────────────────── */}
        {activeTab === "research" && (
          <>
            {!model.research.available ? (
              <div className="p-4 rounded-xl border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] text-xs text-[var(--color-editor-muted)]">
                External web research was not run for this draft.
              </div>
            ) : (
              <>
                <div className="p-3 rounded-xl border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      Status: {model.research.status.replace(/_/g, " ")}
                    </span>
                    <span className="text-[11px] text-[var(--color-editor-muted)]">
                      {model.research.retrievedCount} retrieved •{" "}
                      {model.research.failedCount} failed
                    </span>
                  </div>
                  {model.research.query && (
                    <p className="text-[11px] text-[var(--color-editor-muted)]">
                      Query: &ldquo;{model.research.query}&rdquo;
                    </p>
                  )}
                </div>

                {model.research.summary && (
                  <p className="text-xs text-[var(--color-editor-muted)] leading-relaxed">
                    {model.research.summary}
                  </p>
                )}

                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-editor-muted)]">
                    Retrieved & Attempted Sources
                  </h4>
                  {model.research.sources.length === 0 ? (
                    <p className="text-xs text-[var(--color-editor-muted)] italic">
                      No external sources recorded.
                    </p>
                  ) : (
                    model.research.sources.map((src) => (
                      <div
                        key={src.sourceId}
                        className="p-3 rounded-xl border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-2xs font-mono px-1.5 py-0.5 rounded bg-[var(--color-editor-bg)] border border-[var(--color-editor-border)]">
                            {src.sourceId}
                          </span>
                          <span
                            className={`text-2xs font-semibold px-2 py-0.5 rounded-full border ${
                              src.status === "retrieved"
                                ? TONE_BADGE_CLASSES.emerald
                                : TONE_BADGE_CLASSES.amber
                            }`}
                          >
                            {src.status}
                          </span>
                        </div>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold hover:underline inline-flex items-center gap-1 break-words"
                        >
                          <span>{src.title}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                        {src.snippet && (
                          <p className="text-[11px] text-[var(--color-editor-muted)] leading-relaxed line-clamp-3">
                            {src.snippet}
                          </p>
                        )}
                        {src.failureReason && (
                          <p className="text-[11px] text-amber-600 dark:text-amber-400">
                            Retrieval note: {src.failureReason}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {model.research.limitations.length > 0 && (
                  <div className="p-3 rounded-xl border border-[var(--color-editor-border)] bg-[var(--color-editor-elevated)] space-y-1">
                    <p className="text-[11px] font-semibold">Limitations</p>
                    <ul className="list-disc list-inside text-[11px] text-[var(--color-editor-muted)] space-y-0.5">
                      {model.research.limitations.map((lim, idx) => (
                        <li key={idx}>{lim}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
