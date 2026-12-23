import { api } from "@/lib/api/axios";
import { useAIModel } from "@/store/useAIModel";

/** The strongest models think before they answer, so allow more than the default 60 seconds. */
const EDITOR_ACTION_TIMEOUT_MS = 180_000;

export interface EditorActionRequest {
  action: string;
  locale?: string;
  context: Record<string, unknown>;
}

/** Runs an AI action on editor text with the model chosen in the model dock. */
export function runEditorAction(request: EditorActionRequest) {
  const { selectedModel } = useAIModel.getState();
  return api.post(
    "/api/editor/action",
    { ...request, ...(selectedModel ? { model: selectedModel } : {}) },
    { timeout: EDITOR_ACTION_TIMEOUT_MS },
  );
}
