// What to look at in an article's images before publishing. Only advice: none
// of these problems stops the author.

import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

/** Narrower images look lost in the 760px column */
const MIN_WIDTH = 400;
const LOAD_TIMEOUT_MS = 10_000;

export type ImageProblem = "broken" | "small" | "alt" | "empty";

export interface ArticleImage {
  pos: number;
  /** Empty for an image placeholder that was never filled */
  src: string;
  alt: string;
}

export function collectArticleImages(doc: ProseMirrorNode): ArticleImage[] {
  const images: ArticleImage[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "image") {
      images.push({ pos, src: node.attrs.src || "", alt: node.attrs.alt || "" });
    } else if (node.type.name === "imagePlaceholder") {
      images.push({ pos, src: "", alt: node.attrs.heading || "" });
    }
  });
  return images;
}

const isFileName = (alt: string) => /^[^\s]+\.(?:jpe?g|png|webp|gif|avif|svg)$/i.test(alt);

/** `width`: natural width, null when the image does not load, undefined when unknown. */
export function findImageProblems(image: ArticleImage, width?: number | null): ImageProblem[] {
  if (!image.src) return ["empty"];
  const problems: ImageProblem[] = [];
  if (width === null) problems.push("broken");
  const isVector = /\.svg(?:$|\?)/i.test(image.src);
  if (width && width < MIN_WIDTH && !isVector) problems.push("small");
  const alt = image.alt.trim();
  if (!alt || isFileName(alt)) problems.push("alt");
  return problems;
}

/** Loads the image in the browser to learn its real width. */
export function measureImage(src: string): Promise<number | null | undefined> {
  return new Promise((resolve) => {
    const image = new Image();
    // Slow is not the same as broken
    const timer = setTimeout(() => resolve(undefined), LOAD_TIMEOUT_MS);
    image.onload = () => {
      clearTimeout(timer);
      resolve(image.naturalWidth || undefined);
    };
    image.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    image.src = src;
  });
}
