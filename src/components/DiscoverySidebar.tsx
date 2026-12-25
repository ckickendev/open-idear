"use client";

import { ENV } from "@/api/const";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState, useCallback, useRef } from "react";
import { usePathname } from "next/navigation";
import { useLanguageStore } from "@/store/useLanguage";
import { Library, GraduationCap, Star, ArrowRight } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import { formatVND } from "@/features/shop/utils/formatters";
import { getCachedFeed, setCachedFeed } from "@/lib/cache/feedCache";
import {
  FeedConnectionState,
  FeedConnectionStatus,
} from "@/components/common/FeedConnectionState";
import { getPostImageUrl } from "@/lib/utils/postImage";

// ─── Types ────────────────────────────────────────────────────────────────────

interface SidebarPost {
  _id: string;
  title: string;
  slug: string;
  readtime?: number;
  createdAt: string;
  author?: { name?: string; username?: string; avatar?: string };
  image?: { url?: string };
  hero?: { image?: { src?: string; alt?: string } };
  background?: string;
}

interface SidebarSeries {
  _id: string;
  title: string;
  slug: string;
  description?: string;
  image?: { url?: string };
  user?: { name?: string; username?: string };
}

interface SidebarCourse {
  _id: string;
  title: string;
  slug: string;
  price?: number;
  averageRating?: number;
  ratingCount?: number;
  description?: string;
  instructor?: { name?: string; username?: string; avatar?: string };
  thumbnail?: { url?: string };
}

interface SidebarData {
  trending: SidebarPost[];
  latestPosts: SidebarPost[];
  popularSeries: SidebarSeries[];
  featuredCourses: SidebarCourse[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** "3 days ago" / "3 ngày trước" */
function timeAgo(dateStr: string, locale = "en") {
  const minutes = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (minutes < 60) return format.format(-minutes, "minute");
  if (minutes < 1440) return format.format(-Math.floor(minutes / 60), "hour");
  return format.format(-Math.floor(minutes / 1440), "day");
}

// ─── Sub-components ───────────────────────────────────────────────────────────

const cardClass = "rounded-xl border border-border/60 bg-card p-4";

function SectionHeader({ label }: { label: string }) {
  return <h2 className="mb-2 text-base font-semibold text-foreground">{label}</h2>;
}

function PostSkeletons({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="flex gap-2.5 relative overflow-hidden before:absolute before:inset-0 before:-translate-x-full before:animate-[shimmer_1.8s_infinite] before:bg-gradient-to-r before:from-transparent before:via-foreground/5 dark:before:via-white/5 before:to-transparent"
        >
          <div className="w-10 h-10 rounded-lg bg-muted/70 flex-shrink-0 animate-pulse" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 bg-muted/80 rounded w-11/12 animate-pulse" />
            <div className="h-2.5 bg-muted/60 rounded w-2/3 animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}

function MiniPostCard({ post, activeLocale }: { post: SidebarPost; activeLocale?: string }) {
  const postHref = activeLocale === "vi" ? `/vi/post/${post.slug}` : `/post/${post.slug}`;
  const imageUrl = getPostImageUrl(post);

  return (
    <Link
      href={postHref}
      className="group flex gap-2.5 items-start hover:bg-accent/40 border border-transparent hover:border-border/30 rounded-xl p-1.5 -mx-1.5 transition-all duration-200"
    >
      {/* Thumbnail */}
      <div className="relative w-11 h-11 rounded-lg overflow-hidden flex-shrink-0 bg-muted border border-border/40">
        <Image
          src={imageUrl}
          alt={post.title}
          fill
          className="object-cover group-hover:scale-105 transition-transform duration-300"
          sizes="44px"
        />
      </div>

      {/* Text */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground line-clamp-2 group-hover:text-primary transition-colors leading-snug tracking-tight">
          {post.title}
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          {post.author?.name || post.author?.username || "Anonymous"} ·{" "}
          <span suppressHydrationWarning>{timeAgo(post.createdAt, activeLocale)}</span>
        </p>
      </div>
    </Link>
  );
}

function MiniSeriesCard({ series }: { series: SidebarSeries }) {
  return (
    <Link
      href={`/series/${series.slug}`}
      className="group flex gap-2.5 items-center hover:bg-accent/40 border border-transparent hover:border-border/30 rounded-xl p-1.5 -mx-1.5 transition-all duration-200"
    >
      <div className="relative w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 bg-muted">
        {series.image?.url ? (
          <Image src={series.image.url} alt={series.title} fill className="object-cover" sizes="40px" />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-primary/10 to-primary/20 flex items-center justify-center">
            <Library size={16} className="text-primary" aria-hidden="true" />
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground line-clamp-1 group-hover:text-primary transition-colors tracking-tight">
          {series.title}
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          {series.user?.name || series.user?.username || "Unknown"}
        </p>
      </div>
    </Link>
  );
}

function MiniCourseCard({ course }: { course: SidebarCourse }) {
  const { t } = useTranslation();
  return (
    <Link
      href={`/courses/${course.slug}`}
      className="group block hover:bg-accent/40 border border-transparent hover:border-border/30 rounded-xl p-2 -mx-1.5 transition-all duration-200"
    >
      <div className="flex gap-2.5 items-start">
        <div className="relative w-12 h-12 rounded-lg overflow-hidden flex-shrink-0 bg-muted">
          {course.thumbnail?.url ? (
            <Image src={course.thumbnail.url} alt={course.title} fill className="object-cover" sizes="48px" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-primary/10 to-primary/20 flex items-center justify-center">
              <GraduationCap size={16} className="text-primary" />
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground line-clamp-2 group-hover:text-primary transition-colors leading-snug tracking-tight">
            {course.title}
          </p>
          <div className="flex items-center gap-1.5 mt-1">
            {course.averageRating ? (
              <span className="flex items-center gap-0.5 text-xs text-amber-500 font-semibold">
                <Star size={9} fill="currentColor" /> {course.averageRating.toFixed(1)}
              </span>
            ) : null}
            <span className="text-xs font-bold text-primary">
              {course.price ? formatVND(course.price) : t("component.courses.free")}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

function MoreLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="mt-2 inline-flex min-h-8 items-center gap-1 rounded-sm text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {label} <ArrowRight size={14} aria-hidden="true" />
    </Link>
  );
}

function AffiliateCard() {
  const { t } = useTranslation();
  return (
    <div className={cardClass}>
      <p className="mb-1.5 text-sm font-medium text-primary">{t("component.sidebar.affiliateTitle")}</p>
      <p className="mb-1.5 text-base font-semibold leading-snug tracking-tight text-foreground">
        {t("component.sidebar.affiliateSubtitle")}
      </p>
      <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
        {t("component.sidebar.affiliateDescription")}
      </p>
      <a
        href="mailto:opentrashtech@gmail.com?subject=Affiliate%20Program%20Inquiry"
        className="inline-flex min-h-9 items-center rounded-lg border border-border px-4 text-sm font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("component.sidebar.affiliateJoin")}
      </a>
    </div>
  );
}

export interface DiscoverySidebarProps {
  initialData?: SidebarData;
  /** Sections the page already shows in its main column */
  hide?: (keyof SidebarData)[];
}

// ─── Main Component ────────────────────────────────────────────────────────────

export default function DiscoverySidebar({ initialData, hide = [] }: DiscoverySidebarProps = {}) {
  const { t } = useTranslation();
  const [data, setData] = useState<SidebarData | null>(initialData || null);
  const [isLoading, setIsLoading] = useState(!initialData);
  const [isRetrying, setIsRetrying] = useState(false);
  const [sidebarStatus, setSidebarStatus] = useState<FeedConnectionStatus>(
    initialData ? "empty" : "connecting"
  );
  const pathname = usePathname();
  const storeLang = useLanguageStore((state) => state.lang);
  const activeLocale = pathname?.startsWith("/vi") ? "vi" : (storeLang || "en");

  const cacheKey = `open_idear_feed_sidebar_${activeLocale}`;
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const fetchSidebar = useCallback(
    async (isManualRetry = false) => {
      const rootApi = ENV?.ROOT_API;
      if (!rootApi) {
        setIsLoading(false);
        return;
      }

      if (isManualRetry) {
        setIsRetrying(true);
      }

      // Check cache for instant load
      const cached = getCachedFeed<SidebarData>(cacheKey);
      if (cached && !isManualRetry) {
        setData(cached);
        setIsLoading(false);
      } else if (!cached) {
        setIsLoading(true);
      }

      const executeRequest = async (attempt = 1): Promise<any> => {
        try {
          const res = await fetch(
            `${rootApi}/post/getDiscoverySidebar?locale=${activeLocale}`,
            { signal: AbortSignal.timeout(10000) }
          );
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          return { data, status: res.status };
        } catch (err: any) {
          const isTimeoutOrNetwork =
            err?.name === "TimeoutError" ||
            err?.message?.includes("timeout") ||
            !err?.response;

          // Transparent 1x retry
          if (attempt === 1 && isTimeoutOrNetwork) {
            await new Promise((res) => setTimeout(res, 1200));
            return executeRequest(2);
          }
          throw err;
        }
      };

      try {
        const res = await executeRequest();
        if (!isMountedRef.current) return;

        if (res.status === 200 && res.data?.success) {
          const sidebarPayload: SidebarData = {
            trending: res.data.trending || [],
            latestPosts: res.data.latestPosts || [],
            popularSeries: res.data.popularSeries || [],
            featuredCourses: res.data.featuredCourses || [],
          };
          setData(sidebarPayload);
          setSidebarStatus("empty");
          setCachedFeed<SidebarData>(cacheKey, sidebarPayload);
        }
      } catch (err: any) {
        if (!isMountedRef.current) return;
        console.warn("Failed to fetch discovery sidebar:", err?.message || err);

        const isTimeout =
          err?.code === "ECONNABORTED" ||
          err?.message?.includes("timeout") ||
          err?.code === "ERR_NETWORK";

        setSidebarStatus(isTimeout ? "timeout" : "error");
      } finally {
        if (isMountedRef.current) {
          setIsLoading(false);
          setIsRetrying(false);
        }
      }
    },
    [activeLocale, cacheKey]
  );

  useEffect(() => {
    if (initialData) {
      return;
    }
    fetchSidebar();
  }, [fetchSidebar, initialData]);

  const loadingFirst = isLoading && !data;
  const isShown = (section: keyof SidebarData) =>
    !hide.includes(section) && (loadingFirst || Boolean(data?.[section]?.length));

  return (
    <aside className="hidden w-72 flex-shrink-0 lg:block xl:w-80">
      <div className="sticky top-24 space-y-5">
        {!data && !isLoading && (
          <div className={cardClass}>
            <FeedConnectionState
              compact={true}
              status={sidebarStatus}
              onRetry={() => fetchSidebar(true)}
              isRetrying={isRetrying}
              activeLocale={activeLocale}
            />
          </div>
        )}

        {/* A section without content is left out rather than shown empty */}
        {isShown("trending") && (
          <div className={cardClass}>
            <SectionHeader label={t("component.sidebar.trending")} />
            {loadingFirst ? (
              <PostSkeletons count={5} />
            ) : (
              data!.trending.map((post) => (
                <MiniPostCard key={post._id} post={post} activeLocale={activeLocale} />
              ))
            )}
          </div>
        )}

        {isShown("latestPosts") && (
          <div className={cardClass}>
            <SectionHeader label={t("component.sidebar.latestPosts")} />
            {loadingFirst ? (
              <PostSkeletons count={5} />
            ) : (
              <>
                {data!.latestPosts.map((post) => (
                  <MiniPostCard key={post._id} post={post} activeLocale={activeLocale} />
                ))}
                <MoreLink
                  href={activeLocale === "vi" ? "/vi/recently-post" : "/recently-post"}
                  label={t("component.sidebar.seeAllPosts")}
                />
              </>
            )}
          </div>
        )}

        {isShown("popularSeries") && (
          <div className={cardClass}>
            <SectionHeader label={t("component.sidebar.popularSeries")} />
            {loadingFirst ? (
              <PostSkeletons count={4} />
            ) : (
              <>
                {data!.popularSeries.map((series) => (
                  <MiniSeriesCard key={series._id} series={series} />
                ))}
                <MoreLink href="/series" label={t("component.sidebar.seeAllSeries")} />
              </>
            )}
          </div>
        )}

        {isShown("featuredCourses") && (
          <div className={cardClass}>
            <SectionHeader label={t("component.sidebar.courses")} />
            {loadingFirst ? (
              <PostSkeletons count={3} />
            ) : (
              <>
                {data!.featuredCourses.map((course) => (
                  <MiniCourseCard key={course._id} course={course} />
                ))}
                <MoreLink href="/courses" label={t("component.sidebar.browseAllCourses")} />
              </>
            )}
          </div>
        )}

        <AffiliateCard />
      </div>
    </aside>
  );
}
