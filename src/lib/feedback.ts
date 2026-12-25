/**
 * Helpers for the toast that follows a user action.
 * Show the toast itself with `toast` from "sonner".
 */

/**
 * The reason the server gave, from an axios error or from a failed `api.*` result.
 * Returns the fallback when there was no answer, so "Network Error" never reaches the user.
 */
export function getErrorMessage(source: unknown, fallback: string): string {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const failure = source as any;
  const body = failure?.response?.data;
  const reason = body?.error || body?.message;
  if (typeof reason === "string") return reason;
  if (failure?.success === false && failure.status > 0 && failure.message) {
    return failure.message;
  }
  return fallback;
}

const FLASH_KEY = "openidear:flash-toast";

/** Saves a success toast (as a translation key) to show after a full page load. */
export function flashToast(messageKey: string) {
  try {
    sessionStorage.setItem(FLASH_KEY, messageKey);
  } catch {
    // Storage is blocked: the action still worked, only the message is lost
  }
}

export function takeFlashToast(): string | null {
  try {
    const messageKey = sessionStorage.getItem(FLASH_KEY);
    sessionStorage.removeItem(FLASH_KEY);
    return messageKey;
  } catch {
    return null;
  }
}
