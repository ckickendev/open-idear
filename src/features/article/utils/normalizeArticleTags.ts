export function normalizeArticleTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  const labels: string[] = [];

  for (const tag of value) {
    let label: unknown = tag;

    if (tag !== null && typeof tag === "object") {
      label = "name" in tag ? tag.name : undefined;
    }

    if (typeof label === "string" && label.trim()) {
      labels.push(label.trim());
    }
  }

  return labels;
}
