import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { Check, ChevronRight, Star, User } from "lucide-react";
import { serverFetch } from "@/lib/api/serverFetch";
import { CourseCurriculum } from "./CourseCurriculum";
import { CourseSidebarAction } from "./CourseSidebarAction";
import { Course } from "./types";
import T from "@/components/common/T";

interface CoursePageProps {
  params: Promise<{ slug: string }>;
}

// Rendered per request, with the data cached by serverFetch. Do not add
// generateStaticParams: see the note in post/[slug]/page.tsx.

// ─── Fetch Course with Next.js 15 Data Cache ─────────────────────────────────

async function getCourse(slug: string): Promise<Course | null> {
  const { data } = await serverFetch<any>(`/course/getBySlug?slug=${encodeURIComponent(slug)}`, {
    tags: ["courses", `course-${slug}`],
    revalidate: 3600,
    timeoutMs: 8000,
  });

  if (!data) return null;
  return data.data || data.course || null;
}

// ─── Dynamic Metadata ────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: CoursePageProps): Promise<Metadata> {
  const { slug } = await params;
  const course = await getCourse(slug);

  if (!course) {
    return {
      title: "Course Not Found | OpenIdear",
      robots: { index: false, follow: false },
    };
  }

  return {
    title: `${course.title} | OpenIdear Courses`,
    description:
      course.description?.slice(0, 160) ||
      "Master engineering concepts with practical, industry-standard courses on OpenIdear.",
    openGraph: {
      title: `${course.title} | OpenIdear Courses`,
      description: course.description,
      images: course.thumbnail?.url ? [course.thumbnail.url] : ["/banner/banner_standard.png"],
    },
  };
}

// ─── Course Detail Page (Server Component) ───────────────────────────────────

export default async function CourseDetailPage({ params }: CoursePageProps) {
  const { slug } = await params;
  const course = await getCourse(slug);

  if (!course) {
    notFound();
  }

  const whatYouWillLearn = course.whatYouWillLearn ?? [];
  const requirements = course.requirements ?? [];
  const hasRating = Boolean(course.averageRating && course.ratingCount);

  const { instructor, category } = course;
  const headingClass = "text-xl font-bold tracking-tight md:text-2xl";
  const linkClass =
    "rounded-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="bg-background text-foreground">
      <div className="mx-auto grid max-w-7xl gap-x-10 gap-y-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:grid-rows-[auto_1fr] lg:px-8 lg:py-12">
        <header className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-sm">
            <Link href="/courses" className={`shrink-0 ${linkClass}`}>
              <T k="courseDetail.courses" />
            </Link>
            {category?.slug && (
              <>
                <ChevronRight size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                <Link
                  href={`/courses/search?category=${encodeURIComponent(category.slug)}`}
                  className={`truncate ${linkClass}`}
                >
                  {category.name}
                </Link>
              </>
            )}
          </nav>

          <h1 className="text-balance break-words text-3xl font-extrabold leading-tight tracking-tight md:text-4xl">
            {course.title}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
            {course.description}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
            {hasRating && (
              <span className="flex items-center gap-1.5">
                <Star size={16} aria-hidden="true" className="fill-amber-500 text-amber-500" />
                <span className="font-semibold text-foreground">{course.averageRating?.toFixed(1)}</span>
                <span>
                  ({course.ratingCount} <T k="courseDetail.ratings" />)
                </span>
              </span>
            )}
            {Boolean(course.studentsCount) && (
              <span>
                {course.studentsCount?.toLocaleString("en-US")} <T k="courseDetail.students" />
              </span>
            )}
            {instructor?.name && (
              <span>
                <T k="courseDetail.instructor" />:{" "}
                {instructor.username ? (
                  <Link href={`/profile/${instructor.username}`} className={linkClass}>
                    {instructor.name}
                  </Link>
                ) : (
                  <span className="font-medium text-foreground">{instructor.name}</span>
                )}
              </span>
            )}
          </div>
        </header>

        {/* Right after the title on phones, beside everything on desktop */}
        <aside className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <CourseSidebarAction course={course} />
        </aside>

        <div className="min-w-0 space-y-10 lg:space-y-12">
          {whatYouWillLearn.length > 0 && (
            <section className="rounded-xl border border-border/60 bg-muted/40 p-5 sm:p-6">
              <h2 className={headingClass}>
                <T k="courseDetail.learn" />
              </h2>
              <ul className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {whatYouWillLearn.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm leading-relaxed">
                    <Check size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <CourseCurriculum course={course} />

          {requirements.length > 0 && (
            <section>
              <h2 className={headingClass}>
                <T k="courseDetail.requirements" />
              </h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed marker:text-muted-foreground">
                {requirements.map((req, idx) => (
                  <li key={idx}>{req}</li>
                ))}
              </ul>
            </section>
          )}

          {instructor?.name && (
            <section className="border-t border-border/60 pt-10">
              <h2 className={headingClass}>
                <T k="courseDetail.instructor" />
              </h2>
              <div className="mt-4 flex items-center gap-4">
                <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted">
                  {instructor.avatar ? (
                    <img src={instructor.avatar} alt="" loading="lazy" className="size-full object-cover" />
                  ) : (
                    <User size={24} aria-hidden="true" className="text-muted-foreground" />
                  )}
                </div>
                <div>
                  <h3 className="font-semibold">
                    {instructor.username ? (
                      <Link href={`/profile/${instructor.username}`} className={linkClass}>
                        {instructor.name}
                      </Link>
                    ) : (
                      instructor.name
                    )}
                  </h3>
                  {instructor.headline && (
                    <p className="text-sm text-muted-foreground">{instructor.headline}</p>
                  )}
                </div>
              </div>
              {instructor.bio && (
                <p className="mt-4 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                  {instructor.bio}
                </p>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
