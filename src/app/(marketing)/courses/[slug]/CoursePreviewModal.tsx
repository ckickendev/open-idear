"use client";

import { useRef } from "react";
import { Play } from "lucide-react";
import BunnyPlayer from "@/components/video/BunnyPlayer";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useTranslation } from "@/app/hook/useTranslation";
import { formatLessonDuration } from "@/features/series/utils/courseDisplay";
import type { Course, Lesson } from "./types";

/** Free lessons that have a video, so they can be played before buying. */
export const getPreviewLessons = (course: Pick<Course, "chapters">): Lesson[] =>
  (course.chapters || [])
    .flatMap((chapter) => chapter.lessons || [])
    .filter(
      ({ isFreePreview, media }) =>
        isFreePreview && Boolean(media?.bunnyVideoId || media?.cloudflareId || media?.url)
    );

interface CoursePreviewModalProps {
  courseTitle: string;
  courseThumbnailUrl?: string;
  lessons: Lesson[];
  /** The lesson being played; `null` closes the window */
  activeLesson: Lesson | null;
  onSelect: (lesson: Lesson | null) => void;
}

export function CoursePreviewModal({
  courseTitle,
  courseThumbnailUrl,
  lessons,
  activeLesson,
  onSelect,
}: CoursePreviewModalProps) {
  const { t } = useTranslation();
  // Several buttons open this window, so there is no single DialogTrigger to return focus to
  const openerRef = useRef<Element | null>(null);

  return (
    <Dialog open={Boolean(activeLesson)} onOpenChange={(open) => !open && onSelect(null)}>
      <DialogContent
        onOpenAutoFocus={() => {
          openerRef.current = document.activeElement;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (openerRef.current instanceof HTMLElement) openerRef.current.focus();
        }}
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
      >
        <div className="border-b border-border/60 px-5 py-4 pr-12">
          <DialogDescription className="text-xs">{t("courseDetail.previewTitle")}</DialogDescription>
          <DialogTitle className="mt-1 line-clamp-1 leading-snug">{courseTitle}</DialogTitle>
        </div>

        {activeLesson && (
          <div className="relative aspect-video w-full shrink-0 overflow-hidden bg-black *:min-h-0! *:rounded-none!">
            <BunnyPlayer
              key={activeLesson._id}
              lessonId={activeLesson._id}
              title={activeLesson.title || courseTitle}
              posterUrl={courseThumbnailUrl}
              autoplay
            />
          </div>
        )}

        <div className="min-h-0 overflow-y-auto p-4">
          <h3 className="mb-2 px-2 text-sm font-semibold">{t("courseDetail.samples")}</h3>
          <ul>
            {lessons.map((lesson) => {
              const isCurrent = lesson._id === activeLesson?._id;
              return (
                <li key={lesson._id}>
                  <button
                    type="button"
                    aria-current={isCurrent || undefined}
                    onClick={() => onSelect(lesson)}
                    className={`flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                      isCurrent ? "bg-primary/10 font-semibold text-primary" : "hover:bg-muted"
                    }`}
                  >
                    <Play size={14} className="shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1">{lesson.title}</span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {formatLessonDuration(lesson.media?.duration || lesson.duration)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </DialogContent>
    </Dialog>
  );
}
