"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslation } from "@/app/hook/useTranslation";
import { UserLinkCustom } from "@/components/common/LinkCustom";
import { getPostImageUrl } from "@/lib/utils/postImage";
import { getReadMinutes } from "@/lib/utils/readTime";
import type { ArticleCardPost } from "./Article";

/** The newest post, shown large at the top of the feed. */
const MainFeature = ({ postData }: { postData: ArticleCardPost }) => {
  const { t, lang } = useTranslation();
  const pathname = usePathname();
  const activeLocale = pathname?.startsWith("/vi") ? "vi" : lang || "en";
  const postUrl = activeLocale === "vi" ? `/vi/post/${postData.slug}` : `/post/${postData.slug}`;
  const summary = postData.description || postData.text;

  return (
    <article className="group relative flex h-full w-full flex-col gap-4 rounded-xl border border-border/60 bg-card p-3 transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md sm:p-4 md:flex-row md:gap-6">
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg bg-muted md:aspect-auto md:min-h-[320px] md:w-1/2">
        <Image
          src={getPostImageUrl(postData)}
          alt=""
          fill
          priority
          className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.02]"
          sizes="(max-width: 768px) 100vw, 420px"
        />
      </div>
      <div className="flex w-full flex-col md:w-1/2 md:py-3 md:pr-2">
        <span className="mb-3 w-fit rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
          {t("component.lastest_feature.newest")}
        </span>

        <h3 className="line-clamp-4 text-xl font-bold leading-snug tracking-tight text-foreground transition-colors group-hover:text-primary md:text-2xl">
          <Link
            href={postUrl}
            className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {postData.title}
          </Link>
        </h3>

        {summary && (
          <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-muted-foreground">{summary}</p>
        )}

        <div className="mt-auto flex items-center gap-1.5 pt-4 text-xs text-muted-foreground">
          <UserLinkCustom
            className="relative z-10 truncate py-1 transition-colors hover:text-foreground"
            username={postData.author?.username}
            name={postData.author?.username || postData.author?.name || "Unknown"}
          />
          <span aria-hidden="true">·</span>
          <span className="shrink-0">
            {getReadMinutes(postData)} {t("component.article.minRead", "min read")}
          </span>
        </div>
      </div>
    </article>
  );
};

export default MainFeature;
