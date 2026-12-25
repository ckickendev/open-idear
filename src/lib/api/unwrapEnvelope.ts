import type { ApiResponse } from "./axios";

/**
 * The backend answers `{ status: "success", data: ... }` and `api.*` puts that
 * whole body in `res.data`. This lifts the inner `data` up one level.
 * Bodies without that shape are returned unchanged.
 */
export function unwrapEnvelope<T>(res: ApiResponse<unknown>): ApiResponse<T> {
  const body = res.data as { status?: unknown; data?: unknown } | null;
  if (body && typeof body === "object" && body.status === "success" && "data" in body) {
    return { ...res, data: body.data as T };
  }
  return res as ApiResponse<T>;
}
