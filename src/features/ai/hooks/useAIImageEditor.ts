"use client";

import { toast } from "sonner";
import { useState, useCallback, useRef } from "react";
import { aiApi } from "../api/ai.api";
import type { ImageEditRequest } from "../api/ai.api";
import type { MediaAsset } from "@/features/media-library/types/mediaLibrary.types";

export interface ImageEditingState {
  isEditing: boolean;
  editedAsset: MediaAsset | null;
  error: string | null;
  summary: string | null;
}

export function useAIImageEditor() {
  const [state, setState] = useState<ImageEditingState>({
    isEditing: false,
    editedAsset: null,
    error: null,
    summary: null,
  });

  const abortRef = useRef<AbortController | null>(null);

  const edit = useCallback(async (payload: ImageEditRequest) => {
    setState((s) => ({
      ...s,
      isEditing: true,
      error: null,
      editedAsset: null,
      summary: null,
    }));

    abortRef.current = new AbortController();

    try {
      const res = await aiApi.editImage(payload);

      if (res.success && res.data) {
        setState({
          isEditing: false,
          editedAsset: res.data.asset as MediaAsset,
          summary: res.data.summary,
          error: null,
        });
        toast.success("Image edited");
      } else {
        setState((s) => ({
          ...s,
          isEditing: false,
          error: (res as any).message || "Image editing failed.",
        }));
        toast.error("Image editing failed", { description: (res as any).message });
      }
    } catch (err: any) {
      setState((s) => ({
        ...s,
        isEditing: false,
        error: err.message || "An unexpected error occurred.",
      }));
      toast.error("Image editing failed", { description: err.message });
    } finally {
      abortRef.current = null;
    }
  }, []);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setState((s) => ({ ...s, isEditing: false }));
  }, []);

  const clear = useCallback(() => {
    setState({
      isEditing: false,
      editedAsset: null,
      error: null,
      summary: null,
    });
  }, []);

  return {
    ...state,
    edit,
    cancel,
    clear,
  };
}
