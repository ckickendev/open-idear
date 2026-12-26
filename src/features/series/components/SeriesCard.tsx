"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Library } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";

export interface SeriesCardData {
  _id: string;
  slug: string;
  title: string;
  description?: string;
  image?: { url: string } | null;
  user?: { name?: string; username?: string } | null;
}

interface SeriesCardProps {
  series: SeriesCardData;
  /** Published articles; left out when the feed does not give a reliable number */
  postCount?: number;
  /** Used when the series has no picture of its own */
  fallbackImage?: string;
  /** Width classes: `w-60 shrink-0 snap-start` in a ScrollRow */
  className?: string;
}

export default function SeriesCard({
  series,
  postCount,
  fallbackImage,
  className = "",
}: SeriesCardProps) {
  const { t } = useTranslation();
  const [coverFailed, setCoverFailed] = useState(false);
  const cover = series.image?.url || fallbackImage;
  const author = series.user?.name || series.user?.username;

  return (
    <Link
      href={`/series/${series.slug}`}
      className={`group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}
    >
      <div className="relative mb-3 aspect-[16/10] overflow-hidden rounded-xl border border-border/60 bg-muted">
        {cover && !coverFailed ? (
          <Image
            src={cover}
            alt=""
            fill
            onError={() => setCoverFailed(true)}
            sizes="(max-width: 640px) 100vw, 400px"
            className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-primary/10">
            <Library size={32} className="text-primary" aria-hidden="true" />
          </div>
        )}
      </div>
      <h3 className="line-clamp-2 text-base font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
        {series.title}
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">
        {[
          postCount ? t(postCount === 1 ? "seriesPage.countOne" : "seriesPage.count", { count: postCount }) : "",
          author,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </Link>
  );
}
