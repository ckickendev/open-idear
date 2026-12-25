"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslation } from "@/app/hook/useTranslation";
import { UserLinkCustom } from "@/components/common/LinkCustom";
import { getPostImageUrl } from "@/lib/utils/postImage";
import { getReadMinutes } from "@/lib/utils/readTime";

/** What a card needs; every feed returns at least this. */
export interface ArticleCardPost {
  title: string;
  slug?: string;
  description?: string;
  text?: string;
  readtime?: string | number;
  author?: { username?: string; name?: string };
}

/**
 * Post card: a compact row on phones, a picture-first card from `sm` up.
 * The title link covers the whole card, so there is one target per post.
 */
const Article = ({ postData }: { postData: ArticleCardPost }) => {
  const { t, lang } = useTranslation();
  const pathname = usePathname();
  const activeLocale = pathname?.startsWith("/vi") ? "vi" : lang || "en";
  const postUrl = activeLocale === "vi" ? `/vi/post/${postData.slug}` : `/post/${postData.slug}`;
  const summary = postData.description || postData.text;

  return (
    <article className="group relative flex h-full gap-4 rounded-xl border border-border/60 bg-card p-3 transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md sm:flex-col sm:gap-3 sm:p-4">
      <div className="relative size-24 shrink-0 overflow-hidden rounded-lg bg-muted sm:aspect-[16/10] sm:size-auto sm:w-full">
        <Image
          src={getPostImageUrl(postData)}
          alt=""
          fill
          className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.03]"
          sizes="(max-width: 640px) 96px, (max-width: 1024px) 50vw, 300px"
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="line-clamp-2 text-base font-semibold leading-snug tracking-tight text-foreground transition-colors group-hover:text-primary">
          <Link
            href={postUrl}
            className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {postData.title}
          </Link>
        </h3>

        {summary && (
          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground max-sm:hidden">
            {summary}
          </p>
        )}

        <div className="mt-auto flex items-center gap-1.5 pt-2 text-xs text-muted-foreground sm:pt-3">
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

export default Article;
