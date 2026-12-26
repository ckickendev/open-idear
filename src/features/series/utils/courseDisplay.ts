/** Same rule as `getEffectivePrice` in the backend: the price shown is the price charged. */
export function getCoursePricing(course: {
  price?: number;
  discountPrice?: number;
  isFree?: boolean;
}) {
  const listPrice = Math.max(0, Number(course.price) || 0);
  if (listPrice === 0 || course.isFree) {
    return { finalPrice: 0, listPrice: 0, percentOff: 0, onSale: false };
  }
  const discount = Number(course.discountPrice) || 0;
  const finalPrice = discount > 0 ? discount : listPrice;
  const onSale = finalPrice < listPrice;
  return {
    finalPrice,
    listPrice,
    percentOff: onSale ? Math.round((1 - finalPrice / listPrice) * 100) : 0,
    onSale,
  };
}

interface TimedLesson {
  duration?: number;
  media?: { duration?: number };
}

/**
 * Seconds of video in a course. Adds up the lessons only when every one has a length:
 * a partial sum would contradict the total shown on the course cards.
 */
export function getCourseSeconds(course: {
  totalDuration?: number;
  chapters?: { lessons?: TimedLesson[] }[];
}): number {
  const lengths = (course.chapters || [])
    .flatMap((chapter) => chapter.lessons || [])
    .map((lesson) => lesson.media?.duration || lesson.duration || 0);
  const sum = lengths.reduce((total, seconds) => total + seconds, 0);
  const complete = lengths.length > 0 && lengths.every((seconds) => seconds > 0);
  return complete ? sum : course.totalDuration || sum;
}

export function formatCourseDuration(seconds: number): string {
  const hours = seconds / 3600;
  return hours >= 1 ? `${Math.round(hours * 10) / 10}h` : `${Math.ceil(seconds / 60)}m`;
}

export function formatLessonDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return "";
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}
