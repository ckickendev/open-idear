// =============================================================================
//  AI CONTENT STUDIO — API CLIENT
//  src/features/content-studio/api/contentStudio.api.ts
// =============================================================================

import { api } from "@/lib/api/axios";
import { createContentStudioApi } from "./contentStudioClient";

export {
  ContentStudioApiError,
  createContentStudioApi,
  sanitizeContentStudioErrorMessage,
  toContentStudioApiError,
  type ContentStudioErrorCode,
  type ContentStudioPostFn,
  type ContentStudioGetFn,
  type ContentStudioTransportResponse,
} from "./contentStudioClient";

export const contentStudioApi = createContentStudioApi(api.post, api.get);
