"use client";

import { ENV } from "@/api/const";
import React, { useEffect, useState } from "react";
import { useTranslation } from "@/app/hook/useTranslation";
import ScrollRow from "@/components/common/ScrollRow";
import CourseCard, { type CourseCardData } from "../CourseCard";
import { CourseCardSkeleton } from "@/components/ui/Skeletons";
import { getCachedFeed, setCachedFeed } from "@/lib/cache/feedCache";

export interface RecentCoursesProps {
  initialCourses?: CourseCardData[];
}

const RecentCourses: React.FC<RecentCoursesProps> = ({ initialCourses }) => {
  const { t } = useTranslation();
  const [courses, setCourses] = useState<CourseCardData[]>(initialCourses || []);
  const [isLoading, setIsLoading] = useState(!initialCourses || initialCourses.length === 0);
  useEffect(() => {
    if (initialCourses && initialCourses.length > 0) {
      return;
    }

    let isMounted = true;
    const fetchCourses = async () => {
      const rootApi = ENV?.ROOT_API || "https://open-trash-tech-be.onrender.com/api";

      // Check cache for instant load
      const cached = getCachedFeed<CourseCardData[]>("open_idear_feed_recent_courses");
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
        let fetchedCourses: CourseCardData[] = [];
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
        href="/courses/search"
        linkLabel={t("component.courses.viewAll", "View All")}
      >
        {isLoading
          ? Array.from({ length: 4 }).map((_, idx) => <CourseCardSkeleton key={idx} />)
          : courses.map((course) => (
              <CourseCard key={course._id} course={course} layout={courses.length === 1 ? "wide" : "row"} />
            ))}
      </ScrollRow>
    </section>
  );
};

export default RecentCourses;
