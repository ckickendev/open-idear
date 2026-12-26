import { serverFetch } from "@/lib/api/serverFetch";
import type { SeriesCardData } from "@/features/series/components/SeriesCard";

export interface SeriesPost {
  _id: string;
  title: string;
  slug: string;
  image?: { url: string } | null;
}

export interface SeriesDetail extends SeriesCardData {
  posts: SeriesPost[];
}

/** One series with its published articles, in reading order. */
export async function getSeriesDetail(slug: string): Promise<SeriesDetail | null> {
  const { data } = await serverFetch<{ data?: SeriesDetail }>(
    `/series/getSeriesBySlug?slug=${encodeURIComponent(slug)}`,
    { tags: ["series", "posts", `series-${slug}`], revalidate: 3600, timeoutMs: 8000 }
  );
  if (!data?.data) return null;
  return { ...data.data, posts: data.data.posts || [] };
}

export interface SeriesListItem {
  series: SeriesCardData;
  postCount?: number;
  fallbackImage?: string;
}

/**
 * The list endpoints also count drafts and carry few pictures, so the article count and
 * the spare cover come from each series itself. Series with nothing to read are left out.
 */
async function toListItems(list: SeriesCardData[]): Promise<SeriesListItem[]> {
  const items = await Promise.all(
    list.map(async (series): Promise<SeriesListItem> => {
      const detail = await getSeriesDetail(series.slug);
      return {
        series,
        postCount: detail?.posts.length,
        fallbackImage: detail?.posts.find((post) => post.image?.url)?.image?.url,
      };
    })
  );
  return items.filter((item) => item.postCount !== 0);
}

/** `null` means the backend could not be reached. */
export async function getSeriesList(): Promise<SeriesListItem[] | null> {
  const { data, ok } = await serverFetch<{ series?: SeriesCardData[] }>("/series/getHotSeries", {
    tags: ["series", "posts"],
    revalidate: 3600,
    timeoutMs: 8000,
  });
  return ok ? toListItems(data?.series || []) : null;
}

/** Other series by the same author. */
export async function getOtherSeries(slug: string): Promise<SeriesListItem[]> {
  const { data } = await serverFetch<{ anotherSeries?: SeriesDetail[] }>(
    `/series/getAnotherSeriesBySlug?slug=${encodeURIComponent(slug)}`,
    { tags: ["series", "posts"], revalidate: 3600, timeoutMs: 8000 }
  );
  return toListItems((data?.anotherSeries || []).filter((series) => series.posts?.length > 0));
}
