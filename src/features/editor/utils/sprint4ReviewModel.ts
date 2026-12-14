// =============================================================================
//  OPENIDEAR — SPRINT 4 ADVISORY REVIEW VIEW-MODEL BUILDER
//  src/features/editor/utils/sprint4ReviewModel.ts
//
//  Pure TypeScript view-model utilities (zero React / DOM / path-alias deps)
//  so both `Sprint4ReviewSidebar.tsx` and Node `--experimental-strip-types`
//  test suites execute identical normalization and governance rules against
//  the canonical backend schemas (`evidence.schema.ts`, `factCheck.schema.ts`,
//  `aeo.schema.ts`):
//    - Preserves all 5 canonical FactCheck classifications verbatim.
//    - Enforces explicit AEO disclaimer (never implies AEO proves factual truth).
//    - Distinguishes assessed vs. unassessed AEO dimensions (`assessed: false`).
//    - Keeps all revision suggestions strictly advisory (`autoApplyAllowed: false`).
// =============================================================================

import type {
  Sprint4FactCheckClassification,
  Sprint4FactCheckReport,
  Sprint4ResearchReport,
  Sprint4AEOReport,
  Sprint4AEODimension,
} from "../../article/types/article.types.ts";

export const CANONICAL_FACT_CHECK_CLASSIFICATIONS: readonly Sprint4FactCheckClassification[] = [
  "supported",
  "contradicted",
  "insufficient_evidence",
  "conflicting",
  "not_verifiable",
] as const;

export const AEO_ADVISORY_FACTUAL_DISCLAIMER =
  "Advisory heuristic score for structural answer readiness only. High AEO scores do NOT verify factual accuracy and never override Fact-Check findings.";

export interface FactCheckClassificationMeta {
  classification: Sprint4FactCheckClassification;
  label: string;
  tone: "emerald" | "rose" | "amber" | "orange" | "slate";
  requiresAttention: boolean;
  advisoryDescription: string;
}

export const FACT_CHECK_CLASSIFICATION_META: Record<
  Sprint4FactCheckClassification,
  FactCheckClassificationMeta
> = {
  supported: {
    classification: "supported",
    label: "Supported",
    tone: "emerald",
    requiresAttention: false,
    advisoryDescription:
      "Claim is structurally backed by retrieved source evidence (verify nuance editorially).",
  },
  contradicted: {
    classification: "contradicted",
    label: "Contradicted",
    tone: "rose",
    requiresAttention: true,
    advisoryDescription:
      "Retrieved source evidence contradicts this claim — human revision required before publishing.",
  },
  insufficient_evidence: {
    classification: "insufficient_evidence",
    label: "Insufficient Evidence",
    tone: "amber",
    requiresAttention: true,
    advisoryDescription:
      "Retrieved sources do not provide direct evidence for this claim.",
  },
  conflicting: {
    classification: "conflicting",
    label: "Conflicting Evidence",
    tone: "orange",
    requiresAttention: true,
    advisoryDescription:
      "Multiple retrieved sources disagree on this claim — attribute both perspectives or verify.",
  },
  not_verifiable: {
    classification: "not_verifiable",
    label: "Not Verifiable",
    tone: "slate",
    requiresAttention: false,
    advisoryDescription:
      "Statement cannot be objectively verified against the retrieved external sources.",
  },
};

export interface Sprint4FactCheckClaimView {
  claimId: string;
  claimText: string;
  articleExcerpt?: string;
  locationHint?: string;
  classification: Sprint4FactCheckClassification;
  classificationLabel: string;
  tone: FactCheckClassificationMeta["tone"];
  requiresAttention: boolean;
  advisoryDescription: string;
  referencedSourceIds: string[];
  evidenceExplanation: string;
  uncertaintyNote: string;
  revisionSuggestion?: string;
}

export interface Sprint4AEODimensionView {
  key: string;
  label: string;
  score: number | null;
  maxScore: number;
  weight: number;
  assessed: boolean;
  displayValue: string;
  explanation: string;
  deductions: string[];
}

export interface Sprint4ReviewViewModel {
  hasAnySprint4Data: boolean;
  reviewRequired: boolean;
  autoApplyAllowed: false;
  autoPublishAllowed: false;
  defaultTab: "fact-check" | "aeo" | "research";
  factCheck: {
    available: boolean;
    overallStatus: string;
    reviewRequired: boolean;
    additionalResearchRequired: boolean;
    additionalResearchTopics: string[];
    summary: string;
    counts: Record<Sprint4FactCheckClassification, number> & { total: number };
    attentionCount: number;
    claims: Sprint4FactCheckClaimView[];
    limitations: string[];
    validationWarnings: string[];
  };
  aeo: {
    available: boolean;
    overallScore: number | null;
    status: string;
    disclaimer: string;
    summary: string;
    dimensions: Sprint4AEODimensionView[];
    strengths: string[];
    issues: Array<{
      issueId: string;
      category: string;
      severity: "critical" | "high" | "medium" | "low";
      explanation: string;
      locationHint?: string;
      suggestedImprovement: string;
    }>;
    revisionSuggestions: Array<{
      suggestionId: string;
      targetSection?: string;
      priority: "high" | "medium" | "low";
      rationale: string;
      advisoryEdit: string;
      requiresFactVerification: boolean;
    }>;
    schemaRecommendations: Array<{
      schemaType: string;
      recommended: boolean;
      reason: string;
      requirements: string[];
    }>;
    limitations: string[];
  };
  research: {
    available: boolean;
    status: string;
    query: string;
    topic: string;
    summary: string;
    retrievedCount: number;
    failedCount: number;
    sources: Array<{
      sourceId: string;
      url: string;
      title: string;
      publisher?: string;
      status: "retrieved" | "snippet_only" | "failed";
      snippet?: string;
      failureReason?: string;
    }>;
    findings: Array<{
      findingId: string;
      claim: string;
      classification: string;
      sourceIds: string[];
      evidenceExplanation: string;
      uncertaintyNote?: string;
    }>;
    limitations: string[];
  };
}

const AEO_DIMENSION_LABEL_MAP: Record<Sprint4AEODimension, string> = {
  direct_answer: "Direct Answer Quality",
  question_coverage: "Question Coverage",
  structure: "Heading & Section Structure",
  entity_clarity: "Entity Clarity",
  citation_readiness: "Factual & Citation Readiness",
  faq_usefulness: "FAQ Usefulness",
  metadata_readiness: "Metadata & Schema Readiness",
};

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === "object" && !Array.isArray(val);
}

function isFactCheckClassification(
  val: unknown
): val is Sprint4FactCheckClassification {
  return (
    typeof val === "string" &&
    (CANONICAL_FACT_CHECK_CLASSIFICATIONS as readonly string[]).includes(val)
  );
}

export function buildSprint4ReviewViewModel(
  aiContext: unknown
): Sprint4ReviewViewModel {
  const ctx = isPlainRecord(aiContext) ? aiContext : {};

  const rawResearch = isPlainRecord(ctx.researchReport)
    ? (ctx.researchReport as unknown as Sprint4ResearchReport & Record<string, unknown>)
    : null;
  const rawFactCheck = isPlainRecord(ctx.factCheckReport)
    ? (ctx.factCheckReport as unknown as Sprint4FactCheckReport & Record<string, unknown>)
    : null;
  const rawAeo = isPlainRecord(ctx.aeoReport)
    ? (ctx.aeoReport as unknown as Sprint4AEOReport & Record<string, unknown>)
    : null;

  const explicitReviewFlag =
    typeof ctx.reviewRequired === "boolean" ? ctx.reviewRequired : false;

  // ── Fact-Check normalization (canonical `factCheck.schema.ts`) ───────────
  const claimsRaw = Array.isArray(rawFactCheck?.claims)
    ? (rawFactCheck!.claims as unknown[])
    : [];
  const claims: Sprint4FactCheckClaimView[] = claimsRaw
    .filter((c): c is Record<string, unknown> => isPlainRecord(c) && typeof c.claimText === "string")
    .map((c, index) => {
      const classification: Sprint4FactCheckClassification =
        isFactCheckClassification(c.classification)
          ? c.classification
          : "not_verifiable";
      const meta = FACT_CHECK_CLASSIFICATION_META[classification];
      const rawRefs = Array.isArray(c.sourceIds)
        ? c.sourceIds
        : Array.isArray(c.referencedSourceIds)
          ? c.referencedSourceIds
          : [];
      const excerpt =
        typeof c.contextExcerpt === "string" && c.contextExcerpt.trim()
          ? c.contextExcerpt
          : typeof c.articleExcerpt === "string" && c.articleExcerpt.trim()
            ? c.articleExcerpt
            : undefined;
      const loc =
        typeof c.sectionHeading === "string" && c.sectionHeading.trim()
          ? c.sectionHeading
          : typeof c.locationHint === "string" && c.locationHint.trim()
            ? c.locationHint
            : undefined;
      return {
        claimId:
          typeof c.claimId === "string" && c.claimId.trim()
            ? c.claimId.trim()
            : `clm_${index + 1}`,
        claimText: c.claimText as string,
        ...(excerpt !== undefined ? { articleExcerpt: excerpt } : {}),
        ...(loc !== undefined ? { locationHint: loc } : {}),
        classification,
        classificationLabel: meta.label,
        tone: meta.tone,
        requiresAttention: meta.requiresAttention,
        advisoryDescription: meta.advisoryDescription,
        referencedSourceIds: rawRefs.filter(
          (id): id is string => typeof id === "string" && id.trim().length > 0
        ),
        evidenceExplanation:
          typeof c.evidenceExplanation === "string"
            ? c.evidenceExplanation
            : "",
        uncertaintyNote:
          typeof c.uncertaintyNote === "string" ? c.uncertaintyNote : "",
        ...(typeof c.revisionSuggestion === "string" &&
        c.revisionSuggestion.trim()
          ? { revisionSuggestion: c.revisionSuggestion }
          : {}),
      };
    });

  const computedCounts: Record<Sprint4FactCheckClassification, number> & {
    total: number;
  } = {
    total: claims.length,
    supported: 0,
    contradicted: 0,
    insufficient_evidence: 0,
    conflicting: 0,
    not_verifiable: 0,
  };
  for (const claim of claims) {
    computedCounts[claim.classification] += 1;
  }

  const rawCountsCandidate = isPlainRecord(rawFactCheck?.counts)
    ? rawFactCheck!.counts
    : isPlainRecord((rawFactCheck as any)?.claimCounts)
      ? ((rawFactCheck as any).claimCounts as Record<string, unknown>)
      : null;
  const counts = rawCountsCandidate
    ? {
        total:
          typeof rawCountsCandidate.total === "number"
            ? rawCountsCandidate.total
            : computedCounts.total,
        supported:
          typeof rawCountsCandidate.supported === "number"
            ? rawCountsCandidate.supported
            : computedCounts.supported,
        contradicted:
          typeof rawCountsCandidate.contradicted === "number"
            ? rawCountsCandidate.contradicted
            : computedCounts.contradicted,
        insufficient_evidence:
          typeof rawCountsCandidate.insufficient_evidence === "number"
            ? rawCountsCandidate.insufficient_evidence
            : computedCounts.insufficient_evidence,
        conflicting:
          typeof rawCountsCandidate.conflicting === "number"
            ? rawCountsCandidate.conflicting
            : computedCounts.conflicting,
        not_verifiable:
          typeof rawCountsCandidate.not_verifiable === "number"
            ? rawCountsCandidate.not_verifiable
            : computedCounts.not_verifiable,
      }
    : computedCounts;

  const attentionCount =
    counts.contradicted + counts.conflicting + counts.insufficient_evidence;
  const factCheckReviewRequired =
    Boolean(rawFactCheck?.reviewRequired) ||
    counts.contradicted > 0 ||
    counts.conflicting > 0;

  const fcRecommendations = Array.isArray(rawFactCheck?.recommendations)
    ? rawFactCheck!.recommendations.filter(
        (r): r is string => typeof r === "string"
      )
    : [];
  const fcWarnings = Array.isArray(rawFactCheck?.warnings)
    ? rawFactCheck!.warnings.filter((w): w is string => typeof w === "string")
    : [];

  // ── AEO normalization (canonical `aeo.schema.ts` array scoreBreakdown) ───
  const dimensions: Sprint4AEODimensionView[] = [];
  if (rawAeo && Array.isArray(rawAeo.scoreBreakdown)) {
    for (const entry of rawAeo.scoreBreakdown) {
      if (!isPlainRecord(entry)) continue;
      const dimKey =
        typeof entry.dimension === "string" ? entry.dimension : "dimension";
      const label =
        AEO_DIMENSION_LABEL_MAP[dimKey as Sprint4AEODimension] ||
        dimKey.replace(/_/g, " ");
      const assessed = entry.assessed !== false;
      const numericScore =
        assessed && typeof entry.score === "number"
          ? Math.round(entry.score)
          : null;
      const explanationParts = [
        typeof entry.note === "string" ? entry.note.trim() : "",
        typeof entry.rule === "string" ? entry.rule.trim() : "",
      ].filter(Boolean);
      dimensions.push({
        key: dimKey,
        label,
        score: numericScore,
        maxScore: 100,
        weight: typeof entry.weight === "number" ? entry.weight : 0,
        assessed,
        displayValue:
          assessed && numericScore !== null
            ? `${numericScore}/100`
            : "Not Assessed",
        explanation: explanationParts[0] || "",
        deductions: Array.isArray(entry.deductions)
          ? entry.deductions.filter((d): d is string => typeof d === "string")
          : [],
      });
    }
  }

  const rawDisclaimer =
    typeof rawAeo?.disclaimer === "string" ? rawAeo.disclaimer.trim() : "";
  const effectiveDisclaimer = rawDisclaimer
    ? `${rawDisclaimer} ${AEO_ADVISORY_FACTUAL_DISCLAIMER}`
    : AEO_ADVISORY_FACTUAL_DISCLAIMER;

  const hasCriticalOrHighCitationIssue = Boolean(
    rawAeo &&
      Array.isArray(rawAeo.issues) &&
      rawAeo.issues.some(
        (i) =>
          isPlainRecord(i) &&
          i.category === "citation" &&
          (i.severity === "critical" || i.severity === "high")
      )
  );
  const derivedAeoStatus = rawAeo
    ? hasCriticalOrHighCitationIssue
      ? "review_required"
      : typeof rawAeo.overallScore === "number" && rawAeo.overallScore >= 75
        ? "ready"
        : "needs_improvement"
    : "not_analyzed";

  // ── Research normalization (canonical `evidence.schema.ts`) ──────────────
  const rawSources = Array.isArray(rawResearch?.sources)
    ? (rawResearch!.sources as unknown[])
    : [];
  const sources = rawSources
    .filter((s): s is Record<string, unknown> => isPlainRecord(s) && typeof s.url === "string")
    .map((s, idx) => {
      const rStatus =
        s.retrievalStatus === "retrieved" ||
        s.retrievalStatus === "snippet_only" ||
        s.retrievalStatus === "failed"
          ? s.retrievalStatus
          : s.status === "retrieved"
            ? "retrieved"
            : "failed";
      return {
        sourceId:
          typeof s.sourceId === "string" && s.sourceId.trim()
            ? s.sourceId
            : `src_${idx + 1}`,
        url: s.url as string,
        title:
          typeof s.title === "string" && s.title.trim()
            ? s.title
            : (s.url as string),
        ...(typeof s.publisher === "string" && s.publisher.trim()
          ? { publisher: s.publisher }
          : {}),
        status: rStatus as "retrieved" | "snippet_only" | "failed",
        ...(typeof s.snippet === "string" && s.snippet.trim()
          ? { snippet: s.snippet }
          : {}),
        ...(typeof s.failureReason === "string" && s.failureReason.trim()
          ? { failureReason: s.failureReason }
          : {}),
      };
    });

  const retrievedCount = sources.filter(
    (s) => s.status === "retrieved" || s.status === "snippet_only"
  ).length;
  const failedCount = sources.filter((s) => s.status === "failed").length;

  const findings = (Array.isArray(rawResearch?.findings)
    ? (rawResearch!.findings as unknown[])
    : []
  )
    .filter(
      (f): f is Record<string, unknown> =>
        isPlainRecord(f) &&
        (typeof f.statement === "string" || typeof f.claim === "string")
    )
    .map((f, idx) => ({
      findingId:
        typeof f.findingId === "string" && f.findingId.trim()
          ? f.findingId
          : `fnd_${idx + 1}`,
      claim: (typeof f.statement === "string" ? f.statement : f.claim) as string,
      classification:
        typeof f.classification === "string" ? f.classification : "unverified",
      sourceIds: Array.isArray(f.sourceIds)
        ? f.sourceIds.filter((id): id is string => typeof id === "string")
        : [],
      evidenceExplanation:
        typeof f.evidenceSummary === "string"
          ? f.evidenceSummary
          : typeof f.evidenceExplanation === "string"
            ? f.evidenceExplanation
            : "",
      ...(typeof f.uncertaintyNote === "string" && f.uncertaintyNote.trim()
        ? { uncertaintyNote: f.uncertaintyNote }
        : {}),
    }));

  const factCheckAvailable = Boolean(rawFactCheck);
  const aeoAvailable = Boolean(rawAeo);
  const researchAvailable = Boolean(rawResearch);
  const hasAnySprint4Data =
    factCheckAvailable ||
    aeoAvailable ||
    researchAvailable ||
    typeof ctx.reviewRequired === "boolean";

  const reviewRequired =
    explicitReviewFlag ||
    factCheckReviewRequired ||
    derivedAeoStatus === "review_required";

  const defaultTab: "fact-check" | "aeo" | "research" = factCheckAvailable
    ? "fact-check"
    : aeoAvailable
      ? "aeo"
      : "research";

  return {
    hasAnySprint4Data,
    reviewRequired,
    autoApplyAllowed: false,
    autoPublishAllowed: false,
    defaultTab,
    factCheck: {
      available: factCheckAvailable,
      overallStatus:
        typeof rawFactCheck?.status === "string"
          ? rawFactCheck.status
          : "not_checked",
      reviewRequired: factCheckReviewRequired,
      additionalResearchRequired: Boolean(
        rawFactCheck?.additionalResearchRequired
      ),
      additionalResearchTopics: fcRecommendations,
      summary:
        fcRecommendations[0] ||
        (factCheckAvailable
          ? `${counts.supported} of ${counts.total} evaluated claims structurally supported by retrieved sources.`
          : ""),
      counts,
      attentionCount,
      claims,
      limitations: fcWarnings,
      validationWarnings: fcWarnings,
    },
    aeo: {
      available: aeoAvailable,
      overallScore:
        typeof rawAeo?.overallScore === "number"
          ? Math.round(rawAeo.overallScore)
          : null,
      status: derivedAeoStatus,
      disclaimer: effectiveDisclaimer,
      summary:
        typeof rawAeo?.citationReadiness?.note === "string"
          ? rawAeo.citationReadiness.note
          : "",
      dimensions,
      strengths: Array.isArray(rawAeo?.strengths)
        ? rawAeo!.strengths.filter((s): s is string => typeof s === "string")
        : [],
      issues: (Array.isArray(rawAeo?.issues) ? (rawAeo!.issues as unknown[]) : [])
        .filter((i): i is Record<string, unknown> => isPlainRecord(i) && typeof i.explanation === "string")
        .map((i, idx) => ({
          issueId:
            typeof i.issueId === "string" && i.issueId.trim()
              ? i.issueId
              : `aeo_issue_${idx + 1}`,
          category: typeof i.category === "string" ? i.category : "general",
          severity: (i.severity === "critical" ||
          i.severity === "high" ||
          i.severity === "medium"
            ? i.severity
            : "low") as "critical" | "high" | "medium" | "low",
          explanation: i.explanation as string,
          ...(typeof i.location === "string" && i.location.trim()
            ? { locationHint: i.location }
            : {}),
          suggestedImprovement:
            typeof i.suggestedImprovement === "string"
              ? i.suggestedImprovement
              : "",
        })),
      revisionSuggestions: (Array.isArray(rawAeo?.revisionSuggestions)
        ? (rawAeo!.revisionSuggestions as unknown[])
        : []
      )
        .filter(
          (s): s is Record<string, unknown> =>
            isPlainRecord(s) && typeof s.suggestedChange === "string"
        )
        .map((s, idx) => ({
          suggestionId:
            typeof s.revisionId === "string" && s.revisionId.trim()
              ? s.revisionId
              : `aeo_rev_${idx + 1}`,
          ...(typeof s.affectedSection === "string" && s.affectedSection.trim()
            ? { targetSection: s.affectedSection }
            : {}),
          priority: (s.priority === "high" || s.priority === "medium"
            ? s.priority
            : "low") as "high" | "medium" | "low",
          rationale:
            typeof s.expectedImprovement === "string"
              ? s.expectedImprovement
              : "",
          advisoryEdit: s.suggestedChange as string,
          requiresFactVerification: Boolean(s.evidenceRequirement),
        })),
      schemaRecommendations: (Array.isArray(rawAeo?.schemaRecommendations)
        ? (rawAeo!.schemaRecommendations as unknown[])
        : []
      )
        .filter(
          (sr): sr is Record<string, unknown> =>
            isPlainRecord(sr) && typeof sr.schemaType === "string"
        )
        .map((sr) => ({
          schemaType: sr.schemaType as string,
          recommended: Boolean(sr.recommended),
          reason: typeof sr.reason === "string" ? sr.reason : "",
          requirements: Array.isArray(sr.requirements)
            ? sr.requirements.filter((r): r is string => typeof r === "string")
            : [],
        })),
      limitations: Array.isArray(rawAeo?.limitations)
        ? rawAeo!.limitations.filter((l): l is string => typeof l === "string")
        : [],
    },
    research: {
      available: researchAvailable,
      status:
        typeof rawResearch?.status === "string"
          ? rawResearch.status
          : "not_run",
      query: typeof rawResearch?.query === "string" ? rawResearch.query : "",
      topic: typeof rawResearch?.topic === "string" ? rawResearch.topic : "",
      summary:
        findings.length > 0
          ? `${findings.length} structured research finding(s) extracted across ${retrievedCount} retrieved source(s).`
          : "",
      retrievedCount,
      failedCount,
      sources,
      findings,
      limitations: Array.isArray(rawResearch?.limitations)
        ? rawResearch!.limitations.filter(
            (l): l is string => typeof l === "string"
          )
        : [],
    },
  };
}
