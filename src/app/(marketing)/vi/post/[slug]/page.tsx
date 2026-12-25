import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import HotPost from "@/features/ideas/components/hot_post/HotPost";
import CommentSection from "@/app/(marketing)/post/[slug]/CommentSection";
import PostSidebarActions from "@/app/(marketing)/post/[slug]/PostSideBarActions";
import ArticleLocaleSync from "@/components/ArticleLocaleSync";
import ArticleRenderer from "@/features/article/components/ArticleRenderer";
import EditorialLayout from "@/features/article/layout/EditorialLayout";
import ArticleMeta from "@/features/article/components/ArticleMeta";
import { ArticleVersionAction } from "@/features/article/versioning/components/ArticleVersionAction";
import TableOfContents from "@/features/article/components/TableOfContents";
import ReadingProgress from "@/features/article/components/ReadingProgress";
import { buildCanonicalTableOfContents } from "@/features/article/utils/buildTableOfContents";
import { calculateReadingTime } from "@/features/article/utils/calculateReadingTime";
import { ReadingTrackerWrapper } from "@/features/reading";
import { buildPostMetadata, getPostStructuredData, JsonLd } from "@/features/seo";
import { serverFetch } from "@/lib/api/serverFetch";
import "@/styles/editorial.css";

// ─── Route Segment Config ───────────────────────────────────────────────────
// Fallback to on-demand generation for articles outside the top 100
export const dynamicParams = true;

// ─── Pre-render Vietnamese Top 100 Articles at Build Time ────────────────────

export async function generateStaticParams() {
  try {
    const { data } = await serverFetch<any>(
      "/post/getHotPostsWeek?limit=100&page=1&locale=vi",
      {
        tags: ["posts"],
        revalidate: 86400,
        timeoutMs: 5000, // 5s build-time timeout
      }
    );

    const posts = data?.posts || (Array.isArray(data) ? data : []);
    if (!Array.isArray(posts)) return [];

    return posts
      .filter((p: any) => Boolean(p.slug))
      .map((p: any) => ({ slug: p.slug }));
  } catch (err) {
    console.warn("[generateStaticParams:vi-post] Fallback to on-demand generation:", err);
    return [];
  }
}

// ─── Post Fetcher ────────────────────────────────────────────────────────────

async function getPost(slug: string) {
  const { data } = await serverFetch<{ post: any }>(
    `/post/getPostBySlug/${slug}?locale=vi`,
    {
      tags: ["posts", `post-${slug}`],
      revalidate: 3600,
      timeoutMs: 8000,
    }
  );

  return data?.post || null;
}

// ─── Server-Side Metadata Generator ──────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const postData = await getPost(slug);

  if (!postData || postData.published === false) {
    return {
      title: "Bài viết không tìm thấy | OpenIdear",
      robots: { index: false, follow: false },
    };
  }

  // Detect fallback status: if returned activeLocale is not 'vi', post is an untranslated fallback
  const isFallback = postData.activeLocale !== "vi";

  return buildPostMetadata({
    ...postData,
    activeLocale: isFallback ? "en" : "vi",
    isFallback,
  });
}

export default async function ViPostLists({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const getRandomTopic = async () => {
    const { data } = await serverFetch<{ topic: any[] }>(
      "/category/getRandomTopic?limit=5&page=1",
      {
        tags: ["categories", "topics"],
        revalidate: 3600,
        timeoutMs: 8000,
      }
    );
    return data?.topic || [];
  };

  const postData = await getPost(slug);
  const randomTopic = await getRandomTopic();

  // Hide unpublished content and drafts from public viewers
  if (!postData || postData.published === false) {
    notFound();
  }

  // Canonical locale routing guard: if a translated Vietnamese slug exists and differs from requested slug, redirect to canonical Vietnamese slug
  if (postData.activeLocale === "vi" && postData.alternateUrls?.vi && postData.slug !== slug) {
    redirect(postData.alternateUrls.vi);
  }

  // Fallback detection: if activeLocale is not 'vi', English fallback is being served
  const isFallback = postData.activeLocale !== "vi";

  // Build TOC items server-side aligned with the canonical rendered source (HTML -> Blocks -> Markdown)
  const tocItems = buildCanonicalTableOfContents({
    contentVersion: postData.contentVersion ?? "html-v1",
    blocks: postData.blocks ?? null,
    htmlContent: postData.content,
    markdownContent: postData.markdown,
  });
  const hasToc = tocItems.length > 0;

  // Prefer authoritative backend readtime calculated from latest content; fallback to block estimate
  const calculatedReadingTime = calculateReadingTime(postData.blocks ?? null);
  const displayReadingTime: number | undefined =
    (typeof postData.readtime === "number" && postData.readtime > 0
      ? postData.readtime
      : undefined) ??
    postData.aiContext?.writerOutput?.estimatedReadingTime ??
    (calculatedReadingTime.readingTimeMinutes > 0
      ? calculatedReadingTime.readingTimeMinutes
      : undefined);

  // Generate server-side Schema.org JSON-LD structured data objects
  const structuredData = getPostStructuredData(postData);

  return (
    <>
      {/* ── Synchronize active locale and alternate URLs to client state ── */}
      <ArticleLocaleSync activeLocale={isFallback ? "vi" : postData.activeLocale} alternateUrls={postData.alternateUrls} />

      {/* ── Schema.org Structured Data (JSON-LD) ── */}
      <JsonLd data={structuredData.article} />
      <JsonLd data={structuredData.breadcrumb} />
      {structuredData.faq && <JsonLd data={structuredData.faq} />}

      {/* ── Translation Fallback Notice ── */}
      {isFallback && (
        <div className="max-w-4xl mx-auto px-4 pt-6 pb-2">
          <div className="bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 px-4 py-3 rounded-lg flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-xl" aria-hidden="true">🌐</span>
              <div>
                <p className="font-semibold text-sm">Chưa có bản dịch tiếng Việt</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Bài viết này chưa được dịch sang tiếng Việt và đang hiển thị nội dung tiếng Anh gốc.
                </p>
              </div>
            </div>
            <a
              href={`/post/${postData.slug}`}
              className="text-xs font-medium text-primary hover:underline whitespace-nowrap"
            >
              Xem trang gốc &rarr;
            </a>
          </div>
        </div>
      )}

      {/* ── Reading Progress Bar — fixed at viewport top, zero layout shift ── */}
      <ReadingProgress />

      {/* ── Reading Progress Tracker & Resume Toast ── */}
      <ReadingTrackerWrapper articleId={postData._id} slug={slug} />

      {/* ── Editorial Layout wraps the entire article reading experience ── */}
      <EditorialLayout
        hasToc={hasToc}
        hero={
          <div
            className={`ed-hero ${postData.background ? "ed-hero--custom-bg rounded-2xl p-6 md:p-8 my-4" : ""}`}
            style={
              postData.background
                ? postData.background.startsWith("http") || postData.background.startsWith("/")
                  ? {
                      backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,0.3), rgba(0,0,0,0.65)), url(${postData.background})`,
                      backgroundSize: "cover",
                      backgroundPosition: "center",
                    }
                  : { background: postData.background }
                : undefined
            }
          >
            {/* Article Metadata Header with Eyebrow, Title, Author & Actions, and Framed Cover Image */}
            <ArticleMeta
              category={postData.category?.name}
              title={postData.title}
              description={postData.description}
              author={
                postData.author
                  ? {
                      name:
                        postData.author.name ||
                        postData.author.username ||
                        "Tác giả",
                      username:
                        postData.author.username ||
                        postData.author.name,
                      avatarUrl:
                        postData.author.avatar ||
                        postData.author.avatarUrl,
                      role: postData.author.role,
                    }
                  : undefined
              }
              publishedAt={postData.createdAt}
              updatedAt={postData.updatedAt}
              readingTimeMinutes={displayReadingTime}
              tags={postData.tags}
              coverImage={{
                url: postData.image?.url || "/banner/openidear3.webp",
                description: postData.image?.description,
              }}
              versionAction={
                <ArticleVersionAction
                  slug={slug}
                  postId={postData._id}
                  currentVersion={postData.latestVersion || postData.currentVersionId?.version || "1.0"}
                  currentContent={postData.content || postData.text || ""}
                  authorId={postData.author?._id || postData.author}
                  variant="badge"
                />
              }
              actions={<PostSidebarActions postData={postData} variant="inline" />}
              locale="vi"
            />

            {/* Desktop Floating Actions on scroll */}
            <PostSidebarActions postData={postData} variant="floating" />
          </div>
        }
        toc={
          hasToc ? (
            <TableOfContents items={tocItems} variant="desktop" />
          ) : undefined
        }
        tocMobile={
          hasToc ? (
            <TableOfContents items={tocItems} variant="mobile" />
          ) : undefined
        }
      >
        {/* ── Article Body — canonical HTML-first rendering ── */}
        <ArticleRenderer
          contentVersion={postData.contentVersion ?? "html-v1"}
          blocks={postData.blocks ?? null}
          htmlContent={postData.content}
          markdownContent={postData.markdown}
          isDark={false}
        />

        {/* ── Related Topics ── */}
        <div style={{ marginTop: "var(--ed-space-12)", borderTop: "1px solid var(--ed-border)", paddingTop: "var(--ed-space-8)" }}>
          <p style={{ fontSize: "var(--ed-text-xl)", marginBottom: "var(--ed-space-6)", fontWeight: "var(--ed-weight-bold)", color: "var(--ed-text-primary)" }}>
            Chủ đề liên quan
          </p>
          {randomTopic && randomTopic.length > 0 ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--ed-space-3)" }}>
              {randomTopic.map((topic: { _id: string; slug: string; name: string }) => (
                <a
                  key={topic._id}
                  href={`/category/${topic.slug}`}
                  className="ed-badge"
                >
                  {topic.name}
                </a>
              ))}
            </div>
          ) : (
            <p style={{ color: "var(--ed-text-tertiary)" }}>Không có chủ đề liên quan.</p>
          )}
        </div>
      </EditorialLayout>

      {/* ── Below-the-fold content ── */}
      <div className="max-w-full mx-auto px-4 py-8 bg-background">
        <HotPost />
      </div>

      <div id="comments" className="max-w-4xl mx-auto px-4 py-8 bg-background">
        <CommentSection postId={postData._id} />
      </div>
    </>
  );
}
