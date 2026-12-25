"use client";

import { ENV } from "@/api/const";
import React, { useEffect, useState, useCallback, useRef } from "react";
import { useTranslation } from "@/app/hook/useTranslation";
import { usePathname } from "next/navigation";
import SectionHeader from "@/components/common/SectionHeader";
import Article from "@/features/ideas/components/recently_post/Article";
import { PostCardSkeleton } from "@/components/ui/Skeletons";
import { getCachedFeed, setCachedFeed } from "@/lib/cache/feedCache";
import {
  FeedCachedNotice,
  FeedFloatingStatus,
  FeedConnectionStatus,
} from "@/components/common/FeedConnectionState";

export interface Post {
  _id: number;
  title: string;
  image: any;
  readtime: string | number;
  author: any;
  likes?: [any];
  slug: string;
  createdAt: string;
  text?: string;
  description?: string;
}

export interface HotPostProps {
  initialArticles?: Post[];
}

const HotPost: React.FC<HotPostProps> = ({ initialArticles }) => {
  const { t, lang } = useTranslation();
  const pathname = usePathname();
  const activeLocale = pathname?.startsWith("/vi") ? "vi" : (lang || "en");
  const [articles, setArticles] = useState<Post[]>(initialArticles || []);
  const [isLoading, setIsLoading] = useState(!initialArticles);
  const [isRetrying, setIsRetrying] = useState(false);
  const [feedStatus, setFeedStatus] = useState<FeedConnectionStatus>(
    initialArticles ? "empty" : "connecting"
  );
  const [isCached, setIsCached] = useState(false);
  const [hasRevalidationError, setHasRevalidationError] = useState(false);

  const cacheKey = `open_idear_feed_hot_${activeLocale}`;
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const fetchHotPost = useCallback(
    async (isManualRetry = false) => {
      const rootApi = ENV?.ROOT_API || "http://localhost:5001";

      if (isManualRetry) {
        setIsRetrying(true);
      }

      // Read from cache for instant 0ms perceived load time
      const cached = getCachedFeed<Post[]>(cacheKey);
      if (cached && !isManualRetry) {
        if (Array.isArray(cached) && cached.length > 0) {
          setArticles(cached);
          setIsCached(true);
          setIsLoading(false);
        }
      } else if (!cached) {
        setIsLoading(true);
      }

      const executeRequest = async (attempt = 1): Promise<any> => {
        try {
          const res = await fetch(
            `${rootApi}/post/getHotPostsWeek?limit=10&page=1&locale=${activeLocale}`,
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

        if (res.status === 200) {
          const fetchedPosts = res.data?.posts || [];
          setArticles(fetchedPosts);
          setFeedStatus(fetchedPosts.length > 0 ? "empty" : "empty");
          setIsCached(false);
          setHasRevalidationError(false);

          if (fetchedPosts.length > 0) {
            setCachedFeed<Post[]>(cacheKey, fetchedPosts);
          }
        }
      } catch (error: any) {
        if (!isMountedRef.current) return;

        console.warn("Could not fetch hot posts:", error?.message || error);

        const isTimeout =
          error?.code === "ECONNABORTED" ||
          error?.message?.includes("timeout") ||
          error?.code === "ERR_NETWORK";

        const resolvedStatus: FeedConnectionStatus = isTimeout ? "timeout" : "error";
        setFeedStatus(resolvedStatus);

        setArticles((currentArticles) => {
          if (currentArticles.length > 0) {
            setIsCached(true);
            setHasRevalidationError(true);
          }
          return currentArticles;
        });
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
    // An empty list from the server is an answer; only a failed fetch is retried here
    if (initialArticles) {
      return;
    }
    fetchHotPost();
  }, [fetchHotPost, initialArticles]);

  // A ranking needs a few entries: with fewer it is empty space or repeats the newest post
  if (articles.length < 3 && feedStatus === "empty" && !isLoading) return null;

  return (
    <section>
      <SectionHeader
        title={t("component.hotPost.title")}
        href="/top10ideas"
        linkLabel={t("component.hotPost.moreDes")}
      >
        {isCached && hasRevalidationError && (
          <FeedCachedNotice
            activeLocale={activeLocale}
            isRetrying={isRetrying}
            onRetry={() => fetchHotPost(true)}
          />
        )}
      </SectionHeader>

      {articles.length >= 3 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {articles.slice(0, 3).map((article) => (
            <Article key={article._id} postData={article} />
          ))}
        </div>
      ) : (
        <div className="relative">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <PostCardSkeleton key={idx} />
            ))}
          </div>
          <FeedFloatingStatus
            status={feedStatus}
            isRetrying={isRetrying}
            onRetry={() => fetchHotPost(true)}
            activeLocale={activeLocale}
          />
        </div>
      )}
    </section>
  );
};

export default HotPost;
