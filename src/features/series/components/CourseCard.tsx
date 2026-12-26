"use client";

import Link from "next/link";
import Image from "next/image";
import { BookOpen, Clock, Star, Users } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import { stripHtmlToPlainText } from "@/features/editor/utils/studioHandoff";
import { formatVND } from "@/features/shop/utils/formatters";
import { formatCourseDuration, getCoursePricing } from "../utils/courseDisplay";

export interface CourseCardData {
  _id: string;
  title: string;
  slug: string;
  description?: string;
  price: number;
  discountPrice?: number;
  thumbnail?: { url: string };
  instructor?: { name?: string; username?: string; avatar?: string };
  category?: { name: string; slug: string } | null;
  enrolledUsers?: string[];
  studentsCount?: number;
  averageRating?: number;
  ratingCount?: number;
  totalDuration?: number;
}

interface CourseCardProps {
  course: CourseCardData;
  /** `row` for ScrollRow, `grid` fills its cell, `wide` puts the picture beside the text */
  layout?: "row" | "grid" | "wide";
}

const LAYOUTS = {
  row: "w-72 shrink-0 snap-start",
  grid: "h-full w-full",
  wide: "w-full shrink-0 snap-start sm:flex-row sm:gap-6",
};

/** The one course card for the home page, the course pages and the search results. */
export default function CourseCard({ course, layout = "row" }: CourseCardProps) {
  const { t } = useTranslation();
  const wide = layout === "wide";
  const students = course.studentsCount || course.enrolledUsers?.length || 0;
  const { finalPrice, listPrice, percentOff, onSale } = getCoursePricing(course);
  const summary = wide ? stripHtmlToPlainText(course.description) : "";

  return (
    <Link
      href={`/courses/${course.slug}`}
      className={`group flex flex-col gap-3 rounded-xl border border-border/60 bg-card p-3 transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-4 ${LAYOUTS[layout]}`}
    >
      <div
        className={`relative aspect-video shrink-0 overflow-hidden rounded-lg bg-muted ${wide ? "sm:w-80" : ""}`}
      >
        {course.thumbnail?.url ? (
          <Image
            src={course.thumbnail.url}
            alt=""
            fill
            sizes="(max-width: 640px) 100vw, 400px"
            className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-primary/10">
            <BookOpen size={28} className="text-primary" aria-hidden="true" />
          </div>
        )}
        {percentOff > 0 && (
          <span className="absolute right-2 top-2 rounded-md bg-destructive px-2 py-0.5 text-xs font-semibold text-destructive-foreground">
            -{percentOff}%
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
              {formatCourseDuration(course.totalDuration!)}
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
            <span className="text-xs text-muted-foreground line-through">{formatVND(listPrice)}</span>
          )}
        </div>
      </div>
    </Link>
  );
}
