// Image advice before publishing, and smaller copies for the article page.

import assert from "node:assert/strict";
import { test } from "node:test";
import { findImageProblems } from "../utils/imageChecks.ts";
import { articleImageSources } from "../../../lib/images/responsiveImage.ts";
import { buildSanitizedHtmlSegments } from "../../../lib/security/sanitizeHtml.ts";

const CLOUD = "https://res.cloudinary.com/demo/image/upload";
const image = (src: string, alt = "A server rack") => ({ pos: 0, src, alt });

test("each image problem is found, and a good image has none", () => {
  assert.deepEqual(findImageProblems(image("https://x/a.png"), 1200), []);
  assert.deepEqual(findImageProblems(image("https://x/a.png"), undefined), []); // too slow to tell
  assert.deepEqual(findImageProblems(image("https://x/a.png"), null), ["broken"]);
  assert.deepEqual(findImageProblems(image("https://x/a.png", " "), 200), ["small", "alt"]);
  assert.deepEqual(findImageProblems(image("https://x/a.png", "IMG_1234.jpg"), 900), ["alt"]);
  assert.deepEqual(findImageProblems(image("https://x/icon.svg"), 24), []);
  assert.deepEqual(findImageProblems(image("", "Architecture")), ["empty"]);
});

test("copies are never wider than the original", () => {
  const widths = (natural: number) =>
    articleImageSources(`${CLOUD}/v1/a.png`, natural)!.srcSet.match(/ \d+w/g)!.map((w) => parseInt(w));
  assert.deepEqual(widths(300), [300]);
  assert.deepEqual(widths(640), [640]);
  assert.deepEqual(widths(900), [640, 900]);
  assert.deepEqual(widths(5000), [640, 1080, 1600]);
  // Unknown width: one capped copy, shown at its own size
  assert.equal(articleImageSources(`${CLOUD}/v1/a.png`)!.srcSet, `${CLOUD}/c_limit,f_auto,q_auto,w_1080/v1/a.png 1x`);
});

test("only addresses that can be resized are changed", () => {
  assert.match(articleImageSources(`${CLOUD}/e_grayscale/v1/x/a.png`, 700)!.srcSet, /upload\/e_grayscale\/c_limit,f_auto,q_auto,w_640\/v1\/x\/a\.png 640w/);
  assert.match(articleImageSources("https://images.unsplash.com/photo-1?ixid=q&w=1080", 1080)!.srcSet, /photo-1\?ixid=q&w=640&fit=max&auto=format 640w/);
  for (const src of [
    `${CLOUD}/s--abc--/v1/a.png`,
    `${CLOUD}/v1/a.gif`,
    `${CLOUD}/a.png`,
    "https://images.unsplash.com/photo-1?w=1200&h=630&fit=crop",
    "https://example.com/a.png",
    "/logo.png",
    "http://res.cloudinary.com/demo/image/upload/v1/a.png",
  ]) {
    assert.equal(articleImageSources(src, 1200), null, src);
  }
});

test("the article page gets sizes, late loading and the original for the lightbox", () => {
  const render = (html: string) => buildSanitizedHtmlSegments(html)[0].content!;
  const html = render(`<img src="${CLOUD}/v1/a.png" alt="A" width="2000" height="1000" data-size="small">`);
  assert.match(html, /<figure class="article-figure article-figure--small">/);
  assert.ok(html.includes(` src="${CLOUD}/v1/a.png"`));
  assert.ok(html.includes("380px"));
  assert.ok(html.includes('width="2000"') && html.includes('loading="lazy"'));
  assert.ok(!render('<img src="https://example.com/a.png" alt="">').includes("srcset"));
  assert.match(render('<img src="https://images.unsplash.com/p?a=1&amp;b=2" alt="">'), /srcset="[^"]*a=1&amp;b=2&amp;w=1080/);
});
