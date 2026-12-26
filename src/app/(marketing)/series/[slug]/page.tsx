import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SeriesView from "./SeriesView";
import { getOtherSeries, getSeriesDetail } from "../getSeries";

interface SeriesPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: SeriesPageProps): Promise<Metadata> {
  const { slug } = await params;
  const series = await getSeriesDetail(slug);
  if (!series) {
    return { title: "Series Not Found | OpenIdear", robots: { index: false, follow: false } };
  }

  const title = `${series.title.trim()} | OpenIdear`;
  const description =
    series.description?.slice(0, 160) || series.posts.map((post) => post.title).join(" · ").slice(0, 160);
  const cover = series.image?.url || series.posts.find((post) => post.image?.url)?.image?.url;
  return {
    title,
    description,
    openGraph: { title, description, images: [cover || "/banner/banner_standard.png"] },
    // Nothing to read yet
    ...(series.posts.length === 0 ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function SeriesDetailPage({ params }: SeriesPageProps) {
  const { slug } = await params;
  const [series, others] = await Promise.all([getSeriesDetail(slug), getOtherSeries(slug)]);
  if (!series) notFound();

  return <SeriesView series={series} others={others} />;
}
