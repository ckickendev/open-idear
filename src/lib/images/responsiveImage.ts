// Smaller copies of an image for smaller screens. Cloudinary, Unsplash and
// Pexels make them on request, from the URL alone. Other images stay as they are.
// No `@/` imports: the sanitizer and its Node tests use this file.

const WIDTHS = [640, 1080, 1600];

/** Widest an article image without known dimensions needs to be */
const FALLBACK_WIDTH = 1080;

export type ArticleImageSize = "small" | "medium" | null;

/** The column is 760px wide, with 1rem of space on each side on phones; sizes match styles/articleFigure.css. */
const SIZES = {
  small: "(max-width: 639px) calc(100vw - 2rem), 380px",
  medium: "(max-width: 639px) calc(100vw - 2rem), 570px",
  full: "(max-width: 800px) calc(100vw - 2rem), 760px",
};

function resizer(src: string): ((width: number) => string) | null {
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  // GIFs may be animated and SVGs scale by themselves
  if (/\.(?:gif|svg)$/i.test(url.pathname)) return null;

  if (url.hostname === "res.cloudinary.com") {
    // .../image/upload/[earlier changes/]v123/name.png - signed URLs must not change
    const parts = src.match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.*?)(v\d+\/.+)$/);
    if (!parts || /(?:^|\/)s--/.test(parts[2])) return null;
    return (width) => `${parts[1]}${parts[2]}c_limit,f_auto,q_auto,w_${width}/${parts[3]}`;
  }

  if (url.hostname === "images.unsplash.com" || url.hostname === "images.pexels.com") {
    // A set height means a fixed crop; changing the width would alter the picture
    if (url.searchParams.has("h")) return null;
    return (width) => {
      const next = new URL(url);
      next.searchParams.set("w", String(width));
      if (url.hostname === "images.unsplash.com") {
        next.searchParams.set("fit", "max");
        next.searchParams.set("auto", "format");
      } else {
        next.searchParams.set("auto", "compress");
      }
      return next.href;
    };
  }
  return null;
}

/**
 * `srcSet` and `sizes` for an image in the article text. Without the real width,
 * `w` descriptors would stretch small images, so those get one capped copy.
 */
export function articleImageSources(
  src: string,
  naturalWidth?: number,
  size: ArticleImageSize = null,
): { srcSet: string; sizes?: string } | null {
  const resize = resizer(src);
  if (!resize) return null;
  if (!naturalWidth || !(naturalWidth > 0)) return { srcSet: `${resize(FALLBACK_WIDTH)} 1x` };

  const largest = Math.min(Math.round(naturalWidth), WIDTHS[WIDTHS.length - 1]);
  const widths = [...WIDTHS.filter((width) => width < largest), largest];
  return {
    srcSet: widths.map((width) => `${resize(width)} ${width}w`).join(", "),
    sizes: SIZES[size ?? "full"],
  };
}

/** For images whose size on the page is set by CSS, such as covers. */
export function fixedBoxSources(src: string, sizes: string): { srcSet: string; sizes: string } | null {
  const resize = resizer(src);
  return resize && { srcSet: WIDTHS.map((width) => `${resize(width)} ${width}w`).join(", "), sizes };
}
