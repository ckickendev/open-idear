"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronRight, FileText, Library } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import ScrollRow from "@/components/common/ScrollRow";
import SectionHeader from "@/components/common/SectionHeader";
import SeriesCard from "@/features/series/components/SeriesCard";
import type { SeriesDetail, SeriesListItem } from "../getSeries";

export default function SeriesView({
  series,
  others,
}: {
  series: SeriesDetail;
  others: SeriesListItem[];
}) {
  const { t, lang } = useTranslation();
  const { posts, user } = series;
  const cover = series.image?.url || posts.find((post) => post.image?.url)?.image?.url;
  const author = user?.name || user?.username;
  const postHref = (slug: string) => `${lang === "vi" ? "/vi" : ""}/post/${slug}`;

  return (
    <div className="bg-background text-foreground">
      <header className="border-b border-border/60 bg-muted/40">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_26rem] lg:items-center lg:gap-14 lg:px-8 lg:py-12">
          <div className="min-w-0">
            <nav aria-label={t("seriesPage.breadcrumb")} className="mb-4 flex items-center gap-1.5 text-sm">
              <Link
                href="/series"
                className="rounded-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t("seriesPage.title")}
              </Link>
              <ChevronRight size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
              <span aria-current="page" className="truncate text-muted-foreground">
                {series.title}
              </span>
            </nav>

            <h1 className="text-balance break-words text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
              {series.title}
            </h1>
            {series.description && (
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                {series.description}
              </p>
            )}

            <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              {author &&
                (user?.username ? (
                  <Link
                    href={`/profile/${user.username}`}
                    className="rounded-sm font-medium text-foreground hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {author}
                  </Link>
                ) : (
                  <span className="font-medium text-foreground">{author}</span>
                ))}
              {author && posts.length > 0 && <span aria-hidden="true">·</span>}
              {posts.length > 0 && (
                <span>
                  {t(posts.length === 1 ? "seriesPage.countOne" : "seriesPage.count", { count: posts.length })}
                </span>
              )}
            </p>

            {posts.length > 0 && (
              <Link
                href={postHref(posts[0].slug)}
                className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {t("seriesPage.start")}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
          </div>

          <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-border/60 bg-muted max-lg:order-first max-sm:aspect-video">
            {cover ? (
              <Image
                src={cover}
                alt=""
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 416px"
                className="object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center bg-primary/10">
                <Library size={44} className="text-primary" aria-hidden="true" />
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-14 px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <section>
          <SectionHeader
            title={t("seriesPage.listTitle")}
            description={posts.length > 1 ? t("seriesPage.listDesc") : undefined}
          />
          {posts.length > 0 ? (
            <ol className="max-w-4xl divide-y divide-border/60 border-y border-border/60">
              {posts.map((post, index) => (
                <li
                  key={post._id}
                  className="group relative flex items-center gap-3 py-3 transition-colors hover:bg-muted/40 sm:gap-5 sm:px-3"
                >
                  <span
                    aria-hidden="true"
                    className="w-6 shrink-0 text-center text-sm font-semibold tabular-nums text-muted-foreground"
                  >
                    {index + 1}
                  </span>
                  <div className="relative aspect-[16/10] w-24 shrink-0 overflow-hidden rounded-lg bg-muted sm:w-36">
                    {post.image?.url ? (
                      <Image src={post.image.url} alt="" fill sizes="144px" className="object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center bg-primary/10">
                        <FileText size={22} className="text-primary" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <h3 className="min-w-0 flex-1 text-sm font-semibold leading-snug transition-colors group-hover:text-primary sm:text-base">
                    <Link
                      href={postHref(post.slug)}
                      className="line-clamp-4 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
                    >
                      {post.title}
                    </Link>
                  </h3>
                  <ChevronRight
                    size={18}
                    aria-hidden="true"
                    className="shrink-0 text-muted-foreground max-sm:hidden"
                  />
                </li>
              ))}
            </ol>
          ) : (
            <p className="rounded-xl border border-dashed border-border px-6 py-14 text-center text-sm text-muted-foreground">
              {t("seriesPage.noPosts")}
            </p>
          )}
        </section>

        {others.length > 0 && (
          <section>
            <ScrollRow title={t("seriesPage.more")} href="/series" linkLabel={t("component.courses.viewAll")}>
              {others.map((item) => (
                <SeriesCard key={item.series._id} {...item} className="w-60 shrink-0 snap-start" />
              ))}
            </ScrollRow>
          </section>
        )}
      </div>
    </div>
  );
}
