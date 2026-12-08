import { api } from "@/lib/api/axios";

export interface PostPayloadBase {
  title?: string;
  content?: string;
  text?: string;
  markdown?: string;
  description?: string;
  background?: string;
  image?: string | null;
  category?: string;
  tags?: string[];
  contentVersion?: "html-v1" | "blocks-v1";
  blocks?: unknown[];
  hero?: Record<string, unknown>;
  aiContext?: Record<string, unknown> | null;
  seo?: Record<string, unknown>;
  locale?: "en" | "vi";
}

export interface CreatePostPayload extends PostPayloadBase {
  title: string;
  content: string;
  published?: false;
}

export interface UpdatePostPayload extends PostPayloadBase {
  postId: string;
}

export const postApi = {
  getPostToEdit: async (postId: string, locale?: string) => {
    return await api.get(`/post/getPostToEdit?postId=${postId}${locale ? `&locale=${locale}` : ""}`);
  },
  createPost: async (data: CreatePostPayload | Record<string, unknown>) => {
    return await api.post("/post/create", data);
  },
  updatePost: async (data: UpdatePostPayload | Record<string, unknown>) => {
    return await api.patch("/post/update", data);
  },
  publishPost: async (data: Record<string, unknown>) => {
    return await api.post("/post/public", data);
  },
  getHotPosts: async () => {
    return await api.get("/post/getHotTopics");
  },
  getRecentlyPosts: async (locale?: string) => {
    return await api.get(`/post/getRecentlyPosts${locale ? `?locale=${locale}` : ""}`);
  },
  getAllPosts: async (status?: string) => {
    return await api.get(`/post${status ? `?status=${status}` : ""}`);
  },
  getPostsByProfile: async (profileId: string, locale?: string) => {
    return await api.get(`/post/getPostByAuthorId?profileId=${profileId}${locale ? `&locale=${locale}` : ""}`);
  },
  getMarkedPosts: async (profileId?: string, locale?: string) => {
    const params = new URLSearchParams();
    if (profileId) params.set("profileId", profileId);
    if (locale) params.set("locale", locale);
    const qs = params.toString();
    return await api.get(`/post/getMarkedByUser${qs ? `?${qs}` : ""}`);
  },
  toggleMarkPost: async (postId: string) => {
    return await api.post(`/post/marked?postId=${postId}`);
  },
  getPostsByAuthor: async (locale?: string) => {
    return await api.get(`/post/getPostByAuthor${locale ? `?locale=${locale}` : ""}`);
  },
  deletePost: async (postId: string) => {
    return await api.post("/post/deletePost", { postId });
  },
  restorePost: async (postId: string) => {
    return await api.post("/post/restorePost", { postId });
  },
  deletePostForever: async (postId: string) => {
    return await api.post("/post/deleteForever", { postId });
  },
  cleanTrash: async () => {
    return await api.post("/post/cleanTrash");
  },
  changePublicManager: async (postId: string, published: boolean, locale?: string) => {
    return await api.patch(`/post/changePublicManager?id=${postId}${locale ? `&locale=${locale}` : ""}`, {
      published,
      locale,
    });
  },
};
