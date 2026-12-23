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
const DEFAULT_MODEL = "gemini-helium";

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
    id: "gemini-4-carbon",
    label: "Gemini Carbon",
    shortLabel: "Gemini Carbon",
    provider: "gemini",
    badge: "Strongest",
    description: "Deepest reasoning for long, technical or research-heavy articles. Slower, and needs a paid API key.",
    speed: "deep",
    available: true,
  },
  {
    id: "gemini-helium",
    label: "Gemini Helium",
    shortLabel: "Gemini Helium",
    provider: "gemini",
    badge: "Best Balance",
    description: "Strong writing at good speed for everyday articles, rewrites and edits.",
    speed: "balanced",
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
  if (typeof window === "undefined") return DEFAULT_MODEL;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    // A saved model that is no longer offered moves to the default
    return saved && FALLBACK_MODELS.some((m) => m.id === saved) ? saved : DEFAULT_MODEL;
  } catch {
    return DEFAULT_MODEL;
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
  defaultModel: DEFAULT_MODEL,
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
