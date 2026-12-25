// Run: node --import ./scripts/test-resolve.mjs --experimental-strip-types src/features/content-studio/utils/plannedImages.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { injectImagePlaceholders } from "../../ai/utils/contentTransformer.ts";
import { plannedImages } from "./plannedImages.ts";

const section = (id: string, heading: string, visual?: object) =>
  ({ id, heading, purpose: "", keyPoints: [], ...(visual && { visual }) }) as never;

test("planned photos and screenshots become placeholders under their own heading", () => {
  const images = plannedImages({
    sections: [
      section("1", "Limits"),
      section("2", 'Price & "cost"', { type: "photo", query: "coin stack", description: "Coins" }),
      section("3", "Flow", { type: "diagram", description: "Drawn by the writer" }),
    ],
  });
  assert.equal(images.length, 1);
  const html = injectImagePlaceholders(
    '<h2>Limits</h2><p>price &amp; "cost" matter</p><h2>Price &amp; &quot;cost&quot;</h2><p>x</p><h2>Flow</h2>',
    images
  );
  assert.equal(html.match(/image-placeholder/g)?.length, 1);
  assert.match(html, /<h2>Price &amp; &quot;cost&quot;<\/h2>\n<div data-type="image-placeholder"[^>]*data-search-query="coin stack"/);
});
