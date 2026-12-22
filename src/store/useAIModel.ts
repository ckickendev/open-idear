"use client";

import { create } from "zustand";
import { api } from "@/lib/api/axios";

export interface SelectableAIModel {
  id: string;
  label: string;
  shortLabel: string;
  provider: "anthropic" | "gemini";
  badge: string;
  description: string;
  speed: "fast" | "balanced" | "deep";
  available: boolean;
  unavailableReason?: string;
}

const STORAGE_KEY = "openidear_selected_ai_model";

const FALLBACK_MODELS: SelectableAIModel[] = [
  {
    id: "claude-sonnet-4-5-20250929",
    label: "Claude Sonnet 4.5",
    shortLabel: "Claude Sonnet",
    provider: "anthropic",
    badge: "Best Human Voice",
    description: "Warmest, punchiest editorial prose with natural rhythm and strong opinions.",
    speed: "balanced",
    available: false,
    unavailableReason: "Add ANTHROPIC_API_KEY in backend .env",
  },
  {
    id: "gemini-2.5-pro",
    label: "Gemini 2.5 Pro",
    shortLabel: "Gemini 2.5 Pro",
    provider: "gemini",
    badge: "Deep Reasoning",
    description: "Strong technical depth, long research context, and structured hardware/code analysis.",
    speed: "deep",
    available: true,
  },
  {
    id: "gemini-3.5-flash",
    label: "Gemini 3.5 Flash",
    shortLabel: "Gemini 3.5 Flash",
    provider: "gemini",
    badge: "Balanced",
    description: "Fast turnaround with solid structure for everyday drafts and quick iterations.",
    speed: "fast",
    available: true,
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash Lite",
    shortLabel: "Flash Lite",
    provider: "gemini",
    badge: "Ultra Fast",
    description: "Lightweight model for rapid outlines, rough drafts, and low-latency edits.",
    speed: "fast",
    available: true,
  },
];

function readSavedModel(): string {
  if (typeof window === "undefined") return "gemini-2.5-pro";
  try {
    return localStorage.getItem(STORAGE_KEY) || "gemini-2.5-pro";
  } catch {
    return "gemini-2.5-pro";
  }
}

interface AIModelState {
  selectedModel: string;
  defaultModel: string;
  models: SelectableAIModel[];
  isLoaded: boolean;
  isLoading: boolean;
  setSelectedModel: (modelId: string) => void;
  fetchModels: () => Promise<void>;
}

export const useAIModel = create<AIModelState>((set, get) => ({
  selectedModel: readSavedModel(),
  defaultModel: "gemini-2.5-pro",
  models: FALLBACK_MODELS,
  isLoaded: false,
  isLoading: false,

  setSelectedModel: (modelId: string) => {
    set({ selectedModel: modelId });
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(STORAGE_KEY, modelId);
      } catch {
        // ignore storage quota errors
      }
    }
  },

  fetchModels: async () => {
    if (get().isLoading) return;
    set({ isLoading: true });
    try {
      const res = await api.get<{
        status: string;
        data: {
          defaultModel: string;
          models: SelectableAIModel[];
        };
      }>("/ai/v1/models");

      if (res.success && res.data?.data?.models?.length) {
        const { defaultModel, models } = res.data.data;
        const current = get().selectedModel;
        const currentValid = models.some((m) => m.id === current && m.available);
        const nextSelected = currentValid ? current : defaultModel;

        set({
          models,
          defaultModel,
          selectedModel: nextSelected,
          isLoaded: true,
          isLoading: false,
        });

        if (!currentValid && typeof window !== "undefined") {
          try {
            localStorage.setItem(STORAGE_KEY, nextSelected);
          } catch {
            // ignore
          }
        }
        return;
      }
    } catch {
      // Keep fallback models silently if offline/unauthenticated
    }
    set({ isLoaded: true, isLoading: false });
  },
}));
