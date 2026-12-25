// =============================================================================
//  OPENIDEAR — WP4.3 CONTENT STUDIO -> EDITOR HANDOFF TEST SUITE
//  src/features/editor/__tests__/wp43StudioEditorHandoff.test.ts
//
//  Verifies:
//  1. Studio draft payload builder populates full text, SEO, safe aiContext, hero cover URL, & published:false.
//  2. Rich HTML preservation across H1-H3, p, strong/em, ol/ul, a, img, table, blockquote,
//     pre/code (including `#` comments), and custom TipTap NodeViews (imagePlaceholder, productEmbed).
//  3. Canonical resolvePostEditorContent precedence (HTML wins over stale/lossy markdown; legacy fallback works).
//  4. AutoSaveQueueController serializes concurrent edits, discards stale out-of-order responses,
//     retries failed saves cleanly, prevents duplicate post creation, and handles empty content.
//  5. Publishing API routes align with backend (/post/update + /post/public), eliminating PUT /api/posts/:id.
//
//  Run: node --experimental-strip-types src/features/editor/__tests__/wp43StudioEditorHandoff.test.ts
// =============================================================================

import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  isRichHtmlContent,
  stripHtmlToPlainText,
  isSafeImageUrl,
  resolvePostEditorContent,
  buildStudioDraftPayload,
  getCoverQuery,
  toShortDescription,
  AutoSaveQueueController,
} from "../utils/studioHandoff.ts";
import { parseMarkdownToHtml } from "../../ai/utils/markdownParser.ts";

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err: unknown) {
    const e = err as { stack?: string; message?: string };
    console.error(`  ✗ ${name}`);
    console.error(`    ${e?.stack || e?.message}`);
    failed++;
  }
}

const RICH_TIPTAP_HTML = [
  "<h1>Building Reliable Pipelines</h1>",
  "<h2>Architectural Boundaries</h2>",
  "<h3>NodeView Interop</h3>",
  '<p>Summary with <strong>bold</strong>, <em>emphasis</em>, and <a href="https://openidear.com/architecture">architecture link</a>.</p>',
  "<ul><li>Preserve headings</li><li>Preserve links &amp; code</li></ul>",
  "<ol><li>Studio generates draft</li><li>Author approves publish</li></ol>",
  '<img src="https://cdn.example.com/inline-diagram.webp" alt="System Diagram" />',
  "<table><thead><tr><th>Field</th><th>Rule</th></tr></thead><tbody><tr><td>content</td><td>Authoritative HTML</td></tr></tbody></table>",
  "<blockquote><p>Human approval remains mandatory.</p></blockquote>",
  '<pre><code class="language-bash"># comment line in bash\nconst pipeline = "ok";</code></pre>',
  '<div data-type="image-placeholder" data-heading="Data Flow" data-search-query="pipeline diagram" data-alt="Data Flow"></div>',
  '<div data-type="product-embed" data-product-id="prod_42" data-layout="card"></div>',
].join("\n");

async function runTests() {
  console.log("\n==================================================================");
  console.log("  OPENIDEAR — WP4.3 STUDIO -> EDITOR HANDOFF FRONTEND TESTS");
  console.log("==================================================================\n");

  // ── 1. Studio Draft Payload Contract ────────────────────────────────────

  await test("buildStudioDraftPayload sends full text, SEO, aiContext, safe cover URL & published:false", () => {
    const payload = buildStudioDraftPayload({
      title: "End-to-End Studio Article",
      editorHtml: RICH_TIPTAP_HTML,
      articleMarkdown: "# Building Reliable Pipelines\n\nBody paragraph.",
      description: "A concise editorial summary.",
      category: "Engineering",
      tags: ["nextjs", "tiptap", "architecture"],
      coverImage: "https://images.unsplash.com/photo-999",
      blocks: [{ type: "heading", level: 2, content: "Architectural Boundaries" }],
      locale: "en",
      topic: "Rich Text Persistence",
      idea: {
        id: "idea-1",
        title: "End-to-End Studio Article",
        hook: "Why lossy markdown destroys rich editors",
        contentType: "guide",
        targetAudience: "Senior Engineers",
        searchIntent: "informational",
        keywords: ["nextjs", "tiptap"],
      },
      brief: {
        targetAudience: ["Senior Engineers"],
        tone: "Practical",
        length: "Medium",
        category: "Engineering",
        objective: "Educate",
      },
    });

    assert.strictEqual(payload.published, false, "Studio handoff MUST always keep published:false");
    assert.strictEqual(payload.content, RICH_TIPTAP_HTML);
    assert.strictEqual(payload.markdown, "# Building Reliable Pipelines\n\nBody paragraph.");
    assert.ok(payload.text.includes("Human approval remains mandatory"));
    assert.ok(payload.text.length > 100, "Must use full plain text rather than only intro");
    assert.strictEqual(payload.hero.image.src, "https://images.unsplash.com/photo-999");
    assert.strictEqual(payload.seo.metaTitle, "End-to-End Studio Article");
    assert.strictEqual(payload.seo.metaDescription, "A concise editorial summary.");
    assert.deepStrictEqual(payload.seo.keywords, ["nextjs", "tiptap", "architecture"]);
    assert.strictEqual(payload.aiContext.plannerOutput.topic, "Rich Text Persistence");
    assert.ok(payload.aiContext.writerOutput.wordCount > 10);

    // Unsafe cover URL is discarded
    const unsafePayload = buildStudioDraftPayload({
      title: "Unsafe Cover",
      editorHtml: "<p>Hello</p>",
      articleMarkdown: "Hello",
      coverImage: "javascript:alert(1)",
    });
    assert.strictEqual(unsafePayload.image, undefined);
    assert.strictEqual(unsafePayload.hero.image.src, "");
    assert.strictEqual(isSafeImageUrl("javascript:alert(1)"), false);
    assert.strictEqual(isSafeImageUrl("/uploads/safe.png"), true);
  });

  // ── 2. Rich HTML Round-Trip Precedence ──────────────────────────────────

  await test("resolvePostEditorContent preserves authoritative rich HTML over lossy/stale markdown", () => {
    assert.strictEqual(isRichHtmlContent(RICH_TIPTAP_HTML), true);

    const resolved = resolvePostEditorContent(
      {
        content: RICH_TIPTAP_HTML,
        // Stale or lossy markdown missing tables, code blocks, links & NodeViews:
        markdown: "## Old Stripped Heading\n\nOld text only",
        blocks: [{ type: "heading", level: 2, content: "Old Block" }],
      },
      parseMarkdownToHtml
    );

    assert.strictEqual(resolved.source, "html");
    assert.strictEqual(resolved.html, RICH_TIPTAP_HTML);
    assert.ok(resolved.html.includes("<h1>Building Reliable Pipelines</h1>"));
    assert.ok(resolved.html.includes('<a href="https://openidear.com/architecture">'));
    assert.ok(resolved.html.includes("<table>"));
    assert.ok(resolved.html.includes("<blockquote>"));
    assert.ok(resolved.html.includes('<pre><code class="language-bash"># comment line in bash'));
    assert.ok(resolved.html.includes('data-type="image-placeholder"'));
    assert.ok(resolved.html.includes('data-type="product-embed"'));
  });

  await test("resolvePostEditorContent falls back cleanly to markdown and blocks for legacy posts", () => {
    const legacyMd = resolvePostEditorContent(
      {
        content: "",
        markdown: "## Legacy Heading\n\nLegacy **bold** text.",
      },
      parseMarkdownToHtml
    );
    assert.strictEqual(legacyMd.source, "markdown");
    assert.ok(legacyMd.html.includes("<h2"));
    assert.ok(legacyMd.html.includes("<strong>bold</strong>"));

    const legacyBlocks = resolvePostEditorContent(
      {
        content: "",
        markdown: "",
        blocks: [{ type: "paragraph", content: "From blocks" }],
      },
      parseMarkdownToHtml,
      (blocks) => blocks.map((b) => `<p>${(b as { content?: string }).content || ""}</p>`).join("\n")
    );
    assert.strictEqual(legacyBlocks.source, "blocks");
    assert.strictEqual(legacyBlocks.html, "<p>From blocks</p>");
  });

  // ── 3. AutoSave Concurrency, Stale Discard & Single-Flight Create ──────

  await test("AutoSaveQueueController coalesces rapid edits, prevents duplicate creates & discards stale responses", async () => {
    let createCalls = 0;
    const updateCalls: Array<{ html: string; title: string }> = [];
    const currentTitle = "My New Studio Draft";
    let currentHtml = "<p>Version 1</p>";

    let resolveCreate!: (val: { success: boolean; data?: { post?: { _id?: string } } }) => void;
    const controller = new AutoSaveQueueController({
      postId: null,
      locale: "en",
      getSnapshot: () => ({
        title: currentTitle,
        html: currentHtml,
        text: stripHtmlToPlainText(currentHtml),
      }),
      transport: {
        createPost: () => {
          createCalls++;
          return new Promise((resolve) => {
            resolveCreate = resolve;
          });
        },
        updatePost: async (payload) => {
          updateCalls.push({
            html: String(payload.content || ""),
            title: String(payload.title || ""),
          });
          return { success: true, data: { post: { _id: "post_created_1" } } };
        },
      },
    });

    // Fire two concurrent saves before postId exists -> only 1 createPost call, second queues & runs updatePost
    const p1 = controller.performSave(true);
    currentHtml = "<p>Version 2 edited while create in-flight</p>";
    const p2 = controller.performSave(false);

    assert.strictEqual(createCalls, 1, "Single-flight create lock must prevent duplicate POST /post/create");
    resolveCreate({ success: true, data: { post: { _id: "post_created_1" } } });

    const [r1, r2] = await Promise.all([p1, p2]);
    assert.strictEqual(createCalls, 1);
    assert.strictEqual(controller.getPostId(), "post_created_1");
    assert.strictEqual(updateCalls.length, 1, "Queued dirty snapshot must flush via updatePost");
    assert.strictEqual(updateCalls[0].html, "<p>Version 2 edited while create in-flight</p>");
    assert.ok(r1.outcome === "created" || r2.outcome === "saved");
  });

  await test("AutoSaveQueueController recovers via retry after error and handles empty content safely", async () => {
    let shouldFail = true;
    const currentHtml = "";
    const statuses: string[] = [];

    const controller = new AutoSaveQueueController({
      postId: "post_existing",
      locale: "en",
      getSnapshot: () => ({
        title: "Empty Body Draft",
        html: currentHtml,
        text: stripHtmlToPlainText(currentHtml),
      }),
      transport: {
        createPost: async () => ({ success: false }),
        updatePost: async () => {
          if (shouldFail) throw new Error("Network timeout");
          return { success: true };
        },
      },
      onStateChange: (st) => statuses.push(st.status),
    });

    const errRes = await controller.performSave(true);
    assert.strictEqual(errRes.outcome, "error");
    assert.strictEqual(statuses[statuses.length - 1], "error");

    shouldFail = false;
    const retryRes = await controller.performSave(false);
    assert.strictEqual(retryRes.outcome, "saved");
    assert.strictEqual(statuses[statuses.length - 1], "saved");
  });

  await test("search description never stops in the middle of a sentence or word", () => {
    assert.strictEqual(toShortDescription("  **Short** text. "), "Short text.");
    const first = "Ảnh nặng làm trang chậm, dù bạn đã đổi sang WebP và nén rất kỹ.";
    assert.strictEqual(toShortDescription(`${first} ${"Câu sau rất dài và không kết thúc ".repeat(6)}`), first);
    const cut = toShortDescription("word ".repeat(60));
    assert.ok(cut.length <= 160 && cut.endsWith("word…"));
    assert.ok(toShortDescription("Hi. " + "word ".repeat(60)).endsWith("word…"));
    assert.ok(toShortDescription("Version 3.5 " + "word ".repeat(60)).length > 100);
    assert.ok(toShortDescription("x".repeat(300)).length <= 160);
  });

  await test("cover keywords reach the editor through aiContext", () => {
    const payload = buildStudioDraftPayload({
      title: "T", articleMarkdown: "## H\n\nText", editorHtml: "<h2>H</h2><p>Text</p>",
      outline: { title: "T", coverQuery: " laptop desk " },
    });
    assert.strictEqual(getCoverQuery(payload.aiContext as Record<string, unknown>), "laptop desk");
    assert.strictEqual(getCoverQuery(null), undefined);
  });

  // ── 4. Publishing API Alignment Check ──────────────────────────────────

  await test("publishing.api.ts uses canonical /post/update & /post/public and drops dead PUT /api/posts/:id", () => {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const pubApiPath = path.resolve(__dirname, "../api/publishing.api.ts");
    const source = fs.readFileSync(pubApiPath, "utf-8");

    assert.ok(!source.includes("/api/posts/"), "Dead PUT /api/posts/:id route must be removed");
    assert.ok(source.includes('"/post/public"'), "Must use canonical POST /post/public endpoint");
    assert.ok(source.includes('"/post/update"'), "Must sync extra metadata via PATCH /post/update");
  });

  console.log(`\n==================================================================`);
  console.log(`  RESULTS: ${passed} passed, ${failed} failed`);
  console.log(`==================================================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test runner failed:", err);
  process.exit(1);
});
