// =============================================================================
//  AI CONTENT STUDIO — DOMAIN TYPES
//  src/features/content-studio/types/contentStudio.types.ts
// =============================================================================

export type ContentGoal =
  | "seo"
  | "educational"
  | "thought_leadership"
  | "product"
  | "news";

export type ContentType =
  | "guide"
  | "comparison"
  | "tutorial"
  | "explainer"
  | "listicle"
  | "case_study"
  | "news";

export type ContentDifficulty =
  | "beginner"
  | "intermediate"
  | "advanced";

export type SearchIntent =
  | "informational"
  | "commercial"
  | "transactional"
  | "navigational";

export type ContentRelationship =
  | "new_topic"
  | "supports_existing"
  | "comparison"
  | "follow_up"
  | "content_gap";

export type ContentRole = "pillar" | "supporting";

export interface DuplicateRisk {
  isDuplicateRisk: boolean;
  similarityScore: number;
  matchedArticleTitle?: string;
  matchedArticleSlug?: string;
  mitigationNote?: string;
}

export interface InternalLinkDetail {
  direction: "inbound" | "outbound" | "bidirectional";
  articleTitle: string;
  articleSlug: string;
  recommendedAnchorText: string;
  strategicReason: string;
}

export interface ClusterArticleNode {
  id: string;
  title: string;
  slug: string;
  role: ContentRole;
  status: "published" | "draft" | "gap" | "planned";
  recommendedNext?: boolean;
}

export interface ContentClusterSubtopic {
  name: string;
  articles: ClusterArticleNode[];
  coverageScore: number;
  nextLogicalArticle?: string;
  nextLogicalReason?: string;
}

export interface HierarchicalCluster {
  pillarDomain: string;
  subtopics: ContentClusterSubtopic[];
}

export interface TopicCoverage {
  overallScore: number;
  publishedCount: number;
  draftCount: number;
  gapCount: number;
  clusterHealth: string;
}

export interface NextLogicalRecommendation {
  articleTitle: string;
  clusterName: string;
  contentRole: ContentRole;
  rationale: string;
}

export interface ContentCluster {
  name: string;
  description?: string;
  existingArticles: string[];
  gapRecommendations: string[];
}

export interface InternalLinkOpportunity {
  sourceTitle: string;
  sourceSlug: string;
  recommendedAngle: string;
}

export interface ContentIntelligence {
  existingCount: number;
  summary: string;
  coveredTopics: string[];
  recommendedGaps: string[];
  clusters?: ContentCluster[];
  hierarchicalClusters?: HierarchicalCluster[];
  topicCoverage?: TopicCoverage;
  nextLogicalRecommendation?: NextLogicalRecommendation;
  internalLinkOpportunities?: InternalLinkOpportunity[];
  duplicateWarnings?: string[];
}

export interface ContentIdea {
  id: string;
  title: string;
  hook: string;
  contentType: ContentType;
  category: string;
  targetAudience: string;
  difficulty: ContentDifficulty;
  searchIntent: SearchIntent;
  keywords: string[];
  contentRelationship?: ContentRelationship;
  contentRole?: ContentRole;
  isNextLogicalArticle?: boolean;
  nextLogicalReason?: string;
  duplicateRisk?: DuplicateRisk;
  relatedArticleTitle?: string;
  relatedArticleSlug?: string;
  internalLinkOpportunity?: string;
  internalLinkingSuggestions?: InternalLinkDetail[];
}

export interface GenerateIdeasRequest {
  topic: string;
  contentGoal: ContentGoal;
  numberOfIdeas: number;
  existingCategories?: string[];
  language?: "en" | "vi";
}

export interface GenerateIdeasResponse {
  ideas: ContentIdea[];
  intelligence?: ContentIntelligence;
  status?: string;
  error?: string;
}

export interface GoalOptionConfig {
  value: ContentGoal;
  label: string;
  description: string;
  iconName: string;
}

export const CONTENT_GOAL_CONFIGS: GoalOptionConfig[] = [
  {
    value: "seo",
    label: "SEO Growth",
    description: "Target high-intent search queries to rank and capture organic traffic",
    iconName: "TrendingUp",
  },
  {
    value: "educational",
    label: "Educational",
    description: "Deep dive explanations, conceptual breakdowns, and comprehensive guides",
    iconName: "GraduationCap",
  },
  {
    value: "thought_leadership",
    label: "Thought Leadership",
    description: "Provocative viewpoints, architectural debates, and future perspectives",
    iconName: "Sparkles",
  },
  {
    value: "product",
    label: "Product Content",
    description: "Practical product reviews, buying guides, and hands-on feature tours",
    iconName: "PackageCheck",
  },
  {
    value: "news",
    label: "News / Trends",
    description: "Breaking tech updates, industry developments, and ecosystem trends",
    iconName: "Flame",
  },
];

// ─── Content Brief (Sprint 2) ────────────────────────────────────────────────

/** How the article is built. Keep in step with ARTICLE_FORMATS in the backend's content-studio/schemas.ts */
export const FORMAT_OPTIONS = [
  { value: "Buying guide", description: "Short answer first, who should buy, who should skip" },
  { value: "Comparison", description: "Verdict first, side-by-side table, choose A if / B if" },
  { value: "Tutorial", description: "What you need, steps in order, what usually goes wrong" },
  { value: "Myth-busting", description: "One common belief per section, and what is true" },
  { value: "Story", description: "A real event or problem, from what went wrong to what to learn" },
  { value: "Explainer", description: "A familiar situation, then how it really works" },
  { value: "Top list", description: "Most to least useful, each with its main drawback" },
  { value: "News", description: "What changed, who is affected, what to do now" },
] as const;
export type ArticleFormat = (typeof FORMAT_OPTIONS)[number]["value"];

export interface ContentAngle {
  reader: string;
  question: string;
  opinion: string;
  surprise: string;
}

export interface ContentBrief {
  targetAudience: string[];
  tone: string;
  length: string;
  category: string;
  objective: string;
  format?: ArticleFormat;
  angle?: ContentAngle;
  /** The author's own experience, results, prices or opinion. The AI must use it. */
  authorInput?: string;
  /** Lines with blanks (___) that help the author fill in Your Input. Never sent back to the AI. */
  inputStarters?: string[];
}

export interface GenerateBriefRequest {
  idea: ContentIdea;
  authorInput?: string;
  existingCategories?: string[];
  language?: "en" | "vi";
}

export interface GenerateBriefResponse {
  brief: ContentBrief;
  status?: string;
  error?: string;
}

export const TONE_OPTIONS = [
  "Practical",
  "Professional",
  "Beginner-friendly",
  "Technical",
  "Conversational",
  "Data-driven",
  "Opinionated",
  "Educational",
] as const;

export const LENGTH_OPTIONS = [
  "Short — 1,000–1,500 words",
  "Medium — 1,500–2,500 words",
  "Long — 2,500–3,500 words",
  "Deep Dive — 3,500–5,000 words",
] as const;

export const OBJECTIVE_OPTIONS = [
  "Explain",
  "Educate",
  "Compare",
  "Help users make a purchase decision",
  "Solve a technical problem",
  "Build topical authority",
  "Generate SEO traffic",
] as const;

export const DEFAULT_AUDIENCE_SUGGESTIONS = [
  "Beginner PC builders",
  "Intermediate gamers",
  "Developers",
  "Content creators",
  "AI enthusiasts",
  "System Architects",
  "Tech Enthusiasts",
] as const;

// ─── Outline & Writing Types ──────────────────────────────────────────────────

/** A picture planned for a section. The writer draws diagrams; the others become image placeholders. */
export interface SectionVisual {
  type: "diagram" | "screenshot" | "photo";
  query?: string;
  description: string;
}

export interface OutlineSection {
  id: string;
  heading: string;
  purpose: string;
  keyPoints: string[];
  visual?: SectionVisual;
}

export interface OutlineFaqItem {
  question: string;
  answerDirection: string;
}

export interface ContentOutline {
  title: string;
  introduction: string;
  sections: OutlineSection[];
  conclusion: string;
  faq?: OutlineFaqItem[];
  /** AI suggestions for the author to choose from */
  titleOptions?: string[];
  openingOptions?: string[];
  /** For search results: complete sentences, 160 characters at most */
  seoDescription?: string;
  /** English keywords the cover search starts with */
  coverQuery?: string;
  /** The chosen opening. The article starts with exactly this text; empty lets the AI write it. */
  opening?: string;
}

export interface GenerateOutlineRequest {
  idea: ContentIdea;
  contentBrief: ContentBrief;
  language?: "en" | "vi";
}

export interface GenerateOutlineResponse {
  outline: ContentOutline;
  status?: string;
  error?: string;
}

export type WritingStageId =
  | "brief"
  | "structure"
  | "writing"
  | "editing"
  | "blocks"
  | "editor";

export interface WritingStageStatus {
  id: WritingStageId;
  label: string;
  status: "idle" | "running" | "completed" | "error";
  error?: string;
}

import type {
  Sprint4ResearchReport,
  Sprint4FactCheckReport,
  Sprint4AEOReport,
} from "../../article/types/article.types.ts";

export type {
  Sprint4ResearchReport,
  Sprint4FactCheckReport,
  Sprint4AEOReport,
};

export interface CompletedArticleInfo {
  postId: string | null;
  url: string;
  title: string;
  locale?: string;
  completedAt: number;
  draft?: any;
}

// ─── Sprint 4 Governed Article Pipeline Contract ──────────────────────────────

export interface GenerateStudioArticleRequest {
  idea: ContentIdea;
  contentBrief: ContentBrief;
  outline?: ContentOutline;
  additionalInstructions?: string;
  enableResearch?: boolean;
  researchQuery?: string;
  enableFactCheck?: boolean;
  enableAEO?: boolean;
  enableEditorPass?: boolean;
  language?: "en" | "vi";
  articleId?: string;
  brandVoiceId?: string;
  forceNew?: boolean;
  async?: boolean;
  model?: string;
}

export interface GeneratedStudioArticleResult {
  outline: ContentOutline;
  markdown: string;
  html: string;
  blocks: unknown[];
  title: string;
  slug: string;
  wordCount: number;
  estimatedReadingTime: number;
  researchReport?: Sprint4ResearchReport;
  factCheckReport?: Sprint4FactCheckReport;
  aeoReport?: Sprint4AEOReport;
  reviewRequired?: boolean;
  published: false;
  requiresHumanApproval: true;
}

export interface GenerateStudioArticleResponse {
  status?: string;
  jobId: string;
  isReplayed?: boolean;
  job?: Record<string, unknown>;
  data?: GeneratedStudioArticleResult;
  error?: string;
}


