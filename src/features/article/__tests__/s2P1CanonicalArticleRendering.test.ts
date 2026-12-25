// =============================================================================
//  SPRINT 2 P1 REMEDIATION FRONTEND TEST SUITE (S2-INT-04 & S2-INT-03 PROXY)
//  src/features/article/__tests__/s2P1CanonicalArticleRendering.test.ts
//
//  Runnable directly with Node 22+:
//    node --experimental-strip-types src/features/article/__tests__/s2P1CanonicalArticleRendering.test.ts
//
//  Verifies:
//    1. `contentVersion: "blocks-v1"` with stale blocks AND newer valid TipTap HTML -> renders HTML
//       and builds TableOfContents from edited HTML headings rather than stale block IDs.
//    2. Legacy post with blocks and no HTML -> renders blocks and block-based TOC.
//    3. Legacy post with Markdown and no HTML/blocks -> renders Markdown through centralized P0 sanitizer.
//    4. Empty or invalid HTML (`""`, `"<p></p>"`, `"<p><br></p>"`, stripped `<script>`/`javascript:` HTML)
//       -> safely falls back to valid legacy blocks or Markdown.
//    5. HTML and blocks are NEVER rendered together (strict mutual exclusion in renderPlan & ArticleRenderer).
//    6. Valid TipTap tables, code blocks, images, links, inline marks, and custom NodeViews remain visible.
//    7. XSS payloads inside authoritative HTML, Markdown fallback, and blocks remain neutralized via P0 sanitizer.
//    8. Public article (`resolveCanonicalArticleContent` + `HtmlRenderer`) and Editor/Draft preview
//       (`resolvePostEditorContent` + `HtmlRenderer`) resolve content consistently, and frontend Step 3
//       `GenerateOutlineRequest` (`targetAudience: string[]`) aligns with `/api/ai/content-studio/outline`.
// =============================================================================

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  resolveCanonicalArticleContent,
  hasMeaningfulSanitizedHtml,
} from "../utils/resolveCanonicalArticleContent.ts";
import { normalizeArticleTags } from "../utils/normalizeArticleTags.ts";
import { slugifyHeading } from "../../../lib/utils/slugifyHeading.ts";
import {
  buildCanonicalTableOfContents,
  buildTableOfContents,
  buildTableOfContentsFromHtml,
} from "../utils/buildTableOfContents.ts";
import {
  buildSanitizedHtmlSegments,
  renderSanitizedParagraphBlockHtml,
  renderSanitizedInlineBlockHtml,
} from "../../../lib/security/sanitizeHtml.ts";
import {
  resolvePostEditorContent,
  hasMeaningfulRichHtml,
} from "../../editor/utils/studioHandoff.ts";
import { parseMarkdownToHtml } from "../../ai/utils/markdownParser.ts";
import type { ArticleBlock } from "../types/article.types.ts";
import type { GenerateOutlineRequest } from "../../content-studio/types/contentStudio.types.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let passed = 0;
let failed = 0;

function runTest(name: string, fn: () => void): void {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.stack || err.message : String(err);
    console.error(`  ✗ ${name}\n    ${msg}`);
    failed++;
  }
}

/**
 * Simulates the exact rendered HTML output produced by `ArticleRenderer`:
 * - When `plan.mode === "blocks"`, renders ONLY `plan.blocks`.
 * - Otherwise, renders ONLY `plan.html` through `HTMLRenderer` -> `HtmlRenderer` (`buildSanitizedHtmlSegments`).
 */
function simulateArticleRendererOutput(input: {
  contentVersion?: "html-v1" | "blocks-v1" | null;
  blocks?: ArticleBlock[] | null;
  htmlContent?: string | null;
  markdownContent?: string | null;
}): {
  branch: "blocks" | "html";
  renderedHtml: string;
  segments: ReturnType<typeof buildSanitizedHtmlSegments>;
} {
  const plan = resolveCanonicalArticleContent(input);
  if (plan.mode === "blocks" && plan.blocks && plan.blocks.length > 0) {
    const blockMarkup = plan.blocks
      .map((b) => {
        if (b.type === "heading") {
          const tag = b.level === 2 ? "h2" : "h3";
          return `<${tag} id="block-${b.id}">${renderSanitizedInlineBlockHtml(b.content)}</${tag}>`;
        }
        if (b.type === "paragraph") {
          return `<div id="block-${b.id}" class="ed-paragraph-block">${renderSanitizedParagraphBlockHtml(b.content)}</div>`;
        }
        return `<div id="block-${b.id}" data-block-type="${b.type}"></div>`;
      })
      .join("\n");
    return {
      branch: "blocks",
      renderedHtml: `<article class="article-blocks-renderer">${blockMarkup}</article>`,
      segments: [],
    };
  }

  const segments = buildSanitizedHtmlSegments(plan.html);
  const renderedHtml = segments
    .map((s) =>
      s.type === "product-embed"
        ? `<article-product-embed data-product-id="${s.productId}" data-layout="${s.layout}"></article-product-embed>`
        : s.content || ""
    )
    .join("");
  return {
    branch: "html",
    renderedHtml,
    segments,
  };
}

const STALE_INITIAL_BLOCKS: ArticleBlock[] = [
  {
    id: "stale-h1",
    type: "heading",
    level: 2,
    content: "STALE_INITIAL_AI_HEADING_DO_NOT_RENDER",
  },
  {
    id: "stale-p1",
    type: "paragraph",
    content: "STALE_INITIAL_AI_BODY_PARAGRAPH_BEFORE_HUMAN_EDIT",
  },
];

console.log("\n=========================================================================");
console.log("  SPRINT 2 P1 FRONTEND SUITE — CANONICAL ARTICLE RENDERING (S2-INT-04)");
console.log("=========================================================================\n");

runTest("normalizes object-backed article tags and ignores malformed values", () => {
  assert.deepEqual(
    normalizeArticleTags([
      " technology ",
      { _id: "tag-1", name: "Strategy" },
      42,
      null,
      { name: false },
      "",
    ]),
    ["technology", "Strategy"],
  );
});

// 1. contentVersion: "blocks-v1" with stale blocks and newer valid TipTap HTML -> render HTML
runTest("1. contentVersion: 'blocks-v1' with stale blocks and newer valid TipTap HTML renders latest HTML & HTML TOC", () => {
  const editedTiptapHtml = [
    "<h2>Human Edited Architecture Section</h2>",
    "<p>Author rewrote the lead explanation with <strong>verified benchmarks</strong>.</p>",
    "<h3>Updated Latency Breakdown</h3>",
    "<p>p99 dropped from 140ms to 19ms.</p>",
  ].join("\n");

  const plan = resolveCanonicalArticleContent({
    contentVersion: "blocks-v1",
    blocks: STALE_INITIAL_BLOCKS,
    htmlContent: editedTiptapHtml,
    markdownContent: "## STALE_MARKDOWN_HEADING",
  });

  assert.equal(plan.mode, "html");
  assert.equal(plan.source, "html");
  assert.equal(plan.blocks, null, "Stale blocks must be discarded when valid rich HTML is present");

  const output = simulateArticleRendererOutput({
    contentVersion: "blocks-v1",
    blocks: STALE_INITIAL_BLOCKS,
    htmlContent: editedTiptapHtml,
    markdownContent: "## STALE_MARKDOWN_HEADING",
  });

  assert.equal(output.branch, "html");
  assert.ok(output.renderedHtml.includes("Human Edited Architecture Section"));
  assert.ok(output.renderedHtml.includes("<strong>verified benchmarks</strong>"));
  assert.ok(
    !output.renderedHtml.includes("STALE_INITIAL_AI_HEADING_DO_NOT_RENDER"),
    "Stale initial AI blocks must never appear when newer HTML exists"
  );
  assert.ok(
    !output.renderedHtml.includes("STALE_MARKDOWN_HEADING"),
    "Stale auxiliary Markdown must never overwrite edited HTML"
  );

  // TOC aligns with the rendered HTML headings rather than stale block IDs
  const toc = buildCanonicalTableOfContents({
    contentVersion: "blocks-v1",
    blocks: STALE_INITIAL_BLOCKS,
    htmlContent: editedTiptapHtml,
  });
  assert.equal(toc.length, 2);
  assert.equal(toc[0].text, "Human Edited Architecture Section");
  assert.equal(toc[0].level, 2);
  assert.equal(toc[1].text, "Updated Latency Breakdown");
  assert.equal(toc[1].level, 3);
  assert.ok(!toc.some((item) => item.id.startsWith("block-stale")));
});

// 2. Legacy post with blocks and no HTML -> render blocks
runTest("2. Legacy post with blocks and no HTML renders structured blocks and block-based TOC", () => {
  const legacyBlocks: ArticleBlock[] = [
    { id: "b-sec-1", type: "heading", level: 2, content: "Legacy Structured Block Heading" },
    { id: "b-par-1", type: "paragraph", content: "Legacy **structured** paragraph content." },
  ];

  const plan = resolveCanonicalArticleContent({
    contentVersion: "blocks-v1",
    blocks: legacyBlocks,
    htmlContent: "",
    markdownContent: "",
  });

  assert.equal(plan.mode, "blocks");
  assert.equal(plan.source, "blocks");
  assert.equal(plan.html, "");
  assert.equal(plan.blocks?.length, 2);

  const output = simulateArticleRendererOutput({
    contentVersion: "blocks-v1",
    blocks: legacyBlocks,
    htmlContent: "",
  });

  assert.equal(output.branch, "blocks");
  assert.ok(output.renderedHtml.includes('id="block-b-sec-1"'));
  assert.ok(output.renderedHtml.includes("Legacy Structured Block Heading"));
  assert.ok(output.renderedHtml.includes("<strong>structured</strong>"));

  const toc = buildCanonicalTableOfContents({
    contentVersion: "blocks-v1",
    blocks: legacyBlocks,
    htmlContent: "",
  });
  assert.deepEqual(toc, buildTableOfContents(legacyBlocks));
});

// 3. Legacy post with Markdown and no HTML/blocks -> render Markdown through P0 safe pipeline
runTest("3. Legacy post with Markdown and no HTML/blocks renders sanitized HTML from Markdown", () => {
  const legacyMarkdown = [
    "## Legacy Markdown Deep Dive",
    "",
    "Paragraph with **bold**, *italic*, and [safe link](https://openidear.com/guide).",
    "",
    "```ts",
    "const total = items.filter((n) => n > 0).length;",
    "```",
  ].join("\n");

  const plan = resolveCanonicalArticleContent({
    contentVersion: "html-v1",
    blocks: null,
    htmlContent: "",
    markdownContent: legacyMarkdown,
  });

  assert.equal(plan.mode, "html");
  assert.equal(plan.source, "markdown");
  assert.equal(plan.blocks, null);

  const output = simulateArticleRendererOutput({
    contentVersion: "html-v1",
    blocks: [],
    htmlContent: "",
    markdownContent: legacyMarkdown,
  });

  assert.equal(output.branch, "html");
  assert.ok(output.renderedHtml.includes("Legacy Markdown Deep Dive"));
  assert.ok(output.renderedHtml.includes("<strong>bold</strong>"));
  assert.ok(output.renderedHtml.includes("<em>italic</em>"));
  assert.ok(
    output.renderedHtml.includes('href="https://openidear.com/guide"') &&
      output.renderedHtml.includes('rel="noopener noreferrer"')
  );
  assert.ok(output.renderedHtml.includes("items.filter((n) =&gt; n &gt; 0).length"));

  // Also handles legacy posts where raw Markdown was stored directly in `post.content`
  const markdownInContentPlan = resolveCanonicalArticleContent({
    contentVersion: "html-v1",
    blocks: null,
    htmlContent: "## Stored In Content Field\n\nLegacy markdown body.",
  });
  assert.equal(markdownInContentPlan.mode, "html");
  assert.equal(markdownInContentPlan.source, "markdown");
  assert.ok(markdownInContentPlan.html.includes("Stored In Content Field"));
});

// 4. Empty or invalid HTML -> safe fallback to valid legacy content
runTest("4. Empty TipTap stubs (<p></p>, <p><br></p>) or stripped invalid HTML fall back safely to legacy blocks or Markdown", () => {
  assert.equal(hasMeaningfulSanitizedHtml(""), false);
  assert.equal(hasMeaningfulSanitizedHtml("<p></p>"), false);
  assert.equal(hasMeaningfulSanitizedHtml("<p>   </p>"), false);
  assert.equal(hasMeaningfulSanitizedHtml("<p><br /></p>"), false);

  const fallbackBlocks: ArticleBlock[] = [
    { id: "fb-1", type: "paragraph", content: "Recovered from valid legacy blocks" },
  ];

  for (const emptyOrInvalidHtml of [
    "",
    "   ",
    "<p></p>",
    "<p><br></p>",
    '<script>alert("xss")</script>',
    '<img src="javascript:alert(1)">',
    '<iframe src="https://evil.example"></iframe>',
  ]) {
    const toBlocks = resolveCanonicalArticleContent({
      contentVersion: "blocks-v1",
      htmlContent: emptyOrInvalidHtml,
      blocks: fallbackBlocks,
    });
    assert.equal(
      toBlocks.mode,
      "blocks",
      `Expected fallback to blocks for htmlContent=${JSON.stringify(emptyOrInvalidHtml)}`
    );
    assert.equal(toBlocks.blocks?.[0].id, "fb-1");

    const toMarkdown = resolveCanonicalArticleContent({
      contentVersion: "html-v1",
      htmlContent: emptyOrInvalidHtml,
      blocks: [],
      markdownContent: "## Recovered From Legacy Markdown\n\nValid body.",
    });
    assert.equal(
      toMarkdown.source,
      "markdown",
      `Expected fallback to markdown for htmlContent=${JSON.stringify(emptyOrInvalidHtml)}`
    );
    assert.ok(toMarkdown.html.includes("Recovered From Legacy Markdown"));
  }
});

// Table of contents links must point at ids that exist in the article
runTest("Table of contents ids match rendered heading ids, including '&' and Vietnamese", () => {
  const html = "<h2>Part 1 &amp; 2</h2><p>a</p><h3>Đọc &quot;hiểu&quot;</h3><p>b</p>";
  const rendered = buildSanitizedHtmlSegments(html, slugifyHeading)
    .map((segment) => segment.content || "")
    .join("");
  const items = buildTableOfContentsFromHtml(html);
  assert.equal(items.length, 2);
  for (const item of items) {
    assert.ok(rendered.includes(`id="${item.id}"`), `Missing heading id ${item.id}`);
  }
});

// 5. HTML and blocks are never rendered together
runTest("5. Enforces strict mutual exclusion so HTML and blocks are never rendered together", () => {
  const rendererSource = fs.readFileSync(
    path.resolve(__dirname, "../components/ArticleRenderer.tsx"),
    "utf8"
  );
  assert.ok(
    rendererSource.includes("resolveCanonicalArticleContent("),
    "ArticleRenderer must delegate precedence resolution to resolveCanonicalArticleContent"
  );

  const cases = [
    {
      contentVersion: "blocks-v1" as const,
      htmlContent: "<p>Authoritative HTML</p>",
      blocks: STALE_INITIAL_BLOCKS,
      markdownContent: "Stale MD",
    },
    {
      contentVersion: "blocks-v1" as const,
      htmlContent: "",
      blocks: STALE_INITIAL_BLOCKS,
      markdownContent: "Legacy MD",
    },
    {
      contentVersion: "html-v1" as const,
      htmlContent: "",
      blocks: null,
      markdownContent: "## Markdown Only",
    },
  ];

  for (const c of cases) {
    const plan = resolveCanonicalArticleContent(c);
    const hasHtml = plan.html.length > 0;
    const hasBlocks = Array.isArray(plan.blocks) && plan.blocks.length > 0;
    assert.ok(
      !(hasHtml && hasBlocks),
      `Mutual exclusion violated: html and blocks were both populated for mode=${plan.mode}`
    );
  }
});

// 6. Valid TipTap tables, code blocks, images, links, formatting, and custom NodeViews remain visible
runTest("6. Preserves TipTap tables, code blocks, images, links, inline formatting, and custom NodeViews", () => {
  const richTiptapHtml = [
    "<h2>Production Checklist</h2>",
    '<p style="color: #2563eb; text-align: left">Use <strong>bold</strong>, <em>italic</em>, <u>underline</u>, <s>strike</s>, and <a href="https://docs.openidear.com">docs</a> or <a href="/post/related">related</a>.</p>',
    "<ul><li>Bullet item</li></ul>",
    '<ol start="2"><li>Numbered item</li></ol>',
    "<blockquote><p>Editorial callout quote.</p></blockquote>",
    "<table><thead><tr><th>Metric</th><th>Target</th></tr></thead><tbody><tr><td>p99</td><td>&lt; 25ms</td></tr></tbody></table>",
    '<pre><code class="language-ts" data-language="ts">function ok&lt;T&gt;(v: T): T {\n  // # hash inside code block\n  return v;\n}</code></pre>',
    '<img src="https://cdn.openidear.com/arch.webp" alt="System Diagram" data-media-id="65f000111222333444555666" width="900" height="500">',
    '<div data-type="image-placeholder" data-id="ph-9" data-heading="Production Checklist" data-visual-type="DIAGRAM"></div>',
    '<div data-type="product-embed" data-product-id="prod-77" data-layout="compact"></div>',
  ].join("\n");

  const output = simulateArticleRendererOutput({
    contentVersion: "blocks-v1",
    blocks: STALE_INITIAL_BLOCKS,
    htmlContent: richTiptapHtml,
  });

  assert.equal(output.branch, "html");
  assert.ok(output.renderedHtml.includes("<strong>bold</strong>"));
  assert.ok(output.renderedHtml.includes("<em>italic</em>"));
  assert.ok(output.renderedHtml.includes("<u>underline</u>"));
  assert.ok(output.renderedHtml.includes("<s>strike</s>"));
  assert.ok(output.renderedHtml.includes('href="https://docs.openidear.com"'));
  assert.ok(output.renderedHtml.includes('href="/post/related"'));
  assert.ok(output.renderedHtml.includes('<div class="responsive-table-wrapper"><table class="preview-table">'));
  assert.ok(output.renderedHtml.includes("<td>p99</td><td>&lt; 25ms</td>"));
  assert.ok(output.renderedHtml.includes("function ok&lt;T&gt;(v: T): T"));
  assert.ok(output.renderedHtml.includes('data-media-id="65f000111222333444555666"'));
  assert.ok(output.renderedHtml.includes('data-type="image-placeholder"'));
  assert.ok(output.renderedHtml.includes('<article-product-embed data-product-id="prod-77" data-layout="compact">'));
});

// 7. XSS payloads remain neutralized through centralized P0 sanitizer across HTML, Markdown, and Blocks
runTest("7. Neutralizes XSS payloads across authoritative HTML, Markdown fallback, and structured blocks via P0 sanitizer", () => {
  const dirtyHtmlOut = simulateArticleRendererOutput({
    contentVersion: "blocks-v1",
    blocks: STALE_INITIAL_BLOCKS,
    htmlContent:
      '<h2>Safe Heading</h2><p onclick="alert(1)">Text <a href="javascript:alert(2)">Click</a></p><script>alert(3)</script><svg onload="alert(4)"></svg><img src="data:image/svg+xml,<svg onload=alert(5)>">',
  });
  assert.equal(dirtyHtmlOut.branch, "html");
  assert.ok(dirtyHtmlOut.renderedHtml.includes("Safe Heading"));
  for (const forbidden of ["<script", "onclick", "javascript:", "<svg", "onload", "data:image"]) {
    assert.ok(
      !dirtyHtmlOut.renderedHtml.toLowerCase().includes(forbidden),
      `HTML branch must strip ${forbidden}`
    );
  }

  const dirtyMdOut = simulateArticleRendererOutput({
    contentVersion: "html-v1",
    blocks: null,
    htmlContent: "",
    markdownContent:
      '## Markdown Heading\n\n[Bad](javascript:alert(1))\n\n<script>alert(2)</script><img src=x onerror=alert(3)>',
  });
  assert.equal(dirtyMdOut.branch, "html");
  assert.ok(dirtyMdOut.renderedHtml.includes("Markdown Heading"));
  for (const forbidden of ["<script", "onerror", "javascript:"]) {
    assert.ok(
      !dirtyMdOut.renderedHtml.toLowerCase().includes(forbidden),
      `Markdown fallback branch must strip ${forbidden}`
    );
  }

  const dirtyBlocksOut = simulateArticleRendererOutput({
    contentVersion: "blocks-v1",
    htmlContent: "",
    blocks: [
      {
        id: "xss-b1",
        type: "heading",
        level: 2,
        content: 'Heading <img src=x onerror=alert(1)><script>alert(2)</script>',
      },
      {
        id: "xss-b2",
        type: "paragraph",
        content: 'Body <a href="vbscript:msgbox(1)">link</a> <iframe src="https://evil.example"></iframe>',
      },
    ],
  });
  assert.equal(dirtyBlocksOut.branch, "blocks");
  for (const forbidden of ["<script", "onerror", "vbscript:", "<iframe"]) {
    assert.ok(
      !dirtyBlocksOut.renderedHtml.toLowerCase().includes(forbidden),
      `Blocks fallback branch must strip ${forbidden}`
    );
  }
});

// 8. Public article and editor preview resolve content consistently + frontend Step 3 contract alignment
runTest("8. Public article and Editor/Draft preview resolve content consistently & Step 3 ContentBrief contract aligns", () => {
  const convertBlocksStub = (blocks: unknown[]) =>
    (blocks as Array<{ content?: string }>).map((b) => `<p>${b.content || ""}</p>`).join("\n");

  // Case A: Edited blocks-v1 post -> both Editor preview and Public reader choose authoritative HTML
  const editedPost = {
    contentVersion: "blocks-v1" as const,
    content: "<h2>Edited In TipTap</h2><p>Latest author content.</p>",
    markdown: "## Old Markdown",
    blocks: STALE_INITIAL_BLOCKS,
  };
  const editorResolvedA = resolvePostEditorContent(
    editedPost,
    parseMarkdownToHtml,
    convertBlocksStub
  );
  const publicResolvedA = resolveCanonicalArticleContent({
    contentVersion: editedPost.contentVersion,
    htmlContent: editedPost.content,
    markdownContent: editedPost.markdown,
    blocks: editedPost.blocks,
  });
  assert.equal(editorResolvedA.source, "html");
  assert.equal(publicResolvedA.source, "html");
  assert.deepEqual(
    buildSanitizedHtmlSegments(editorResolvedA.html),
    buildSanitizedHtmlSegments(publicResolvedA.html),
    "Editor LivePreviewSystem and Public ArticleRenderer must render identical sanitized HTML segments"
  );

  // Case B: Empty <p></p> stub with valid legacy blocks -> both ignore empty stub and fall back to blocks
  assert.equal(hasMeaningfulRichHtml("<p></p>"), false);
  assert.equal(hasMeaningfulRichHtml('<script>alert(1)</script>'), false);
  const legacyBlocksOnly = {
    contentVersion: "blocks-v1" as const,
    content: "<p></p>",
    markdown: "",
    blocks: [{ id: "lb-1", type: "paragraph" as const, content: "Legacy block paragraph" }],
  };
  const editorResolvedB = resolvePostEditorContent(
    legacyBlocksOnly,
    parseMarkdownToHtml,
    convertBlocksStub
  );
  const publicResolvedB = resolveCanonicalArticleContent({
    contentVersion: legacyBlocksOnly.contentVersion,
    htmlContent: legacyBlocksOnly.content,
    markdownContent: legacyBlocksOnly.markdown,
    blocks: legacyBlocksOnly.blocks,
  });
  assert.equal(editorResolvedB.source, "blocks");
  assert.equal(publicResolvedB.source, "blocks");

  // Case C: Legacy Markdown-only post -> both resolve source === "markdown"
  const legacyMarkdownOnly = {
    contentVersion: "html-v1" as const,
    content: "<p><br></p>",
    markdown: "## Legacy Markdown Title\n\nBody text.",
    blocks: [] as ArticleBlock[],
  };
  const editorResolvedC = resolvePostEditorContent(
    legacyMarkdownOnly,
    parseMarkdownToHtml,
    convertBlocksStub
  );
  const publicResolvedC = resolveCanonicalArticleContent({
    contentVersion: legacyMarkdownOnly.contentVersion,
    htmlContent: legacyMarkdownOnly.content,
    markdownContent: legacyMarkdownOnly.markdown,
    blocks: legacyMarkdownOnly.blocks,
  });
  assert.equal(editorResolvedC.source, "markdown");
  assert.equal(publicResolvedC.source, "markdown");

  // Frontend Step 3 GenerateOutlineRequest compile-time + proxy route contract verification
  const step3Request: GenerateOutlineRequest = {
    idea: {
      id: "idea-step3",
      title: "Canonical Contract Check",
      hook: "End-to-end type alignment",
      contentType: "guide",
      category: "Engineering",
      targetAudience: "Developers",
      difficulty: "intermediate",
      searchIntent: "informational",
      keywords: ["typescript"],
    },
    contentBrief: {
      targetAudience: ["Developers", "System Architects"],
      tone: "Technical",
      length: "Medium — 1,500–2,500 words",
      category: "Engineering",
      objective: "Educate",
    },
    language: "en",
  };
  assert.ok(Array.isArray(step3Request.contentBrief.targetAudience));
  assert.equal(step3Request.contentBrief.targetAudience.length, 2);

  const proxyRouteSource = fs.readFileSync(
    path.resolve(__dirname, "../../../app/api/ai/content-studio/outline/route.ts"),
    "utf8"
  );
  assert.ok(
    !proxyRouteSource.includes("z.union(["),
    "Next.js proxy /api/ai/content-studio/outline must enforce canonical string[] targetAudience without string union drift"
  );
});

console.log("\n=========================================================================");
console.log(`  SPRINT 2 P1 FRONTEND SUMMARY: ${passed}/${passed + failed} PASSED`);
console.log("=========================================================================\n");

if (failed > 0) {
  process.exit(1);
}
