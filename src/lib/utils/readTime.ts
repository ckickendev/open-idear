/** Reading time of a post card in minutes: the saved value, else 200 words a minute. */
export function getReadMinutes(post?: { readtime?: number | string; text?: string } | null): number {
  const saved = Number.parseInt(String(post?.readtime ?? ""), 10);
  if (saved > 0) return saved;
  const words = (post?.text || "").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}
