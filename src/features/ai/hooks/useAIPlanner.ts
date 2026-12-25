"use client";

import { toast } from "sonner";
import { useState, useCallback, useRef } from "react";
import { aiApi, type PlannerRequest, type PlannerResponse } from "../api/ai.api";
import { useAIModel } from "@/store/useAIModel";

export function useAIPlanner() {
  const [isRunning, setIsRunning] = useState(false);
  const [outline, setOutline] = useState<PlannerResponse | null>(null);
  const [isWriting, setIsWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fail = useCallback((title: string, reason: string) => {
    setError(reason);
    toast.error(title, { description: reason });
  }, []);

  const abortControllerRef = useRef<AbortController | null>(null);

  /**
   * Triggers the article planner API.
   */
  const plan = useCallback(async (payload: PlannerRequest) => {
    setIsRunning(true);
    setError(null);
    setOutline(null);

    try {
      const response = await aiApi.runPlanner(payload);
      if (response.success && response.data) {
        const raw = response.data as any;
        const actualPlan: PlannerResponse = raw?.data && Array.isArray(raw?.data?.outline)
          ? raw.data
          : (Array.isArray(raw?.outline) ? raw : (raw?.data || raw));
        setOutline(actualPlan);
        toast.success("Outline ready");
      } else {
        fail("Could not create the outline", response.message || "Failed to generate article outline plan.");
      }
    } catch (err: any) {
      fail("Could not create the outline", err.message || "An error occurred while compiling outline plan.");
    } finally {
      setIsRunning(false);
    }
  }, [fail]);

  /**
   * Triggers the article writer streaming API.
   * Handles progressive reading, errors, and cancellation.
   */
  const writeStream = useCallback(async (
    options: {
      additionalInstructions?: string;
      language?: string;
      userPreference?: string;
    },
    onChunk: (text: string) => void,
    onComplete: () => void
  ) => {
    if (!outline) {
      fail("Could not write the article", "No outline plan found. Generate outline first.");
      return;
    }

    setIsWriting(true);
    setError(null);

    // Setup cancellation controller
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const selectedModel = useAIModel.getState().selectedModel;
      const stream = await aiApi.runWriterStream({
        plan: outline,
        additionalInstructions: options.additionalInstructions,
        language: options.language,
        userPreference: options.userPreference,
        ...(selectedModel ? { model: selectedModel } : {}),
      }, controller.signal);

      const reader = stream.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          if (buffer.trim().startsWith("data: ")) {
            const dataStr = buffer.trim().substring(6);
            if (dataStr !== "[DONE]") {
              try {
                const parsed = JSON.parse(dataStr);
                if (parsed.chunk) onChunk(parsed.chunk);
              } catch (_) {}
            }
          }
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const cleanLine = line.trim();
          if (!cleanLine.startsWith("data: ")) continue;
          const dataStr = cleanLine.substring(6);

          if (dataStr === "[DONE]") {
            break;
          }

          let parsed: { error?: string; chunk?: string } | null = null;
          try {
            parsed = JSON.parse(dataStr);
          } catch {
            // Ignore malformed or heartbeat SSE lines
            continue;
          }

          if (parsed?.error) {
            throw new Error(parsed.error);
          }
          if (parsed?.chunk) {
            onChunk(parsed.chunk);
          }
        }
      }

      onComplete();
      toast.success("Article written");
    } catch (err: any) {
      if (err.name === "AbortError" || controller.signal.aborted) {
        console.log("[useAIPlanner] Writing stream cancelled by user.");
      } else {
        fail("Could not write the article", err.message || "An error occurred while drafting the article content.");
      }
    } finally {
      setIsWriting(false);
      abortControllerRef.current = null;
    }
  }, [outline, fail]);

  /**
   * Cancels the active article writing stream request.
   */
  const cancelWriting = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsWriting(false);
    }
  }, []);

  const clear = useCallback(() => {
    setOutline(null);
    setError(null);
    setIsRunning(false);
    setIsWriting(false);
    cancelWriting();
  }, [cancelWriting]);

  return {
    plan,
    writeStream,
    cancelWriting,
    isRunning,
    isWriting,
    outline,
    error,
    clear,
  };
}
