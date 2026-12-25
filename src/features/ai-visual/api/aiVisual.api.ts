// =============================================================================
//  AI VISUAL ASSISTANT — API CLIENT (SPRINT 3)
//  src/features/ai-visual/api/aiVisual.api.ts
// =============================================================================

import { api } from "@/lib/api/axios";
import type { ApiResponse } from "@/types/api";
import type {
  ImageSearchResult,
  ImageSearchResponse,
  GenerateIllustrationPayload,
  GeneratedIllustrationAsset,
  GenerateIllustrationResponse,
  VisualRecommendation,
  SectionAnalysis,
  BatchVisualResult,
  VisualAnalyticsEvent,
  ImportedAssetRecord,
  ImportStockImageResponse,
  BatchSearchSuggestionItem,
  BatchSearchResponse,
} from "../types/aiVisual.types";

/** The backend could not make a real AI image; suggest searching for one instead. */
export class AIImageUnavailableError extends Error {
  readonly quotaExceeded: boolean;

  constructor(message: string, code: string) {
    super(message);
    this.name = "AIImageUnavailableError";
    this.quotaExceeded = code === "IMAGE_QUOTA_EXCEEDED";
  }
}

/** Text key (under `editor.image`) for a failed AI image. */
export function aiImageErrorKey(error: unknown): string {
  if (!(error instanceof AIImageUnavailableError)) return "editor.image.ai_failed";
  return error.quotaExceeded ? "editor.image.ai_quota" : "editor.image.ai_unavailable";
}

/**
 * `api.post` / `api.get` normalize errors into `{ success: false, message }`
 * instead of rejecting. This helper checks `res.success` explicitly and only
 * retries the legacy un-prefixed fallback route when the primary fails.
 */
async function postWithFallback<T>(
  primaryUrl: string,
  fallbackUrl: string,
  payload: unknown,
  options?: { signal?: AbortSignal; cancelMessage?: string }
): Promise<ApiResponse<T>> {
  const signal = options?.signal;
  const cancelMsg = options?.cancelMessage || "Request was cancelled";

  const primary = await api.post<T>(primaryUrl, payload, signal ? { signal } : undefined);
  if (signal?.aborted) {
    throw new Error(cancelMsg);
  }
  if (primary.success) {
    return primary;
  }

  // Only try legacy fallback on 404 or server/network errors; do not double-submit on 400/401/403/429
  if (primary.status && primary.status >= 400 && primary.status < 500 && primary.status !== 404) {
    return primary;
  }

  // The backend answered with a known reason; asking again would only repeat it
  if (primary.code) {
    return primary;
  }

  const fallback = await api.post<T>(fallbackUrl, payload, signal ? { signal } : undefined);
  if (signal?.aborted) {
    throw new Error(cancelMsg);
  }
  return fallback.success ? fallback : primary;
}

async function getWithFallback<T>(
  primaryUrl: string,
  fallbackUrl: string
): Promise<ApiResponse<T>> {
  const primary = await api.get<T>(primaryUrl);
  if (primary.success) {
    return primary;
  }
  if (primary.status && primary.status >= 400 && primary.status < 500 && primary.status !== 404) {
    return primary;
  }
  const fallback = await api.get<T>(fallbackUrl);
  return fallback.success ? fallback : primary;
}

export const aiVisualApi = {
  /**
   * Search unified images across user Asset Library and curated technical stock.
   * Supports pagination via optional `page` parameter and orientation.
   */
  async searchImages(
    queryOrOptions: string | {
      query: string;
      limit?: number;
      page?: number;
      orientation?: "landscape" | "portrait" | "square";
      visualSuggestionId?: string;
      context?: Record<string, any>;
    },
    legacyLimit = 12,
    legacyPage = 1
  ): Promise<ImageSearchResult[]> {
    const opts = typeof queryOrOptions === "string"
      ? { query: queryOrOptions, limit: legacyLimit, page: legacyPage }
      : queryOrOptions;

    const payload = {
      query: (opts.query || "").trim(),
      limit: opts.limit ?? 12,
      page: opts.page ?? 1,
      orientation: opts.orientation,
      visualSuggestionId: opts.visualSuggestionId,
      context: opts.context,
    };

    if (!payload.query && !payload.visualSuggestionId && !payload.context) return [];

    const res = await postWithFallback<ImageSearchResponse>(
      "/ai/v1/images/search",
      "/ai/images/search",
      payload
    );
    if (!res.success) {
      throw new Error(res.message || "Failed to search images");
    }
    return res.data?.data || [];
  },

  /**
   * Batch searches images across multiple visual suggestions in a single operation,
   * respecting provider rate limits and deduplicating identical queries.
   */
  async batchSearchImages(
    suggestions: BatchSearchSuggestionItem[],
    options: {
      limit?: number;
      orientation?: "landscape" | "portrait" | "square";
      signal?: AbortSignal;
    } = {}
  ): Promise<BatchSearchResponse> {
    const payload = {
      suggestions,
      limit: options.limit ?? 6,
      orientation: options.orientation || "landscape",
    };

    const res = await postWithFallback<BatchSearchResponse>(
      "/ai/v1/images/batch-search",
      "/ai/images/batch-search",
      payload,
      { signal: options.signal, cancelMessage: "Batch search was cancelled" }
    );
    if (res.success && res.data) {
      return res.data;
    }
    throw new Error(res.message || "Invalid response from batch search");
  },

  /**
   * Imports a stock image (from whitelisted provider URL) into the Asset Library.
   * Downloads to Cloudinary, deduplicates by sourceUrl and hash.
   * Returns a persisted Asset record — articles should reference _id, not raw URLs.
   */
  async importStockImage(
    asset: ImageSearchResult,
    altText: string
  ): Promise<ImportedAssetRecord> {
    const payload = {
      url:            asset.url,
      thumbnailUrl:   asset.thumbnailUrl,
      title:          asset.title,
      alt:            altText || asset.alt,
      author:         asset.author,
      license:        asset.license,
      attributionUrl: asset.attributionUrl,
      sourceProvider: asset.sourceProvider,
      sourceUrl:      asset.sourceUrl || asset.url,
      searchQuery:    asset.title,
    };

    const res = await postWithFallback<ImportStockImageResponse>(
      "/ai/v1/images/import",
      "/ai/images/import",
      payload
    );
    if (res.success && res.data?.data) {
      return res.data.data;
    }
    throw new Error(res.message || "Invalid response from image import");
  },

  /**
   * Generates a technical illustration from a prompt with preset style.
   * Supports cooperative cancellation via optional AbortSignal.
   */
  async generateIllustration(
    payload: GenerateIllustrationPayload,
    signal?: AbortSignal
  ): Promise<GeneratedIllustrationAsset> {
    const res = await postWithFallback<GenerateIllustrationResponse>(
      "/ai/v1/images/generate",
      "/ai/images/generate",
      payload,
      { signal, cancelMessage: "Generation was cancelled" }
    );
    if (res.success && res.data?.data) {
      return res.data.data;
    }
    if (res.code?.startsWith("IMAGE_")) {
      throw new AIImageUnavailableError(res.message || "AI image unavailable", res.code);
    }
    throw new Error(res.message || "Invalid response from illustration generator");
  },

  /**
   * Classify a single section by heading and content.
   */
  async classifySection(
    heading: string,
    content = ""
  ): Promise<VisualRecommendation> {
    const res = await postWithFallback<{ status: string; data: VisualRecommendation }>(
      "/ai/v1/visuals/classify",
      "/ai/visuals/classify",
      { heading, content }
    );
    if (res.success && res.data?.data) {
      const serverRec = res.data.data;
      if (typeof serverRec.confidence === "number" && serverRec.confidence < 0.7) {
        return {
          ...serverRec,
          visualType: "none",
          recommendedAction: "none",
        };
      }
      return serverRec;
    }

    // Safe local fallback heuristic (enforces anti-clutter filter & 0.70 threshold)
    const lower = heading.toLowerCase().trim();
    const isClutter =
      /^(introduction|intro|summary|conclusion|wrap[- ]?up|tổng kết|kết luận|giới thiệu|mở đầu)\b/i.test(lower);
    if (isClutter) {
      return {
        heading,
        visualType: "none",
        confidence: 0.95,
        reason: "Introductory, summary, and conclusion sections omit visuals to reduce clutter.",
        recommendedAction: "none",
      };
    }

    const isProduct = /review|hardware|laptop|phone|unboxing/i.test(lower);
    const isBenchmark = /benchmark|throughput|latency|metrics/i.test(lower);
    const isTutorial = /tutorial|how to|setup|install/i.test(lower);
    const isComparison = /vs|versus|comparison/i.test(lower);

    return {
      heading,
      visualType: isProduct
        ? "product"
        : isBenchmark
        ? "chart"
        : isTutorial
        ? "screenshot"
        : isComparison
        ? "comparison"
        : "diagram",
      confidence: 0.85,
      reason: isProduct
        ? "Product reviews require authentic photography."
        : isBenchmark
        ? "Benchmark and performance metrics are best communicated with data charts."
        : isTutorial
        ? "Tutorial instructions are clearest with step-by-step UI screenshots."
        : isComparison
        ? "Side-by-side feature comparisons are best presented in a split comparison layout."
        : "This section explains system architecture and component interactions.",
      recommendedAction: isProduct ? "search" : isBenchmark ? "chart" : "generate",
    };
  },

  /**
   * Classify all sections in a full markdown article.
   */
  async classifyArticle(markdown: string): Promise<SectionAnalysis[]> {
    const res = await postWithFallback<{ status: string; data: SectionAnalysis[] }>(
      "/ai/v1/visuals/classify",
      "/ai/visuals/classify",
      { markdown }
    );
    if (!res.success) {
      console.error("[aiVisualApi] classifyArticle failed:", res.message);
      return [];
    }
    return res.data?.data || [];
  },

  /**
   * Execute batch visual pipeline ("Generate All Visuals").
   */
  async batchGenerateVisuals(payload: {
    markdown: string;
    preferredStyle?: string;
    postId?: string;
  }): Promise<BatchVisualResult> {
    const res = await postWithFallback<{ status: string; data: BatchVisualResult }>(
      "/ai/v1/visuals/batch-generate",
      "/ai/visuals/batch-generate",
      payload
    );
    if (res.success && res.data?.data) {
      return res.data.data;
    }
    throw new Error(res.message || "Invalid batch generation response");
  },

  /**
   * Generate a real QuickChart data chart PNG URL from a section's benchmark/comparison prose.
   */
  async generateChart(payload: {
    heading: string;
    sectionContent: string;
    chartType?: "bar" | "line" | "horizontalBar" | "doughnut" | "radar" | "auto";
  }): Promise<{
    chartUrl: string;
    title: string;
    altText: string;
    chartType: string;
    labels: string[];
    datasets: Array<{ label: string; data: number[] }>;
    yAxisLabel?: string;
  }> {
    const res = await postWithFallback<{
      status: string;
      data: {
        chartUrl: string;
        title: string;
        altText: string;
        chartType: string;
        labels: string[];
        datasets: Array<{ label: string; data: number[] }>;
        yAxisLabel?: string;
      };
    }>("/ai/v1/visuals/chart", "/ai/visuals/chart", payload);
    if (res.success && res.data?.data) {
      return res.data.data;
    }
    throw new Error(res.message || "Failed to generate data chart");
  },

  /**
   * Generate a clean Mermaid diagram from section content for DIAGRAM sections.
   */
  async generateDiagram(payload: {
    editorContent: string;
    diagramType?: "flowchart" | "sequence" | "er" | "class" | "architecture" | "auto";
    additionalInstructions?: string;
  }): Promise<{
    mermaidCode: string;
    diagramType: string;
    title: string;
    description: string;
  }> {
    const res = await api.post<{
      status: string;
      data: {
        mermaidCode: string;
        diagramType: string;
        title: string;
        description: string;
      };
    }>("/ai/v1/diagram/generate", {
      editorContent: payload.editorContent,
      diagramType: payload.diagramType || "auto",
      ...(payload.additionalInstructions
        ? { additionalInstructions: payload.additionalInstructions }
        : {}),
    });
    if (res.success && res.data?.data?.mermaidCode) {
      return res.data.data;
    }
    throw new Error(res.message || "Failed to generate Mermaid diagram");
  },

  /**
   * Track telemetry action: generated, accepted, regenerated, deleted, search_preferred.
   */
  async trackAnalytics(event: VisualAnalyticsEvent): Promise<any> {
    try {
      const res = await postWithFallback<{ data?: any }>(
        "/ai/v1/visuals/analytics",
        "/ai/visuals/analytics",
        event
      );
      return res.success ? res.data?.data : null;
    } catch {
      // Analytics failure should never block UI
      return null;
    }
  },

  /**
   * Fetch aggregated analytics stats.
   */
  async getAnalyticsStats(): Promise<any> {
    try {
      const res = await getWithFallback<{ data?: any }>(
        "/ai/v1/visuals/analytics/stats",
        "/ai/visuals/analytics/stats"
      );
      return res.success ? res.data?.data : null;
    } catch {
      return null;
    }
  },
};
