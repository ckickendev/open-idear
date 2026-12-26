import { serverFetch } from "@/lib/api/serverFetch";
import type { CourseCardData } from "@/features/series/components/CourseCard";

/** Published courses, newest first. `null` means the backend could not be reached. */
export async function getCourses(): Promise<CourseCardData[] | null> {
  const { data, ok } = await serverFetch<{ data?: CourseCardData[]; courses?: CourseCardData[] }>(
    "/course?limit=100&sort=-createdAt",
    { tags: ["courses"], revalidate: 3600, timeoutMs: 8000 }
  );
  if (!ok) return null;
  const courses = data?.data || data?.courses;
  return Array.isArray(courses) ? courses : [];
}
