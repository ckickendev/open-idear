"use client";

import { useTranslation } from "@/app/hook/useTranslation";
import { useEffect, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { ENV } from "@/api/const";
import { ArrowRight, ChevronRight, PenSquare } from "lucide-react";

interface BannerProps {
  /** Categories that have articles, from the home feed */
  topics?: { name: string; slug: string }[];
}

export default function Banner({ topics = [] }: BannerProps) {
  const { t, lang } = useTranslation();
  const [stats, setStats] = useState<{ articles?: number; courses?: number }>({});

  // Fetch dynamic statistics from the backend
  useEffect(() => {
    let isMounted = true;

    const fetchStats = async () => {
      const rootApi = ENV?.ROOT_API;
      if (!rootApi) return;

      try {
        const [postsResult, coursesResult] = await Promise.allSettled([
          axios.get(`${rootApi}/post/getAllPosts?limit=1`, { timeout: 10000 }),
          axios.get(`${rootApi}/course?limit=1`, { timeout: 10000 }),
        ]);

        if (!isMounted) return;

        let totalPosts: number | undefined;
        let totalCourses: number | undefined;

        if (postsResult.status === "fulfilled") {
          const postData = postsResult.value?.data;
          totalPosts =
            typeof postData?.countData === "number"
              ? postData.countData
              : typeof postData?.total === "number"
                ? postData.total
                : Array.isArray(postData?.posts)
                  ? postData.posts.length
                  : undefined;
        }

        if (coursesResult.status === "fulfilled") {
          const courseData = coursesResult.value?.data;
          totalCourses =
            typeof courseData?.pagination?.totalItems === "number"
              ? courseData.pagination.totalItems
              : typeof courseData?.total === "number"
                ? courseData.total
                : Array.isArray(courseData?.courses)
                  ? courseData.courses.length
                  : Array.isArray(courseData?.data)
                    ? courseData.data.length
                    : undefined;
        }

        setStats({ articles: totalPosts, courses: totalCourses });
      } catch (error) {
        // Use console.warn instead of console.error to avoid triggering Next.js dev error overlay
        console.warn("Could not fetch banner stats:", error);
      }
    };

    fetchStats();

    return () => {
      isMounted = false;
    };
  }, []);

  // One article or course is not a number worth showing off
  const facts = [
    { value: stats.articles, label: t("component.banner.statArticles") },
    { value: stats.courses, label: t("component.banner.statCourses") },
  ].filter(({ value }) => value && value > 1);
  const homePrefix = lang === "vi" ? "/vi" : "";
  const secondaryClass =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300";

  return (
    <section className="relative w-full overflow-hidden border-b border-border/60 bg-[#0A0D14] py-12 lg:py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(#1E293B_1px,transparent_1px)] opacity-40 [background-size:24px_24px]"
      />

      <div className="relative mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-16 lg:px-8">
        <div className="max-w-2xl flex-1">
          <p className="mb-4 text-sm font-medium text-blue-300">{t("component.banner.badge")}</p>

          <h1 className="text-balance text-4xl font-extrabold leading-[1.12] tracking-tight text-white sm:text-5xl">
            {t("component.banner.headline")}
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
            {t("component.banner.description")}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href={`${homePrefix}/recently-post`}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
            >
              {t("component.banner.ctaSecondary")}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link href="/courses" className={`${secondaryClass} border border-white/20 bg-white/5 hover:bg-white/15`}>
              {t("component.banner.ctaPrimary")}
            </Link>
            <Link href="/create" className={`${secondaryClass} hover:bg-white/10`}>
              <PenSquare size={16} aria-hidden="true" />
              {t("component.banner.create")}
            </Link>
          </div>

          {/* Live totals from the backend; the height is kept so nothing jumps when they load */}
          <p className="mt-6 min-h-5 text-sm text-slate-400">
            {facts.map(({ value, label }, index) => (
              <span key={label}>
                {index > 0 && " · "}
                <span className="font-semibold text-white">
                  {value!.toLocaleString(lang === "vi" ? "vi-VN" : "en-US")}
                </span>{" "}
                {label.toLowerCase()}
              </span>
            ))}
          </p>
        </div>

        {topics.length > 0 && (
          <nav
            aria-labelledby="hero-topics"
            className="hidden w-full max-w-sm shrink-0 rounded-2xl border border-white/10 bg-white/5 p-3 lg:block"
          >
            <h2 id="hero-topics" className="px-3 pb-2 pt-2 text-sm font-semibold text-slate-300">
              {t("component.banner.topics")}
            </h2>
            <ul>
              {topics.slice(0, 5).map((topic) => (
                <li key={topic.slug}>
                  <Link
                    href={`/category/${topic.slug}`}
                    className="group flex min-h-12 items-center justify-between rounded-lg px-3 text-base font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                  >
                    {topic.name}
                    <ChevronRight
                      size={18}
                      aria-hidden="true"
                      className="text-slate-400 transition-transform group-hover:translate-x-0.5"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </section>
  );
}
