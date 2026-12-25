"use client";

import { ENV } from "@/api/const";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useTranslation } from "@/app/hook/useTranslation";
import { BookOpen, Clock, Star, Users } from "lucide-react";
import ScrollRow from "@/components/common/ScrollRow";
import { stripHtmlToPlainText } from "@/features/editor/utils/studioHandoff";
import { formatVND } from "@/features/shop/utils/formatters";
import { CourseCardSkeleton } from "@/components/ui/Skeletons";
import { getCachedFeed, setCachedFeed } from "@/lib/cache/feedCache";

type Course = {
  _id: string;
  title: string;
  slug: string;
  description: string;
  price: number;
  discountPrice?: number;
  thumbnail: { url: string };
  instructor: { name: string; username: string; avatar: string };
  status: string;
  createdAt?: string;
  enrolledUsers?: string[];
  studentsCount?: number;
  averageRating?: number;
  ratingCount?: number;
  totalDuration?: number;
};

const formatDuration = (totalDuration: number) => {
  const hours = totalDuration / 3600;
  return hours >= 1
    ? `${Math.round(hours * 10) / 10}h`
    : `${Math.ceil(totalDuration / 60)}m`;
};

export interface RecentCoursesProps {
  initialCourses?: Course[];
}

const RecentCourses: React.FC<RecentCoursesProps> = ({ initialCourses }) => {
  const { t } = useTranslation();
  const [courses, setCourses] = useState<Course[]>(initialCourses || []);
  const [isLoading, setIsLoading] = useState(!initialCourses || initialCourses.length === 0);
  useEffect(() => {
    if (initialCourses && initialCourses.length > 0) {
      return;
    }

    let isMounted = true;
    const fetchCourses = async () => {
      const rootApi = ENV?.ROOT_API || "https://open-trash-tech-be.onrender.com/api";

      // Check cache for instant load
      const cached = getCachedFeed<Course[]>("open_idear_feed_recent_courses");
      if (cached && cached.length > 0) {
        setCourses(cached);
        setIsLoading(false);
      }

      try {
        const res = await fetch(
          `${rootApi}/course?limit=10&sort=-createdAt`,
          { signal: AbortSignal.timeout(10000) }
        );
        if (!isMounted) return;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        let fetchedCourses: Course[] = [];
        if (json?.data && Array.isArray(json.data)) {
          fetchedCourses = json.data;
        } else if (json?.courses && Array.isArray(json.courses)) {
          fetchedCourses = json.courses;
        }
        if (fetchedCourses.length > 0) {
          setCourses(fetchedCourses);
          setCachedFeed("open_idear_feed_recent_courses", fetchedCourses);
        }
      } catch (error) {
        console.warn("Could not fetch recent courses:", error);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };
    fetchCourses();

    return () => {
      isMounted = false;
    };
  }, [initialCourses]);

  if (courses.length === 0 && !isLoading) return null;

  return (
    <section>
      <ScrollRow
        title={t("component.courses.title", "Latest Courses")}
        description={t("component.courses.subtitle", "Courses just added — start learning today")}
        href="/courses/search?q="
        linkLabel={t("component.courses.viewAll", "View All")}
      >
        {isLoading
          ? Array.from({ length: 4 }).map((_, idx) => <CourseCardSkeleton key={idx} />)
          : courses.map((course) => (
              <CourseCard key={course._id} course={course} wide={courses.length === 1} />
            ))}
      </ScrollRow>
    </section>
  );
};

/** `wide` lays the card out as a row, so a single course does not leave an empty strip. */
function CourseCard({ course, wide }: { course: Course; wide: boolean }) {
  const { t } = useTranslation();
  const students = course.studentsCount || course.enrolledUsers?.length || 0;
  const onSale = Boolean(course.discountPrice && course.discountPrice < course.price);
  const finalPrice = onSale ? course.discountPrice! : course.price;
  const summary = wide ? stripHtmlToPlainText(course.description) : "";

  return (
    <Link
      href={`/courses/${course.slug}`}
      className={`group flex shrink-0 snap-start flex-col gap-3 rounded-xl border border-border/60 bg-card p-3 transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-4 ${
        wide ? "w-full sm:flex-row sm:gap-6" : "w-72"
      }`}
    >
      <div
        className={`relative aspect-video shrink-0 overflow-hidden rounded-lg bg-muted ${wide ? "sm:w-80" : ""}`}
      >
        {course.thumbnail?.url ? (
          <Image
            src={course.thumbnail.url}
            alt=""
            fill
            sizes={wide ? "(max-width: 640px) 100vw, 320px" : "288px"}
            className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-primary/10">
            <BookOpen size={28} className="text-primary" aria-hidden="true" />
          </div>
        )}
        {onSale && (
          <span className="absolute right-2 top-2 rounded-md bg-destructive px-2 py-0.5 text-xs font-semibold text-destructive-foreground">
            -{Math.round((1 - finalPrice / course.price) * 100)}%
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <h3
          className={`line-clamp-2 font-semibold leading-snug tracking-tight text-foreground transition-colors group-hover:text-primary ${
            wide ? "text-lg" : "text-base"
          }`}
        >
          {course.title}
        </h3>
        <p className="mt-1 truncate text-xs text-muted-foreground">
          {course.instructor?.name || course.instructor?.username}
        </p>
        {summary && (
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{summary}</p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {Boolean(course.averageRating && course.ratingCount) && (
            <span className="flex items-center gap-1">
              <Star size={12} className="fill-amber-500 text-amber-500" aria-hidden="true" />
              <span className="font-semibold text-foreground">{course.averageRating?.toFixed(1)}</span>
              ({course.ratingCount})
            </span>
          )}
          {Boolean(course.totalDuration) && (
            <span className="flex items-center gap-1">
              <Clock size={12} aria-hidden="true" />
              {formatDuration(course.totalDuration!)}
            </span>
          )}
          {students > 0 && (
            <span className="flex items-center gap-1">
              <Users size={12} aria-hidden="true" />
              {students} {t("component.courses.students", "students")}
            </span>
          )}
        </div>

        <div className="mt-auto flex items-baseline gap-2 pt-3">
          <span className="text-sm font-bold text-foreground">
            {finalPrice ? formatVND(finalPrice) : t("component.courses.free", "Free")}
          </span>
          {onSale && (
            <span className="text-xs text-muted-foreground line-through">{formatVND(course.price)}</span>
          )}
        </div>
      </div>
    </Link>
  );
}

export default RecentCourses;
