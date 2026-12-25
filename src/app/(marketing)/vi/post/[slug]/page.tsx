import type { Metadata } from "next";
import { getCoverCredit } from "@/lib/utils/postImage";
import { notFound, redirect } from "next/navigation";
import T from "@/components/common/T";
import ReadNext from "@/features/article/components/ReadNext";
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

// ─── Rendering ───────────────────────────────────────────────────────────────
// Rendered per request, with the data cached by serverFetch. Do not add
// generateStaticParams: the root layout reads headers(), so when that list comes back
// empty Next treats the route as static and every article answers 500 in production.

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

  const postData = await getPost(slug);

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
                credit: getCoverCredit(postData.image),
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

        {/* ── End of article: the same actions as at the top ── */}
        <div
          id="article-end"
          className="mt-12 flex flex-col gap-4 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="text-base font-semibold text-foreground">
            <T k="component.article.endPrompt" />
          </span>
          <PostSidebarActions postData={postData} variant="inline" />
        </div>
      </EditorialLayout>

      {/* ── Below-the-fold content ── */}
      <ReadNext slug={slug} categorySlug={postData.category?.slug} locale="vi" />

      <div id="comments" className="mx-auto w-full max-w-3xl scroll-mt-20 px-4 pb-16 pt-4 sm:px-6">
        <CommentSection postId={postData._id} />
      </div>
    </>
  );
}
