import { ENV } from "@/api/const";
import { getToken } from "@/lib/api/axios";
import { api } from "@/lib/api/axios";
import { unwrapEnvelope } from "@/lib/api/unwrapEnvelope";

export interface PlannerRequest {
  readonly topic: string;
  readonly audience: string;
  readonly goal: string;
  readonly tone: string;
  readonly length: string;
  readonly category: string;
  readonly language?: string;
  readonly userPreference?: string;
}

export interface OutlineItem {
  readonly title: string;
  readonly description: string;
  readonly level: number;
}

export interface PlannerResponse {
  readonly title: string;
  readonly difficulty: "beginner" | "intermediate" | "advanced";
  readonly estimatedReadingTime: number;
  readonly keywords: string[];
  readonly outline: OutlineItem[];
  readonly category?: string;
}

export interface WriterResponse {
  readonly markdown: string;
  readonly wordCount: number;
  readonly estimatedReadingTime: number;
}

// ─── Image Generation Types ───────────────────────────────────────────────────

export type AspectRatio = "1:1" | "16:9" | "9:16" | "4:3" | "3:4";

export type ImageStyle =
  | "photorealistic"
  | "digital-art"
  | "illustration"
  | "sketch"
  | "cinematic"
  | "minimalist";

export interface ImageGenerationRequest {
  readonly prompt: string;
  readonly negativePrompt?: string;
  readonly aspectRatio?: AspectRatio;
  readonly style?: ImageStyle;
  readonly count?: number;
  readonly providerId?: string;
  readonly folderId?: string;
}

export interface ImageProviderMeta {
  readonly id: string;
  readonly displayName: string;
  readonly available: boolean;
  readonly active: boolean;
}

export interface ImageGenerationResponse {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly assets: any[]; // MediaAsset documents
  readonly providerId: string;
  readonly revisedPrompts: (string | undefined)[];
  readonly count: number;
}

// ─── API Client ───────────────────────────────────────────────────────────────

export const aiApi = {
  /**
   * Triggers the article outline planning workflow.
   */
  runPlanner: (payload: PlannerRequest) => {
    return api.post<PlannerResponse>("/ai/v1/planner", payload);
  },

  /**
   * Triggers the article writing workflow with raw SSE stream chunks.
   * Accepts canonical ContentOutline (+ optional ContentBrief) or legacy PlannerResponse.
   */
  runWriterStream: async (
    payload: {
      plan?: PlannerResponse;
      outline?: import("@/features/content-studio/types/contentStudio.types").ContentOutline;
      brief?: import("@/features/content-studio/types/contentStudio.types").ContentBrief;
      additionalInstructions?: string;
      language?: string;
      userPreference?: string;
      /** Adds a `stage: "editing"` event and an `edit` event with the edited article */
      enableEditorPass?: boolean;
      model?: string;
    },
    signal?: AbortSignal
  ): Promise<ReadableStream<Uint8Array>> => {
    const token = getToken();
    const response = await fetch(`${ENV.ROOT_API || "http://localhost:5001"}/ai/v1/writer/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!response.ok) {
      const errorJson = await response.json().catch(() => ({}));
      throw new Error(errorJson.error || "Failed to initiate writing stream");
    }

    if (!response.body) {
      throw new Error("No response body received from stream");
    }

    return response.body;
  },

  /**
   * Generate 1–4 AI images and save them directly to the Media Library.
   */
  generateImage: async (payload: ImageGenerationRequest) => {
    return unwrapEnvelope<ImageGenerationResponse>(await api.post("/ai/v1/image/generate", payload));
  },

  /**
   * Returns all registered image generation providers with availability status.
   */
  getImageProviders: async () => {
    return unwrapEnvelope<{ providers: ImageProviderMeta[] }>(await api.get("/ai/v1/image/providers"));
  },

  /**
   * Edit an existing Media Library image and save as a NEW asset.
   * Never overwrites the original.
   */
  editImage: async (payload: ImageEditRequest) => {
    return unwrapEnvelope<ImageEditResponse>(await api.post("/ai/v1/image/edit", payload));
  },

  /**
   * Suggests alt text and a caption for an article image. Saves nothing.
   */
  describeImage: async (payload: ImageTextRequest, signal?: AbortSignal) => {
    return unwrapEnvelope<ImageTextSuggestionResponse>(
      await api.post("/ai/v1/images/describe", payload, { signal }),
    );
  },

  /**
   * Generates a Mermaid diagram from article content.
   */
  generateDiagram: async (payload: DiagramRequest) => {
    return unwrapEnvelope<DiagramResponse>(await api.post("/ai/v1/diagram/generate", payload));
  },

  /**
   * Triggers the AI Content Enhancement Pipeline (auto-images, FAQ, tables, diagrams).
   */
  enhanceContent: (payload: { markdown: string; options?: Record<string, unknown> }) => {
    return api.post<{
      enhancedMarkdown: string;
      insertedAssets: ResolvedImage[];
      appliedEnhancements: string[];
      executionTimeMs: number;
    }>("/ai/v1/enhance", payload);
  },

  /**
   * Translates article content from sourceLocale to targetLocale (AI-assisted translation).
   */
  translateArticle: (payload: TranslationRequest) => {
    const body = {
      ...payload,
      sourceTitle: payload.sourceTitle || payload.title || "",
      sourceContent: payload.sourceContent || payload.content || "",
      sourceDescription: payload.sourceDescription || payload.description || "",
      title: payload.title || payload.sourceTitle || "",
      content: payload.content || payload.sourceContent || "",
      description: payload.description || payload.sourceDescription || "",
    };
    return api.post<TranslationResponse>("/ai/v1/translate", body);
  },

  /**
   * Converts Markdown and Growth Results into structured ArticleBlock[].
   */
  structureArticle: (payload: { markdown: string; growthResults?: Record<string, unknown> }) => {
    return api.post<{
      blocks: unknown[];
      contentVersion: "blocks-v1";
    }>("/ai/v1/structure", payload);
  },
};

// ─── Translation Types ────────────────────────────────────────────────────────

export interface TranslationRequest {
  readonly title?: string;
  readonly content?: string;
  readonly description?: string;
  readonly sourceTitle?: string;
  readonly sourceContent?: string;
  readonly sourceDescription?: string;
  readonly sourceLocale: "en" | "vi";
  readonly targetLocale: "en" | "vi";
  readonly additionalInstructions?: string;
}

export interface TranslationResponse {
  readonly title: string;
  readonly description: string;
  readonly content: string;
  readonly slug: string;
  readonly seo?: {
    metaTitle?: string;
    metaDescription?: string;
    keywords?: string[];
  };
  readonly sourceLocale: string;
  readonly targetLocale: string;
}

export interface ResolvedImage {
  id: string;
  suggestionId?: string;
  position: number;
  url: string;
  previewUrl?: string;
  alt: string;
  caption?: string;
  provider: "local" | "unsplash" | "pexels" | "ai-generated";
  mediaId?: string;
  dimensions?: { width: number; height: number };
  markdownSnippet: string;
}

// ─── Image Editing Types ──────────────────────────────────────────────────────

export type EditOperation =
  | "remove-background"
  | "upscale"
  | "crop"
  | "expand"
  | "replace-object"
  | "change-style";

export type UpscaleFactor = 2 | 4;
export type ExpandDirection = "top" | "right" | "bottom" | "left" | "all";
export type ChangeStylePreset =
  | "oil-painting"
  | "watercolor"
  | "anime"
  | "sketch"
  | "pixel-art"
  | "3d-render"
  | "vintage-photo"
  | "neon-cyberpunk";

export type ImageEditRequest =
  | { sourceMediaId: string; operation: "remove-background" }
  | { sourceMediaId: string; operation: "upscale"; factor: UpscaleFactor }
  | { sourceMediaId: string; operation: "crop"; left: number; top: number; width: number; height: number }
  | { sourceMediaId: string; operation: "expand"; direction: ExpandDirection; fillPrompt?: string; pixels?: number }
  | { sourceMediaId: string; operation: "replace-object"; targetDescription: string; replacementDescription: string }
  | { sourceMediaId: string; operation: "change-style"; preset: ChangeStylePreset; customPrompt?: string };

export interface ImageEditResponse {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly asset: any; // MediaAsset document
  readonly operation: EditOperation;
  readonly summary: string;
  readonly sourceMediaId: string;
}

export interface ImageTextRequest {
  imageUrl: string;
  locale: "en" | "vi";
  /** Article text around the image */
  context?: string;
}

export interface ImageTextSuggestionResponse {
  readonly alt: string;
  readonly caption: string;
}

// ─── Diagram Generation Types ──────────────────────────────────────────────────

export type DiagramType = "flowchart" | "sequence" | "er" | "class" | "architecture" | "auto";

export interface DiagramRequest {
  editorContent: string;
  diagramType: DiagramType;
  additionalInstructions?: string;
}

export interface DiagramResponse {
  mermaidCode: string;
  diagramType: string;
  title: string;
  description: string;
}


