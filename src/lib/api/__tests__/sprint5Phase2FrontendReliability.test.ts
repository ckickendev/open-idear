import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { api, apiClient, getCookie } from "../axios";
import { toContentStudioApiError } from "../../../features/content-studio/api/contentStudioClient";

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
    console.error("   ", err);
  }
}

async function run() {
  console.log("\n=========================================================================");
  console.log("  SPRINT 5 PHASE 2 — FRONTEND PRODUCTION RELIABILITY VERIFICATION SUITE");
  console.log("=========================================================================\n");

  await test("1. WP5.7: apiClient configures bounded 60s default timeout", () => {
    assert.equal(apiClient.defaults.timeout, 60000);
  });

  await test("2. WP5.7: getCookie handles malformed percent-encoding safely without throwing URIError", () => {
    const origDocument = (globalThis as any).document;
    try {
      (globalThis as any).document = { cookie: "access_token=%E0%A4%A; theme=dark" };
      assert.equal(getCookie("access_token"), null);
      assert.equal(getCookie("theme"), "dark");
    } finally {
      if (origDocument === undefined) delete (globalThis as any).document;
      else (globalThis as any).document = origDocument;
    }
  });

  await test("3. WP5.7: api.{get,post,patch,put,delete} propagate status 0 on network errors (enabling NETWORK_ERROR classification)", async () => {
    const origAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = async () => {
      const err: any = new Error("Network Error");
      err.code = "ERR_NETWORK";
      throw err;
    };
    try {
      const g = await api.get("/test-offline");
      const p = await api.post("/test-offline", { a: 1 });
      const pa = await api.patch("/test-offline", { a: 1 });
      const pu = await api.put("/test-offline", { a: 1 });
      const d = await api.delete("/test-offline");

      for (const res of [g, p, pa, pu, d]) {
        assert.equal(res.success, false);
        assert.equal(res.status, 0, "Network error without HTTP response must propagate status 0");
        const classified = toContentStudioApiError(
          { status: res.status, message: res.message },
          "Fallback"
        );
        assert.equal(classified.code, "NETWORK_ERROR");
        assert.equal(classified.retryable, true);
      }
    } finally {
      apiClient.defaults.adapter = origAdapter;
    }
  });

  await test("4. WP5.7: EditorShell.tsx prefers locale-specific translation.aiContext and clears aiContext on isNewTranslation", () => {
    const editorShellPath = path.resolve(
      import.meta.dirname,
      "../../../features/editor/components/EditorShell.tsx"
    );
    const src = fs.readFileSync(editorShellPath, "utf8");
    assert.ok(
      src.includes("post.isNewTranslation") &&
        src.includes("post.translation?.aiContext || post.aiContext || null"),
      "EditorShell must isolate aiContext for new secondary translations and prefer translation.aiContext"
    );
  });

  console.log(`\n=========================================================================`);
  console.log(`  SPRINT 5 PHASE 2 FRONTEND SUMMARY: ${passed} passed, ${failed} failed`);
  console.log(`=========================================================================\n`);

  if (failed > 0) process.exit(1);
}

run();
