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

const authorPostsInFlight = new Map<string, Promise<Awaited<ReturnType<typeof api.get>>>>();
const authorPostsRecentCache = new Map<
  string,
  { timestamp: number; response: Awaited<ReturnType<typeof api.get>> }
>();
const AUTHOR_POSTS_CACHE_TTL_MS = 2500;

function invalidateAuthorPostsCache() {
  authorPostsRecentCache.clear();
}

export const postApi = {
  getPostToEdit: async (postId: string, locale?: string) => {
    return await api.get(`/post/getPostToEdit?postId=${postId}${locale ? `&locale=${locale}` : ""}`);
  },
  createPost: async (data: CreatePostPayload | Record<string, unknown>) => {
    const res = await api.post("/post/create", data);
    if (res.success) invalidateAuthorPostsCache();
    return res;
  },
  updatePost: async (data: UpdatePostPayload | Record<string, unknown>) => {
    const res = await api.patch("/post/update", data);
    if (res.success) invalidateAuthorPostsCache();
    return res;
  },
  publishPost: async (data: Record<string, unknown>) => {
    const res = await api.post("/post/public", data);
    if (res.success) invalidateAuthorPostsCache();
    return res;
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
  getPostsByAuthor: async (locale?: string, options?: { force?: boolean }) => {
    const cacheKey = locale || "__default__";
    if (!options?.force) {
      const cached = authorPostsRecentCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < AUTHOR_POSTS_CACHE_TTL_MS) {
        return cached.response;
      }
      const existing = authorPostsInFlight.get(cacheKey);
      if (existing) {
        return await existing;
      }
    }

    const reqPromise = api
      .get(`/post/getPostByAuthor${locale ? `?locale=${locale}` : ""}`)
      .then((res) => {
        if (res.success) {
          authorPostsRecentCache.set(cacheKey, {
            timestamp: Date.now(),
            response: res,
          });
        }
        return res;
      })
      .finally(() => {
        authorPostsInFlight.delete(cacheKey);
      });

    authorPostsInFlight.set(cacheKey, reqPromise);
    return await reqPromise;
  },
  deletePost: async (postId: string) => {
    const res = await api.post("/post/deletePost", { postId });
    if (res.success) invalidateAuthorPostsCache();
    return res;
  },
  restorePost: async (postId: string) => {
    const res = await api.post("/post/restorePost", { postId });
    if (res.success) invalidateAuthorPostsCache();
    return res;
  },
  deletePostForever: async (postId: string) => {
    const res = await api.post("/post/deleteForever", { postId });
    if (res.success) invalidateAuthorPostsCache();
    return res;
  },
  cleanTrash: async () => {
    const res = await api.post("/post/cleanTrash");
    if (res.success) invalidateAuthorPostsCache();
    return res;
  },
  changePublicManager: async (postId: string, published: boolean, locale?: string) => {
    const res = await api.patch(`/post/changePublicManager?id=${postId}${locale ? `&locale=${locale}` : ""}`, {
      published,
      locale,
    });
    if (res.success) invalidateAuthorPostsCache();
    return res;
  },
};
