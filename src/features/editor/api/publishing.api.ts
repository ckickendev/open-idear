import { api } from "@/lib/api/axios";

export interface PublishTaskOutputData {
  readonly score?: number;
  readonly warnings?: readonly string[];
  readonly suggestions?: readonly string[];
  readonly slug?: string;
  readonly metaDescription?: string;
  readonly suggestedCategory?: string;
  readonly [key: string]: unknown;
}

export interface PublishTaskResult {
  readonly taskId: string;
  readonly success: boolean;
  readonly severity: "info" | "warning" | "error";
  readonly message?: string;
  readonly outputData?: PublishTaskOutputData;
}

export interface PublishTaskPayload {
  readonly task: string;
  readonly articleId: string;
  readonly context?: Record<string, unknown>;
}

export type PublishMetadataUpdates = Record<string, unknown> & {
  title?: string;
  hero?: Record<string, unknown>;
  seo?: Record<string, unknown>;
  description?: string;
  category?: string;
  tags?: string[];
  image?: string | Record<string, unknown> | null;
  background?: string;
  series?: string;
};

export const publishingApi = {
  /**
   * Executes a single preflight publishing task.
   */
  runTask: (payload: PublishTaskPayload) => {
    return api.post<PublishTaskResult>("/api/publishing/task", payload);
  },

  /**
   * Persists pre-publish metadata updates (if any) via `/post/update` and publishes
   * through the canonical `/post/public` human-approval endpoint.
   */
  publishPost: async (
    id: string,
    updates: PublishMetadataUpdates,
    locale: "en" | "vi" = "en"
  ) => {
    const metadataUpdates: Record<string, unknown> = {};
    if (updates?.title !== undefined) metadataUpdates.title = updates.title;
    if (updates?.hero !== undefined) metadataUpdates.hero = updates.hero;
    if (updates?.seo !== undefined) metadataUpdates.seo = updates.seo;

    if (Object.keys(metadataUpdates).length > 0) {
      const updateRes = await api.patch<{ message?: string; post?: unknown }>("/post/update", {
        postId: id,
        locale,
        ...metadataUpdates,
      });
      if (!updateRes.success) {
        return updateRes;
      }
    }

    const publicInfo: Record<string, unknown> = {
      postId: id,
      locale,
    };
    if (updates?.description !== undefined) publicInfo.description = updates.description;
    if (updates?.category !== undefined) publicInfo.category = updates.category;
    if (updates?.tags !== undefined) publicInfo.tags = updates.tags;
    if (updates?.image !== undefined) publicInfo.image = updates.image;
    if (updates?.background !== undefined) publicInfo.background = updates.background;
    if (updates?.series !== undefined) publicInfo.series = updates.series;
    if (updates?.seo !== undefined) publicInfo.seo = updates.seo;

    return api.post<{ message?: string; post?: unknown }>("/post/public", {
      publicInfo,
    });
  },
};
