"use client";

import { pressable } from "@/lib/a11y";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, Play, Globe, Lock } from "lucide-react";
import { toast } from "sonner";
import { Chapter, Lesson } from "./types";
import { CoursePreviewModal } from "./CoursePreviewModal";
import { useTranslation } from "@/app/hook/useTranslation";

interface CourseCurriculumProps {
  chapters: Chapter[];
  courseSlug: string;
  courseTitle: string;
  courseThumbnailUrl?: string;
  isEnrolled?: boolean;
}

const formatLessonDuration = (seconds?: number) => {
  if (!seconds || seconds <= 0) return "";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
};

const formatTotalTime = (seconds: number) => {
  if (!seconds || seconds <= 0) return "";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${minutes}m`;
};

export const CourseCurriculum: React.FC<CourseCurriculumProps> = ({
  chapters,
  courseSlug,
  courseTitle,
  courseThumbnailUrl,
  isEnrolled = false,
}) => {
  const { t } = useTranslation();
  const router = useRouter();
  const [expandedChapters, setExpandedChapters] = useState<string[]>(
    chapters.length > 0 ? [chapters[0]._id] : []
  );
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [selectedPreviewLesson, setSelectedPreviewLesson] = useState<Lesson | null>(null);

  const toggleChapter = (chapterId: string) => {
    setExpandedChapters((prev) =>
      prev.includes(chapterId)
        ? prev.filter((id) => id !== chapterId)
        : [...prev, chapterId]
    );
  };

  const toggleAllChapters = () => {
    if (expandedChapters.length === chapters.length) {
      setExpandedChapters([]);
    } else {
      setExpandedChapters(chapters.map((c) => c._id));
    }
  };

  const totalLessons = chapters.reduce(
    (acc, chap) => acc + (chap.lessons?.length || 0),
    0
  );

  const totalDurationSecs = chapters.reduce(
    (acc, chap) =>
      acc +
      (chap.lessons?.reduce(
        (lAcc, lesson) =>
          lAcc + (lesson.media?.duration || lesson.duration || 0),
        0
      ) || 0),
    0
  );

  // All free sample preview lessons
  const previewableLessons = chapters
    .flatMap((ch) => ch.lessons || [])
    .filter(
      (l) =>
        l.isFreePreview &&
        (l.media?.bunnyVideoId || l.media?.cloudflareId || l.media?.url || l.type === "video")
    );

  const handleOpenPreview = (lesson: Lesson) => {
    setSelectedPreviewLesson(lesson);
    setPreviewModalOpen(true);
  };

  return (
    <div className="mb-8">
      <h2 className="text-2xl font-bold mb-4">{t("courseDetail.content")}</h2>
      <div className="flex justify-between items-center text-sm text-muted-foreground mb-4">
        <span>
          {chapters.length} {t("courseDetail.sections")} • {totalLessons} {t("courseDetail.lectures")}
          {totalDurationSecs > 0 && ` • ${formatTotalTime(totalDurationSecs)} ${t("courseDetail.total")}`}
        </span>
        <button
          type="button"
          onClick={toggleAllChapters}
          className="text-primary font-bold hover:text-primary cursor-pointer"
        >
          {expandedChapters.length === chapters.length && chapters.length > 0
            ? t("courseDetail.collapseAll")
            : t("courseDetail.expandAll")}
        </button>
      </div>

      <div className="border border-border rounded-lg overflow-hidden">
        {chapters.length > 0 ? (
          chapters.map((chapter) => (
            <div key={chapter._id} className="border-b border-border last:border-0">
              <button
                type="button"
                onClick={() => toggleChapter(chapter._id)}
                className="w-full flex items-center justify-between p-4 bg-muted/30 hover:bg-muted transition-colors text-left"
              >
                <div className="flex items-center gap-3">
                  {expandedChapters.includes(chapter._id) ? (
                    <ChevronUp size={18} className="text-muted-foreground" />
                  ) : (
                    <ChevronDown size={18} className="text-muted-foreground" />
                  )}
                  <span className="font-bold text-foreground">
                    {chapter.title}
                  </span>
                </div>
                <span className="text-sm text-muted-foreground">
                  {chapter.lessons?.length || 0} {t("courseDetail.lectures")}
                </span>
              </button>

              {expandedChapters.includes(chapter._id) && (
                <div className="bg-background">
                  {chapter.lessons?.length > 0 ? (
                    chapter.lessons.map((lesson) => {
                      const canPreview = lesson.isFreePreview || isEnrolled;
                      const lessonUrl = `/courses/${courseSlug}/learn/${lesson.slug}`;

                      return (
                        <div
                          key={lesson._id}
                          className={`p-4 pl-10 flex items-center justify-between group border-t border-border first:border-0 ${
                            canPreview
                              ? "hover:bg-muted/30 cursor-pointer"
                              : "opacity-70"
                          }`}
                          {...pressable(() => {
                            if (canPreview) {
                              router.push(lessonUrl);
                            } else {
                              toast.info(t("courseDetail.mustEnroll"));
                            }
                          })}
                        >
                          <div className="flex items-center gap-3">
                            {lesson.type === "video" ? (
                              <Play
                                size={14}
                                className={canPreview ? "text-primary" : "text-muted-foreground"}
                              />
                            ) : (
                              <Globe size={14} className="text-muted-foreground" />
                            )}
                            <span
                              className={`text-sm ${
                                canPreview
                                  ? "text-foreground hover:text-primary transition-colors"
                                  : "text-foreground"
                              }`}
                            >
                              {lesson.title}
                            </span>
                          </div>

                          <div className="flex items-center gap-4">
                            {lesson.isFreePreview && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenPreview(lesson);
                                }}
                                className="text-primary font-bold text-xs underline hover:text-primary cursor-pointer"
                              >
                                {t("courseDetail.preview")}
                              </button>
                            )}
                            {!canPreview && (
                              <Lock size={14} className="text-muted-foreground" />
                            )}
                            <span className="text-xs text-muted-foreground font-mono">
                              {formatLessonDuration(
                                lesson.media?.duration || lesson.duration
                              )}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-4 pl-10 text-sm text-muted-foreground italic">
                      {t("courseDetail.emptySection")}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        ) : (
          <div className="p-6 text-center text-muted-foreground">
            {t("courseDetail.emptyCourse")}
          </div>
        )}
      </div>

      {/* Udemy-style Preview Modal */}
      <CoursePreviewModal
        isOpen={previewModalOpen}
        onClose={() => setPreviewModalOpen(false)}
        courseTitle={courseTitle}
        courseThumbnailUrl={courseThumbnailUrl}
        activeLesson={selectedPreviewLesson || previewableLessons[0] || null}
        previewableLessons={previewableLessons}
        onSelectLesson={(lesson) => setSelectedPreviewLesson(lesson)}
      />
    </div>
  );
};

