import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getSchema } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import {
  Table,
  TableRow,
  TableHeader,
  TableCell,
} from "@tiptap/extension-table";
import { EditorState } from "@tiptap/pm/state";
import type { DOMOutputSpec, Node as PMNode } from "@tiptap/pm/model";
import { sanitizeArticleHtml } from "../../../lib/security/sanitizeHtml.ts";
import { resolveCanonicalArticleContent } from "../../article/utils/resolveCanonicalArticleContent.ts";
import {
  createContentStudioApi,
  ContentStudioApiError,
  sanitizeContentStudioErrorMessage,
} from "../../content-studio/api/contentStudioClient.ts";

function buildTableEnabledTestExtensions() {
  return [
    StarterKit,
    TextAlign.configure({
      types: ["heading", "paragraph", "tableCell", "tableHeader"],
    }),
    Table.configure({
      resizable: false,
      HTMLAttributes: { class: "tiptap-table" },
    }),
    TableRow,
    TableHeader,
    TableCell,
  ];
}

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ✗ ${name}`);
    console.error("    ", err);
  }
}

/**
 * Deterministic serializer from ProseMirror Node -> HTML using each node's real `toDOM` spec
 * (avoiding any external DOM dependency while exercising real TipTap v3 node schemas & attrs).
 */
function renderSpecToHtml(spec: DOMOutputSpec, childHtml: string): string {
  if (typeof spec === "string") {
    return spec;
  }
  if (!Array.isArray(spec)) {
    return childHtml;
  }
  const [tag, maybeAttrs, ...rest] = spec;
  let attrs: Record<string, unknown> = {};
  let childrenSpecs: unknown[] = rest;
  if (
    maybeAttrs &&
    typeof maybeAttrs === "object" &&
    !Array.isArray(maybeAttrs)
  ) {
    attrs = maybeAttrs as Record<string, unknown>;
  } else if (maybeAttrs !== undefined) {
    childrenSpecs = [maybeAttrs, ...rest];
  }

  const attrStr = Object.entries(attrs)
    .filter(([, v]) => v !== null && v !== undefined && v !== false)
    .map(([k, v]) => ` ${k}="${String(v).replace(/"/g, "&quot;")}"`)
    .join("");

  let inner = "";
  for (const child of childrenSpecs) {
    if (child === 0) {
      inner += childHtml;
    } else if (Array.isArray(child) || typeof child === "string") {
      inner += renderSpecToHtml(child as unknown as DOMOutputSpec, childHtml);
    }
  }
  return `<${tag}${attrStr}>${inner}</${tag}>`;
}

function serializePMNodeToHtml(node: PMNode): string {
  if (node.isText) {
    return (node.text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
  let childHtml = "";
  node.forEach((child) => {
    childHtml += serializePMNodeToHtml(child);
  });
  if (node.type.name === "doc") {
    return childHtml;
  }
  const toDOM = node.type.spec.toDOM;
  if (typeof toDOM === "function") {
    return renderSpecToHtml(toDOM(node), childHtml);
  }
  return childHtml;
}

const SAMPLE_IDEA = {
  id: "idea-1",
  title: "Understanding TipTap v3 Tables",
  hook: "Preserve structured technical comparisons cleanly.",
  contentType: "guide" as const,
  category: "Engineering",
  targetAudience: "Frontend Engineers",
  difficulty: "intermediate" as const,
  searchIntent: "informational" as const,
  keywords: ["TipTap", "ProseMirror", "Tables"],
};

const SAMPLE_BRIEF = {
  targetAudience: ["Frontend Engineers"],
  tone: "Technical",
  length: "Medium — 1,500–2,500 words",
  category: "Engineering",
  objective: "Explain",
};

async function run() {
  console.log("=========================================================================");
  console.log("  SPRINT 3 PHASE 0 — S2-INT-06 & S2-INT-08 FRONTEND VERIFICATION SUITE");
  console.log("=========================================================================");

  // ── Phase 0A: S2-INT-06 TipTap Table Extension ────────────────────────────

  await test("1. Editor extension bundle registers Table, TableRow, TableHeader, TableCell & TextAlign on table cells", () => {
    const extSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/features/editor/extensions/index.ts"),
      "utf8"
    );
    assert.match(extSrc, /@tiptap\/extension-table/);
    assert.match(extSrc, /Table\.configure\(/);
    assert.match(extSrc, /TableRow,/);
    assert.match(extSrc, /TableHeader,/);
    assert.match(extSrc, /TableCell,/);
    assert.match(extSrc, /"tableCell",\s*"tableHeader"/);

    const schema = getSchema(buildTableEnabledTestExtensions());

    assert.ok(schema.nodes.table, "table node must be registered in TipTap schema");
    assert.ok(schema.nodes.tableRow, "tableRow node must be registered in TipTap schema");
    assert.ok(schema.nodes.tableHeader, "tableHeader node must be registered in TipTap schema");
    assert.ok(schema.nodes.tableCell, "tableCell node must be registered in TipTap schema");

    assert.ok("colspan" in schema.nodes.tableHeader.spec.attrs!, "tableHeader must support colspan");
    assert.ok("rowspan" in schema.nodes.tableHeader.spec.attrs!, "tableHeader must support rowspan");
    assert.ok("textAlign" in schema.nodes.tableHeader.spec.attrs!, "tableHeader must support textAlign");
    assert.ok("colspan" in schema.nodes.tableCell.spec.attrs!, "tableCell must support colspan");
    assert.ok("rowspan" in schema.nodes.tableCell.spec.attrs!, "tableCell must support rowspan");
    assert.ok("textAlign" in schema.nodes.tableCell.spec.attrs!, "tableCell must support textAlign");
  });

  await test("2. TipTap table doc preserves headers, rows, cells, colspan, rowspan, alignment, and survives cell edit + reload", () => {
    const schema = getSchema(buildTableEnabledTestExtensions());

    const initialDocJson = {
      type: "doc",
      content: [
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                {
                  type: "tableHeader",
                  attrs: { colspan: 2, rowspan: 1, textAlign: "center" },
                  content: [{ type: "paragraph", content: [{ type: "text", text: "Benchmark Matrix" }] }],
                },
              ],
            },
            {
              type: "tableRow",
              content: [
                {
                  type: "tableCell",
                  attrs: { colspan: 1, rowspan: 2, textAlign: "left" },
                  content: [{ type: "paragraph", content: [{ type: "text", text: "GPU Tier" }] }],
                },
                {
                  type: "tableCell",
                  attrs: { colspan: 1, rowspan: 1, textAlign: "right" },
                  content: [{ type: "paragraph", content: [{ type: "text", text: "120 FPS" }] }],
                },
              ],
            },
            {
              type: "tableRow",
              content: [
                {
                  type: "tableCell",
                  attrs: { colspan: 1, rowspan: 1, textAlign: "right" },
                  content: [{ type: "paragraph", content: [{ type: "text", text: "90 FPS" }] }],
                },
              ],
            },
          ],
        },
      ],
    };

    const doc = schema.nodeFromJSON(initialDocJson);
    const initialHtml = serializePMNodeToHtml(doc);

    assert.match(initialHtml, /<table[^>]*>/);
    assert.match(initialHtml, /<th[^>]*colspan="2"[^>]*>/);
    assert.match(initialHtml, /<th[^>]*style="text-align: center"[^>]*>/);
    assert.match(initialHtml, /<td[^>]*rowspan="2"[^>]*>/);
    assert.match(initialHtml, /<td[^>]*style="text-align: left"[^>]*>/);
    assert.match(initialHtml, /120 FPS/);

    // Edit cell via ProseMirror EditorState transaction ("120 FPS" -> "144 FPS")
    let state = EditorState.create({ doc, schema });
    let targetPos = -1;
    state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "120 FPS") {
        targetPos = pos;
      }
    });
    assert.ok(targetPos > 0, "Expected to locate editable cell text position");
    const tr = state.tr.insertText("144 FPS", targetPos, targetPos + "120 FPS".length);
    state = state.apply(tr);

    // Reload from JSON (simulating save/reload persistence round-trip)
    const reloadedDoc = schema.nodeFromJSON(state.doc.toJSON());
    const reloadedHtml = serializePMNodeToHtml(reloadedDoc);

    assert.match(reloadedHtml, /144 FPS/);
    assert.doesNotMatch(reloadedHtml, /120 FPS/);
    assert.match(reloadedHtml, /colspan="2"/);
    assert.match(reloadedHtml, /rowspan="2"/);
    assert.match(reloadedHtml, /text-align: right/);

    // Verify compatibility with P0 sanitizer & canonical article content resolver
    const sanitized = sanitizeArticleHtml(reloadedHtml);
    assert.match(sanitized, /<table/);
    assert.match(sanitized, /colspan="2"/);
    assert.match(sanitized, /rowspan="2"/);
    assert.match(sanitized, /144 FPS/);

    const resolved = resolveCanonicalArticleContent({
      htmlContent: sanitized,
      blocks: [{ id: "b1", type: "paragraph", content: "stale legacy block" }],
      contentVersion: "blocks-v1",
    });
    assert.equal(resolved.mode, "html");
    assert.match(resolved.html, /<table/);
    assert.match(resolved.html, /144 FPS/);
  });

  await test("3. P0 HTML sanitizer preserves safe TipTap tables while neutralizing XSS payloads inside table cells", () => {
    const dirtyTable =
      '<table class="tiptap-table"><tbody><tr><th colspan="2">Safe Header</th></tr>' +
      '<tr><td style="text-align: right" onclick="alert(1)"><script>evil()</script>' +
      '<img src="x" onerror="alert(2)" />Clean Value</td>' +
      '<td><a href="javascript:alert(3)">Bad Link</a></td></tr></tbody></table>';

    const clean = sanitizeArticleHtml(dirtyTable);
    assert.match(clean, /<table/);
    assert.match(clean, /colspan="2"/);
    assert.match(clean, /text-align:right|text-align: right/);
    assert.match(clean, /Clean Value/);
    assert.doesNotMatch(clean, /<script|onclick|onerror|javascript:/i);
  });

  // ── Phase 0B: S2-INT-08 Content Studio Fake Fallbacks Removed ─────────────

  await test("4. Content Studio API returns actual server output on 200 without invoking duplicate endpoints", async () => {
    const calledUrls: string[] = [];
    const apiClient = createContentStudioApi(async <T = unknown>(url: string) => {
      calledUrls.push(url);
      if (url === "/ai/v1/content-studio/ideas") {
        return { success: true, status: 200, data: { ideas: [SAMPLE_IDEA] } as unknown as T };
      }
      if (url === "/ai/v1/content-studio/brief") {
        return { success: true, status: 200, data: { brief: SAMPLE_BRIEF } as unknown as T };
      }
      if (url === "/ai/v1/content-studio/outline") {
        return {
          success: true,
          status: 200,
          data: {
            outline: {
              title: "Server Outline",
              introduction: "Real server intro",
              sections: [{ id: "s1", heading: "Real Section", purpose: "Teach", keyPoints: ["Point A"] }],
              conclusion: "Real conclusion",
              faq: [],
            },
          } as unknown as T,
        };
      }
      return { success: true, status: 200, data: { intelligence: null } as unknown as T };
    });

    const ideasRes = await apiClient.generateIdeas({
      topic: "TipTap",
      contentGoal: "seo",
      numberOfIdeas: 5,
    });
    assert.equal(ideasRes.ideas[0].title, "Understanding TipTap v3 Tables");

    const briefRes = await apiClient.generateBrief({ idea: SAMPLE_IDEA });
    assert.deepEqual(briefRes.targetAudience, ["Frontend Engineers"]);

    const outlineRes = await apiClient.generateOutline({ idea: SAMPLE_IDEA, contentBrief: SAMPLE_BRIEF });
    assert.equal(outlineRes.title, "Server Outline");

    assert.deepEqual(calledUrls, [
      "/ai/v1/content-studio/ideas",
      "/ai/v1/content-studio/brief",
      "/ai/v1/content-studio/outline",
    ]);
  });

  await test("5. 401 and 403 throw ContentStudioApiError without mock content or duplicate retry", async () => {
    for (const [status, expectedCode] of [
      [401, "UNAUTHORIZED"],
      [403, "FORBIDDEN"],
    ] as const) {
      let calls = 0;
      const apiClient = createContentStudioApi(async <T = unknown>() => {
        calls++;
        return { success: false, status, data: null as unknown as T, message: `HTTP ${status} denied` };
      });

      await assert.rejects(
        () => apiClient.generateOutline({ idea: SAMPLE_IDEA, contentBrief: SAMPLE_BRIEF }),
        (err: unknown) => {
          assert.ok(err instanceof ContentStudioApiError);
          assert.equal(err.status, status);
          assert.equal(err.code, expectedCode);
          assert.equal(err.retryable, false);
          return true;
        }
      );
      assert.equal(calls, 1, `HTTP ${status} must not trigger duplicate fallback requests`);
    }
  });

  await test("6. 429 rate-limit and 503 service-unavailable preserve retryable semantics and never fabricate data", async () => {
    for (const [status, expectedCode] of [
      [429, "RATE_LIMITED"],
      [503, "SERVICE_UNAVAILABLE"],
    ] as const) {
      let calls = 0;
      const apiClient = createContentStudioApi(async <T = unknown>() => {
        calls++;
        return { success: false, status, data: null as unknown as T, message: `Status ${status}` };
      });

      await assert.rejects(
        () => apiClient.generateIdeas({ topic: "GPU hardware", contentGoal: "seo", numberOfIdeas: 5 }),
        (err: unknown) => {
          assert.ok(err instanceof ContentStudioApiError);
          assert.equal(err.status, status);
          assert.equal(err.code, expectedCode);
          assert.equal(err.retryable, true);
          return true;
        }
      );
      assert.equal(calls, 1, `HTTP ${status} must not silently retry or fabricate ideas`);
    }
  });

  await test("7. Network failure throws NETWORK_ERROR and never fabricates briefs, outlines, or ideas", async () => {
    const apiClient = createContentStudioApi(async <T = unknown>() => ({
      success: false,
      status: 500,
      data: null as unknown as T,
      message: "Network Error",
    }));

    for (const action of [
      () => apiClient.generateIdeas({ topic: "GPU", contentGoal: "seo", numberOfIdeas: 5 }),
      () => apiClient.generateBrief({ idea: SAMPLE_IDEA }),
      () => apiClient.generateOutline({ idea: SAMPLE_IDEA, contentBrief: SAMPLE_BRIEF }),
      () => apiClient.getContentIntelligence("GPU"),
    ]) {
      await assert.rejects(action, (err: unknown) => {
        assert.ok(err instanceof ContentStudioApiError);
        assert.equal(err.code, "NETWORK_ERROR");
        assert.equal(err.retryable, true);
        return true;
      });
    }
  });

  await test("8. Error sanitizer redacts secrets/stack traces; production Content Studio files contain zero fabricated slugs while preserving offline draft recovery", () => {
    const redacted = sanitizeContentStudioErrorMessage(
      "Upstream failed with Bearer eyJhbGciOiJIUzI1NiJ9.secret and AIzaSyD12345678901234567890 at mongodb+srv://user:pass@cluster.local/db",
      "Fallback"
    );
    assert.doesNotMatch(redacted, /eyJhbGciOiJIUzI1NiJ9|AIzaSyD|user:pass/);
    assert.match(redacted, /\[REDACTED/);

    const stackSanitized = sanitizeContentStudioErrorMessage("    at Object.<anonymous> (/app/server.js:12:4)", "Safe fallback");
    assert.equal(stackSanitized, "Safe fallback");

    const apiSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/features/content-studio/api/contentStudio.api.ts"),
      "utf8"
    );
    const hookSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/features/content-studio/hooks/useContentStudio.ts"),
      "utf8"
    );

    assert.doesNotMatch(apiSrc, /getStrategicFallback|what-is-vram|rtx-3060-vs-4060-vs-5060|gaming-cpu-guide|activating resilient client/i);
    assert.doesNotMatch(hookSrc, /Assembling robust outline-based draft fallback/i);
    // Legitimate user-authored draft offline recovery remains intact
    assert.match(hookSrc, /content_studio_draft_\$\{fallbackDraftToken\}/);
  });

  console.log("=========================================================================");
  console.log(`  SPRINT 3 PHASE 0 FRONTEND SUMMARY: ${passed}/${passed + failed} PASSED`);
  console.log("=========================================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
