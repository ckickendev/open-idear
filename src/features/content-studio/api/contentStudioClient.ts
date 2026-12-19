// =============================================================================
//  AI CONTENT STUDIO — PURE API CLIENT & ERROR CLASSIFICATION
//  src/features/content-studio/api/contentStudioClient.ts
//
//  Sprint 3 Phase 0 (S2-INT-08):
//  - Zero fabricated fallback ideas, hardware slugs, briefs, or outlines.
//  - Surfaces structured, secret-redacted ContentStudioApiError responses for
//    401, 403, 429, 503, network errors, and other 4xx/5xx API failures.
// =============================================================================

import type {
  GenerateIdeasRequest,
  GenerateIdeasResponse,
  GenerateBriefRequest,
  GenerateBriefResponse,
  GenerateOutlineRequest,
  GenerateStudioArticleRequest,
  GenerateStudioArticleResponse,
  GeneratedStudioArticleResult,
  ContentIdea,
  ContentBrief,
  ContentOutline,
  ContentIntelligence,
} from "../types/contentStudio.types.ts";

export interface ContentStudioTransportResponse<T = unknown> {
  success: boolean;
  data: T;
  status: number;
  message?: string;
}

export type ContentStudioPostFn = <T = unknown>(
  url: string,
  data?: unknown,
  config?: { timeout?: number; signal?: AbortSignal }
) => Promise<ContentStudioTransportResponse<T>>;

export type ContentStudioGetFn = <T = unknown>(
  url: string,
  config?: { timeout?: number; signal?: AbortSignal }
) => Promise<ContentStudioTransportResponse<T>>;

export const CONTENT_STUDIO_STAGE_TIMEOUT_MS = 120_000;
export const CONTENT_STUDIO_PIPELINE_TIMEOUT_MS = 300_000;
export const CONTENT_STUDIO_ASYNC_ENQUEUE_TIMEOUT_MS = 30_000;
export const CONTENT_STUDIO_POLL_INTERVAL_MS = 2_500;
export const CONTENT_STUDIO_POLL_MAX_DURATION_MS = 360_000;

interface WorkflowJobPollResponse {
  status?: string;
  job?: {
    id?: string;
    status?: string;
    currentStage?: string;
    error?: string | null;
    lastError?: string | null;
    [key: string]: unknown;
  };
  data?: GeneratedStudioArticleResult;
  error?: string;
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error("Aborted");
      err.name = "AbortError";
      reject(err);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      const err = new Error("Aborted");
      err.name = "AbortError";
      reject(err);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export type ContentStudioErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "RATE_LIMITED"
  | "SERVICE_UNAVAILABLE"
  | "NETWORK_ERROR"
  | "API_ERROR";

export class ContentStudioApiError extends Error {
  readonly status: number;
  readonly code: ContentStudioErrorCode;
  readonly retryable: boolean;
  readonly retryAfterSeconds?: number;

  constructor(params: {
    status: number;
    code: ContentStudioErrorCode;
    message: string;
    retryable: boolean;
    retryAfterSeconds?: number;
  }) {
    super(params.message);
    this.name = "ContentStudioApiError";
    this.status = params.status;
    this.code = params.code;
    this.retryable = params.retryable;
    if (params.retryAfterSeconds !== undefined) {
      this.retryAfterSeconds = params.retryAfterSeconds;
    }
  }
}

const TIMEOUT_ERROR_REGEX = /etimedout|timeout|econnaborted/i;
const NETWORK_ERROR_REGEX =
  /network error|failed to fetch|load failed|econnrefused|enotfound|etimedout|timeout|socket hang up|err_network/i;

/**
 * Redacts credentials, tokens, connection strings, and stack traces so
 * client-visible error messages remain safe and actionable.
 */
export function sanitizeContentStudioErrorMessage(
  rawMessage: unknown,
  fallback: string
): string {
  if (typeof rawMessage !== "string") return fallback;
  const firstLine = rawMessage.split(/\r?\n/)[0]?.trim() || "";
  if (!firstLine) return fallback;

  if (/^\s*at\s+\S+\s*\(/.test(firstLine)) {
    return fallback;
  }

  const redacted = firstLine
    .replace(/Bearer\s+[A-Za-z0-9._\-+/=]+/gi, "Bearer [REDACTED]")
    .replace(/AIza[0-9A-Za-z\-_]{16,}/g, "[REDACTED_API_KEY]")
    .replace(/sk-[A-Za-z0-9\-_]{16,}/g, "[REDACTED_API_KEY]")
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"']+/gi, "[REDACTED_DB_URI]")
    .replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]")
    .slice(0, 240)
    .trim();

  return redacted || fallback;
}

/**
 * Normalizes failed API responses or thrown transport errors into a structured
 * ContentStudioApiError preserving HTTP status semantics.
 */
export function toContentStudioApiError(
  input: {
    status?: number;
    message?: unknown;
    retryAfterSeconds?: number;
  },
  defaultContextMessage: string
): ContentStudioApiError {
  const rawMessage = typeof input.message === "string" ? input.message : "";
  const status = typeof input.status === "number" ? input.status : 0;

  if (status === 401) {
    return new ContentStudioApiError({
      status: 401,
      code: "UNAUTHORIZED",
      retryable: false,
      message: sanitizeContentStudioErrorMessage(
        rawMessage,
        "Your session has expired. Please sign in again to continue."
      ),
    });
  }

  if (status === 403) {
    return new ContentStudioApiError({
      status: 403,
      code: "FORBIDDEN",
      retryable: false,
      message: sanitizeContentStudioErrorMessage(
        rawMessage,
        "You do not have permission to perform this Content Studio action."
      ),
    });
  }

  if (status === 429) {
    return new ContentStudioApiError({
      status: 429,
      code: "RATE_LIMITED",
      retryable: true,
      retryAfterSeconds: input.retryAfterSeconds,
      message: sanitizeContentStudioErrorMessage(
        rawMessage,
        "Too many AI requests. Please wait a moment before retrying."
      ),
    });
  }

  if (status === 503) {
    return new ContentStudioApiError({
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      retryable: true,
      retryAfterSeconds: input.retryAfterSeconds,
      message: sanitizeContentStudioErrorMessage(
        rawMessage,
        "AI service is temporarily busy or unavailable. Please retry shortly."
      ),
    });
  }

  if (status === 0 || (status === 500 && NETWORK_ERROR_REGEX.test(rawMessage))) {
    const isTimeout = TIMEOUT_ERROR_REGEX.test(rawMessage);
    return new ContentStudioApiError({
      status: isTimeout ? 504 : 0,
      code: "NETWORK_ERROR",
      retryable: true,
      message: isTimeout
        ? "The AI generation request timed out while drafting. Click Retry Stage to resume."
        : "Connection to the AI service failed. Please check your network and try again.",
    });
  }

  const isServerError = status >= 500;
  return new ContentStudioApiError({
    status: status || 500,
    code: "API_ERROR",
    retryable: isServerError,
    message: sanitizeContentStudioErrorMessage(rawMessage, defaultContextMessage),
  });
}

function normalizeThrownError(
  err: unknown,
  defaultContextMessage: string
): ContentStudioApiError {
  if (err instanceof ContentStudioApiError) {
    return err;
  }
  const anyErr = err as {
    status?: number;
    response?: {
      status?: number;
      headers?: Record<string, string>;
      data?: { error?: string; message?: string; retryAfter?: number };
    };
    message?: string;
  };
  const status = anyErr?.response?.status ?? anyErr?.status ?? 0;
  const retryAfterHeader = anyErr?.response?.headers?.["retry-after"];
  const retryAfterParsed = retryAfterHeader
    ? Number.parseInt(retryAfterHeader, 10)
    : anyErr?.response?.data?.retryAfter;
  const rawMessage =
    anyErr?.response?.data?.error ||
    anyErr?.response?.data?.message ||
    anyErr?.message ||
    "";

  return toContentStudioApiError(
    {
      status,
      message: rawMessage,
      retryAfterSeconds: Number.isFinite(retryAfterParsed) ? retryAfterParsed : undefined,
    },
    defaultContextMessage
  );
}

export function createContentStudioApi(
  postFn: ContentStudioPostFn,
  getFn?: ContentStudioGetFn
) {
  return {
    async generateIdeas(payload: GenerateIdeasRequest): Promise<{
      ideas: ContentIdea[];
      intelligence?: ContentIntelligence;
    }> {
      let res: ContentStudioTransportResponse<GenerateIdeasResponse>;
      try {
        res = await postFn<GenerateIdeasResponse>(
          "/ai/v1/content-studio/ideas",
          payload,
          { timeout: CONTENT_STUDIO_STAGE_TIMEOUT_MS }
        );
      } catch (err) {
        throw normalizeThrownError(
          err,
          "Failed to generate content ideas. Please try again."
        );
      }

      if (!res.success) {
        throw toContentStudioApiError(
          { status: res.status, message: res.message },
          "Failed to generate content ideas. Please try again."
        );
      }

      if (!Array.isArray(res.data?.ideas) || res.data.ideas.length === 0) {
        throw new ContentStudioApiError({
          status: res.status || 502,
          code: "API_ERROR",
          retryable: true,
          message: "The AI service returned no content ideas. Please try again.",
        });
      }

      return {
        ideas: res.data.ideas,
        intelligence: res.data.intelligence,
      };
    },

    async getContentIntelligence(
      topic: string
    ): Promise<ContentIntelligence | null> {
      let res: ContentStudioTransportResponse<{ intelligence?: ContentIntelligence }>;
      try {
        res = await postFn<{ intelligence?: ContentIntelligence }>(
          "/ai/v1/content-studio/intelligence",
          { topic }
        );
      } catch (err) {
        throw normalizeThrownError(
          err,
          "Failed to analyze content inventory. Please try again."
        );
      }

      if (!res.success) {
        throw toContentStudioApiError(
          { status: res.status, message: res.message },
          "Failed to analyze content inventory. Please try again."
        );
      }

      return res.data?.intelligence ?? null;
    },

    async generateBrief(payload: GenerateBriefRequest): Promise<ContentBrief> {
      let res: ContentStudioTransportResponse<GenerateBriefResponse>;
      try {
        res = await postFn<GenerateBriefResponse>(
          "/ai/v1/content-studio/brief",
          payload,
          { timeout: CONTENT_STUDIO_STAGE_TIMEOUT_MS }
        );
      } catch (err) {
        throw normalizeThrownError(
          err,
          "Failed to generate content brief. Please try again."
        );
      }

      if (!res.success) {
        throw toContentStudioApiError(
          { status: res.status, message: res.message },
          "Failed to generate content brief. Please try again."
        );
      }

      if (!res.data?.brief) {
        throw new ContentStudioApiError({
          status: res.status || 502,
          code: "API_ERROR",
          retryable: true,
          message: "The AI service returned an empty content brief. Please try again.",
        });
      }

      return res.data.brief;
    },

    async generateOutline(
      payload: GenerateOutlineRequest
    ): Promise<ContentOutline> {
      let res: ContentStudioTransportResponse<{ outline?: ContentOutline }>;
      try {
        res = await postFn<{ outline?: ContentOutline }>(
          "/ai/v1/content-studio/outline",
          payload,
          { timeout: CONTENT_STUDIO_STAGE_TIMEOUT_MS }
        );
      } catch (err) {
        throw normalizeThrownError(
          err,
          "Failed to generate content outline. Please try again."
        );
      }

      if (!res.success) {
        throw toContentStudioApiError(
          { status: res.status, message: res.message },
          "Failed to generate content outline. Please try again."
        );
      }

      if (!res.data?.outline || !Array.isArray(res.data.outline.sections)) {
        throw new ContentStudioApiError({
          status: res.status || 502,
          code: "API_ERROR",
          retryable: true,
          message: "The AI service returned an incomplete outline. Please try again.",
        });
      }

      return res.data.outline;
    },

    async generateArticlePipeline(
      payload: GenerateStudioArticleRequest,
      options?: { signal?: AbortSignal; timeoutMs?: number }
    ): Promise<{
      jobId: string;
      isReplayed: boolean;
      job?: Record<string, unknown>;
      data: GeneratedStudioArticleResult;
    }> {
      const useAsyncPolling = typeof getFn === "function" && payload.async !== false;
      const requestPayload = useAsyncPolling ? { ...payload, async: true } : payload;

      let res: ContentStudioTransportResponse<GenerateStudioArticleResponse>;
      try {
        res = await postFn<GenerateStudioArticleResponse>(
          "/ai/v1/content-studio/generate",
          requestPayload,
          {
            timeout: useAsyncPolling
              ? CONTENT_STUDIO_ASYNC_ENQUEUE_TIMEOUT_MS
              : (options?.timeoutMs ?? CONTENT_STUDIO_PIPELINE_TIMEOUT_MS),
            ...(options?.signal ? { signal: options.signal } : {}),
          }
        );
      } catch (err) {
        throw normalizeThrownError(
          err,
          "Failed to generate research-grounded article draft. Please try again."
        );
      }

      if (!res.success) {
        throw toContentStudioApiError(
          { status: res.status, message: res.message },
          "Failed to generate research-grounded article draft. Please try again."
        );
      }

      const envelope = res.data;

      // Async 202 Accepted mode: poll GET /ai/v1/jobs/:jobId until completed/failed
      // so Cloudflare's 100s / Nginx's 60s single-request timeout is never hit.
      if (
        useAsyncPolling &&
        getFn &&
        envelope?.jobId &&
        (!envelope.data || res.status === 202 || envelope.status === "accepted")
      ) {
        const jobId = envelope.jobId;
        const maxDurationMs = options?.timeoutMs ?? CONTENT_STUDIO_POLL_MAX_DURATION_MS;
        const startedAt = Date.now();
        let consecutiveErrors = 0;

        while (Date.now() - startedAt < maxDurationMs) {
          await sleepWithAbort(CONTENT_STUDIO_POLL_INTERVAL_MS, options?.signal);

          let pollRes: ContentStudioTransportResponse<WorkflowJobPollResponse>;
          try {
            pollRes = await getFn<WorkflowJobPollResponse>(
              `/ai/v1/jobs/${encodeURIComponent(jobId)}`,
              {
                timeout: 15_000,
                ...(options?.signal ? { signal: options.signal } : {}),
              }
            );
          } catch (pollErr) {
            if (options?.signal?.aborted) throw pollErr;
            consecutiveErrors++;
            if (consecutiveErrors >= 4) {
              throw normalizeThrownError(
                pollErr,
                "Lost connection while checking article generation progress. Please retry."
              );
            }
            continue;
          }

          if (!pollRes.success) {
            if (pollRes.status === 401 || pollRes.status === 403 || pollRes.status === 404) {
              throw toContentStudioApiError(
                { status: pollRes.status, message: pollRes.message },
                "Failed to check article generation status."
              );
            }
            consecutiveErrors++;
            if (consecutiveErrors >= 4) {
              throw toContentStudioApiError(
                { status: pollRes.status, message: pollRes.message },
                "Lost connection while checking article generation progress. Please retry."
              );
            }
            continue;
          }

          consecutiveErrors = 0;
          const job = pollRes.data?.job;
          const jobStatus = job?.status;

          if (jobStatus === "completed") {
            const completedData = pollRes.data?.data;
            if (
              !completedData ||
              typeof completedData.markdown !== "string" ||
              completedData.markdown.trim().length < 20
            ) {
              throw new ContentStudioApiError({
                status: 502,
                code: "API_ERROR",
                retryable: true,
                message:
                  "The AI pipeline completed with an incomplete article draft. Please retry.",
              });
            }
            return {
              jobId,
              isReplayed: false,
              ...(job ? { job } : {}),
              data: {
                ...completedData,
                published: false,
                requiresHumanApproval: true,
              },
            };
          }

          if (jobStatus === "failed" || jobStatus === "cancelled") {
            const errMsg =
              (typeof job?.error === "string" && job.error) ||
              (typeof job?.lastError === "string" && job.lastError) ||
              "Article generation failed. Please click Retry Stage to resume.";
            throw new ContentStudioApiError({
              status: 500,
              code: "API_ERROR",
              retryable: true,
              message: sanitizeContentStudioErrorMessage(
                errMsg,
                "Article generation failed. Please click Retry Stage to resume."
              ),
            });
          }
        }

        throw new ContentStudioApiError({
          status: 504,
          code: "NETWORK_ERROR",
          retryable: true,
          message:
            "Article generation is taking longer than expected. Click Retry Stage to resume from the last checkpoint.",
        });
      }

      const articleData = envelope?.data;
      if (
        !envelope?.jobId ||
        !articleData ||
        typeof articleData.markdown !== "string" ||
        articleData.markdown.trim().length < 20
      ) {
        throw new ContentStudioApiError({
          status: res.status || 502,
          code: "API_ERROR",
          retryable: true,
          message:
            "The AI pipeline returned an incomplete article draft. Please retry.",
        });
      }

      return {
        jobId: envelope.jobId,
        isReplayed: Boolean(envelope.isReplayed),
        ...(envelope.job ? { job: envelope.job } : {}),
        data: {
          ...articleData,
          published: false,
          requiresHumanApproval: true,
        },
      };
    },
  };
}
