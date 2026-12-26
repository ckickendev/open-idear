"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  BookOpen,
  CheckCircle,
  Clock,
  Infinity as InfinityIcon,
  Loader2,
  Play,
  ShoppingCart,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";
import authenticationStore from "@/store/AuthenticationStore";
import cartStore from "@/store/CartStore";
import { courseApi } from "@/features/series/api/course.api";
import { useCourseEnrollment } from "@/features/series/hooks/useCourseEnrollment";
import {
  formatCourseDuration,
  getCoursePricing,
  getCourseSeconds,
} from "@/features/series/utils/courseDisplay";
import { formatVND } from "@/features/shop/utils/formatters";
import { useTranslation } from "@/app/hook/useTranslation";
import { CoursePreviewModal, getPreviewLessons } from "./CoursePreviewModal";
import type { Course, Lesson } from "./types";

const buttonClass =
  "inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-60";
const primaryClass = `${buttonClass} bg-primary text-primary-foreground hover:bg-primary/90`;

export function CourseSidebarAction({ course }: { course: Course }) {
  const { t } = useTranslation();
  const router = useRouter();
  const currentUser = authenticationStore((state) => state.currentUser);
  const { items: cartItems, addToCart, fetchCart } = cartStore();
  const { isEnrolled, markEnrolled } = useCourseEnrollment(course._id);

  const [preview, setPreview] = useState<Lesson | null>(null);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [isEnrollingFree, setIsEnrollingFree] = useState(false);

  const isInCart = cartItems.some((item) => item._id === course._id);
  const previewLessons = getPreviewLessons(course);
  const seconds = getCourseSeconds(course);
  const { finalPrice, listPrice, percentOff, onSale } = getCoursePricing(course);
  const isFree = finalPrice === 0;

  // Fetch cart on mount when user is authenticated
  useEffect(() => {
    if (currentUser?._id) {
      fetchCart();
    }
  }, [currentUser?._id, fetchCart]);

  const handleAddToCart = async () => {
    if (!currentUser?._id) {
      toast.warning(t("courseDetail.signInCart"));
      return;
    }
    setIsAddingToCart(true);
    const result = await addToCart(course._id);
    if (result.success) {
      toast.success(t("courseDetail.added"));
    } else {
      toast.error(result.message || t("courseDetail.addFailed"));
    }
    setIsAddingToCart(false);
  };

  const handleBuyNow = async () => {
    if (!currentUser?._id) {
      toast.warning(t("courseDetail.signInBuy"));
      return;
    }

    if (!isInCart) {
      setIsAddingToCart(true);
      const result = await addToCart(course._id);
      setIsAddingToCart(false);
      if (!result.success) {
        toast.error(result.message || t("courseDetail.addFailed"));
        return;
      }
    }
    router.push("/checkout");
  };

  const handleEnrollFree = async () => {
    if (!currentUser?._id) {
      toast.warning(t("courseDetail.signInEnroll"));
      return;
    }

    setIsEnrollingFree(true);
    try {
      const res = await courseApi.enrollCourse(course._id);
      if (res.success) {
        toast.success(t("courseDetail.enrollOk"));
        markEnrolled();
        router.push(`/courses/${course.slug}/learn`);
      } else {
        toast.error(res.message || t("courseDetail.enrollFailed"));
      }
    } catch (err: any) {
      toast.error(err.message || t("courseDetail.enrollFailed"));
    } finally {
      setIsEnrollingFree(false);
    }
  };

  const poster = (
    <>
      {course.thumbnail?.url ? (
        <Image
          src={course.thumbnail.url}
          alt=""
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 400px"
          className="object-cover"
        />
      ) : (
        <span className="flex h-full items-center justify-center bg-primary/10">
          <BookOpen size={36} className="text-primary" aria-hidden="true" />
        </span>
      )}
    </>
  );

  return (
    <div className="overflow-hidden rounded-xl border border-border/60 bg-card shadow-sm lg:sticky lg:top-24">
      {previewLessons.length > 0 ? (
        <button
          type="button"
          onClick={() => setPreview(previewLessons[0])}
          className="group relative block aspect-video w-full cursor-pointer overflow-hidden bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {poster}
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/45 text-sm font-semibold text-white transition-colors group-hover:bg-black/35">
            <span className="flex size-14 items-center justify-center rounded-full bg-white text-slate-900 transition-transform motion-safe:group-hover:scale-105">
              <Play fill="currentColor" size={22} className="ml-1" aria-hidden="true" />
            </span>
            {t("courseDetail.previewCourse")}
          </span>
        </button>
      ) : (
        <div className="relative aspect-video bg-muted">{poster}</div>
      )}

      <div className="p-5 sm:p-6">
        {isEnrolled ? (
          <p className="mb-4 flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            <CheckCircle size={18} className="shrink-0" aria-hidden="true" />
            {t("courseDetail.enrolled")}
          </p>
        ) : (
          <div className="mb-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-3xl font-bold tracking-tight">
              {isFree ? t("courseDetail.free") : formatVND(finalPrice)}
            </span>
            {onSale && (
              <>
                <span className="text-base text-muted-foreground line-through">{formatVND(listPrice)}</span>
                <span className="text-sm font-semibold text-destructive">
                  {t("courseDetail.off", { percent: percentOff })}
                </span>
              </>
            )}
          </div>
        )}

        <div className="space-y-3">
          {isEnrolled ? (
            <Link href={`/courses/${course.slug}/learn`} className={primaryClass}>
              {t("courseDetail.go")}
            </Link>
          ) : isFree ? (
            <button type="button" onClick={handleEnrollFree} disabled={isEnrollingFree} className={primaryClass}>
              {isEnrollingFree && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
              {t(isEnrollingFree ? "courseDetail.enrolling" : "courseDetail.enrollFree")}
            </button>
          ) : (
            <>
              <button type="button" onClick={handleBuyNow} disabled={isAddingToCart} className={primaryClass}>
                {t("courseDetail.buyNow")}
              </button>
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={isAddingToCart || isInCart}
                className={`${buttonClass} border border-border bg-background hover:border-primary/40 hover:text-primary`}
              >
                {isAddingToCart ? (
                  <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                ) : isInCart ? (
                  <CheckCircle size={18} aria-hidden="true" />
                ) : (
                  <ShoppingCart size={18} aria-hidden="true" />
                )}
                {t(isInCart ? "courseDetail.inCart" : "courseDetail.addToCart")}
              </button>
            </>
          )}
        </div>

        <div className="mt-6 border-t border-border/60 pt-5">
          <h2 className="mb-3 text-sm font-semibold">{t("courseDetail.includes")}</h2>
          <ul className="space-y-2.5 text-sm text-muted-foreground">
            {seconds > 0 && (
              <li className="flex items-center gap-3">
                <Clock size={16} className="shrink-0" aria-hidden="true" />
                {t("courseDetail.hoursVideo", { duration: formatCourseDuration(seconds) })}
              </li>
            )}
            <li className="flex items-center gap-3">
              <Smartphone size={16} className="shrink-0" aria-hidden="true" />
              {t("courseDetail.devices")}
            </li>
            <li className="flex items-center gap-3">
              <InfinityIcon size={16} className="shrink-0" aria-hidden="true" />
              {t("courseDetail.lifetime")}
            </li>
          </ul>
        </div>
      </div>

      <CoursePreviewModal
        courseTitle={course.title}
        courseThumbnailUrl={course.thumbnail?.url}
        lessons={previewLessons}
        activeLesson={preview}
        onSelect={setPreview}
      />
    </div>
  );
}
