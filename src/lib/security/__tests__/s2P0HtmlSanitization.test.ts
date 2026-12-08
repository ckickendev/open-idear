// =============================================================================
//  SPRINT 2 P0 SECURITY SUITE — HTML SANITIZATION (S2-INT-01)
//  src/lib/security/__tests__/s2P0HtmlSanitization.test.ts
//
//  Runnable directly with Node 22+:
//    node --experimental-strip-types src/lib/security/__tests__/s2P0HtmlSanitization.test.ts
//
//  Verifies actual rendered HTML outputs from the shared rendering pipelines used by:
//  - HtmlRenderer / HTMLRenderer (`buildSanitizedHtmlSegments`)
//  - ArticleRenderer (`renderSanitizedParagraphBlockHtml`, `renderSanitizedInlineBlockHtml`)
//  - VersionDiffViewer (`renderSanitizedVersionPreviewHtml`)
//  - Lightbox / External Link / CTA / Image URL guards (`sanitizeSafeUrl`)
// =============================================================================

import assert from "node:assert/strict";
import {
  sanitizeArticleHtml,
  sanitizeInlineHtml,
  sanitizeSafeUrl,
  buildSanitizedHtmlSegments,
  renderSanitizedParagraphBlockHtml,
  renderSanitizedInlineBlockHtml,
  renderSanitizedVersionPreviewHtml,
} from "../sanitizeHtml.ts";

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

function runTest(name: string, fn: () => void): void {
  try {
    fn();
    results.push({ name, passed: true });
    console.log(`  ✓ ${name}`);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, error: message });
    console.error(`  ✗ ${name}\n    ${message}`);
  }
}

function renderSegmentsToHtml(rawHtml: string): {
  combinedHtml: string;
  segments: ReturnType<typeof buildSanitizedHtmlSegments>;
} {
  const segments = buildSanitizedHtmlSegments(rawHtml);
  const combinedHtml = segments
    .filter((s) => s.type === "html")
    .map((s) => s.content || "")
    .join("");
  return { combinedHtml, segments };
}

console.log("\n=====================================================================");
console.log("  SPRINT 2 P0 SECURITY TEST SUITE — HTML SANITIZATION (S2-INT-01)");
console.log("=====================================================================\n");

// 1. <script> tags stripped
runTest("1. Strips <script> tags (inline, external src, uppercase, nested)", () => {
  const dirty =
    '<p>Safe intro</p><script>window.__xss = 1;</script><SCRIPT SRC="https://evil.example/payload.js"></SCRIPT><p>Safe outro</p>';
  const { combinedHtml } = renderSegmentsToHtml(dirty);

  assert.ok(!combinedHtml.toLowerCase().includes("<script"), "Must strip all <script> tags");
  assert.ok(!combinedHtml.includes("window.__xss"), "Must strip script body");
  assert.ok(!combinedHtml.includes("evil.example"), "Must strip external script src");
  assert.ok(combinedHtml.includes("<p>Safe intro</p>"), "Must preserve safe intro paragraph");
  assert.ok(combinedHtml.includes("<p>Safe outro</p>"), "Must preserve safe outro paragraph");
});

// 2. Event-handler attributes stripped
runTest("2. Strips inline DOM event handlers (onerror, onload, onclick, onmouseover, onfocus, ontoggle)", () => {
  const dirty = [
    '<p onclick="alert(1)" onmouseover="fetch(\'https://evil.example\')">Paragraph</p>',
    '<img src="https://cdn.openidear.com/cover.webp" alt="Cover" onerror="alert(document.cookie)" onload="alert(2)">',
    '<details open ontoggle="alert(3)"><summary onfocus="alert(4)">Details</summary>Body</details>',
  ].join("");

  const { combinedHtml } = renderSegmentsToHtml(dirty);

  for (const handler of ["onclick", "onmouseover", "onerror", "onload", "ontoggle", "onfocus"]) {
    assert.ok(
      !combinedHtml.toLowerCase().includes(handler),
      `Rendered HTML must not retain ${handler}`
    );
  }
  assert.ok(
    combinedHtml.includes('src="https://cdn.openidear.com/cover.webp"'),
    "Legitimate HTTPS image src must remain intact"
  );
  assert.ok(combinedHtml.includes("<details open"), "Legitimate <details open> must remain intact");
});

// 3. javascript: and vbscript: links stripped (including obfuscated schemes)
runTest("3. Neutralizes javascript:, vbscript:, data:, and control-char obfuscated links", () => {
  const dirty = [
    '<p><a href="javascript:alert(1)">JS Link</a></p>',
    '<p><a href="JaVaScRiPt:confirm(document.domain)">Mixed Case JS</a></p>',
    '<p><a href="java\t\nscript:alert(1)">Tab/Newline Obfuscated JS</a></p>',
    '<p><a href="vbscript:msgbox(1)">VBScript Link</a></p>',
    '<p><a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">Data URI Link</a></p>',
  ].join("");

  const { combinedHtml } = renderSegmentsToHtml(dirty);

  assert.ok(!combinedHtml.toLowerCase().includes("javascript:"), "No javascript: href may survive");
  assert.ok(!combinedHtml.toLowerCase().includes("vbscript:"), "No vbscript: href may survive");
  assert.ok(!combinedHtml.toLowerCase().includes("data:text/html"), "No data: href may survive");
  assert.ok(combinedHtml.includes("<a>JS Link</a>"), "Anchor text preserved without dangerous href");

  // Direct URL guard assertions (used by HtmlRenderer click interceptor & ArticleCTA)
  assert.equal(sanitizeSafeUrl("javascript:alert(1)", { allowHashAnchor: true }), "");
  assert.equal(sanitizeSafeUrl("  jAvAsCrIpT\t:alert(1)", { allowHashAnchor: true }), "");
  assert.equal(sanitizeSafeUrl("\u0000javascript:alert(1)", { allowHashAnchor: true }), "");
  assert.equal(sanitizeSafeUrl("vbscript:alert(1)", { allowHashAnchor: true }), "");
});

// 4. Malformed HTML payloads neutralized
runTest("4. Neutralizes malformed and mutated HTML payloads", () => {
  const malformed = [
    "<img src=x onerror=alert(1)//",
    "<<script>alert(1)//<</script>",
    "<scr<script>ipt>alert(1)</scr</script>ipt>",
    '<a href="javascript:alert(1)"<div>Unclosed tag<a>Nested</a>',
    '<img/src="https://cdn.openidear.com/ok.png"/onerror="alert(1)">',
  ].join("\n");

  const { combinedHtml } = renderSegmentsToHtml(malformed);

  assert.ok(!combinedHtml.toLowerCase().includes("<script"), "No reconstructed <script> tag allowed");
  assert.ok(!combinedHtml.toLowerCase().includes("onerror"), "No onerror allowed on malformed img");
  assert.ok(!combinedHtml.toLowerCase().includes("javascript:"), "No javascript: allowed in unclosed tags");
  assert.ok(
    !combinedHtml.includes('src="x"'),
    "Relative non-root malformed img src=x must be dropped completely"
  );
});

// 5. Dangerous image URLs blocked
runTest("5. Drops <img> tags with dangerous or protocol-relative src URLs", () => {
  const dirty = [
    '<p>Before</p>',
    '<img src="javascript:alert(1)" alt="js">',
    '<img src="data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' onload=\'alert(1)\'/>" alt="svg-data">',
    '<img src="//evil.example/steal-ip.png" alt="proto-rel">',
    '<img src="/\\evil.example/backslash.png" alt="backslash-rel">',
    '<img src="/uploads/local-diagram.webp" alt="valid-relative">',
    '<p>After</p>',
  ].join("");

  const { combinedHtml } = renderSegmentsToHtml(dirty);

  assert.ok(!combinedHtml.includes('alt="js"'), "javascript: img element must be removed");
  assert.ok(!combinedHtml.includes('alt="svg-data"'), "data:image/svg+xml img element must be removed");
  assert.ok(!combinedHtml.includes('alt="proto-rel"'), "protocol-relative // img must be removed");
  assert.ok(!combinedHtml.includes('alt="backslash-rel"'), "/\\ img must be removed");
  assert.ok(
    combinedHtml.includes('src="/uploads/local-diagram.webp"'),
    "Safe root-relative /uploads/... image must be preserved"
  );
  assert.ok(
    !combinedHtml.includes("data-unsafe-remove"),
    "Internal marker attribute must never leak into rendered output"
  );
});

// 6. SVG and MathML XSS payloads neutralized
runTest("6. Strips inline <svg> and <math> XSS vectors", () => {
  const dirty = [
    "<p>Diagram below:</p>",
    '<svg onload="alert(1)"><script>alert(2)</script><foreignObject><iframe src="javascript:alert(3)"></iframe></foreignObject></svg>',
    '<math><mtext><option><FAKEFAKE><option></option><mglyph><svg><mtext><textarea><path id="</textarea><img onerror=alert(4) src=1>"></svg></mtext></math>',
  ].join("");

  const { combinedHtml } = renderSegmentsToHtml(dirty);

  assert.ok(!combinedHtml.toLowerCase().includes("<svg"), "Inline <svg> must be stripped");
  assert.ok(!combinedHtml.toLowerCase().includes("<math"), "Inline <math> must be stripped");
  assert.ok(!combinedHtml.toLowerCase().includes("<foreignobject"), "<foreignObject> must be stripped");
  assert.ok(!combinedHtml.toLowerCase().includes("onerror"), "Nested mXSS img onerror must be stripped");
  assert.ok(!combinedHtml.toLowerCase().includes("onload"), "SVG onload must be stripped");
});

// 7. <iframe>, <object>, <embed>, <form>, <base>, <meta> stripped
runTest("7. Strips active embedded content and navigation hijacking tags (iframe, object, embed, form, base, meta)", () => {
  const dirty = [
    '<iframe src="https://evil.example/phish" onload="alert(1)"></iframe>',
    '<object data="javascript:alert(1)"></object>',
    '<embed src="https://evil.example/flash.swf">',
    '<base href="https://evil.example/">',
    '<meta http-equiv="refresh" content="0;url=https://evil.example">',
    '<form action="https://evil.example/steal"><input name="pw"><button>Login</button></form>',
    "<p>Clean article content</p>",
  ].join("");

  const { combinedHtml } = renderSegmentsToHtml(dirty);

  for (const tag of ["<iframe", "<object", "<embed", "<base", "<meta", "<form", "<input", "<button"]) {
    assert.ok(!combinedHtml.toLowerCase().includes(tag), `Tag ${tag}> must be stripped`);
  }
  assert.ok(combinedHtml.includes("<p>Clean article content</p>"));
});

// 8. CSS / style execution & UI redressing attempts blocked while safe styles survive
runTest("8. Strips dangerous CSS (expression, url(javascript:), position:fixed overlay) while keeping safe color & text-align", () => {
  const dirty = [
    '<p style="color: #2563eb; text-align: center; position: fixed; top: 0; left: 0; z-index: 999999; background-image: url(javascript:alert(1)); width: expression(alert(1))">Styled text</p>',
    '<style>body { display: none !important; }</style>',
  ].join("");

  const { combinedHtml } = renderSegmentsToHtml(dirty);

  assert.ok(!combinedHtml.toLowerCase().includes("<style"), "<style> tags must be stripped");
  assert.ok(!combinedHtml.toLowerCase().includes("position"), "position:fixed redressing must be stripped");
  assert.ok(!combinedHtml.toLowerCase().includes("z-index"), "z-index must be stripped");
  assert.ok(!combinedHtml.toLowerCase().includes("expression"), "CSS expression() must be stripped");
  assert.ok(!combinedHtml.toLowerCase().includes("background"), "CSS background url() must be stripped");
  assert.ok(combinedHtml.includes("color:#2563eb"), "Safe hex color style must be preserved");
  assert.ok(combinedHtml.includes("text-align:center"), "Safe text-align style must be preserved");
});

// 9. Legitimate TipTap formatting and custom NodeViews preserved
runTest("9. Preserves full TipTap rich text formatting, heading anchors, links, images, and custom NodeViews", () => {
  const legitimateTiptap = [
    "<h2>Architecture Overview</h2>",
    '<p>This uses <strong>bold</strong>, <em>italic</em>, <u>underline</u>, <s>strike</s>, <mark>highlight</mark>, and <code>ExecutionFacade</code>.</p>',
    "<ul><li>First item</li><li>Second item</li></ul>",
    '<ol start="3"><li>Third item</li></ol>',
    "<blockquote><p>Human approval remains mandatory.</p></blockquote>",
    '<p><a href="https://docs.openidear.com/guide" target="_blank">External Docs</a> and <a href="/post/internal-guide">Internal Guide</a> and <a href="#architecture-overview-0">Jump</a></p>',
    '<img src="https://res.cloudinary.com/openidear/image/upload/v1/diagram.webp" alt="Architecture" data-media-id="65f000111222333444555666" width="800" height="450">',
    '<div data-type="image-placeholder" data-id="ph-1" data-heading="Architecture Overview" data-visual-type="DIAGRAM" data-recommended-action="DIAGRAM"></div>',
    '<div data-type="product-embed" data-product-id="prod-99" data-contextual-label="Recommended Kit" data-layout="compact" data-embed-id="emb-1"></div>',
    '<div data-secret-leak="should-strip" onclick="alert(1)">Plain wrapper</div>',
  ].join("");

  const { combinedHtml, segments } = renderSegmentsToHtml(legitimateTiptap);

  assert.ok(
    /<h2 id="architecture-overview-0">Architecture Overview<\/h2>/.test(combinedHtml),
    "Heading must be preserved and assigned a safe anchor id"
  );
  assert.ok(combinedHtml.includes("<strong>bold</strong>"));
  assert.ok(combinedHtml.includes("<em>italic</em>"));
  assert.ok(combinedHtml.includes("<u>underline</u>"));
  assert.ok(combinedHtml.includes("<s>strike</s>"));
  assert.ok(combinedHtml.includes("<mark>highlight</mark>"));
  assert.ok(combinedHtml.includes("<code>ExecutionFacade</code>"));
  assert.ok(combinedHtml.includes('<ol start="3"><li>Third item</li></ol>'));
  assert.ok(combinedHtml.includes("<blockquote><p>Human approval remains mandatory.</p></blockquote>"));
  assert.ok(
    combinedHtml.includes('href="https://docs.openidear.com/guide"') &&
      combinedHtml.includes('rel="noopener noreferrer"'),
    "External links must retain href and enforce rel='noopener noreferrer'"
  );
  assert.ok(combinedHtml.includes('href="/post/internal-guide"'), "Root-relative internal link preserved");
  assert.ok(combinedHtml.includes('href="#architecture-overview-0"'), "Hash anchor link preserved");
  assert.ok(
    combinedHtml.includes('data-media-id="65f000111222333444555666"'),
    "TipTap Media Library data-media-id attribute preserved"
  );
  assert.ok(
    combinedHtml.includes('data-type="image-placeholder"') &&
      combinedHtml.includes('data-visual-type="DIAGRAM"'),
    "TipTap image-placeholder NodeView attributes preserved"
  );
  assert.ok(
    !combinedHtml.includes("data-secret-leak"),
    "Arbitrary data-* attributes on non-NodeView <div> must be stripped"
  );

  const productSegment = segments.find((s) => s.type === "product-embed");
  assert.ok(productSegment, "Product embed NodeView must be extracted cleanly as a product-embed segment");
  assert.equal(productSegment?.productId, "prod-99");
  assert.equal(productSegment?.layout, "compact");
  assert.equal(productSegment?.contextualLabel, "Recommended Kit");
});

// 10. Tables and code blocks preserved without mangling generics / operators
runTest("10. Preserves tables (with responsive wrapper) and <pre><code> blocks containing < and > operators", () => {
  const tableAndCode = [
    "<table><thead><tr><th colspan=\"2\">Benchmarks</th></tr></thead><tbody><tr><td>Latency</td><td>12ms</td></tr></tbody></table>",
    '<pre><code class="language-typescript" data-language="typescript">function check&lt;T&gt;(a: number, b: number): boolean {\n  return a &lt; b &amp;&amp; b &gt; 0;\n}\n// &lt;script&gt; literal inside code block</code></pre>',
  ].join("");

  const { combinedHtml } = renderSegmentsToHtml(tableAndCode);

  assert.ok(
    combinedHtml.includes('<div class="responsive-table-wrapper"><table class="preview-table">'),
    "Tables must be preserved and wrapped in .responsive-table-wrapper"
  );
  assert.ok(combinedHtml.includes('<th colspan="2">Benchmarks</th>'));
  assert.ok(combinedHtml.includes("<td>Latency</td><td>12ms</td>"));
  assert.ok(
    combinedHtml.includes('class="language-typescript"') &&
      combinedHtml.includes('data-language="typescript"'),
    "Code language metadata must be preserved"
  );
  assert.ok(
    combinedHtml.includes("check&lt;T&gt;") &&
      combinedHtml.includes("a &lt; b &amp;&amp; b &gt; 0") &&
      combinedHtml.includes("&lt;script&gt; literal inside code block"),
    "Escaped generics, comparison operators, and literal tag strings inside code blocks must remain escaped"
  );
});

// 11. ArticleRenderer block pipelines and VersionDiffViewer preview sanitization
runTest("11. Sanitizes ArticleRenderer Markdown/HTML blocks and VersionDiffViewer snapshot previews", () => {
  const maliciousParagraphMd = [
    "Read [this](javascript:alert(1))",
    "",
    "![safe](https://cdn.openidear.com/fig.png)",
    "",
    '<script>alert("block")</script><img src=x onerror=alert(2)>',
  ].join("\n");
  const renderedParagraph = renderSanitizedParagraphBlockHtml(maliciousParagraphMd);

  assert.ok(!renderedParagraph.toLowerCase().includes("<script"), "Paragraph block must strip <script>");
  assert.ok(!renderedParagraph.toLowerCase().includes("onerror"), "Paragraph block must strip onerror");
  assert.ok(!renderedParagraph.toLowerCase().includes("javascript:"), "Paragraph block must strip javascript: link");
  assert.ok(
    renderedParagraph.includes('<figure class="ed-image my-8">') &&
      renderedParagraph.includes('src="https://cdn.openidear.com/fig.png"'),
    "Paragraph block must still promote legitimate standalone Markdown images to <figure>"
  );

  const maliciousHeading = 'Section <strong>One</strong> <img src=x onerror=alert(1)><script>evil()</script>';
  const renderedHeading = renderSanitizedInlineBlockHtml(maliciousHeading);
  assert.equal(renderedHeading, "Section <strong>One</strong> ");

  const dirtyVersionHtml =
    '<h2>v1.0 Snapshot</h2><p onmouseover="alert(1)">Text</p><iframe src="https://evil.example"></iframe>';
  const renderedVersionHtml = renderSanitizedVersionPreviewHtml(dirtyVersionHtml);
  assert.equal(renderedVersionHtml, "<h2>v1.0 Snapshot</h2><p>Text</p>");

  const dirtyVersionMarkdown = "# Snapshot Heading\n\nSafe line\n\n<svg onload=alert(1)></svg>";
  const renderedVersionMd = renderSanitizedVersionPreviewHtml(dirtyVersionMarkdown);
  assert.ok(renderedVersionMd.includes("<h1>Snapshot Heading</h1>"));
  assert.ok(!renderedVersionMd.toLowerCase().includes("<svg"));
  assert.ok(!renderedVersionMd.toLowerCase().includes("onload"));
});

// 12. Idempotency
runTest("12. Guarantees sanitization idempotency across complex mixed payloads", () => {
  const mixedPayload = [
    "<h1>Idempotent Check</h1>",
    '<p style="color: #10b981; text-align: left">Valid <strong>prose</strong> with <a href="https://openidear.com">link</a>.</p>',
    "<script>alert(1)</script>",
    '<img src="https://cdn.openidear.com/hero.webp" alt="Hero" onerror="alert(2)" data-media-id="m1">',
    '<pre><code class="language-js">if (x &lt; 10 &amp;&amp; y &gt; 2) console.log("ok");</code></pre>',
    '<div data-type="image-placeholder" data-id="slot-1" data-visual-type="SEARCH_IMAGE"></div>',
  ].join("");

  const once = sanitizeArticleHtml(mixedPayload);
  const twice = sanitizeArticleHtml(once);
  assert.equal(twice, once, "sanitizeArticleHtml(sanitizeArticleHtml(x)) must equal sanitizeArticleHtml(x)");

  const inlineOnce = sanitizeInlineHtml('Hello <em>world</em> <a href="javascript:alert(1)">bad</a>');
  const inlineTwice = sanitizeInlineHtml(inlineOnce);
  assert.equal(inlineTwice, inlineOnce, "sanitizeInlineHtml must also be idempotent");
});

const passedCount = results.filter((r) => r.passed).length;
const failedCount = results.length - passedCount;

console.log("\n=====================================================================");
console.log(`  S2-INT-01 HTML SANITIZATION SUMMARY: ${passedCount}/${results.length} PASSED`);
console.log("=====================================================================\n");

if (failedCount > 0) {
  process.exit(1);
}
