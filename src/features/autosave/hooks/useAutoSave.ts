"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import type {
  SaveStatus,
  UseAutoSaveOptions,
  UseAutoSaveReturn,
} from "../types/autosave.types";
import { postApi } from "@/features/ideas/api/post.api";
import {
  AutoSaveQueueController,
  computeAutoSaveHash,
  type AutoSaveResult,
} from "@/features/editor/utils/studioHandoff";
import { toast } from "sonner";
import { useRouter, usePathname } from "next/navigation";

const DEFAULT_DEBOUNCE_MS = 3000;
const STATUS_FADE_DELAY = 4000;

/**
 * Auto-save hook with serialized queue, stale-response protection,
 * content hashing, and beforeunload guard.
 */
export function useAutoSave(options: UseAutoSaveOptions): UseAutoSaveReturn {
  const {
    postId,
    locale = "en",
    getContent,
    debounceMs = DEFAULT_DEBOUNCE_MS,
    enabled = true,
    onPostCreated,
  } = options;

  const router = useRouter();
  const pathname = usePathname();

  const [status, setStatus] = useState<SaveStatus>("idle");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  const postIdRef = useRef(postId);
  const localeRef = useRef(locale);
  const getContentRef = useRef(getContent);
  const onPostCreatedRef = useRef(onPostCreated);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const statusFadeTimer = useRef<NodeJS.Timeout | null>(null);

  const controllerRef = useRef<AutoSaveQueueController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new AutoSaveQueueController({
      postId,
      locale,
      getSnapshot: () => getContentRef.current(),
      transport: {
        updatePost: (payload) => postApi.updatePost(payload),
        createPost: (payload) => postApi.createPost(payload),
      },
      onStateChange: (next) => {
        setStatus(next.status);
        if (next.lastSavedAt) {
          setLastSavedAt(next.lastSavedAt);
        }
      },
    });
  }

  useEffect(() => {
    postIdRef.current = postId;
    controllerRef.current?.setPostId(postId);
  }, [postId]);

  useEffect(() => {
    localeRef.current = locale;
    controllerRef.current?.setLocale(locale);
  }, [locale]);

  useEffect(() => {
    getContentRef.current = getContent;
  }, [getContent]);

  useEffect(() => {
    onPostCreatedRef.current = onPostCreated;
  }, [onPostCreated]);

  // ─── Perform Save ──────────────────────────────────────────────────────

  const performSave = useCallback(
    async (isAutoSave: boolean): Promise<AutoSaveResult | null> => {
      const controller = controllerRef.current;
      if (!controller) return null;

      const result = await controller.performSave(isAutoSave);

      if (result.outcome === "skipped") {
        if (result.errorMessage && !isAutoSave) {
          toast.error(result.errorMessage);
        } else if (!result.errorMessage && !isAutoSave) {
          toast.info("All changes are already saved!");
        }
        return result;
      }

      if (result.outcome === "stale") {
        return result;
      }

      if (result.outcome === "created" && result.postId) {
        postIdRef.current = result.postId;
        const currentLocale = localeRef.current;
        onPostCreatedRef.current?.(result.postId, currentLocale);
        const params = new URLSearchParams();
        params.set("id", result.postId);
        if (currentLocale && currentLocale !== "en") {
          params.set("locale", currentLocale);
        }
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
        if (!isAutoSave) {
          toast.success("Post created successfully!");
        }
      } else if (result.outcome === "saved") {
        if (!isAutoSave) {
          const currentLocale = localeRef.current;
          toast.success(`Post updated (${currentLocale.toUpperCase()}) successfully!`);
        }
      } else if (result.outcome === "error") {
        if (!isAutoSave || result.errorMessage) {
          toast.error(result.errorMessage || "Failed to save post");
        }
      }

      if (statusFadeTimer.current) clearTimeout(statusFadeTimer.current);
      statusFadeTimer.current = setTimeout(() => {
        setStatus((prev) => (prev === "saved" ? "idle" : prev));
      }, STATUS_FADE_DELAY);

      return result;
    },
    [router, pathname],
  );

  // ─── Reset Hash baseline (e.g. on locale switch or post load) ──────────

  const resetHash = useCallback((newHash?: string) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (controllerRef.current) {
      controllerRef.current.resetHash(newHash);
    } else if (newHash === undefined) {
      computeAutoSaveHash(getContentRef.current(), localeRef.current);
      setStatus("idle");
    }
  }, []);

  // ─── Mark Dirty (triggers debounced auto-save) ─────────────────────────

  const markDirty = useCallback(() => {
    if (!enabled) return;

    setStatus("unsaved");

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      performSave(true);
    }, debounceMs);
  }, [enabled, debounceMs, performSave]);

  // ─── Manual Save ──────────────────────────────────────────────────────

  const save = useCallback(async () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    return await performSave(false);
  }, [performSave]);

  // ─── Retry ────────────────────────────────────────────────────────────

  const retry = useCallback(async () => {
    return await performSave(false);
  }, [performSave]);

  // ─── Cleanup timers ───────────────────────────────────────────────────

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (statusFadeTimer.current) clearTimeout(statusFadeTimer.current);
    };
  }, []);

  // ─── Beforeunload guard ───────────────────────────────────────────────

  const hasUnsavedChanges = status === "unsaved" || status === "saving";

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };

    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [hasUnsavedChanges]);

  return {
    status,
    lastSavedAt,
    save,
    retry,
    resetHash,
    hasUnsavedChanges,
    markDirty,
  };
}
