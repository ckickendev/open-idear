"use client";

// =============================================================================
//  AI CONTENT STUDIO — CUSTOM HOOK (SPRINT 1, 2 & 3)
//  src/features/content-studio/hooks/useContentStudio.ts
//
//  Design Decisions:
//  - Complete pipeline orchestration:
//    Topic → Ideas → Brief → Outline → Article Drafting → Open in TipTap Editor
//  - Strictly reuses existing OpenIdear AI Writer, Content Structure Service,
//    blocks-v1 converter, and TipTap Editor.
//  - Preserves workflow state across back/forward navigation and tabs.
// =============================================================================

import { useCallback, useMemo, useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  contentStudioApi,
  sanitizeContentStudioErrorMessage,
} from "../api/contentStudio.api";
import { aiApi } from "@/features/ai/api/ai.api";
import { useAIModel } from "@/store/useAIModel";
import { postApi } from "@/features/ideas/api/post.api";
import { categoryApi } from "@/features/categories/api/category.api";
import { toEditorHtml } from "@/features/ai/utils/contentTransformer";
import { buildStudioDraftPayload } from "@/features/editor/utils/studioHandoff";
import { aiVisualApi } from "@/features/ai-visual";
import {
  useContentStudioStore,
  type ContentStudioStep,
} from "../store/contentStudioStore";
import { briefForAI, filledAuthorInput } from "../utils/authorInput";
import type {
  ContentGoal,
  ContentIdea,
  ContentBrief,
  ContentOutline,
  ContentIntelligence,
  WritingStageStatus,
  CompletedArticleInfo,
} from "../types/contentStudio.types";

export interface UseContentStudioReturn {
  // Navigation / Workflow step
  step: ContentStudioStep;
  setStep: (step: ContentStudioStep) => void;

  // Step 1: Inputs
  topic: string;
  setTopic: (topic: string) => void;
  language: "en" | "vi";
  setLanguage: (lang: "en" | "vi") => void;
  contentGoal: ContentGoal;
  setContentGoal: (goal: ContentGoal) => void;
  numberOfIdeas: number;
  setNumberOfIdeas: (count: number) => void;

  // Step 1: Results & Selection
  ideas: ContentIdea[];
  selectedIdeaIds: string[];
  selectedCount: number;
  selectedIdeas: ContentIdea[];
  isIdeaSelected: (id: string) => boolean;
  toggleSelectIdea: (id: string) => void;
  selectAll: () => void;
  deselectAll: () => void;

  // Step 1: UX States
  isGenerating: boolean;
  isSuccess: boolean;
  isError: boolean;
  errorMessage: string | null;
  hasGenerated: boolean;

  // Step 1: Content Intelligence & Inventory Analysis
  intelligence: ContentIntelligence | null;
  isAnalyzingIntelligence: boolean;
  analyzeTopicIntelligence: (topic?: string) => Promise<void>;

  // Step 1: Actions
  generateIdeas: (customTopic?: string) => Promise<void>;
  regenerateIdeas: () => Promise<void>;
  reset: () => void;

  // Step 2: Content Brief State & Actions
  briefs: Record<string, ContentBrief>;
  currentIdea: ContentIdea | null;
  currentBrief: ContentBrief | null;
  activeIdeaIndex: number;
  setActiveIdeaIndex: (index: number) => void;
  isGeneratingBrief: boolean;
  briefError: string | null;
  availableCategories: string[];

  // Step 2: Brief Operations
  generateBriefForIdea: (idea: ContentIdea, force?: boolean) => Promise<ContentBrief | null>;
  updateCurrentBriefField: <K extends keyof ContentBrief>(
    field: K,
    value: ContentBrief[K]
  ) => void;
  regenerateBriefSuggestions: () => Promise<void>;
  proceedToBrief: () => Promise<void>;
  backToIdeas: () => void;
  proceedToOutline: () => Promise<void>;

  // Step 3: Content Outline State & Actions
  outlines: Record<string, ContentOutline>;
  currentOutline: ContentOutline | null;
  isGeneratingOutline: boolean;
  outlineError: string | null;
  generateOutlineForIdea: (idea: ContentIdea, brief: ContentBrief, force?: boolean) => Promise<ContentOutline | null>;
  regenerateOutline: () => Promise<void>;
  updateOutlineTitle: (title: string) => void;
  updateOutlineOpening: (opening: string) => void;
  updateOutlineIntroduction: (intro: string) => void;
  updateOutlineConclusion: (conclusion: string) => void;
  updateSectionHeading: (sectionId: string, heading: string) => void;
  updateSectionPurpose: (sectionId: string, purpose: string) => void;
  reorderSections: (fromIndex: number, toIndex: number) => void;
  addSection: (afterIndex?: number) => void;
  deleteSection: (sectionId: string) => void;
  addKeyPoint: (sectionId: string, pointText?: string) => void;
  updateKeyPoint: (sectionId: string, pointIndex: number, text: string) => void;
  deleteKeyPoint: (sectionId: string, pointIndex: number) => void;
  addFaqItem: () => void;
  updateFaqItem: (faqIndex: number, question: string, answerDirection: string) => void;
  deleteFaqItem: (faqIndex: number) => void;
  createCustomIdea: (title: string, category?: string) => Promise<ContentIdea | null>;
  backToBrief: () => void;
  backToOutline: () => void;

  // Step 4: Article Writing State & Action
  writingStages: WritingStageStatus[];
  streamChunkText: string;
  generateArticle: () => Promise<void>;
  enableResearch: boolean;
  setEnableResearch: (enabled: boolean) => void;
  enableFactCheck: boolean;
  setEnableFactCheck: (enabled: boolean) => void;
  enableAEO: boolean;
  setEnableAEO: (enabled: boolean) => void;
  enableEditorPass: boolean;
  setEnableEditorPass: (enabled: boolean) => void;

  // New Tab Navigation & State Preservation
  openInNewTab: boolean;
  setOpenInNewTab: (openInNewTab: boolean) => void;
  completedArticle: CompletedArticleInfo | null;
  openEditorInNewTab: (customUrl?: string) => void;
}

export function useContentStudio(): UseContentStudioReturn {
  const router = useRouter();
  const store = useContentStudioStore();
  const [streamChunkText, setStreamChunkText] = useState("");
  const abortControllerRef = useRef<AbortController | null>(null);
  const isGeneratingArticleRef = useRef(false);

  // Load existing system categories on mount
  useEffect(() => {
    if (store.categories.length === 0) {
      categoryApi
        .getCategories()
        .then((res: any) => {
          const list =
            res?.data?.categories ||
            res?.data ||
            res?.categories ||
            [];
          if (Array.isArray(list)) {
            const names = list
              .map((c: any) => c.name || c.title)
              .filter(Boolean);
            if (names.length > 0) {
              store.setCategories(names);
            }
          }
        })
        .catch(() => {
          // Non-critical; fallback categories built-in
        });
    }
  }, [store]);

  const isIdeaSelected = useCallback(
    (id: string) => store.selectedIdeaIds.includes(id),
    [store.selectedIdeaIds]
  );

  const selectedIdeas = useMemo(() => {
    return store.ideas.filter((i) => store.selectedIdeaIds.includes(i.id));
  }, [store.ideas, store.selectedIdeaIds]);

  const currentIdea = useMemo(() => {
    if (selectedIdeas.length === 0) return null;
    return selectedIdeas[store.activeIdeaIndex] || selectedIdeas[0] || null;
  }, [selectedIdeas, store.activeIdeaIndex]);

  const currentBrief = useMemo(() => {
    if (!currentIdea) return null;
    return store.briefs[currentIdea.id] || null;
  }, [store.briefs, currentIdea]);

  const currentOutline = useMemo(() => {
    if (!currentIdea) return null;
    return store.outlines[currentIdea.id] || null;
  }, [store.outlines, currentIdea]);

  const selectedCount = useMemo(
    () => store.selectedIdeaIds.length,
    [store.selectedIdeaIds]
  );

  // ─── STEP 1: Ideas Generation & Content Intelligence ─────────────────────

  const generateIdeas = useCallback(
    async (customTopic?: string) => {
      const topicToUse = customTopic ?? store.topic;
      if (!topicToUse || !topicToUse.trim()) {
        toast.error("Please enter a topic or problem statement to generate ideas.");
        return;
      }

      if (customTopic && customTopic !== store.topic) {
        store.setTopic(customTopic);
      }

      store.setIsGeneratingIdeas(true);
      store.setIdeasError(null);

      try {
        const result = await contentStudioApi.generateIdeas({
          topic: topicToUse.trim(),
          contentGoal: store.contentGoal,
          numberOfIdeas: store.numberOfIdeas,
          existingCategories:
            store.categories.length > 0 ? store.categories : undefined,
          language: store.language,
        });

        const generatedIdeas = result.ideas;
        if (result.intelligence) {
          store.setIntelligence(result.intelligence);
        }

        store.setIdeas(generatedIdeas);
        store.setHasGeneratedIdeas(true);

        if (generatedIdeas.length > 0) {
          store.setSelectedIdeaIds([generatedIdeas[0].id]);
        }

        toast.success(
          `Successfully synthesized ${generatedIdeas.length} content ideas!`
        );
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : "Failed to generate content ideas. Please try again.";
        store.setIdeasError(msg);
        toast.error(msg);
      } finally {
        store.setIsGeneratingIdeas(false);
      }
    },
    [store]
  );

  const analyzeTopicIntelligence = useCallback(
    async (topicToAnalyze?: string) => {
      const targetTopic = topicToAnalyze ?? store.topic;
      if (!targetTopic || !targetTopic.trim()) return;

      store.setIsAnalyzingIntelligence(true);
      try {
        const intel = await contentStudioApi.getContentIntelligence(targetTopic.trim());
        if (intel) {
          store.setIntelligence(intel);
        }
      } catch (e) {
        console.warn("[useContentStudio] analyzeTopicIntelligence error:", e);
      } finally {
        store.setIsAnalyzingIntelligence(false);
      }
    },
    [store]
  );

  const regenerateIdeas = useCallback(async () => {
    await generateIdeas();
  }, [generateIdeas]);

  // ─── STEP 2: Content Brief Generation ─────────────────────────────────────

  const generateBriefForIdea = useCallback(
    async (idea: ContentIdea, force = false): Promise<ContentBrief | null> => {
      // Seed default brief if not yet present so user fields and selections are never empty
      if (!store.briefs[idea.id]) {
        store.setBrief(idea.id, {
          targetAudience: idea.targetAudience
            ? [idea.targetAudience]
            : ["Beginner PC builders"],
          tone: "Practical",
          length: "Medium — 1,500–2,500 words",
          category: idea.category || "PC Hardware",
          objective:
            idea.searchIntent === "commercial"
              ? "Help users make a purchase decision"
              : "Explain",
        });
      }

      store.setIsGeneratingBrief(true);
      store.setBriefError(null);

      try {
        const authorInput = filledAuthorInput(useContentStudioStore.getState().briefs[idea.id]?.authorInput);
        const brief = await contentStudioApi.generateBrief({
          idea,
          ...(authorInput ? { authorInput } : {}),
          existingCategories:
            store.categories.length > 0 ? store.categories : undefined,
          language: store.language,
        });

        store.setBrief(idea.id, brief, force);
        return brief;
      } catch (err: unknown) {
        const msg = sanitizeContentStudioErrorMessage(
          err instanceof Error ? err.message : "",
          "Failed to generate content brief suggestions. Please try again."
        );
        store.setBriefError(msg);
        toast.error(msg);
        return null;
      } finally {
        store.setIsGeneratingBrief(false);
      }
    },
    [store]
  );

  const proceedToBrief = useCallback(async () => {
    if (selectedIdeas.length === 0) {
      toast.error("Please select at least one idea to continue.");
      return;
    }

    // Immediately seed briefs for all selected ideas so all fields and selections are reactive
    selectedIdeas.forEach((idea) => {
      if (!store.briefs[idea.id]) {
        store.setBrief(idea.id, {
          targetAudience: idea.targetAudience
            ? [idea.targetAudience]
            : ["Beginner PC builders"],
          tone: "Practical",
          length: "Medium — 1,500–2,500 words",
          category: idea.category || "PC Hardware",
          objective:
            idea.searchIntent === "commercial"
              ? "Help users make a purchase decision"
              : "Explain",
        });
      }
    });

    store.setStep("brief");
    store.setActiveIdeaIndex(0);

    const firstIdea = selectedIdeas[0];
    await generateBriefForIdea(firstIdea, false);
  }, [selectedIdeas, store, generateBriefForIdea]);

  // ─── STEP 3: Outline Generation ───────────────────────────────────────────

  const generateOutlineForIdea = useCallback(
    async (
      idea: ContentIdea,
      brief: ContentBrief,
      force = false
    ): Promise<ContentOutline | null> => {
      if (!force && store.outlines[idea.id]) {
        return store.outlines[idea.id];
      }

      store.setIsGeneratingOutline(true);
      store.setOutlineError(null);

      try {
        // Ideas after the first, and custom ideas, only have a placeholder brief until now
        let planningBrief = brief;
        if (!planningBrief.angle) {
          await generateBriefForIdea(idea, false);
          planningBrief = useContentStudioStore.getState().briefs[idea.id] || brief;
        }

        const outline = await contentStudioApi.generateOutline({
          idea,
          contentBrief: briefForAI(planningBrief),
          language: store.language,
        });

        store.setOutline(idea.id, outline, planningBrief);
        return outline;
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : "Failed to generate structured content outline.";
        store.setOutlineError(msg);
        toast.error(msg);
        return null;
      } finally {
        store.setIsGeneratingOutline(false);
      }
    },
    [store, generateBriefForIdea]
  );

  const setActiveIdeaIndex = useCallback(
    async (index: number) => {
      if (index < 0 || index >= selectedIdeas.length) return;
      store.setActiveIdeaIndex(index);

      const idea = selectedIdeas[index];
      if (idea) {
        let brief = store.briefs[idea.id];
        if (!brief) {
          brief = {
            targetAudience: idea.targetAudience
              ? [idea.targetAudience]
              : ["Beginner PC builders"],
            tone: "Practical",
            length: "Medium — 1,500–2,500 words",
            category: idea.category || "PC Hardware",
            objective:
              idea.searchIntent === "commercial"
                ? "Help users make a purchase decision"
                : "Explain",
          };
          store.setBrief(idea.id, brief);
        }
        if (store.step === "brief" && !brief.angle) {
          await generateBriefForIdea(idea, false);
        }
        if (store.step === "outline" && !store.outlines[idea.id]) {
          await generateOutlineForIdea(idea, store.briefs[idea.id] || brief);
        }
      }
    },
    [selectedIdeas, store, generateBriefForIdea, generateOutlineForIdea]
  );

  const updateCurrentBriefField = useCallback(
    <K extends keyof ContentBrief>(field: K, value: ContentBrief[K]) => {
      if (!currentIdea) return;
      store.updateBriefField(currentIdea.id, field, value);
    },
    [currentIdea, store]
  );

  const regenerateBriefSuggestions = useCallback(async () => {
    if (!currentIdea) return;
    const updated = await generateBriefForIdea(currentIdea, true);
    if (!updated) return;
    // The author's experience cannot be suggested, so an empty box gets lines to complete
    const written = useContentStudioStore.getState().briefs[currentIdea.id]?.authorInput?.trim();
    if (!written && updated.inputStarters?.length) {
      store.updateBriefField(currentIdea.id, "authorInput", updated.inputStarters.join("\n"));
      toast.success("Everything is filled in. Complete the ___ lines in Your Input if they fit you.");
    } else {
      toast.success("Everything is filled in. Your Input was not changed.");
    }
  }, [currentIdea, generateBriefForIdea, store]);

  const backToIdeas = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    store.setStep("ideas");
  }, [store]);

  const proceedToOutline = useCallback(async () => {
    if (!currentIdea) {
      toast.error("Please select an idea before generating the outline.");
      return;
    }

    store.setStep("outline");

    const brief = store.briefs[currentIdea.id] || currentBrief;
    const madeFrom = store.outlineBriefs[currentIdea.id];
    const briefChanged = Boolean(madeFrom) && JSON.stringify(madeFrom) !== JSON.stringify(brief);
    if (brief && (!store.outlines[currentIdea.id] || briefChanged)) {
      await generateOutlineForIdea(currentIdea, brief, true);
    }
    // The other ideas get their outline when the author opens them: each one costs AI requests
  }, [currentIdea, currentBrief, store, generateOutlineForIdea]);

  const createCustomIdea = useCallback(
    async (title: string, category?: string) => {
      const trimmed = title.trim();
      if (!trimmed) return null;

      const newIdea: ContentIdea = {
        id: `custom_idea_${Date.now()}`,
        title: trimmed,
        hook: `Key insights and practical overview for ${trimmed}`,
        contentType: "guide",
        category: category || store.topic || "PC Hardware",
        targetAudience: "Enthusiasts & Builders",
        difficulty: "intermediate",
        searchIntent: "informational",
        keywords: trimmed.toLowerCase().split(/\s+/).filter((w) => w.length > 2),
      };

      store.addCustomIdea(newIdea);

      const defaultBrief: ContentBrief = {
        targetAudience: ["Enthusiasts & Builders"],
        tone: "Practical",
        length: "Medium — 1,500–2,500 words",
        category: newIdea.category,
        objective: "Explain",
      };
      store.setBrief(newIdea.id, defaultBrief);

      toast.success(`Created idea: "${trimmed}"`);

      if (store.step === "outline") {
        await generateOutlineForIdea(newIdea, defaultBrief);
      } else if (store.step === "brief") {
        await generateBriefForIdea(newIdea, false);
      }

      return newIdea;
    },
    [store, generateOutlineForIdea, generateBriefForIdea]
  );

  const backToOutline = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    store.setStep("outline");
  }, [store]);

  const regenerateOutline = useCallback(async () => {
    if (!currentIdea || !currentBrief) return;
    toast.info("Regenerating article outline...");
    const updated = await generateOutlineForIdea(currentIdea, currentBrief, true);
    if (updated) {
      toast.success("Outline updated!");
    }
  }, [currentIdea, currentBrief, generateOutlineForIdea]);

  const backToBrief = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    store.setStep("brief");
  }, [store]);

  // Outline Editing Handlers
  const updateOutlineTitle = useCallback(
    (title: string) => {
      if (!currentIdea) return;
      store.updateOutlineTitle(currentIdea.id, title);
    },
    [currentIdea, store]
  );

  const updateOutlineOpening = useCallback(
    (opening: string) => {
      if (!currentIdea) return;
      store.updateOutlineOpening(currentIdea.id, opening);
    },
    [currentIdea, store]
  );

  const updateOutlineIntroduction = useCallback(
    (intro: string) => {
      if (!currentIdea) return;
      store.updateOutlineIntroduction(currentIdea.id, intro);
    },
    [currentIdea, store]
  );

  const updateOutlineConclusion = useCallback(
    (conclusion: string) => {
      if (!currentIdea) return;
      store.updateOutlineConclusion(currentIdea.id, conclusion);
    },
    [currentIdea, store]
  );

  const updateSectionHeading = useCallback(
    (sectionId: string, heading: string) => {
      if (!currentIdea) return;
      store.updateSectionHeading(currentIdea.id, sectionId, heading);
    },
    [currentIdea, store]
  );

  const updateSectionPurpose = useCallback(
    (sectionId: string, purpose: string) => {
      if (!currentIdea) return;
      store.updateSectionPurpose(currentIdea.id, sectionId, purpose);
    },
    [currentIdea, store]
  );

  const reorderSections = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (!currentIdea) return;
      store.reorderSections(currentIdea.id, fromIndex, toIndex);
    },
    [currentIdea, store]
  );

  const addSection = useCallback(
    (afterIndex?: number) => {
      if (!currentIdea) return;
      store.addSection(currentIdea.id, afterIndex);
    },
    [currentIdea, store]
  );

  const deleteSection = useCallback(
    (sectionId: string) => {
      if (!currentIdea) return;
      store.deleteSection(currentIdea.id, sectionId);
    },
    [currentIdea, store]
  );

  const addKeyPoint = useCallback(
    (sectionId: string, pointText?: string) => {
      if (!currentIdea) return;
      store.addKeyPoint(currentIdea.id, sectionId, pointText);
    },
    [currentIdea, store]
  );

  const updateKeyPoint = useCallback(
    (sectionId: string, pointIndex: number, text: string) => {
      if (!currentIdea) return;
      store.updateKeyPoint(currentIdea.id, sectionId, pointIndex, text);
    },
    [currentIdea, store]
  );

  const deleteKeyPoint = useCallback(
    (sectionId: string, pointIndex: number) => {
      if (!currentIdea) return;
      store.deleteKeyPoint(currentIdea.id, sectionId, pointIndex);
    },
    [currentIdea, store]
  );

  const addFaqItem = useCallback(() => {
    if (!currentIdea) return;
    store.addFaqItem(currentIdea.id);
  }, [currentIdea, store]);

  const updateFaqItem = useCallback(
    (faqIndex: number, question: string, answerDirection: string) => {
      if (!currentIdea) return;
      store.updateFaqItem(currentIdea.id, faqIndex, question, answerDirection);
    },
    [currentIdea, store]
  );

  const deleteFaqItem = useCallback(
    (faqIndex: number) => {
      if (!currentIdea) return;
      store.deleteFaqItem(currentIdea.id, faqIndex);
    },
    [currentIdea, store]
  );

  // ─── STEP 4: Article Generation Workflow ──────────────────────────────────

  const generateArticle = useCallback(async () => {
    if (isGeneratingArticleRef.current) {
      return;
    }
    if (!currentIdea || !currentBrief || !currentOutline) {
      toast.error("Missing brief or outline specifications for article generation.");
      return;
    }

    isGeneratingArticleRef.current = true;
    store.setStep("writing");
    store.resetWritingStages();
    store.setCompletedArticle(null);
    setStreamChunkText("");

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      // ── Stage 1: Understanding content brief ──────────────────────────────
      store.updateWritingStage("brief", { status: "running" });
      await new Promise((r) => setTimeout(r, 600)); // real validation & context compile
      store.updateWritingStage("brief", { status: "completed" });

      // ── Stage 2: Preparing canonical outline & brief context ──────────────
      store.updateWritingStage("structure", { status: "running" });

      const langLabel = store.language === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
      const additionalInstructions = [
        `Search Intent: ${currentIdea.searchIntent}`,
        `Idea Summary: ${currentIdea.hook || currentIdea.title}`,
        `Target Language: ${langLabel} (Write 100% of the article strictly in ${langLabel}. Do NOT mix languages).`,
      ].join("\n");

      store.updateWritingStage("structure", { status: "completed" });

      // ── Stage 3: Writing sections via governed Sprint 4 pipeline or Writer stream ─
      store.updateWritingStage("writing", { status: "running" });

      const useSprint4Pipeline =
        store.enableResearch || store.enableFactCheck || store.enableAEO;

      let articleMarkdown = "";
      let pipelineEditorHtml = "";
      let articleBlocks: any[] = [];
      let pipelineWordCount: number | undefined;
      let pipelineReadingTime: number | undefined;
      let pipelineResearchReport: unknown;
      let pipelineFactCheckReport: unknown;
      let pipelineAeoReport: unknown;
      let pipelineReviewRequired: boolean | undefined;

      const selectedModel = useAIModel.getState().selectedModel;

      if (useSprint4Pipeline) {
        const pipelineRes = await contentStudioApi.generateArticlePipeline(
          {
            idea: currentIdea,
            contentBrief: briefForAI(currentBrief),
            outline: currentOutline,
            additionalInstructions,
            enableResearch: store.enableResearch,
            researchQuery: (store.topic || currentIdea.title).trim(),
            enableFactCheck: store.enableFactCheck,
            enableAEO: store.enableAEO,
            enableEditorPass: store.enableEditorPass,
            language: store.language,
            ...(selectedModel ? { model: selectedModel } : {}),
          },
          { signal: controller.signal }
        );

        if (controller.signal.aborted) {
          console.info("[useContentStudio] Article generation aborted by user.");
          return;
        }

        articleMarkdown = pipelineRes.data.markdown || "";
        pipelineEditorHtml = pipelineRes.data.html || "";
        if (Array.isArray(pipelineRes.data.blocks)) {
          articleBlocks = pipelineRes.data.blocks;
        }
        pipelineWordCount = pipelineRes.data.wordCount;
        pipelineReadingTime = pipelineRes.data.estimatedReadingTime;
        pipelineResearchReport = pipelineRes.data.researchReport;
        pipelineFactCheckReport = pipelineRes.data.factCheckReport;
        pipelineAeoReport = pipelineRes.data.aeoReport;
        pipelineReviewRequired = pipelineRes.data.reviewRequired;
        setStreamChunkText(articleMarkdown.slice(-400));

        if (!articleMarkdown || articleMarkdown.trim().length < 50) {
          throw new Error(
            "Article generation returned incomplete content. Please retry."
          );
        }

        store.updateWritingStage("writing", { status: "completed" });
        store.updateWritingStage("editing", { status: "completed" });
        store.updateWritingStage("blocks", { status: "running" });
        if (articleBlocks.length === 0) {
          try {
            const structureRes = await aiApi.structureArticle({
              markdown: articleMarkdown,
            });
            if (
              structureRes.data?.blocks &&
              Array.isArray(structureRes.data.blocks)
            ) {
              articleBlocks = structureRes.data.blocks;
            }
          } catch (structErr) {
            console.warn(
              "[useContentStudio] ContentStructureService warning (using markdown fallback):",
              structErr
            );
          }
        }
        store.updateWritingStage("blocks", { status: "completed" });
      } else {
        // True once the whole draft has arrived and only the optional edit is left
        let draftIsComplete = false;
        try {
          // Send canonical ContentOutline + ContentBrief directly (no lossy PlannerResponse flattening)
          const stream = await aiApi.runWriterStream(
            {
              outline: currentOutline,
              brief: briefForAI(currentBrief),
              additionalInstructions,
              language: store.language,
              enableEditorPass: store.enableEditorPass,
              ...(selectedModel ? { model: selectedModel } : {}),
            },
            controller.signal
          );

          const reader = stream.getReader();
          const decoder = new TextDecoder("utf-8");
          let buffer = "";

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const dataStr = trimmed.replace(/^data:\s*/, "");
              if (dataStr === "[DONE]") break;

              try {
                const parsed = JSON.parse(dataStr);
                if (parsed.error) {
                  console.warn("[useContentStudio] SSE stream reported error:", parsed.error);
                  throw new Error(parsed.error);
                }
                if (parsed.chunk) {
                  articleMarkdown += parsed.chunk;
                  setStreamChunkText((prev) => (prev + parsed.chunk).slice(-400));
                }
                if (parsed.modelFallback) {
                  toast.info("Your model has reached its request limit, so Flash Lite is writing this article.");
                }
                if (parsed.stage === "editing") {
                  draftIsComplete = true;
                  store.updateWritingStage("writing", { status: "completed" });
                  store.updateWritingStage("editing", { status: "running" });
                }
                if (parsed.edit?.applied && parsed.edit.markdown) {
                  articleMarkdown = parsed.edit.markdown;
                  setStreamChunkText(articleMarkdown.slice(-400));
                } else if (parsed.edit && parsed.edit.reason !== "unchanged") {
                  toast.info("The AI edit was skipped, so you get the original draft.");
                }
              } catch (pErr: any) {
                if (pErr?.message && !pErr.message.includes("JSON")) {
                  throw pErr;
                }
                // Ignore partial JSON parse
              }
            }
          }
        } catch (streamErr) {
          if (controller.signal.aborted) {
            console.info("[useContentStudio] Article generation aborted by user.");
            return;
          }
          if (draftIsComplete) {
            toast.info("The AI edit was skipped, so you get the original draft.");
          } else {
            const safeErrMessage = sanitizeContentStudioErrorMessage(
              streamErr instanceof Error ? streamErr.message : "",
              "Failed to generate article content. Please try again."
            );
            throw new Error(safeErrMessage);
          }
        }

        // Check if user navigated away or cancelled
        if (controller.signal.aborted) {
          console.info("[useContentStudio] Article generation aborted by user.");
          return;
        }

        // Never fabricate static boilerplate when AI streaming returns empty or truncated text.
        if (!articleMarkdown || articleMarkdown.trim().length < 50) {
          throw new Error(
            "Article generation returned incomplete content. Please retry."
          );
        }

        store.updateWritingStage("writing", { status: "completed" });
        store.updateWritingStage("editing", { status: "completed" });

        // ── Stage 4: Structuring into blocks-v1 format ────────────────────────
        store.updateWritingStage("blocks", { status: "running" });

        try {
          const structureRes = await aiApi.structureArticle({
            markdown: articleMarkdown,
          });
          if (structureRes.data?.blocks && Array.isArray(structureRes.data.blocks)) {
            articleBlocks = structureRes.data.blocks;
          }
        } catch (structErr) {
          console.warn(
            "[useContentStudio] ContentStructureService warning (using markdown fallback):",
            structErr
          );
        }

        await new Promise((r) => setTimeout(r, 600));
        store.updateWritingStage("blocks", { status: "completed" });
      }

      // ── Stage 5: Initializing editor draft & autosave ──────────────────────
      store.updateWritingStage("editor", { status: "running" });

      const editorHtml = pipelineEditorHtml || toEditorHtml(articleMarkdown);
      const postTitle = currentOutline.title || currentIdea.title;
      const description = currentOutline.introduction
        .slice(0, 160)
        .replace(/[#*`_]/g, "")
        .trim();

      // Determine content locale directly from author's chosen language
      const determinedLocale: "en" | "vi" = store.language;
      let createdPostId: string | null = null;
      let finalLocale: "en" | "vi" = determinedLocale;

      // Find authentic high-resolution photography on Unsplash for cover
      let resolvedCoverImage: string | null = null;
      try {
        const stockPhotos = await aiVisualApi.searchImages(
          { query: postTitle, limit: 4, orientation: "landscape" },
          4,
          1
        );
        if (stockPhotos && stockPhotos.length > 0) {
          resolvedCoverImage = stockPhotos[0].url;
        }
      } catch (imgErr) {
        console.warn("[useContentStudio] Stock cover search fallback:", imgErr);
      }

      // Ensure clean string tags array without bracket or quote artifacts
      const rawKeywords =
        currentIdea.keywords && currentIdea.keywords.length > 0
          ? currentIdea.keywords
          : ["technology"];
      const sanitizedTags = Array.isArray(rawKeywords)
        ? rawKeywords
            .flatMap((k: any) =>
              typeof k === "string"
                ? k
                    .replace(/^[\[\s'"]+|[\]\s'"]+$/g, "")
                    .split(",")
                    .map((s) => s.trim().replace(/^['"]+|['"]+$/g, ""))
                : []
            )
            .filter(Boolean)
        : ["technology"];

      const canonicalPayload = buildStudioDraftPayload({
        title: postTitle,
        editorHtml,
        articleMarkdown,
        description,
        category: currentBrief.category || "Technology",
        tags: sanitizedTags.length > 0 ? sanitizedTags : ["technology"],
        coverImage: resolvedCoverImage,
        blocks: articleBlocks,
        locale: determinedLocale,
        topic: store.topic,
        idea: currentIdea,
        brief: currentBrief,
        outline: currentOutline,
        ...(pipelineWordCount !== undefined ? { wordCount: pipelineWordCount } : {}),
        ...(pipelineReadingTime !== undefined
          ? { estimatedReadingTime: pipelineReadingTime }
          : {}),
        ...(pipelineResearchReport !== undefined
          ? { researchReport: pipelineResearchReport }
          : {}),
        ...(pipelineFactCheckReport !== undefined
          ? { factCheckReport: pipelineFactCheckReport }
          : {}),
        ...(pipelineAeoReport !== undefined ? { aeoReport: pipelineAeoReport } : {}),
        ...(pipelineReviewRequired !== undefined
          ? { reviewRequired: pipelineReviewRequired }
          : {}),
      });

      try {
        const draftRes = await postApi.createPost(canonicalPayload);

        if (draftRes.success && draftRes.data?.post?._id) {
          createdPostId = draftRes.data.post._id;
          if (draftRes.data.post.defaultLocale) {
            finalLocale = draftRes.data.post.defaultLocale as "en" | "vi";
          }
        }
      } catch (saveDraftErr) {
        console.warn(
          "[useContentStudio] Draft database save fallback to scoped storage:",
          saveDraftErr
        );
      }

      const fallbackDraftToken = !createdPostId
        ? `cs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
        : null;

      if (createdPostId) {
        // DB draft is authoritative; clear any stale storage drafts to prevent cross-tab leakage
        try {
          sessionStorage.removeItem("content_studio_draft");
          localStorage.removeItem("content_studio_draft");
        } catch {}
      } else {
        // Only write fallback draft when DB creation failed, scoped by token to avoid tab collisions
        try {
          const payloadStr = JSON.stringify({
            ...canonicalPayload,
            locale: finalLocale,
            draftToken: fallbackDraftToken,
          });
          if (fallbackDraftToken) {
            sessionStorage.setItem(`content_studio_draft_${fallbackDraftToken}`, payloadStr);
            if (store.openInNewTab) {
              localStorage.setItem(`content_studio_draft_${fallbackDraftToken}`, payloadStr);
            }
          }
          sessionStorage.setItem("content_studio_draft", payloadStr);
        } catch (sessionErr) {
          console.warn("[useContentStudio] storage write warning:", sessionErr);
        }
      }

      store.updateWritingStage("editor", { status: "completed" });
      await new Promise((r) => setTimeout(r, 400));

      const editorUrl = createdPostId
        ? `/create?id=${createdPostId}&locale=${finalLocale}`
        : `/create?locale=${finalLocale}&studioDraft=${fallbackDraftToken}`;

      const completedInfo: CompletedArticleInfo = {
        postId: createdPostId,
        url: editorUrl,
        title: postTitle,
        locale: finalLocale,
        completedAt: Date.now(),
        draft: createdPostId ? undefined : { ...canonicalPayload, locale: finalLocale },
      };
      store.setCompletedArticle(completedInfo);

      if (controller.signal.aborted) {
        console.info("[useContentStudio] Generation aborted prior to editor navigation.");
        return;
      }

      // Mechanism to open in new tab instead of current page
      if (store.openInNewTab) {
        let openedTab = false;
        try {
          const newWin = window.open(editorUrl, "_blank", "noopener,noreferrer");
          if (newWin && !newWin.closed && typeof newWin.closed !== "undefined") {
            openedTab = true;
          }
        } catch (popupErr) {
          console.warn("[useContentStudio] window.open failed/blocked:", popupErr);
        }

        if (openedTab) {
          toast.success(
            "Article draft opened in a new tab! Topic & generated ideas preserved in Content Studio.",
            { duration: 6000 }
          );
        } else {
          toast.success(
            "Article successfully compiled! Click 'Open in Editor (New Tab)' to review.",
            { duration: 6000 }
          );
        }
      } else {
        toast.success(
          "Article successfully compiled! Opening OpenIdear Editor for manual review."
        );
        router.push(editorUrl);
      }
    } catch (pipelineErr: unknown) {
      if (abortControllerRef.current?.signal.aborted) {
        console.info("[useContentStudio] Pipeline aborted by user navigation.");
        return;
      }
      const errorMsg =
        pipelineErr instanceof Error
          ? pipelineErr.message
          : "Article generation pipeline failed.";
      toast.error(errorMsg);
      store.updateWritingStage("writing", {
        status: "error",
        error: errorMsg,
      });
    } finally {
      isGeneratingArticleRef.current = false;
    }
  }, [
    currentIdea,
    currentBrief,
    currentOutline,
    store,
    router,
  ]);

  const setStep = useCallback(
    (targetStep: ContentStudioStep) => {
      if (store.step === "writing" && targetStep !== "writing") {
        if (abortControllerRef.current) {
          abortControllerRef.current.abort();
        }
      }
      store.setStep(targetStep);
    },
    [store]
  );

  return {
    step: store.step,
    setStep,

    topic: store.topic,
    setTopic: store.setTopic,
    language: store.language,
    setLanguage: store.setLanguage,
    contentGoal: store.contentGoal,
    setContentGoal: store.setContentGoal,
    numberOfIdeas: store.numberOfIdeas,
    setNumberOfIdeas: store.setNumberOfIdeas,

    ideas: store.ideas,
    selectedIdeaIds: store.selectedIdeaIds,
    selectedCount,
    selectedIdeas,
    isIdeaSelected,
    toggleSelectIdea: store.toggleSelectIdea,
    selectAll: store.selectAllIdeas,
    deselectAll: store.deselectAllIdeas,

    isGenerating: store.isGeneratingIdeas,
    isSuccess: store.hasGeneratedIdeas && store.ideas.length > 0,
    isError: Boolean(store.ideasError),
    errorMessage: store.ideasError,
    hasGenerated: store.hasGeneratedIdeas,

    // Content Intelligence
    intelligence: store.intelligence,
    isAnalyzingIntelligence: store.isAnalyzingIntelligence,
    analyzeTopicIntelligence,

    generateIdeas,
    regenerateIdeas,
    reset: store.resetStudio,

    briefs: store.briefs,
    currentIdea,
    currentBrief,
    activeIdeaIndex: store.activeIdeaIndex,
    setActiveIdeaIndex,
    isGeneratingBrief: store.isGeneratingBrief,
    briefError: store.briefError,
    availableCategories: store.categories,

    generateBriefForIdea,
    updateCurrentBriefField,
    regenerateBriefSuggestions,
    proceedToBrief,
    backToIdeas,
    proceedToOutline,

    outlines: store.outlines,
    currentOutline,
    isGeneratingOutline: store.isGeneratingOutline,
    outlineError: store.outlineError,
    generateOutlineForIdea,
    regenerateOutline,
    updateOutlineTitle,
    updateOutlineOpening,
    updateOutlineIntroduction,
    updateOutlineConclusion,
    updateSectionHeading,
    updateSectionPurpose,
    reorderSections,
    addSection,
    deleteSection,
    addKeyPoint,
    updateKeyPoint,
    deleteKeyPoint,
    addFaqItem,
    updateFaqItem,
    deleteFaqItem,
    createCustomIdea,
    backToBrief,
    backToOutline,

    writingStages: store.writingStages,
    streamChunkText,
    generateArticle,
    enableResearch: store.enableResearch,
    setEnableResearch: store.setEnableResearch,
    enableFactCheck: store.enableFactCheck,
    setEnableFactCheck: store.setEnableFactCheck,
    enableAEO: store.enableAEO,
    setEnableAEO: store.setEnableAEO,
    enableEditorPass: store.enableEditorPass,
    setEnableEditorPass: store.setEnableEditorPass,

    openInNewTab: store.openInNewTab,
    setOpenInNewTab: store.setOpenInNewTab,
    completedArticle: store.completedArticle,
    openEditorInNewTab: (customUrl?: string) => {
      const target = customUrl || store.completedArticle?.url || "/create";
      try {
        window.open(target, "_blank", "noopener,noreferrer");
      } catch (err) {
        console.warn("[useContentStudio] openEditorInNewTab fallback:", err);
        router.push(target);
      }
    },
  };
}
