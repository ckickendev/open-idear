// Draws Mermaid code as a picture. Used by the article page, the preview, the
// editor and the AI diagram panel.
//
// The result is an SVG data URL for an <img>: scripts and outside files inside an
// SVG do not run there, and article styles cannot break the drawing.

export interface DiagramPicture {
  readonly src: string;
  readonly width: number;
  readonly height: number;
  /** Text found in the drawing, for readers who cannot see it */
  readonly labels: string;
}

const MAX_CACHED = 60;
const cache = new Map<string, Promise<DiagramPicture>>();
let queue: Promise<unknown> = Promise.resolve();
let nextId = 0;

export function isMermaidLanguage(language: string | null | undefined): boolean {
  return (language ?? "").trim().toLowerCase() === "mermaid";
}

async function draw(code: string, isDark: boolean): Promise<DiagramPicture> {
  // The bundler drops the import below from the server build, which never draws
  if (typeof window === "undefined") throw new Error("Diagrams are drawn in the browser");
  const { default: mermaid } = await import("mermaid");
  // Settings are global in Mermaid, so drawings run one at a time (see `queue`)
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    theme: isDark ? "dark" : "default",
    fontFamily: "Arial, Helvetica, sans-serif",
    // Plain SVG text: HTML labels do not show reliably inside an <img>
    htmlLabels: false,
    flowchart: { htmlLabels: false },
  });
  const { svg } = await mermaid.render(`oi-diagram-${nextId++}`, code);

  const element = new DOMParser().parseFromString(svg, "text/html").querySelector("svg");
  if (!element) throw new Error("Mermaid returned no drawing");
  const [, , width, height] = (element.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
  if (!(width > 0) || !(height > 0)) throw new Error("Mermaid returned an empty drawing");

  element.setAttribute("width", String(Math.ceil(width)));
  element.setAttribute("height", String(Math.ceil(height)));
  element.style.maxWidth = "";
  element.style.backgroundColor = isDark ? "#1f2020" : "#ffffff";

  const labels = [...new Set(
    Array.from(element.querySelectorAll("text"), (node) => (node.textContent ?? "").replace(/\s+/g, " ").trim()),
  )].filter(Boolean).join(", ").slice(0, 300);

  return {
    src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(element))}`,
    width: Math.ceil(width),
    height: Math.ceil(height),
    labels,
  };
}

/** Rejects when the code has a mistake; callers then keep showing the code. */
export function renderMermaid(code: string, isDark: boolean): Promise<DiagramPicture> {
  const source = code.trim();
  if (!source) return Promise.reject(new Error("Empty diagram"));

  const key = `${isDark ? "dark" : "light"}:${source}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const picture = queue.then(() => draw(source, isDark));
  queue = picture.catch(() => undefined);
  cache.set(key, picture);
  picture.catch(() => cache.delete(key));
  if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value!);
  return picture;
}

/** Figure element for places that are not drawn by React. */
export function createDiagramFigure(picture: DiagramPicture, label: string): HTMLElement {
  const figure = document.createElement("figure");
  figure.className = "article-diagram";
  const img = document.createElement("img");
  img.src = picture.src;
  img.width = picture.width;
  img.height = picture.height;
  img.alt = picture.labels ? `${label}: ${picture.labels}` : label;
  figure.append(img);
  return figure;
}

export function isPageDark(): boolean {
  return document.documentElement.classList.contains("dark");
}

/** Calls back when the site switches between light and dark. */
export function onPageThemeChange(callback: () => void): () => void {
  let wasDark = isPageDark();
  const observer = new MutationObserver(() => {
    if (isPageDark() === wasDark) return;
    wasDark = !wasDark;
    callback();
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}
