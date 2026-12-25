import { serverFetch } from "@/lib/api/serverFetch";
import Article, { type ArticleCardPost } from "@/features/ideas/components/recently_post/Article";
import T from "@/components/common/T";

interface ReadNextProps {
  slug: string;
  categorySlug?: string;
  locale: "en" | "vi";
}

const COUNT = 3;

/** Articles of the same topic first, then the newest ones. Shows nothing when there are none. */
export default async function ReadNext({ slug, categorySlug, locale }: ReadNextProps) {
  const [sameTopic, recent] = await Promise.all([
    categorySlug
      ? serverFetch<{ posts: ArticleCardPost[] }>(
          `/category/getPostsByCategorySlug/${categorySlug}/1?locale=${locale}`,
          { tags: ["posts", `category-${categorySlug}`], revalidate: 3600, timeoutMs: 8000 }
        )
      : null,
    serverFetch<{ recentlyData?: { posts?: ArticleCardPost[] } }>(
      `/post/getRecentlyData?locale=${locale}`,
      { tags: ["posts", "feed-home"], revalidate: 1800, timeoutMs: 8000 }
    ),
  ]);

  const bySlug = new Map<string, ArticleCardPost>();
  for (const post of [...(sameTopic?.data?.posts ?? []), ...(recent.data?.recentlyData?.posts ?? [])]) {
    if (post?.slug && post.slug !== slug && !bySlug.has(post.slug)) bySlug.set(post.slug, post);
  }
  const posts = [...bySlug.values()].slice(0, COUNT);
  if (posts.length === 0) return null;

  return (
    <section
      aria-labelledby="read-next"
      className="mx-auto w-full max-w-[1092px] px-4 py-12 md:px-6 min-[1100px]:px-8"
    >
      <h2 id="read-next" className="mb-5 text-xl font-bold tracking-tight text-foreground md:text-2xl">
        <T k="component.article.readNext" />
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
        {posts.map((post) => (
          <Article key={post.slug} postData={post} />
        ))}
      </div>
    </section>
  );
}
