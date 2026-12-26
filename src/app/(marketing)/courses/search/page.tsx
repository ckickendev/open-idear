import type { Metadata } from "next";
import CourseSearch from "./CourseSearch";
import { getCourses } from "../getCourses";

export const metadata: Metadata = {
  title: "All Courses | OpenIdear",
  description: "Search OpenIdear courses by topic and price.",
};

export default async function CourseSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; category?: string | string[] }>;
}) {
  const [{ q, category }, courses] = await Promise.all([searchParams, getCourses()]);
  const query = [q].flat()[0]?.trim() || "";
  const field = [category].flat()[0] || "";

  // The key starts a fresh form and filters for each new search
  return <CourseSearch key={`${query}|${field}`} courses={courses} query={query} initialCategory={field} />;
}
