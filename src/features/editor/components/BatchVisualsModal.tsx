// =============================================================================
//  BATCH VISUALS MODAL — SPRINT 3: SEARCH ALL SUGGESTIONS & REVIEW WORKFLOW
//  src/features/editor/components/BatchVisualsModal.tsx
//
//  Design Decisions:
//  - Primary Action: "Find Images for All Visuals" with bounded concurrency (2)
//    and query deduplication.
//  - Live progress UI: processed, completed, with results, empty, already satisfied.
//  - Cooperative cancellation: author can cancel/stop batch search without losing results.
//  - Explicit review: NEVER auto-selects or auto-applies first-ranked candidates.
//  - Dismiss / restore per visual suggestion without modifying document.
//  - Handles existing images: "Keep existing image" vs "Replace image".
//  - Optional AI image fallback for suggestions with 0 stock results (explicit click only).
//  - Editor integrity: anchor validation, duplicate prevention, attribution preservation,
//    and safe undo/redo.
// =============================================================================

"use client";

import { pressable } from "@/lib/a11y";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Sparkles,
  Search,
  CheckCircle2,
  X,
  RotateCw,
  Check,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Eye,
  Wand2,
  StopCircle,
  Layers,
  BarChart3,
  GitBranch,
} from "lucide-react";
import {
  aiVisualApi,
  rankCandidateImages,
  type SectionAnalysis,
  type RankedCandidate,
  aiImageErrorKey,
} from "@/features/ai-visual";
import { useTranslation } from "@/app/hook/useTranslation";
import { toast } from "sonner";
import { normalizeMarkdownHeadings } from "@/features/ai/utils/markdownParser";
import {
  insertImageAtSectionAnchor,
  insertImageIntoTiptapAtAnchor,
  insertMermaidAtSectionAnchor,
  insertMermaidIntoTiptapAtAnchor,
} from "../utils/editorAnchorUtils";
import type { Editor } from "@tiptap/core";

export interface BatchVisualsModalProps {
  isOpen: boolean;
  onClose: () => void;
  markdown: string;
  onApplyResult: (updatedMarkdown: string) => void;
  postId?: string;
  editor?: Editor | null;
  onOpenAiFallback?: (params: { heading: string; query: string; visualType: string }) => void;
}

interface SectionVisualState {
  heading: string;
  level: number;
  content: string;
  reason: string;
  visualType: string;
  recommendedAction: string;
  isCompleted: boolean;
  isDismissed: boolean;
  searchQuery: string;
  isSearching: boolean;
  searchError: string | null;
  hasSearched: boolean;
  candidates: RankedCandidate[];
  selectedCandidate: RankedCandidate | null;
  providerFilter: string;
  altText: string;
  isExpanded: boolean;
  isApplied: boolean;
  isAiGenerating?: boolean;
  isGeneratingChart?: boolean;
  generatedChart?: {
    chartUrl: string;
    title: string;
    altText: string;
    chartType: string;
  } | null;
  isGeneratingDiagram?: boolean;
  generatedDiagram?: {
    mermaidCode: string;
    title: string;
    diagramType: string;
  } | null;
}

interface BatchSearchProgress {
  isActive: boolean;
  processed: number;
  total: number;
  withResults: number;
  empty: number;
  failed: number;
  satisfied: number;
}

export function BatchVisualsModal({
  isOpen,
  onClose,
  markdown,
  onApplyResult,
  postId,
  editor,
  onOpenAiFallback,
}: BatchVisualsModalProps) {
  const { t } = useTranslation();
  const [sections, setSections] = useState<SectionVisualState[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [currentMarkdown, setCurrentMarkdown] = useState(markdown);
  const [isApplyingAll, setIsApplyingAll] = useState(false);
  const [failedImageUrls, setFailedImageUrls] = useState<Set<string>>(new Set());

  // Batch search progress & cooperative cancellation
  const [batchProgress, setBatchProgress] = useState<BatchSearchProgress>({
    isActive: false,
    processed: 0,
    total: 0,
    withResults: 0,
    empty: 0,
    failed: 0,
    satisfied: 0,
  });

  const abortControllerRef = useRef<AbortController | null>(null);
  const queryCacheRef = useRef<Map<string, Promise<RankedCandidate[]>>>(new Map());

  // Synchronize initial markdown when modal opens
  useEffect(() => {
    if (isOpen) {
      setCurrentMarkdown(markdown);
      queryCacheRef.current.clear();
      scanAndInitialize(markdown);
    } else {
      // Abort in-flight batch searches if modal is closed
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setBatchProgress((prev) => ({ ...prev, isActive: false }));
    }
  }, [isOpen, markdown]);

  // Fallback local extractor when server classification is unavailable or offline
  const extractLocalMarkdownSections = (docMarkdown: string): SectionAnalysis[] => {
    const lines = docMarkdown.split(/\r?\n/);
    const rawSections: SectionAnalysis[] = [];
    for (const line of lines) {
      const match = line.match(/^(#{1,4})\s+(.+)$/);
      if (match) {
        const level = match[1].length;
        const heading = match[2].trim();
        const lower = heading.toLowerCase();
        // Anti-clutter filter: intro, summary, and conclusion default to NO_VISUAL
        const isClutterSection =
          /^(introduction|intro|summary|conclusion|wrap[- ]?up|tổng kết|kết luận|giới thiệu|mở đầu)\b/i.test(lower);
        const isProduct = lower.includes("spec") || lower.includes("device") || lower.includes("hardware") || lower.includes("phone");
        const isArchitecture = lower.includes("arch") || lower.includes("system") || lower.includes("overview") || lower.includes("design");
        const visualType = isClutterSection
          ? "none"
          : isProduct
          ? "product"
          : isArchitecture
          ? "diagram"
          : "illustration";

        rawSections.push({
          heading,
          level,
          content: "",
          isCompleted: false,
          existingImageUrls: [],
          recommendation: {
            heading,
            visualType,
            confidence: isClutterSection ? 0.95 : 0.85,
            recommendedAction: isClutterSection ? "none" : isProduct ? "search" : "generate",
            reason: isClutterSection
              ? "Introductory, summary, and conclusion sections omit visuals to reduce clutter."
              : `Visual suggestion for "${heading}".`,
            searchQuery: heading,
            suggestedSearchQuery: heading,
          },
        });
      }
    }

    // Filter out level-1 title if subheadings exist
    const results = rawSections.filter((s, idx) => {
      if (idx === 0 && s.level === 1 && rawSections.length > 1) {
        return false;
      }
      return true;
    });

    // If document has content but no markdown headings, provide an Overview section
    if (results.length === 0 && docMarkdown.trim().length > 0) {
      results.push({
        heading: "Overview",
        level: 1,
        content: docMarkdown.slice(0, 500),
        isCompleted: false,
        existingImageUrls: [],
        recommendation: {
          heading: "Overview",
          visualType: "diagram",
          confidence: 0.85,
          recommendedAction: "search",
          reason: "Visual suggestion for article overview.",
          searchQuery: "technology overview",
          suggestedSearchQuery: "technology overview",
        },
      });
    }

    return results;
  };

  // Scan article sections and initialize suggestion cards
  const scanAndInitialize = async (docMarkdown: string) => {
    if (!docMarkdown || !docMarkdown.trim()) {
      setSections([]);
      return;
    }

    setIsScanning(true);
    let analyses: SectionAnalysis[] = [];

    try {
      analyses = await aiVisualApi.classifyArticle(docMarkdown);
    } catch (err) {
      console.warn("[BatchVisualsModal] Remote article classification failed, using offline fallback:", err);
    }

    // If API returned empty or failed (e.g. offline/ethernet down), fallback to local markdown headings
    if (!analyses || analyses.length === 0) {
      analyses = extractLocalMarkdownSections(docMarkdown);
      if (analyses.length > 0) {
        toast.info("Offline mode: Loaded article headings locally.");
      }
    }

    try {
      const initialStates: SectionVisualState[] = analyses.map((sec) => {
        const rec = sec.recommendation;
        const initialQuery =
          rec.suggestedSearchQuery ||
          rec.searchQuery ||
          `${sec.heading} ${rec.visualType === "product" ? "hardware photo" : "architecture diagram"}`;

        return {
          heading: sec.heading,
          level: sec.level,
          content: sec.content || "",
          reason: rec.reason || "Section visual recommendation.",
          visualType: rec.visualType || "diagram",
          recommendedAction: rec.recommendedAction || "search",
          isCompleted: sec.isCompleted,
          isDismissed: false,
          searchQuery: initialQuery,
          isSearching: false,
          searchError: null,
          hasSearched: false,
          candidates: [],
          selectedCandidate: null,
          providerFilter: "all",
          altText: sec.heading || "Section Visual",
          isExpanded: !sec.isCompleted && rec.recommendation !== "NO_VISUAL" && rec.visualType !== "none",
          isApplied: false,
          generatedChart: null,
          generatedDiagram: null,
        };
      });

      setSections(initialStates);
    } catch (err) {
      console.error("[BatchVisualsModal] Initial state creation failed:", err);
      toast.error("Failed to analyze article structure.");
    } finally {
      setIsScanning(false);
    }
  };

  // ── Sprint 1: Data Chart Generator (QuickChart) for CHART sections ─────────
  const handleGenerateChart = useCallback(
    async (sectionIndex: number) => {
      const targetSec = sections[sectionIndex];
      if (!targetSec) return;

      setSections((prev) =>
        prev.map((s, idx) =>
          idx === sectionIndex ? { ...s, isGeneratingChart: true } : s
        )
      );

      try {
        const result = await aiVisualApi.generateChart({
          heading: targetSec.heading,
          sectionContent: targetSec.content || currentMarkdown.slice(0, 3000),
          chartType: "auto",
        });

        setSections((prev) =>
          prev.map((s, idx) =>
            idx === sectionIndex
              ? {
                  ...s,
                  isGeneratingChart: false,
                  generatedChart: {
                    chartUrl: result.chartUrl,
                    title: result.title,
                    altText: result.altText,
                    chartType: result.chartType,
                  },
                  altText: result.altText || s.altText,
                }
              : s
          )
        );
        toast.success(`Data chart ready for "${targetSec.heading}"`);
      } catch (err: any) {
        console.error("[BatchVisualsModal] Chart generation failed:", err);
        toast.error(err?.message || "Failed to generate data chart.");
        setSections((prev) =>
          prev.map((s, idx) =>
            idx === sectionIndex ? { ...s, isGeneratingChart: false } : s
          )
        );
      }
    },
    [sections, currentMarkdown]
  );

  const handleApplyChart = useCallback(
    async (sectionIndex: number) => {
      const targetSec = sections[sectionIndex];
      const chart = targetSec?.generatedChart;
      if (!targetSec || !chart) return;

      const alt = targetSec.altText || chart.altText;
      let finalChartUrl = chart.chartUrl;
      let finalAssetId: string | undefined = undefined;

      // Mirror QuickChart PNG into Cloudinary / Media Library for permanent CDN hosting
      try {
        const imported = await aiVisualApi.importStockImage(
          {
            id: `chart_${sectionIndex}`,
            provider: "quickchart",
            sourceProvider: "quickchart",
            imageUrl: chart.chartUrl,
            url: chart.chartUrl,
            thumbnailUrl: chart.chartUrl,
            title: chart.title,
            alt,
            source: "stock",
            license: "cc0",
            sourceUrl: chart.chartUrl,
          },
          alt
        );
        if (imported?.url) {
          finalChartUrl = imported.url;
          finalAssetId = imported._id;
        }
      } catch {
        // Non-fatal: fall back to direct QuickChart URL if import is unavailable
      }

      if (editor) {
        const inserted = insertImageIntoTiptapAtAnchor(
          editor,
          targetSec.heading,
          finalChartUrl,
          alt,
          finalAssetId,
          { provider: "quickchart" }
        );
        if (!inserted) {
          toast.error(`Could not find heading "${targetSec.heading}" in the editor.`);
          return;
        }
      } else {
        const anchorRes = insertImageAtSectionAnchor(
          currentMarkdown,
          targetSec.heading,
          finalChartUrl,
          alt
        );
        if (!anchorRes.success) {
          toast.error(anchorRes.reason || "Could not locate section heading.");
          return;
        }
        setCurrentMarkdown(anchorRes.updatedMarkdown);
        onApplyResult(anchorRes.updatedMarkdown);
      }

      setSections((prev) =>
        prev.map((s, idx) =>
          idx === sectionIndex ? { ...s, isApplied: true, isExpanded: false } : s
        )
      );
      toast.success(`Inserted data chart into "${targetSec.heading}"`);
    },
    [sections, editor, currentMarkdown, onApplyResult]
  );

  // ── Sprint 1: Mermaid Diagram Generator for DIAGRAM sections ───────────────
  const handleGenerateDiagram = useCallback(
    async (sectionIndex: number) => {
      const targetSec = sections[sectionIndex];
      if (!targetSec) return;

      setSections((prev) =>
        prev.map((s, idx) =>
          idx === sectionIndex ? { ...s, isGeneratingDiagram: true } : s
        )
      );

      try {
        const snippet = [targetSec.heading, targetSec.content]
          .filter(Boolean)
          .join("\n\n")
          .slice(0, 3500);
        const result = await aiVisualApi.generateDiagram({
          editorContent: snippet || currentMarkdown.slice(0, 3500),
          diagramType: "auto",
          additionalInstructions: `Focus specifically on illustrating the section: "${targetSec.heading}". Keep the Mermaid diagram clean, readable, and concise.`,
        });

        setSections((prev) =>
          prev.map((s, idx) =>
            idx === sectionIndex
              ? {
                  ...s,
                  isGeneratingDiagram: false,
                  generatedDiagram: {
                    mermaidCode: result.mermaidCode,
                    title: result.title || targetSec.heading,
                    diagramType: result.diagramType || "auto",
                  },
                }
              : s
          )
        );
        toast.success(`Mermaid diagram ready for "${targetSec.heading}"`);
      } catch (err: any) {
        console.error("[BatchVisualsModal] Diagram generation failed:", err);
        toast.error(err?.message || "Failed to generate Mermaid diagram.");
        setSections((prev) =>
          prev.map((s, idx) =>
            idx === sectionIndex ? { ...s, isGeneratingDiagram: false } : s
          )
        );
      }
    },
    [sections, currentMarkdown]
  );

  const handleApplyDiagram = useCallback(
    (sectionIndex: number) => {
      const targetSec = sections[sectionIndex];
      const diagram = targetSec?.generatedDiagram;
      if (!targetSec || !diagram) return;

      if (editor) {
        const inserted = insertMermaidIntoTiptapAtAnchor(
          editor,
          targetSec.heading,
          diagram.mermaidCode
        );
        if (!inserted) {
          toast.error(`Could not find heading "${targetSec.heading}" in the editor.`);
          return;
        }
      } else {
        const anchorRes = insertMermaidAtSectionAnchor(
          currentMarkdown,
          targetSec.heading,
          diagram.mermaidCode
        );
        if (!anchorRes.success) {
          toast.error(anchorRes.reason || "Could not locate section heading.");
          return;
        }
        setCurrentMarkdown(anchorRes.updatedMarkdown);
        onApplyResult(anchorRes.updatedMarkdown);
      }

      setSections((prev) =>
        prev.map((s, idx) =>
          idx === sectionIndex ? { ...s, isApplied: true, isExpanded: false } : s
        )
      );
      toast.success(`Inserted Mermaid diagram into "${targetSec.heading}"`);
    },
    [sections, editor, currentMarkdown, onApplyResult]
  );

  // Compute selected URLs across all sections to penalize cross-section duplicates
  const previouslySelectedUrls = useMemo(() => {
    return sections
      .map((s) => s.selectedCandidate?.imageUrl || s.selectedCandidate?.url)
      .filter((u): u is string => Boolean(u));
  }, [sections]);

  // Fetch and rank image candidates for a specific section on-demand
  const fetchCandidatesForSection = useCallback(
    async (
      sectionIndex: number,
      customQuery?: string,
      currentSectionsState?: SectionVisualState[]
    ) => {
      const sectionList = currentSectionsState || sections;
      const targetSec = sectionList[sectionIndex];
      if (!targetSec) return;

      const queryToSearch = (customQuery ?? targetSec.searchQuery).trim();
      if (!queryToSearch) return;

      setSections((prev) =>
        prev.map((s, idx) =>
          idx === sectionIndex
            ? { ...s, isSearching: true, searchError: null, searchQuery: queryToSearch }
            : s
        )
      );

      try {
        const rawResults = await aiVisualApi.searchImages(
          {
            query: queryToSearch,
            limit: 12,
            orientation: "landscape",
            context: {
              heading: targetSec.heading,
              visualType: targetSec.visualType,
              searchQuery: queryToSearch,
            },
          },
          12,
          1
        );

        const ranked = rankCandidateImages(rawResults, {
          heading: targetSec.heading,
          visualType: targetSec.visualType,
          searchQuery: queryToSearch,
          previouslySelectedUrls,
        });

        const topCandidates = ranked.slice(0, 6);

        setSections((prev) =>
          prev.map((s, idx) => {
            if (idx !== sectionIndex) return s;
            return {
              ...s,
              isSearching: false,
              hasSearched: true,
              searchError: null,
              candidates: topCandidates,
              altText: s.altText || targetSec.heading,
            };
          })
        );
      } catch (err: any) {
        console.error(`[BatchVisualsModal] Search failed for section ${targetSec.heading}:`, err);
        setSections((prev) =>
          prev.map((s, idx) =>
            idx === sectionIndex
              ? {
                  ...s,
                  isSearching: false,
                  hasSearched: true,
                  searchError: "Failed to search candidates. Click retry.",
                }
              : s
          )
        );
      }
    },
    [sections, previouslySelectedUrls]
  );

  // ─── Sprint 3: Primary Batch Search Action ─────────────────────────────────
  const handleFindImagesForAllVisuals = async () => {
    // 1. Identify eligible suggestions
    const eligibleIndices: number[] = [];
    let satisfiedCount = 0;

    sections.forEach((sec, idx) => {
      if (sec.isCompleted) {
        satisfiedCount++;
      } else if (!sec.isDismissed && sec.visualType !== "none" && sec.visualType !== "code") {
        eligibleIndices.push(idx);
      }
    });

    if (eligibleIndices.length === 0) {
      toast.info("All suggestions are already satisfied or dismissed.");
      return;
    }

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    setBatchProgress({
      isActive: true,
      processed: 0,
      total: eligibleIndices.length,
      withResults: 0,
      empty: 0,
      failed: 0,
      satisfied: satisfiedCount,
    });

    aiVisualApi.trackAnalytics({
      actionTaken: "batch_search_started",
      postId,
      metadata: {
        totalEligible: eligibleIndices.length,
        satisfiedCount,
      },
    });

    const CONCURRENCY_LIMIT = 2;
    let cursor = 0;
    let withResultsCount = 0;
    let emptyCount = 0;
    let failedCount = 0;

    const processSuggestion = async (idx: number) => {
      if (abortController.signal.aborted) return;
      const sec = sections[idx];
      if (!sec) return;

      const queryToSearch = (sec.searchQuery || sec.heading).trim();
      const cacheKey = `${queryToSearch.toLowerCase()}_landscape`;

      setSections((prev) =>
        prev.map((s, i) => (i === idx ? { ...s, isSearching: true, searchError: null } : s))
      );

      try {
        let fetchPromise = queryCacheRef.current.get(cacheKey);
        if (!fetchPromise) {
          fetchPromise = (async () => {
            const rawResults = await aiVisualApi.searchImages(
              {
                query: queryToSearch,
                limit: 12,
                orientation: "landscape",
                context: {
                  heading: sec.heading,
                  visualType: sec.visualType,
                  searchQuery: queryToSearch,
                },
              },
              12,
              1
            );

            return rankCandidateImages(rawResults, {
              heading: sec.heading,
              visualType: sec.visualType,
              searchQuery: queryToSearch,
              previouslySelectedUrls,
            });
          })();
          queryCacheRef.current.set(cacheKey, fetchPromise);
        }

        const ranked = await fetchPromise;
        if (abortController.signal.aborted) return;

        const topCandidates = ranked.slice(0, 6);

        if (topCandidates.length > 0) {
          withResultsCount++;
        } else {
          emptyCount++;
        }

        setSections((prev) =>
          prev.map((s, i) => {
            if (i !== idx) return s;
            return {
              ...s,
              isSearching: false,
              hasSearched: true,
              searchError: null,
              candidates: topCandidates,
              isExpanded: true,
            };
          })
        );
      } catch (err: any) {
        if (abortController.signal.aborted) return;
        failedCount++;
        console.error(`[BatchVisualsModal] Batch search failed for "${sec.heading}":`, err);
        setSections((prev) =>
          prev.map((s, i) =>
            i === idx
              ? {
                  ...s,
                  isSearching: false,
                  hasSearched: true,
                  searchError: "Failed to search candidates. Click retry.",
                }
              : s
          )
        );
      } finally {
        if (!abortController.signal.aborted) {
          setBatchProgress((prev) => ({
            ...prev,
            processed: prev.processed + 1,
            withResults: withResultsCount,
            empty: emptyCount,
            failed: failedCount,
          }));
        }
      }
    };

    // Bounded concurrency pool execution
    const worker = async () => {
      while (cursor < eligibleIndices.length && !abortController.signal.aborted) {
        const idx = eligibleIndices[cursor++];
        await processSuggestion(idx);
      }
    };

    const workerCount = Math.min(CONCURRENCY_LIMIT, eligibleIndices.length);
    const workers = Array.from({ length: workerCount }, () => worker());
    await Promise.all(workers);

    if (!abortController.signal.aborted) {
      setBatchProgress((prev) => ({ ...prev, isActive: false }));
      toast.success(
        `Batch search completed: ${withResultsCount} suggestions with results, ${emptyCount} empty.`
      );
      aiVisualApi.trackAnalytics({
        actionTaken: "batch_search_completed",
        postId,
        metadata: {
          totalProcessed: eligibleIndices.length,
          withResults: withResultsCount,
          empty: emptyCount,
          failed: failedCount,
        },
      });
    }
  };

  // Stop / Cancel running batch search
  const handleCancelBatchSearch = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setBatchProgress((prev) => ({ ...prev, isActive: false }));
    setSections((prev) => prev.map((s) => ({ ...s, isSearching: false })));
    toast.info("Batch search stopped. Completed results preserved.");
  };

  // Select a candidate image for a section
  const handleSelectCandidate = (sectionIndex: number, candidate: RankedCandidate) => {
    setSections((prev) =>
      prev.map((s, idx) => {
        if (idx !== sectionIndex) return s;
        // Toggle selection if clicked again
        const nextCandidate = s.selectedCandidate?.id === candidate.id ? null : candidate;
        return {
          ...s,
          selectedCandidate: nextCandidate,
          altText: nextCandidate ? nextCandidate.alt || nextCandidate.title || s.heading : s.altText,
        };
      })
    );

    aiVisualApi.trackAnalytics({
      heading: sections[sectionIndex]?.heading,
      visualType: sections[sectionIndex]?.visualType,
      actionTaken: "candidate_selected",
      postId,
      metadata: {
        candidateId: candidate.id,
        provider: candidate.provider || candidate.sourceProvider,
      },
    });
  };

  // Toggle card expansion
  const toggleSectionExpand = (sectionIndex: number) => {
    setSections((prev) =>
      prev.map((s, idx) => (idx === sectionIndex ? { ...s, isExpanded: !s.isExpanded } : s))
    );
  };

  // Dismiss a visual suggestion
  const handleDismissSuggestion = (sectionIndex: number) => {
    const sec = sections[sectionIndex];
    setSections((prev) =>
      prev.map((s, idx) =>
        idx === sectionIndex
          ? { ...s, isDismissed: true, selectedCandidate: null, isExpanded: false }
          : s
      )
    );
    toast.info(`Dismissed suggestion for "${sec?.heading}".`);
    aiVisualApi.trackAnalytics({
      heading: sec?.heading,
      visualType: sec?.visualType,
      actionTaken: "visual_suggestion_dismissed",
      postId,
    });
  };

  // Restore a dismissed suggestion
  const handleRestoreSuggestion = (sectionIndex: number) => {
    setSections((prev) =>
      prev.map((s, idx) =>
        idx === sectionIndex ? { ...s, isDismissed: false, isExpanded: true } : s
      )
    );
  };

  // Toggle replacing a completed section
  const handleToggleReplaceCompleted = (sectionIndex: number) => {
    setSections((prev) =>
      prev.map((s, idx) => {
        if (idx !== sectionIndex) return s;
        const willReplace = s.isCompleted;
        return {
          ...s,
          isCompleted: !s.isCompleted,
          isExpanded: willReplace,
        };
      })
    );
  };

  // Update alt text for a section
  const handleAltTextChange = (sectionIndex: number, alt: string) => {
    setSections((prev) =>
      prev.map((s, idx) => (idx === sectionIndex ? { ...s, altText: alt } : s))
    );
  };

  // Optional AI Fallback Action when stock search has 0 results
  const handleTriggerAiFallback = async (sectionIndex: number) => {
    const sec = sections[sectionIndex];
    if (!sec) return;

    if (onOpenAiFallback) {
      onOpenAiFallback({
        heading: sec.heading,
        query: sec.searchQuery,
        visualType: sec.visualType,
      });
      return;
    }

    setSections((prev) =>
      prev.map((s, idx) => (idx === sectionIndex ? { ...s, isAiGenerating: true } : s))
    );

    aiVisualApi.trackAnalytics({
      heading: sec.heading,
      visualType: sec.visualType,
      actionTaken: "ai_fallback_requested",
      postId,
    });

    try {
      const generated = await aiVisualApi.generateIllustration({
        prompt: `${sec.heading} technical illustration, clean vector graphic`,
        style: "blueprint",
        aspectRatio: "16:9",
      });

      if (generated?.url) {
        const candidate: RankedCandidate = {
          id: generated._id,
          imageUrl: generated.url,
          url: generated.url,
          thumbnailUrl: generated.thumbnailUrl || generated.url,
          title: `AI Illustration: ${sec.heading}`,
          alt: generated.alt || sec.heading,
          source: "ai_generated",
          provider: "OpenIdear AI",
          license: "Proprietary Generated",
          author: "OpenIdear AI Generator",
          relevanceScore: 95,
          relevanceReasons: ["AI Generated Fallback", "Section Context Match"],
        };

        setSections((prev) =>
          prev.map((s, idx) =>
            idx === sectionIndex
              ? {
                  ...s,
                  isAiGenerating: false,
                  candidates: [candidate, ...s.candidates],
                  selectedCandidate: candidate,
                }
              : s
          )
        );
        toast.success(`Generated AI illustration for "${sec.heading}"! Review and apply.`);
      }
    } catch (err: any) {
      console.error("[BatchVisualsModal] AI Fallback failed:", err);
      toast.error(t(aiImageErrorKey(err)));
      setSections((prev) =>
        prev.map((s, idx) => (idx === sectionIndex ? { ...s, isAiGenerating: false } : s))
      );
    }
  };

  // Apply single section visual to editor
  const handleApplySingleSection = async (sectionIndex: number) => {
    const sec = sections[sectionIndex];
    if (!sec || !sec.selectedCandidate) {
      toast.error("Please select an image candidate first.");
      return;
    }

    const candidate = sec.selectedCandidate;
    const alt = sec.altText || candidate.alt || sec.heading;

    try {
      let finalUrl = candidate.imageUrl || candidate.url;
      let finalAssetId: string | undefined = undefined;

      if (candidate.source !== "asset_library" && candidate.sourceUrl) {
        try {
          const imported = await aiVisualApi.importStockImage(candidate, alt);
          if (imported?.url) {
            finalUrl = imported.url;
            finalAssetId = imported._id;
          }
        } catch {
          finalUrl = candidate.imageUrl || candidate.url;
        }
      } else if (candidate.source === "asset_library") {
        finalAssetId = candidate.id;
      }

      const attribution = {
        author: candidate.author,
        attributionUrl: candidate.attributionUrl || candidate.sourceUrl,
        provider: candidate.provider || candidate.sourceProvider,
      };

      let tiptapSuccess = false;
      if (editor) {
        tiptapSuccess = insertImageIntoTiptapAtAnchor(
          editor,
          sec.heading,
          finalUrl,
          alt,
          finalAssetId,
          attribution
        );
      }

      const anchorResult = insertImageAtSectionAnchor(
        currentMarkdown,
        sec.heading,
        finalUrl,
        alt,
        attribution
      );

      if (tiptapSuccess) {
        // Direct TipTap ProseMirror insertion succeeded — keep local markdown mirror
        // updated without calling onApplyResult (which would overwrite rich HTML).
        if (anchorResult.success) {
          setCurrentMarkdown(anchorResult.updatedMarkdown);
        }
      } else if (anchorResult.success) {
        setCurrentMarkdown(anchorResult.updatedMarkdown);
        onApplyResult(anchorResult.updatedMarkdown);
      } else {
        toast.warning(
          anchorResult.reason || `Section heading "${sec.heading}" was not found in the editor.`
        );
        return;
      }

      setSections((prev) =>
        prev.map((s, idx) => (idx === sectionIndex ? { ...s, isApplied: true } : s))
      );

      toast.success(`Applied visual to "${sec.heading}"!`);

      aiVisualApi.trackAnalytics({
        heading: sec.heading,
        visualType: sec.visualType,
        actionTaken: "image_applied",
        postId,
        metadata: {
          provider: candidate.provider || candidate.sourceProvider,
          relevanceScore: candidate.relevanceScore,
          isDirectTiptap: tiptapSuccess,
        },
      });
    } catch (err: any) {
      console.error("[BatchVisualsModal] Single apply failed:", err);
      toast.error(err.message || "Failed to apply visual to section.");
    }
  };

  // Bulk Apply: ONLY for suggestions where author has explicitly selected a candidate
  const handleApplyAllSelected = async () => {
    const applicableSections = sections.filter(
      (s) => Boolean(s.selectedCandidate) && !s.isDismissed
    );

    if (applicableSections.length === 0) {
      toast.error("No candidate images have been selected. Review and choose images to apply.");
      return;
    }

    setIsApplyingAll(true);
    let workingMarkdown = currentMarkdown;
    let appliedCount = 0;
    let needsMarkdownOverwrite = false;

    for (let i = 0; i < sections.length; i++) {
      const sec = sections[i];
      if (!sec.selectedCandidate || sec.isDismissed) continue;

      const candidate = sec.selectedCandidate;
      const alt = sec.altText || candidate.alt || sec.heading;

      try {
        let finalUrl = candidate.imageUrl || candidate.url;
        let finalAssetId: string | undefined = undefined;

        if (candidate.source !== "asset_library" && candidate.sourceUrl) {
          try {
            const imported = await aiVisualApi.importStockImage(candidate, alt);
            if (imported?.url) {
              finalUrl = imported.url;
              finalAssetId = imported._id;
            }
          } catch {
            finalUrl = candidate.imageUrl || candidate.url;
          }
        } else if (candidate.source === "asset_library") {
          finalAssetId = candidate.id;
        }

        const attribution = {
          author: candidate.author,
          attributionUrl: candidate.attributionUrl || candidate.sourceUrl,
          provider: candidate.provider || candidate.sourceProvider,
        };

        let tiptapSuccess = false;
        if (editor) {
          tiptapSuccess = insertImageIntoTiptapAtAnchor(
            editor,
            sec.heading,
            finalUrl,
            alt,
            finalAssetId,
            attribution
          );
        }

        const res = insertImageAtSectionAnchor(
          workingMarkdown,
          sec.heading,
          finalUrl,
          alt,
          attribution
        );
        if (tiptapSuccess) {
          if (res.success) {
            workingMarkdown = res.updatedMarkdown;
          }
          appliedCount++;
        } else if (res.success) {
          workingMarkdown = res.updatedMarkdown;
          needsMarkdownOverwrite = true;
          appliedCount++;
        }
      } catch (e) {
        console.warn(`[BatchVisualsModal] Failed applying ${sec.heading}:`, e);
      }
    }

    setIsApplyingAll(false);

    if (appliedCount > 0) {
      if (workingMarkdown !== currentMarkdown) {
        const normalized = normalizeMarkdownHeadings(workingMarkdown.trim());
        setCurrentMarkdown(normalized);
        if (needsMarkdownOverwrite) {
          onApplyResult(normalized);
        }
      }
      setSections((prev) =>
        prev.map((s) => (s.selectedCandidate && !s.isDismissed ? { ...s, isApplied: true } : s))
      );
      toast.success(`Successfully applied ${appliedCount} visual${appliedCount > 1 ? "s" : ""} to the article!`);
      onClose();
    } else {
      toast.error("Could not find matching section anchors in the article document.");
    }
  };

  if (!isOpen) return null;

  const eligibleForBatchCount = sections.filter(
    (s) => !s.isCompleted && !s.isDismissed && s.visualType !== "none" && s.visualType !== "code"
  ).length;

  const selectedCount = sections.filter((s) => Boolean(s.selectedCandidate) && !s.isDismissed).length;
  const progressPercent = batchProgress.total > 0
    ? Math.round((batchProgress.processed / batchProgress.total) * 100)
    : 0;

  const getVisualTypeBadge = (type?: string) => {
    switch (type?.toLowerCase()) {
      case "illustration":
        return "bg-blue-500/15 text-blue-400 border-blue-500/30";
      case "product":
        return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
      case "diagram":
        return "bg-blue-500/15 text-blue-400 border-blue-500/30";
      case "chart":
      case "infographic":
        return "bg-amber-500/15 text-amber-400 border-amber-500/30";
      default:
        return "bg-blue-500/15 text-blue-400 border-blue-500/30";
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-md animate-in fade-in-50 duration-200">
      <div className="relative w-full max-w-4xl overflow-hidden rounded-2xl bg-white dark:bg-[#070B14] border border-zinc-200 dark:border-slate-800 shadow-2xl shadow-blue-950/40 flex flex-col max-h-[92vh]">
        {/* ── Modal Header ────────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-slate-800/80 shrink-0 bg-zinc-50/90 dark:bg-[#0A0F1D]/90 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-500 to-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/25">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                Smart Visual Assistant
                <span className="px-2 py-0.5 rounded-full text-2xs font-semibold bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/25">
                  Batch Search
                </span>
              </h3>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                Search all visual suggestions in one operation, review candidates, and apply with editorial control
              </p>
            </div>
          </div>

          <button aria-label="Close"
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-zinc-600 dark:hover:text-slate-200 hover:bg-zinc-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ── Modal Body ───────────────────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 custom-scrollbar">
          {/* Primary Batch Action Banner */}
          <div className="p-4 rounded-xl bg-gradient-to-r from-blue-500/10 via-blue-500/5 to-cyan-500/10 border border-blue-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-xs font-bold text-blue-950 dark:text-blue-200">
                <Layers className="w-4 h-4 text-blue-500 dark:text-blue-400" />
                <span>Search All Visual Suggestions in One Operation</span>
              </div>
              <p className="text-[11px] text-zinc-600 dark:text-slate-300">
                Discovers candidates for all {eligibleForBatchCount} eligible sections with bounded concurrency and rate limit protection.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {batchProgress.isActive ? (
                <button
                  type="button"
                  onClick={handleCancelBatchSearch}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white shadow-xs transition-colors cursor-pointer"
                >
                  <StopCircle className="w-3.5 h-3.5" />
                  <span>Stop Search</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFindImagesForAllVisuals}
                  disabled={isScanning || eligibleForBatchCount === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-400 hover:to-blue-500 disabled:opacity-50 text-white shadow-md shadow-blue-500/25 transition-all cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Find Images for All Visuals ({eligibleForBatchCount})</span>
                </button>
              )}
            </div>
          </div>

          {/* Live Progress Bar Card (shown when active) */}
          {batchProgress.isActive && (
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#0E1424] border border-blue-500/40 shadow-xs space-y-2 animate-in fade-in-50 duration-150">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-900 dark:text-slate-100 flex items-center gap-1.5">
                  <RotateCw className="w-3.5 h-3.5 animate-spin text-blue-500" />
                  <span>Searching: {batchProgress.processed} of {batchProgress.total} suggestions processed</span>
                </span>
                <span className="font-mono font-bold text-blue-600 dark:text-blue-400 text-xs">
                  {progressPercent}%
                </span>
              </div>

              {/* Visual Progress Track */}
              <div className="w-full h-2 rounded-full bg-zinc-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-400 to-blue-500 transition-all duration-300 rounded-full"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {/* Progress Summary Metrics */}
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500 dark:text-slate-400 pt-0.5">
                <span className="flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                  <span>{batchProgress.withResults} with results</span>
                </span>
                <span className="w-1 h-1 rounded-full bg-zinc-300 dark:bg-slate-700" />
                <span>{batchProgress.empty} no results</span>
                {batchProgress.failed > 0 && (
                  <>
                    <span className="w-1 h-1 rounded-full bg-zinc-300 dark:bg-slate-700" />
                    <span className="text-rose-500">{batchProgress.failed} failed</span>
                  </>
                )}
                {batchProgress.satisfied > 0 && (
                  <>
                    <span className="w-1 h-1 rounded-full bg-zinc-300 dark:bg-slate-700" />
                    <span>{batchProgress.satisfied} already satisfied</span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Section Suggestion Cards */}
          {isScanning ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <RotateCw className="w-6 h-6 animate-spin text-blue-500" />
              <p className="text-xs font-medium">Scanning article sections & structure...</p>
            </div>
          ) : sections.length === 0 ? (
            <div className="py-16 text-center text-muted-foreground text-xs">
              No sections detected. Add headings (H2 / H3) in the editor to discover visuals.
            </div>
          ) : (
            <div className="space-y-4">
              {sections.map((sec, idx) => {
                const isSkippedType = sec.visualType === "none" || sec.visualType === "code";

                return (
                  <div
                    key={idx}
                    className={`rounded-xl border transition-all overflow-hidden ${
                      sec.isDismissed
                        ? "bg-zinc-100/50 dark:bg-slate-900/30 border-zinc-200 dark:border-slate-800/60 opacity-60"
                        : sec.isApplied
                        ? "bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800/60 ring-1 ring-emerald-500/20"
                        : sec.selectedCandidate
                        ? "bg-white dark:bg-[#0E1424] border-blue-500/60 dark:border-blue-500/60 shadow-md shadow-blue-950/30 ring-1 ring-blue-500/30"
                        : "bg-zinc-50/80 dark:bg-[#0E1424] border-zinc-200 dark:border-slate-800/80 hover:border-slate-700"
                    }`}
                  >
                    {/* Section Card Top Header */}
                    <div
                      {...pressable(() => !sec.isDismissed && toggleSectionExpand(idx))}
                      className={`flex items-center justify-between p-3.5 select-none ${
                        sec.isDismissed
                          ? "cursor-default"
                          : "cursor-pointer bg-zinc-100/60 dark:bg-[#121829] hover:bg-zinc-200/50 dark:hover:bg-[#182035] transition-colors border-b border-zinc-200/60 dark:border-slate-800/70"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="px-2 py-0.5 rounded text-2xs font-mono font-bold bg-zinc-200 dark:bg-slate-800 text-zinc-700 dark:text-blue-400 border border-zinc-300/80 dark:border-slate-700 shrink-0">
                          H{sec.level}
                        </span>

                        <div className="min-w-0 flex-1">
                          <h4 className="text-xs font-bold text-zinc-900 dark:text-slate-100 truncate">
                            {sec.heading}
                          </h4>
                          <p className="text-[11px] text-zinc-500 dark:text-slate-400 truncate">
                            {sec.isDismissed
                              ? "Suggestion dismissed by author."
                              : sec.isCompleted
                              ? "Section already contains visual representation."
                              : sec.reason}
                          </p>
                        </div>
                      </div>

                      {/* Header Actions & Status Badges */}
                      <div className="flex items-center gap-2 shrink-0 ml-2">
                        {sec.isDismissed ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRestoreSuggestion(idx);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-2xs font-semibold bg-zinc-200 dark:bg-slate-800 text-zinc-700 dark:text-slate-300 hover:bg-zinc-300 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Restore</span>
                          </button>
                        ) : sec.isApplied ? (
                          <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-2xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <Check className="w-3 h-3" />
                            Applied
                          </span>
                        ) : sec.isCompleted ? (
                          <div className="flex items-center gap-1.5">
                            <span className="px-2.5 py-0.5 rounded-full text-2xs font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              Already Satisfied
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleReplaceCompleted(idx);
                              }}
                              className="px-2.5 py-0.5 rounded text-2xs font-semibold text-blue-500 hover:underline cursor-pointer"
                            >
                              Replace Image
                            </button>
                          </div>
                        ) : isSkippedType ? (
                          <span className="px-2.5 py-0.5 rounded-full text-2xs font-medium bg-zinc-200 dark:bg-slate-800 text-zinc-600 dark:text-slate-400">
                            No Visual Needed
                          </span>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            {sec.selectedCandidate && (
                              <span className="px-2.5 py-0.5 rounded-full text-2xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                1 Image Selected
                              </span>
                            )}

                            <span className={`px-2.5 py-0.5 rounded-full text-2xs font-bold uppercase tracking-wider border ${getVisualTypeBadge(sec.visualType)}`}>
                              {sec.visualType}
                            </span>

                            {/* Dismiss Action Button */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDismissSuggestion(idx);
                              }}
                              title="Dismiss suggestion"
                              className="p-1 rounded text-muted-foreground hover:text-zinc-600 dark:hover:text-slate-200 hover:bg-zinc-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              <EyeOff className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        {!sec.isDismissed && (
                          <div className="p-1 text-muted-foreground hover:text-zinc-600 dark:hover:text-slate-200">
                            {sec.isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Expanded Section Detail: Native Chart/Diagram Studio + Photo Search Gallery */}
                    {sec.isExpanded && !sec.isDismissed && !isSkippedType && (
                      <div className="p-4 border-t border-zinc-200 dark:border-slate-800/80 space-y-3.5 bg-white dark:bg-[#0A0E1A] rounded-b-xl">
                        {/* Sprint 1: Native Data Chart Studio for CHART sections */}
                        {sec.visualType.toLowerCase() === "chart" && (
                          <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/20 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <BarChart3 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                                <div>
                                  <p className="text-xs font-semibold text-zinc-900 dark:text-slate-100">
                                    Data Chart Generator (Recommended for Metrics)
                                  </p>
                                  <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                                    Generates a crisp benchmark/comparison chart directly from this section&apos;s data instead of generic stock photos.
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleGenerateChart(idx)}
                                disabled={sec.isGeneratingChart}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white shadow-xs transition-colors cursor-pointer shrink-0"
                              >
                                {sec.isGeneratingChart ? (
                                  <RotateCw className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <BarChart3 className="w-3.5 h-3.5" />
                                )}
                                <span>{sec.generatedChart ? "Regenerate Chart" : "Generate Data Chart"}</span>
                              </button>
                            </div>

                            {sec.generatedChart && (
                              <div className="space-y-2.5 pt-1">
                                <div className="rounded-lg overflow-hidden border border-zinc-200 dark:border-slate-700 bg-white">
                                  <img
                                    src={sec.generatedChart.chartUrl}
                                    alt={sec.generatedChart.altText}
                                    className="w-full max-h-64 object-contain"
                                  />
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] text-zinc-500 dark:text-slate-400 truncate">
                                    {sec.generatedChart.title}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleApplyChart(idx)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer shrink-0"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Insert Chart into Section</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Sprint 1: Native Mermaid Diagram Studio for DIAGRAM sections */}
                        {sec.visualType.toLowerCase() === "diagram" && (
                          <div className="p-3.5 rounded-xl border border-blue-500/30 bg-blue-50/50 dark:bg-blue-950/20 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <GitBranch className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                                <div>
                                  <p className="text-xs font-semibold text-zinc-900 dark:text-slate-100">
                                    Mermaid Diagram Generator (Recommended for Architecture)
                                  </p>
                                  <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                                    Creates a clean, editable Mermaid diagram rendered natively in the Editor.
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleGenerateDiagram(idx)}
                                disabled={sec.isGeneratingDiagram}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground shadow-xs transition-colors cursor-pointer shrink-0"
                              >
                                {sec.isGeneratingDiagram ? (
                                  <RotateCw className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <GitBranch className="w-3.5 h-3.5" />
                                )}
                                <span>{sec.generatedDiagram ? "Regenerate Diagram" : "Generate Mermaid Diagram"}</span>
                              </button>
                            </div>

                            {sec.generatedDiagram && (
                              <div className="space-y-2.5 pt-1">
                                <pre className="p-3 rounded-lg bg-zinc-900 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-44 border border-slate-700">
                                  {sec.generatedDiagram.mermaidCode}
                                </pre>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] text-zinc-500 dark:text-slate-400 truncate">
                                    {sec.generatedDiagram.title} ({sec.generatedDiagram.diagramType})
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleApplyDiagram(idx)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer shrink-0"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Insert Diagram into Section</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Editable Search Query Bar */}
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <Search className="w-3.5 h-3.5 text-zinc-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={sec.searchQuery}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSections((prev) =>
                                  prev.map((s, i) => (i === idx ? { ...s, searchQuery: val } : s))
                                );
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  fetchCandidatesForSection(idx, sec.searchQuery);
                                }
                              }}
                              placeholder="Search images for this section..."
                              className="w-full pl-8 pr-3 py-2 text-xs bg-zinc-50 dark:bg-[#121827] border border-zinc-200 dark:border-slate-700/80 rounded-xl text-zinc-900 dark:text-slate-100 placeholder-zinc-400 dark:placeholder-slate-500 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40 transition-colors"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => fetchCandidatesForSection(idx, sec.searchQuery)}
                            disabled={sec.isSearching}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-400 hover:to-blue-500 disabled:opacity-50 text-white shadow-sm shadow-blue-500/20 transition-all cursor-pointer shrink-0"
                          >
                            {sec.isSearching ? (
                              <RotateCw className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Search className="w-3.5 h-3.5" />
                            )}
                            <span>Search Images</span>
                          </button>
                        </div>

                        {/* Candidates Gallery */}
                        {(() => {
                          const visibleCandidates = sec.candidates.filter((cand) => {
                            const candUrl = cand.thumbnailUrl || cand.imageUrl || cand.url;
                            return Boolean(candUrl) && !failedImageUrls.has(candUrl);
                          });
                          const availableProviders = Array.from(
                            new Set(
                              visibleCandidates
                                .map((c) => (c.provider || c.sourceProvider || "").toLowerCase())
                                .filter(Boolean)
                            )
                          );
                          const filteredCandidates =
                            sec.providerFilter === "all"
                              ? visibleCandidates
                              : visibleCandidates.filter(
                                  (c) =>
                                    (c.provider || c.sourceProvider || "").toLowerCase() ===
                                    sec.providerFilter
                                );

                          return (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-zinc-600 dark:text-slate-300">
                            <span>Image Candidates ({filteredCandidates.length}):</span>
                            <div className="flex flex-wrap items-center gap-1">
                              {availableProviders.length > 1 && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSections((prev) =>
                                        prev.map((s, i) =>
                                          i === idx ? { ...s, providerFilter: "all" } : s
                                        )
                                      )
                                    }
                                    className={`px-2 py-0.5 rounded-full text-2xs font-medium transition-colors cursor-pointer ${
                                      sec.providerFilter === "all"
                                        ? "bg-primary text-primary-foreground"
                                        : "bg-zinc-100 dark:bg-slate-800 text-zinc-600 dark:text-slate-300 hover:bg-zinc-200 dark:hover:bg-slate-700"
                                    }`}
                                  >
                                    All
                                  </button>
                                  {availableProviders.map((prov) => (
                                    <button
                                      key={prov}
                                      type="button"
                                      onClick={() =>
                                        setSections((prev) =>
                                          prev.map((s, i) =>
                                            i === idx ? { ...s, providerFilter: prov } : s
                                          )
                                        )
                                      }
                                      className={`px-2 py-0.5 rounded-full text-2xs font-medium uppercase transition-colors cursor-pointer ${
                                        sec.providerFilter === prov
                                          ? "bg-primary text-primary-foreground"
                                          : "bg-zinc-100 dark:bg-slate-800 text-zinc-600 dark:text-slate-300 hover:bg-zinc-200 dark:hover:bg-slate-700"
                                      }`}
                                    >
                                      {prov.replace("_", " ")}
                                    </button>
                                  ))}
                                </>
                              )}
                              {availableProviders.length <= 1 && (
                                <span className="text-2xs text-zinc-400 dark:text-slate-500">
                                  Click an image to review and select
                                </span>
                              )}
                            </div>
                          </div>

                          {sec.isSearching ? (
                            <div className="py-8 flex flex-col items-center justify-center gap-2 text-muted-foreground text-xs">
                              <RotateCw className="w-4 h-4 animate-spin text-blue-500" />
                              <span className="text-slate-400">Searching and ranking candidates...</span>
                            </div>
                          ) : sec.searchError ? (
                            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between">
                              <span>{sec.searchError}</span>
                              <button
                                type="button"
                                onClick={() => fetchCandidatesForSection(idx, sec.searchQuery)}
                                className="font-semibold underline cursor-pointer"
                              >
                                Retry
                              </button>
                            </div>
                          ) : filteredCandidates.length === 0 ? (
                            <div className="p-6 text-center bg-zinc-50/50 dark:bg-[#0E1322] rounded-xl border border-dashed border-zinc-200 dark:border-slate-800 space-y-2">
                              <p className="text-xs text-zinc-500 dark:text-slate-400">
                                {sec.hasSearched
                                  ? "No suitable stock images found for this query."
                                  : "Click 'Search Images' or run 'Find Images for All Visuals' to find photos."}
                              </p>

                              {/* Optional AI Fallback Action per Sprint 3 */}
                              {sec.hasSearched && (
                                <div className="pt-1">
                                  <button
                                    type="button"
                                    onClick={() => handleTriggerAiFallback(idx)}
                                    disabled={sec.isAiGenerating}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 transition-colors cursor-pointer"
                                  >
                                    {sec.isAiGenerating ? (
                                      <RotateCw className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Wand2 className="w-3.5 h-3.5" />
                                    )}
                                    <span>Generate with AI (Fallback)</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                              {filteredCandidates.map((cand, cIdx) => {
                                const isSelected = sec.selectedCandidate?.id === cand.id;
                                const candUrl = cand.thumbnailUrl || cand.imageUrl || cand.url;

                                return (
                                  <div
                                    key={cand.id || cIdx}
                                    {...pressable(() => handleSelectCandidate(idx, cand))}
                                    className={`group relative rounded-xl overflow-hidden border cursor-pointer transition-all ${
                                      isSelected
                                        ? "ring-2 ring-blue-500 border-blue-500 shadow-md shadow-blue-500/25"
                                        : "border-zinc-200 dark:border-slate-800 hover:border-blue-500/60 bg-zinc-50 dark:bg-[#121827]"
                                    }`}
                                  >
                                    {/* Thumbnail Preview — broken images auto-hide instead of showing dead placeholders */}
                                    <div className="aspect-video bg-zinc-100 dark:bg-slate-900 relative overflow-hidden flex items-center justify-center">
                                      <img
                                        src={candUrl}
                                        alt={cand.alt || cand.title || sec.heading}
                                        loading="lazy"
                                        onError={() => {
                                          setFailedImageUrls((prev) => new Set(prev).add(candUrl));
                                          if (isSelected) {
                                            setSections((prev) =>
                                              prev.map((s, i) =>
                                                i === idx ? { ...s, selectedCandidate: null } : s
                                              )
                                            );
                                          }
                                        }}
                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                      />

                                      {/* Relevance Score Pill */}
                                      <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-2xs font-bold font-mono bg-black/75 backdrop-blur-xs text-blue-300">
                                        {cand.relevanceScore}%
                                      </div>

                                      {/* Selection Indicator Checkmark */}
                                      {isSelected && (
                                        <div className="absolute top-1.5 right-1.5 p-1 rounded-full bg-blue-500 text-white shadow-xs">
                                          <Check className="w-3 h-3 stroke-[3]" />
                                        </div>
                                      )}
                                    </div>

                                    {/* Card Metadata Info Bar */}
                                    <div className="p-2.5 bg-white dark:bg-[#121827] space-y-1 border-t border-zinc-100 dark:border-slate-800/80">
                                      <div className="flex items-center justify-between gap-1 text-2xs">
                                        <span className="font-semibold text-zinc-700 dark:text-slate-200 truncate">
                                          {cand.author || "Stock Photo"}
                                        </span>
                                        <span className="text-zinc-400 dark:text-slate-500 text-2xs shrink-0 uppercase font-mono">
                                          {cand.provider || cand.sourceProvider}
                                        </span>
                                      </div>

                                      {/* Dimensions, License Badge & External Attribution Link */}
                                      <div className="flex items-center justify-between text-2xs text-zinc-400 dark:text-slate-500 pt-0.5 gap-1">
                                        <div className="flex items-center gap-1 min-w-0 truncate">
                                          <span>
                                            {cand.width && cand.height ? `${cand.width}×${cand.height}` : "HD"}
                                          </span>
                                          {cand.license && (
                                            <span
                                              className={`px-1 py-0.2 rounded text-2xs font-semibold border uppercase ${
                                                cand.license === "editorial-verify"
                                                  ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700/70"
                                                  : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60"
                                              }`}
                                              title={
                                                cand.license === "editorial-verify"
                                                  ? "Editorial web image — verify usage rights before publishing"
                                                  : undefined
                                              }
                                            >
                                              {cand.license === "editorial-verify" ? "Verify Rights" : cand.license}
                                            </span>
                                          )}
                                        </div>

                                        {(cand.attributionUrl || cand.sourceUrl) && (
                                          <a
                                            href={cand.attributionUrl || cand.sourceUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => e.stopPropagation()}
                                            title="View original on provider site"
                                            className="text-muted-foreground hover:text-blue-400 transition-colors inline-flex items-center gap-0.5 shrink-0"
                                          >
                                            <span>Source</span>
                                            <ExternalLink className="w-2.5 h-2.5" />
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                          );
                        })()}

                        {/* Alt Text & Single Section Apply Footer */}
                        {sec.selectedCandidate && (
                          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-zinc-100 dark:border-slate-800/80">
                            <div className="flex-1 space-y-1">
                              <label className="text-[11px] font-semibold text-zinc-600 dark:text-slate-400">
                                Alt Text for Accessibility & SEO:
                              </label>
                              <input
                                type="text"
                                value={sec.altText}
                                onChange={(e) => handleAltTextChange(idx, e.target.value)}
                                placeholder="Describe what this visual illustrates..."
                                className="w-full px-2.5 py-1.5 text-xs bg-zinc-50 dark:bg-[#121827] border border-zinc-200 dark:border-slate-700/80 rounded-lg text-zinc-900 dark:text-slate-100 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40"
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() => handleApplySingleSection(idx)}
                              disabled={sec.isApplied}
                              className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all cursor-pointer ${
                                sec.isApplied
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-default"
                                  : "bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-400 hover:to-blue-500 text-white shadow-sm shadow-blue-500/20"
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{sec.isApplied ? "Applied to Editor" : "Apply to Section"}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Modal Footer Actions ────────────────────────────────────────────── */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-zinc-200 dark:border-slate-800 shrink-0 bg-zinc-50/80 dark:bg-[#070B14]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-600 dark:text-slate-400 hover:bg-zinc-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex items-center gap-3">
            <span className="text-xs text-zinc-500 dark:text-slate-400 hidden sm:inline">
              {selectedCount} of {eligibleForBatchCount} visuals selected
            </span>

            {/* Bulk Action: Only enabled when author has explicitly selected candidates */}
            <button
              type="button"
              onClick={handleApplyAllSelected}
              disabled={isApplyingAll || selectedCount === 0}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 disabled:opacity-50 text-white shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
            >
              {isApplyingAll ? (
                <RotateCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>Apply All Selected ({selectedCount})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
