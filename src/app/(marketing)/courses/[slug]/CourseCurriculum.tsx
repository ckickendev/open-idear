"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, FileText, Lock, Play } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import { useCourseEnrollment } from "@/features/series/hooks/useCourseEnrollment";
import {
  formatCourseDuration,
  formatLessonDuration,
  getCourseSeconds,
} from "@/features/series/utils/courseDisplay";
import { CoursePreviewModal, getPreviewLessons } from "./CoursePreviewModal";
import type { Course, Lesson } from "./types";

const rowClass = "flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left text-sm";
const rowLinkClass = `${rowClass} group cursor-pointer transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`;

export function CourseCurriculum({ course }: { course: Course }) {
  const { t } = useTranslation();
  const { isEnrolled } = useCourseEnrollment(course._id);
  const chapters = course.chapters || [];
  const [expanded, setExpanded] = useState<string[]>(chapters.slice(0, 1).map(({ _id }) => _id));
  const [preview, setPreview] = useState<Lesson | null>(null);

  const allExpanded = expanded.length === chapters.length;
  const lessonCount = chapters.reduce((total, chapter) => total + (chapter.lessons?.length || 0), 0);
  const seconds = getCourseSeconds(course);
  const previewLessons = getPreviewLessons(course);

  const renderLesson = (lesson: Lesson) => {
    const Icon = lesson.type === "video" ? Play : FileText;
    const canPlay = previewLessons.some(({ _id }) => _id === lesson._id);
    const isOpen = isEnrolled || lesson.isFreePreview;
    const content = (
      <>
        <Icon
          size={16}
          aria-hidden="true"
          className={`shrink-0 ${isOpen ? "text-primary" : "text-muted-foreground"}`}
        />
        <span
          className={`min-w-0 flex-1 break-words ${
            isOpen ? "text-foreground group-hover:text-primary" : "text-muted-foreground"
          }`}
        >
          {lesson.title}
        </span>
        {!isEnrolled && lesson.isFreePreview && (
          <span className="shrink-0 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
            {t("courseDetail.preview")}
          </span>
        )}
        {!isOpen && <Lock size={14} aria-hidden="true" className="shrink-0 text-muted-foreground" />}
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground max-sm:hidden sm:w-12 sm:text-right">
          {formatLessonDuration(lesson.media?.duration || lesson.duration)}
        </span>
      </>
    );

    if (!isOpen) {
      return (
        <div className={rowClass}>
          {content}
          <span className="sr-only">{t("courseDetail.mustEnroll")}</span>
        </div>
      );
    }
    // Before buying, a free video plays here instead of leaving the page
    if (!isEnrolled && canPlay) {
      return (
        <button type="button" onClick={() => setPreview(lesson)} className={rowLinkClass}>
          {content}
        </button>
      );
    }
    return (
      <Link href={`/courses/${course.slug}/learn/${lesson.slug}`} className={rowLinkClass}>
        {content}
      </Link>
    );
  };

  return (
    <section>
      <h2 className="text-xl font-bold tracking-tight md:text-2xl">{t("courseDetail.content")}</h2>
      {chapters.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
          {t("courseDetail.emptyCourse")}
        </p>
      ) : (
        <>
          <div className="mb-3 mt-1 flex flex-wrap items-center justify-between gap-x-4 text-sm text-muted-foreground">
            <p>
              {chapters.length} {t("courseDetail.sections")} · {lessonCount} {t("courseDetail.lectures")}
              {seconds > 0 && ` · ${formatCourseDuration(seconds)}`}
            </p>
            {chapters.length > 1 && (
              <button
                type="button"
                onClick={() => setExpanded(allExpanded ? [] : chapters.map(({ _id }) => _id))}
                className="min-h-9 cursor-pointer rounded-md font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t(allExpanded ? "courseDetail.collapseAll" : "courseDetail.expandAll")}
              </button>
            )}
          </div>

          <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60">
            {chapters.map((chapter) => {
              const isExpanded = expanded.includes(chapter._id);
              const panelId = `chapter-${chapter._id}`;
              return (
                <div key={chapter._id}>
                  <h3>
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={panelId}
                      onClick={() =>
                        setExpanded((ids) =>
                          isExpanded ? ids.filter((id) => id !== chapter._id) : [...ids, chapter._id]
                        )
                      }
                      className="flex min-h-14 w-full cursor-pointer items-center gap-3 bg-muted/40 px-4 py-3 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <ChevronDown
                        size={18}
                        aria-hidden="true"
                        className={`shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                      />
                      <span className="min-w-0 flex-1 text-sm font-semibold text-foreground sm:text-base">
                        {chapter.title}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground sm:text-sm">
                        {chapter.lessons?.length || 0} {t("courseDetail.lectures")}
                      </span>
                    </button>
                  </h3>
                  <div id={panelId} hidden={!isExpanded}>
                    {chapter.lessons?.length > 0 ? (
                      <ul className="divide-y divide-border/60 border-t border-border/60">
                        {chapter.lessons.map((lesson) => (
                          <li key={lesson._id}>{renderLesson(lesson)}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="border-t border-border/60 px-4 py-3 text-sm text-muted-foreground">
                        {t("courseDetail.emptySection")}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <CoursePreviewModal
        courseTitle={course.title}
        courseThumbnailUrl={course.thumbnail?.url}
        lessons={previewLessons}
        activeLesson={preview}
        onSelect={setPreview}
      />
    </section>
  );
}
