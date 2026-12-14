import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildStudioDraftPayload,
  resolvePostEditorContent,
  AutoSaveQueueController,
} from "../utils/studioHandoff.ts";
import {
  buildSprint4ReviewViewModel,
  CANONICAL_FACT_CHECK_CLASSIFICATIONS,
  AEO_ADVISORY_FACTUAL_DISCLAIMER,
} from "../utils/sprint4ReviewModel.ts";
import {
  createContentStudioApi,
  ContentStudioApiError,
} from "../../content-studio/api/contentStudioClient.ts";
import type {
  Sprint4ResearchReport,
  Sprint4FactCheckReport,
  Sprint4AEOReport,
} from "../../article/types/article.types.ts";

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

const SAMPLE_RESEARCH_REPORT: Sprint4ResearchReport = {
  schemaVersion: 1,
  researchId: "res_pg16_001",
  query: "PostgreSQL 16 logical replication sequence sync",
  topic: "PostgreSQL 16 Logical Replication",
  locale: "en",
  generatedAt: "2026-12-14T10:00:00.000Z",
  retrievedAt: "2026-12-14T10:00:00.000Z",
  status: "completed",
  sources: [
    {
      sourceId: "src_1",
      url: "https://www.postgresql.org/docs/16/logical-replication.html",
      canonicalUrl: "https://www.postgresql.org/docs/16/logical-replication.html",
      title: "PostgreSQL 16: Logical Replication",
      publisher: "PostgreSQL Global Development Group",
      domain: "postgresql.org",
      retrievedAt: "2026-12-14T10:00:00.000Z",
      retrievalStatus: "retrieved",
      snippet: "Sequence data is not replicated in PostgreSQL 16 logical replication.",
      extractedContent:
        "Logical replication uses pgoutput logical decoding slots. Sequence data is not replicated automatically.",
    },
    {
      sourceId: "src_2",
      url: "https://unreachable.example.org/benchmarks",
      canonicalUrl: "https://unreachable.example.org/benchmarks",
      title: "Benchmark Mirror",
      publisher: "unreachable.example.org",
      domain: "unreachable.example.org",
      retrievedAt: "2026-12-14T10:00:01.000Z",
      retrievalStatus: "failed",
      snippet: "",
    },
  ],
  findings: [
    {
      findingId: "fnd_1",
      statement: "Sequence data is not replicated automatically in PostgreSQL 16.",
      classification: "supported",
      sourceIds: ["src_1"],
      evidenceSummary: "Stated directly in PostgreSQL 16 section 31.6.",
      evidenceSnippet: "Sequence data is not replicated in PostgreSQL 16 logical replication.",
    },
  ],
  limitations: ["1 secondary benchmark URL failed retrieval (HTTP 503)."],
};

const SAMPLE_FACT_CHECK_REPORT_ALL_5: Sprint4FactCheckReport = {
  schemaVersion: 1,
  factCheckId: "fc_pg16_001",
  generatedAt: "2026-12-14T10:01:00.000Z",
  researchId: "res_pg16_001",
  status: "issues_found",
  reviewRequired: true,
  additionalResearchRequired: true,
  counts: {
    total: 5,
    supported: 1,
    contradicted: 1,
    insufficient_evidence: 1,
    conflicting: 1,
    not_verifiable: 1,
  },
  claims: [
    {
      claimId: "clm_1",
      claimText: "PostgreSQL 16 logical replication uses pgoutput decoding slots.",
      category: "technical_spec",
      classification: "supported",
      sourceIds: ["src_1"],
      evidenceExplanation: "Confirmed in official PostgreSQL 16 documentation.",
      uncertaintyNote: "Applies to built-in logical replication.",
      sectionHeading: "WAL Decoding",
    },
    {
      claimId: "clm_2",
      claimText: "PostgreSQL 16 replicates sequence values automatically out of the box.",
      category: "technical_spec",
      classification: "contradicted",
      sourceIds: ["src_1"],
      evidenceExplanation: "PostgreSQL 16 docs explicitly state sequence data is NOT replicated.",
      uncertaintyNote: "Direct contradiction with src_1.",
      sectionHeading: "Safe Cutover Checklist",
      revisionSuggestion: "State that sequence values must be synchronized manually before cutover.",
    },
    {
      claimId: "clm_3",
      claimText: "Logical decoding reduces NVMe write amplification by 63%.",
      category: "quantitative",
      classification: "insufficient_evidence",
      sourceIds: [],
      evidenceExplanation: "No retrieved source discusses NVMe write amplification percentages.",
      uncertaintyNote: "Unverified quantitative claim.",
      revisionSuggestion: "Remove the 63% NVMe claim or cite a verified benchmark.",
    },
    {
      claimId: "clm_4",
      claimText: "Initial table synchronization saturates network bandwidth on 10GbE links.",
      category: "comparative_causal",
      classification: "conflicting",
      sourceIds: ["src_1"],
      evidenceExplanation: "Depends on max_sync_workers_per_subscription configuration.",
      uncertaintyNote: "Sources report different bottlenecks depending on worker count.",
      revisionSuggestion: "Clarify throughput depends on max_sync_workers_per_subscription.",
    },
    {
      claimId: "clm_5",
      claimText: "Most engineering teams prefer weekend cutover windows.",
      category: "verifiable_statement",
      classification: "not_verifiable",
      sourceIds: [],
      evidenceExplanation: "Industry preference generalization not objectively verifiable from docs.",
      uncertaintyNote: "Editorial observation.",
    },
  ],
  warnings: ["Checked strictly against retrieved WP6.2 ResearchReport sources."],
  recommendations: ["Verify or remove unverified quantitative NVMe benchmark claims."],
};

const SAMPLE_AEO_REPORT: Sprint4AEOReport = {
  schemaVersion: 1,
  aeoId: "aeo_pg16_001",
  generatedAt: "2026-12-14T10:02:00.000Z",
  overallScore: 78,
  disclaimer:
    "Heuristic editorial score. It does not predict search ranking or the likelihood of AI answer-engine citation.",
  scoreBreakdown: [
    {
      dimension: "direct_answer",
      weight: 20,
      assessed: true,
      score: 88,
      points: 17.6,
      rule: "Opening lead answers core question within first 120 words.",
      deductions: [],
      note: "Opening paragraph directly answers how logical replication cutover works.",
    },
    {
      dimension: "question_coverage",
      weight: 15,
      assessed: true,
      score: 82,
      points: 12.3,
      rule: "Covers outline FAQ questions clearly.",
      deductions: [],
    },
    {
      dimension: "structure",
      weight: 15,
      assessed: true,
      score: 90,
      points: 13.5,
      rule: "Descriptive H2/H3 hierarchy.",
      deductions: [],
    },
    {
      dimension: "entity_clarity",
      weight: 15,
      assessed: true,
      score: 80,
      points: 12,
      rule: "Defines technical acronyms on first use.",
      deductions: [],
    },
    {
      dimension: "citation_readiness",
      weight: 15,
      assessed: false, // Simulate unassessed dimension when FactCheck was skipped
      score: null,
      points: 0,
      rule: "Evaluated only when ResearchReport or FactCheckReport is provided.",
      deductions: [],
      note: "Fact-Check report was not provided for this AEO-only run.",
    },
    {
      dimension: "faq_usefulness",
      weight: 10,
      assessed: true,
      score: 85,
      points: 8.5,
      rule: "Concise non-duplicative FAQ answers.",
      deductions: [],
    },
    {
      dimension: "metadata_readiness",
      weight: 10,
      assessed: true,
      score: 75,
      points: 7.5,
      rule: "Title, meta description, and Schema.org eligibility.",
      deductions: [],
    },
  ],
  strengths: ["Clear direct answer in opening paragraph."],
  issues: [
    {
      issueId: "aeo_issue_1",
      category: "citation",
      kind: "quality",
      severity: "critical",
      explanation: "Contradicted claim clm_2 must be resolved editorially before publishing.",
      location: "Safe Cutover Checklist",
      suggestedImprovement: "Verify sequence replication statement against PostgreSQL 16 docs.",
      relatedClaimId: "clm_2",
    },
  ],
  citationReadiness: {
    evidenceContext: "full",
    supportedClaims: 1,
    insufficientEvidenceClaims: 1,
    notVerifiableClaims: 1,
    conflictingClaims: 1,
    contradictedClaims: 1,
    visibleCitationMarkers: 1,
    note: "1 contradicted claim requires mandatory human review before publication.",
  },
  schemaRecommendations: [
    {
      schemaType: "TechArticle",
      recommended: true,
      reason: "Technical engineering guide.",
      requirements: ["Resolve contradicted claim clm_2 before publishing."],
    },
  ],
  revisionSuggestions: [
    {
      revisionId: "aeo_rev_1",
      issueId: "aeo_issue_1",
      priority: "high",
      affectedSection: "Safe Cutover Checklist",
      suggestedChange: "Add explicit `SELECT setval(...)` sequence sync step before switchover.",
      expectedImprovement: "Prevents contradicted sequence guidance in answer-engine summaries.",
      evidenceRequirement: "Verify against PostgreSQL 16 documentation (src_1).",
    },
  ],
  limitations: ["Deterministic heuristic analysis only."],
};

async function run() {
  console.log("\n=========================================================================");
  console.log("  SPRINT 4 FRONTEND SUITE — STUDIO HANDOFF, AUTOSAVE & ADVISORY REVIEW");
  console.log("=========================================================================\n");

  await test("1. contentStudioClient.generateArticlePipeline calls /ai/v1/content-studio/generate, preserves all Sprint 4 reports, enforces published:false, and rejects errors without fake fallbacks", async () => {
    let capturedUrl = "";
    let capturedBody: any = null;

    const api = createContentStudioApi(async (url, data) => {
      capturedUrl = url;
      capturedBody = data;
      return {
        success: true,
        status: 200,
        data: {
          status: "success",
          jobId: "675000000000000000000101",
          isReplayed: false,
          data: {
            outline: {
              title: "PostgreSQL 16 Logical Replication",
              introduction: "Intro",
              sections: [{ id: "s1", heading: "WAL Decoding", purpose: "Explain WAL", keyPoints: ["pgoutput"] }],
              conclusion: "Conclusion",
            },
            markdown: "## WAL Decoding\n\nPostgreSQL 16 logical replication uses pgoutput slots for row-level streaming.",
            html: "<h2>WAL Decoding</h2><p>PostgreSQL 16 logical replication uses <code>pgoutput</code> slots for row-level streaming.</p>",
            blocks: [{ id: "b1", type: "heading", level: 2, content: "WAL Decoding" }],
            title: "PostgreSQL 16 Logical Replication",
            slug: "postgresql-16-logical-replication",
            wordCount: 120,
            estimatedReadingTime: 1,
            researchReport: SAMPLE_RESEARCH_REPORT,
            factCheckReport: SAMPLE_FACT_CHECK_REPORT_ALL_5,
            aeoReport: SAMPLE_AEO_REPORT,
            reviewRequired: true,
            published: false,
            requiresHumanApproval: true,
          },
        } as any,
      };
    });

    const res = await api.generateArticlePipeline({
      idea: {
        id: "idea-1",
        title: "PostgreSQL 16 Logical Replication",
        hook: "Zero-downtime upgrades",
        contentType: "guide",
        category: "Databases",
        targetAudience: "Backend Engineers",
        difficulty: "advanced",
        searchIntent: "informational",
        keywords: ["PostgreSQL"],
      },
      contentBrief: {
        targetAudience: ["Backend Engineers"],
        tone: "Technical",
        length: "Medium — 1,500–2,500 words",
        category: "Databases",
        objective: "Educate",
      },
      enableResearch: true,
      enableFactCheck: true,
      enableAEO: true,
      language: "en",
    });

    assert.equal(capturedUrl, "/ai/v1/content-studio/generate");
    assert.equal(capturedBody.enableResearch, true);
    assert.equal(capturedBody.enableFactCheck, true);
    assert.equal(capturedBody.enableAEO, true);
    assert.equal(res.jobId, "675000000000000000000101");
    assert.equal(res.data.published, false);
    assert.equal(res.data.requiresHumanApproval, true);
    assert.deepEqual(res.data.researchReport, SAMPLE_RESEARCH_REPORT);
    assert.deepEqual(res.data.factCheckReport, SAMPLE_FACT_CHECK_REPORT_ALL_5);
    assert.deepEqual(res.data.aeoReport, SAMPLE_AEO_REPORT);

    // Error statuses (401, 429, 503) throw structured ContentStudioApiError without fabricated content
    const failingApi = createContentStudioApi(async () => ({
      success: false,
      status: 503,
      data: null as any,
      message: "Service temporarily busy (Bearer secret-token-xyz)",
    }));
    await assert.rejects(
      () =>
        failingApi.generateArticlePipeline({
          idea: capturedBody.idea,
          contentBrief: capturedBody.contentBrief,
        }),
      (err: unknown) => {
        assert.ok(err instanceof ContentStudioApiError);
        assert.equal(err.status, 503);
        assert.equal(err.code, "SERVICE_UNAVAILABLE");
        assert.ok(!err.message.includes("secret-token-xyz"));
        return true;
      }
    );
  });

  await test("2. buildStudioDraftPayload preserves rich HTML, Sprint 4 reports, reviewRequired invariant, and 100% legacy backward compatibility", () => {
    const richHtml =
      '<h2>WAL Decoding</h2><p>PostgreSQL 16 uses <code>pgoutput</code>.</p><table class="tiptap-table"><tbody><tr><th>Feature</th><th>PG 16</th></tr><tr><td>Sequences</td><td>Manual sync</td></tr></tbody></table>';

    const payload = buildStudioDraftPayload({
      title: "PostgreSQL 16 Logical Replication",
      editorHtml: richHtml,
      articleMarkdown: "## WAL Decoding\n\nPostgreSQL 16 uses `pgoutput`.",
      description: "Zero-downtime logical replication guide.",
      category: "Databases",
      tags: ["postgresql", "replication"],
      coverImage: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31",
      blocks: [{ id: "b1", type: "heading", level: 2, content: "WAL Decoding" }],
      locale: "en",
      topic: "PostgreSQL Upgrades",
      researchReport: SAMPLE_RESEARCH_REPORT,
      factCheckReport: SAMPLE_FACT_CHECK_REPORT_ALL_5,
      aeoReport: SAMPLE_AEO_REPORT,
      reviewRequired: false, // Must be forced to true because SAMPLE_FACT_CHECK_REPORT_ALL_5.reviewRequired === true!
    });

    assert.equal(payload.published, false);
    assert.equal(payload.content, richHtml, "Authoritative rich HTML with table must be preserved intact");
    assert.deepEqual(payload.aiContext.researchReport, SAMPLE_RESEARCH_REPORT);
    assert.deepEqual(payload.aiContext.factCheckReport, SAMPLE_FACT_CHECK_REPORT_ALL_5);
    assert.deepEqual(payload.aiContext.aeoReport, SAMPLE_AEO_REPORT);
    assert.equal(payload.aiContext.reviewRequired, true);

    // Legacy call without Sprint 4 reports injects zero Sprint 4 report keys
    const legacyPayload = buildStudioDraftPayload({
      title: "Legacy Draft",
      editorHtml: "<p>Hello world</p>",
      articleMarkdown: "Hello world",
    });
    assert.equal("researchReport" in legacyPayload.aiContext, false);
    assert.equal("factCheckReport" in legacyPayload.aiContext, false);
    assert.equal("aeoReport" in legacyPayload.aiContext, false);
    assert.equal("reviewRequired" in legacyPayload.aiContext, false);
    assert.equal(legacyPayload.published, false);
  });

  await test("3. AutoSaveQueueController & draft reopen preserve all Sprint 4 reports across create and subsequent edits without mutating rich HTML", async () => {
    const initialHtml = "<h2>Initial Draft</h2><p>First paragraph with <strong>rich formatting</strong>.</p>";
    const editedHtml = "<h2>Initial Draft</h2><p>Author verified clm_2 manually and updated sequence sync SQL.</p>";

    const draftPayload = buildStudioDraftPayload({
      title: "PostgreSQL 16 Cutover",
      editorHtml: initialHtml,
      articleMarkdown: "## Initial Draft\n\nFirst paragraph.",
      researchReport: SAMPLE_RESEARCH_REPORT,
      factCheckReport: SAMPLE_FACT_CHECK_REPORT_ALL_5,
      aeoReport: SAMPLE_AEO_REPORT,
      reviewRequired: true,
    });

    const savedRecords: Array<{ op: "create" | "update"; id: string; payload: Record<string, unknown> }> = [];
    let currentHtml = draftPayload.content;
    const loadedAiContext = draftPayload.aiContext as unknown as Record<string, unknown>;

    const queue = new AutoSaveQueueController({
      postId: null,
      locale: "en",
      getSnapshot: () => ({
        title: draftPayload.title,
        html: currentHtml,
        text: "Plain text",
        markdown: draftPayload.markdown,
        aiContext: loadedAiContext,
        hero: draftPayload.hero,
        seo: draftPayload.seo,
      }),
      transport: {
        createPost: async (p) => {
          savedRecords.push({ op: "create", id: "post_s4_1", payload: p });
          return { success: true, data: { post: { _id: "post_s4_1" } } };
        },
        updatePost: async (p) => {
          savedRecords.push({ op: "update", id: String(p.postId), payload: p });
          return { success: true, data: { post: { _id: String(p.postId) } } };
        },
      },
    });

    const createRes = await queue.performSave(true);
    assert.equal(createRes.outcome, "created");
    assert.equal(queue.getPostId(), "post_s4_1");
    assert.equal(savedRecords.length, 1);
    assert.notEqual(savedRecords[0].payload.published, true, "AutoSave must never send published:true");
    assert.equal(draftPayload.published, false);
    assert.deepEqual(
      (savedRecords[0].payload.aiContext as any).factCheckReport,
      SAMPLE_FACT_CHECK_REPORT_ALL_5
    );

    // Subsequent human edit autosave preserves aiContext reports and updates rich HTML
    currentHtml = editedHtml;
    const updateRes = await queue.performSave(true);
    assert.equal(updateRes.outcome, "saved");
    assert.equal(savedRecords.length, 2);
    assert.equal(savedRecords[1].op, "update");
    assert.equal(savedRecords[1].payload.content, editedHtml);
    assert.deepEqual(
      (savedRecords[1].payload.aiContext as any).researchReport,
      SAMPLE_RESEARCH_REPORT
    );
    assert.deepEqual(
      (savedRecords[1].payload.aiContext as any).factCheckReport,
      SAMPLE_FACT_CHECK_REPORT_ALL_5
    );
    assert.deepEqual(
      (savedRecords[1].payload.aiContext as any).aeoReport,
      SAMPLE_AEO_REPORT
    );

    // Simulate reopening persisted draft in Editor
    const reopenedServerPost = {
      _id: "post_s4_1",
      title: draftPayload.title,
      content: savedRecords[1].payload.content as string,
      markdown: draftPayload.markdown,
      aiContext: savedRecords[1].payload.aiContext,
      published: false,
    };
    const resolvedContent = resolvePostEditorContent(
      reopenedServerPost,
      (md) => `<p>${md}</p>`
    );
    assert.equal(resolvedContent.source, "html");
    assert.equal(resolvedContent.html, editedHtml, "Reopened draft must render latest edited rich HTML");
    const reopenedReview = buildSprint4ReviewViewModel(reopenedServerPost.aiContext);
    assert.equal(reopenedReview.hasAnySprint4Data, true);
    assert.equal(reopenedReview.reviewRequired, true);
    assert.equal(reopenedReview.factCheck.counts.total, 5);
    assert.equal(reopenedReview.aeo.overallScore, 78);
    assert.equal(reopenedReview.research.retrievedCount, 1);
    assert.equal(reopenedReview.research.failedCount, 1);
  });

  await test("4. buildSprint4ReviewViewModel displays all 5 FactCheck classifications verbatim, explicit AEO factual disclaimer, Not Assessed dimensions, and strictly advisory invariants", () => {
    const vm = buildSprint4ReviewViewModel({
      researchReport: SAMPLE_RESEARCH_REPORT,
      factCheckReport: SAMPLE_FACT_CHECK_REPORT_ALL_5,
      aeoReport: SAMPLE_AEO_REPORT,
      reviewRequired: true,
    });

    assert.equal(vm.hasAnySprint4Data, true);
    assert.equal(vm.reviewRequired, true);
    assert.equal(vm.autoApplyAllowed, false);
    assert.equal(vm.autoPublishAllowed, false);

    // Every single one of the 5 canonical classifications is represented verbatim
    const presentClassifications = vm.factCheck.claims.map((c) => c.classification);
    assert.deepEqual(presentClassifications, [...CANONICAL_FACT_CHECK_CLASSIFICATIONS]);
    for (const cls of CANONICAL_FACT_CHECK_CLASSIFICATIONS) {
      assert.equal(vm.factCheck.counts[cls], 1, `Expected count 1 for ${cls}`);
    }
    // Contradicted + Conflicting + Insufficient Evidence = 3 attention items
    assert.equal(vm.factCheck.attentionCount, 3);

    // Explicit AEO disclaimer NEVER implies factual truth
    assert.ok(vm.aeo.disclaimer.includes(AEO_ADVISORY_FACTUAL_DISCLAIMER));
    assert.match(vm.aeo.disclaimer, /do NOT verify factual accuracy/i);

    // Unassessed dimension (`assessed: false`) renders "Not Assessed" instead of misleading "0/100"
    const citationDim = vm.aeo.dimensions.find((d) => d.key === "citation_readiness");
    assert.ok(citationDim);
    assert.equal(citationDim.assessed, false);
    assert.equal(citationDim.score, null);
    assert.equal(citationDim.displayValue, "Not Assessed");

    const directDim = vm.aeo.dimensions.find((d) => d.key === "direct_answer");
    assert.ok(directDim);
    assert.equal(directDim.assessed, true);
    assert.equal(directDim.displayValue, "88/100");

    // Legacy draft without Sprint 4 reports produces clean empty state
    const legacyVm = buildSprint4ReviewViewModel({
      plannerOutput: { topic: "Legacy" },
      writerOutput: { wordCount: 500 },
    });
    assert.equal(legacyVm.hasAnySprint4Data, false);
    assert.equal(legacyVm.reviewRequired, false);
  });

  await test("5. Public article pages and ArticleRenderer never expose or render Sprint 4 internal reports", () => {
    const repoRoot = path.resolve(import.meta.dirname, "../../../..");
    const publicFiles = [
      path.join(repoRoot, "src/app/(marketing)/post/[slug]/page.tsx"),
      path.join(repoRoot, "src/app/(marketing)/vi/post/[slug]/page.tsx"),
      path.join(repoRoot, "src/features/article/components/ArticleRenderer.tsx"),
    ];

    for (const filePath of publicFiles) {
      assert.ok(fs.existsSync(filePath), `Expected public rendering file to exist: ${filePath}`);
      const src = fs.readFileSync(filePath, "utf8");
      assert.ok(!src.includes("Sprint4ReviewSidebar"), `${filePath} must not import Sprint4ReviewSidebar`);
      assert.ok(!src.includes("factCheckReport"), `${filePath} must not reference factCheckReport`);
      assert.ok(!src.includes("researchReport"), `${filePath} must not reference researchReport`);
      assert.ok(!src.includes("aeoReport"), `${filePath} must not reference aeoReport`);
    }
  });

  console.log(`\n=========================================================================`);
  console.log(`  Results: ${passed} passed, ${failed} failed`);
  console.log(`=========================================================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

run();
