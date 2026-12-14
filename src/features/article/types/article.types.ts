// =============================================================================
//  ARTICLE BLOCK TYPES
//  src/features/article/types/article.types.ts
//
//  Defines the discriminated union of all v1 ArticleBlock types.
//
//  Design Decisions:
//  - Every block extends BaseBlock with a stable `id` and a `type` literal.
//  - The discriminated union allows the renderer to narrow block types safely.
//  - Schema is v1 only — do not add block types without a Sprint approval.
//  - Mirror fields exist on the backend Post schema (blocks: Mixed[]) for storage.
// =============================================================================

// ─── Base ─────────────────────────────────────────────────────────────────────

export interface BaseBlock {
  /** Stable UUID assigned at block creation time. Never mutated. */
  id: string;
  /** The discriminant field used for type narrowing. */
  type: string;
}

// ─── Paragraph ────────────────────────────────────────────────────────────────

export interface ParagraphBlock extends BaseBlock {
  type: "paragraph";
  /** HTML-escaped paragraph text. May contain inline bold/italic markup. */
  content: string;
}

// ─── Heading ──────────────────────────────────────────────────────────────────

export interface HeadingBlock extends BaseBlock {
  type: "heading";
  /** H2 or H3 only in v1. H1 is reserved for the article title. */
  level: 2 | 3;
  content: string;
}

// ─── Image ────────────────────────────────────────────────────────────────────

export interface ImageBlock extends BaseBlock {
  type: "image";
  src: string;
  alt: string;
  caption?: string;
  width?: number;
  height?: number;
}

// ─── Code ─────────────────────────────────────────────────────────────────────

export interface CodeBlock extends BaseBlock {
  type: "code";
  /** Programming language identifier for syntax highlighting (e.g. "typescript") */
  language?: string;
  code: string;
  /** Optional filename displayed above the code block */
  filename?: string;
}

// ─── Callout ──────────────────────────────────────────────────────────────────

export type CalloutVariant = "info" | "tip" | "warning" | "caution";

export interface CalloutBlock extends BaseBlock {
  type: "callout";
  variant: CalloutVariant;
  title?: string;
  content: string;
}

// ─── Comparison ───────────────────────────────────────────────────────────────

export interface ComparisonRow {
  cells: string[];
}

export interface ComparisonBlock extends BaseBlock {
  type: "comparison";
  title?: string;
  columns: string[];
  rows: ComparisonRow[];
}

// ─── FAQ ──────────────────────────────────────────────────────────────────────

export interface FAQItem {
  question: string;
  answer: string;
}

export interface FAQBlock extends BaseBlock {
  type: "faq";
  title?: string;
  items: FAQItem[];
}

// ─── CTA ──────────────────────────────────────────────────────────────────────

export interface CTAButton {
  label: string;
  href: string;
}

export type CTAVariant = "primary" | "secondary";

export interface CTABlock extends BaseBlock {
  type: "cta";
  title: string;
  description?: string;
  button: CTAButton;
  variant?: CTAVariant;
}

// ─── Quote ────────────────────────────────────────────────────────────────────

export interface QuoteBlock extends BaseBlock {
  type: "quote";
  content: string;
  author?: string;
  source?: string;
}

// ─── List ─────────────────────────────────────────────────────────────────────

export type ListStyle = "unordered" | "ordered";

export interface ListBlock extends BaseBlock {
  type: "list";
  style: ListStyle;
  items: string[];
}

// ─── Product Embed (Sprint S5 Content Commerce) ───────────────────────────

export interface ProductCardBlock extends BaseBlock {
  type: "product_card";
  productId: string;
  contextualLabel?: string;
  layout?: "card" | "compact" | "banner";
}

// ─── Discriminated Union ──────────────────────────────────────────────────────

/**
 * The complete v1 ArticleBlock discriminated union.
 * Add new block types here only via approved Sprint changes.
 */
export type ArticleBlock =
  | ParagraphBlock
  | HeadingBlock
  | ImageBlock
  | CodeBlock
  | CalloutBlock
  | ComparisonBlock
  | FAQBlock
  | CTABlock
  | QuoteBlock
  | ListBlock
  | ProductCardBlock;

/** All valid block type string literals. Derived from the union for runtime checks. */
export type ArticleBlockType = ArticleBlock["type"];

// ─── Content Version ──────────────────────────────────────────────────────────

/**
 * Identifies the content format of a post.
 * - "html-v1"    : legacy — content stored as HTML string in post.content
 * - "blocks-v1"  : structured — content stored as ArticleBlock[] in post.blocks
 */
export type ContentVersion = "html-v1" | "blocks-v1";

// ─── Extended Post Types ──────────────────────────────────────────────────────

/** Hero section metadata for structured articles. */
export interface ArticleHero {
  title: string;
  subtitle?: string;
  image?: {
    src: string;
    alt: string;
  };
  category?: string;
  readingTime?: number;
}

// ─── Sprint 4 Research, Fact-Check & AEO Advisory Report Contracts ───────────
//  Mirrors backend `ai/research/evidence.schema.ts`, `factCheck.schema.ts`,
//  and `aeo.schema.ts` 1:1.

export interface Sprint4ResearchSource {
  sourceId: string;
  url: string;
  canonicalUrl: string;
  title: string;
  publisher: string;
  domain: string;
  publishedAt?: string;
  retrievedAt: string;
  snippet: string;
  extractedContent?: string;
  retrievalStatus: "retrieved" | "snippet_only" | "failed";
}

export interface Sprint4ResearchFinding {
  findingId: string;
  statement: string;
  sourceIds: string[];
  evidenceSummary: string;
  classification: "supported" | "inferred" | "unverified" | "conflicting";
  evidenceSnippet?: string;
  uncertaintyNote?: string;
  conflictExplanation?: string;
}

export interface Sprint4ResearchReport {
  schemaVersion: 1;
  researchId: string;
  query: string;
  topic: string;
  locale: "en" | "vi";
  generatedAt: string;
  retrievedAt: string;
  status: "completed" | "partial" | "insufficient_evidence" | "unavailable";
  sources: Sprint4ResearchSource[];
  findings: Sprint4ResearchFinding[];
  limitations: string[];
  validationSummary?: {
    valid: boolean;
    warningCount: number;
    errorCount: number;
    warnings: string[];
    errors: string[];
    stats?: Record<string, number>;
  };
}

export type Sprint4FactCheckClassification =
  | "supported"
  | "contradicted"
  | "insufficient_evidence"
  | "conflicting"
  | "not_verifiable";

export interface Sprint4FactCheckClaim {
  claimId: string;
  claimText: string;
  category:
    | "verifiable_statement"
    | "quantitative"
    | "date_timeline"
    | "named_entity"
    | "technical_spec"
    | "comparative_causal";
  classification: Sprint4FactCheckClassification;
  sourceIds: string[];
  evidenceExplanation: string;
  uncertaintyNote: string;
  sectionHeading?: string;
  contextExcerpt?: string;
  revisionSuggestion?: string;
}

export interface Sprint4FactCheckReport {
  schemaVersion: 1;
  factCheckId: string;
  generatedAt: string;
  researchId?: string;
  status: "verified" | "review_required" | "issues_found" | "insufficient_evidence";
  reviewRequired: boolean;
  additionalResearchRequired: boolean;
  counts: {
    total: number;
    supported: number;
    contradicted: number;
    insufficient_evidence: number;
    conflicting: number;
    not_verifiable: number;
  };
  claims: Sprint4FactCheckClaim[];
  warnings: string[];
  recommendations: string[];
}

export type Sprint4AEODimension =
  | "direct_answer"
  | "question_coverage"
  | "structure"
  | "entity_clarity"
  | "citation_readiness"
  | "faq_usefulness"
  | "metadata_readiness";

export interface Sprint4AEODimensionScore {
  dimension: Sprint4AEODimension;
  weight: number;
  assessed: boolean;
  score: number | null;
  points: number;
  rule: string;
  deductions: string[];
  note?: string;
}

export interface Sprint4AEOIssue {
  issueId: string;
  category:
    | "answer"
    | "questions"
    | "structure"
    | "entity"
    | "citation"
    | "faq"
    | "metadata";
  kind: "missing" | "quality";
  severity: "low" | "medium" | "high" | "critical";
  explanation: string;
  location?: string;
  excerpt?: string;
  suggestedImprovement: string;
  relatedClaimId?: string;
}

export interface Sprint4AEOSchemaRecommendation {
  schemaType: "Article" | "TechArticle" | "FAQPage" | "BreadcrumbList";
  recommended: boolean;
  reason: string;
  requirements: string[];
}

export interface Sprint4AEORevisionSuggestion {
  revisionId: string;
  issueId: string;
  priority: "low" | "medium" | "high";
  affectedSection: string;
  suggestedChange: string;
  expectedImprovement: string;
  evidenceRequirement?: string;
}

export interface Sprint4AEOReport {
  schemaVersion: 1;
  aeoId: string;
  generatedAt: string;
  overallScore: number;
  scoreBreakdown: Sprint4AEODimensionScore[];
  strengths: string[];
  issues: Sprint4AEOIssue[];
  questionCoverage?: {
    questionSource: "outline_faq" | "question_headings" | "none";
    expectedCount: number;
    coveredCount: number;
    covered: string[];
    uncovered: string[];
    note: string;
  };
  entityClarity?: {
    unexplainedAcronyms: string[];
    ambiguousReferenceCount: number;
    inconsistentNames: string[];
    comparisonsMissingBasis: number;
  };
  answerReadiness?: {
    hasEarlyAnswer: boolean;
    leadWordCount: number;
    hasConciseLead: boolean;
    headingCount: number;
    descriptiveHeadingRatio: number;
  };
  citationReadiness?: {
    evidenceContext: "full" | "research_only" | "none";
    supportedClaims: number;
    insufficientEvidenceClaims: number;
    notVerifiableClaims: number;
    conflictingClaims: number;
    contradictedClaims: number;
    visibleCitationMarkers: number;
    note: string;
  };
  schemaRecommendations: Sprint4AEOSchemaRecommendation[];
  revisionSuggestions: Sprint4AEORevisionSuggestion[];
  limitations: string[];
  disclaimer: string;
}

/** Persisted AI context alongside the post (stripped from all public endpoints). */
export interface ArticleAIContext {
  plannerOutput?: unknown;
  writerOutput?: {
    wordCount?: number;
    estimatedReadingTime?: number;
  };
  growthResults?: unknown;
  generation?: {
    model?: string;
    generatedAt?: string;
  };
  researchReport?: Sprint4ResearchReport;
  factCheckReport?: Sprint4FactCheckReport;
  aeoReport?: Sprint4AEOReport;
  reviewRequired?: boolean;
}

/** SEO metadata for structured articles. */
export interface ArticleSEO {
  metaTitle?: string;
  metaDescription?: string;
  keywords?: string[];
  canonicalUrl?: string;
  schemaOrg?: {
    article?: Record<string, unknown>;
    faqPage?: Record<string, unknown>;
  };
}
