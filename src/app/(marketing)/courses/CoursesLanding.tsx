"use client";

import Form from "next/form";
import Link from "next/link";
import { ArrowRight, Bot, PlayCircle, Search, TicketCheck } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import SectionHeader from "@/components/common/SectionHeader";
import CourseCard, { type CourseCardData } from "@/features/series/components/CourseCard";
import LoadError from "@/components/common/LoadError";

const MAX_COURSES = 8;

const REASONS = [
  { key: "why1", icon: PlayCircle },
  { key: "why2", icon: Bot },
  { key: "why3", icon: TicketCheck },
];

export default function CoursesLanding({ courses }: { courses: CourseCardData[] | null }) {
  const { t } = useTranslation();

  // Only fields that have a course, so no link leads to an empty page
  const fields = new Map<string, { name: string; slug: string; count: number }>();
  for (const { category } of courses || []) {
    if (!category?.slug) continue;
    const field = fields.get(category.slug);
    fields.set(category.slug, { ...category, count: (field?.count || 0) + 1 });
  }

  return (
    <div className="bg-background text-foreground">
      <section className="relative overflow-hidden border-b border-border/60 bg-[#0A0D14] py-12 lg:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(#1E293B_1px,transparent_1px)] opacity-40 [background-size:24px_24px]"
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="mb-4 text-sm font-medium text-blue-300">{t("coursesPage.badge")}</p>
            <h1 className="text-balance text-4xl font-extrabold leading-[1.12] tracking-tight text-white sm:text-5xl">
              {t("coursesPage.title1")} {t("coursesPage.title2")}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              {t("coursesPage.subtitle")}
            </p>

            <Form
              action="/courses/search"
              role="search"
              className="mt-8 flex max-w-xl items-center rounded-xl border border-white/20 bg-white/5 p-1.5 transition-colors focus-within:border-blue-300"
            >
              <Search className="ml-3 shrink-0 text-slate-400" size={18} aria-hidden="true" />
              <input
                type="search"
                name="q"
                aria-label={t("coursesPage.searchLabel")}
                placeholder={t("coursesPage.searchPlaceholder")}
                className="h-11 w-full min-w-0 bg-transparent px-3 text-base text-white placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                className="h-11 shrink-0 cursor-pointer rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
              >
                {t("coursesPage.search")}
              </button>
            </Form>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-14 px-4 py-10 sm:px-6 lg:space-y-16 lg:px-8 lg:py-14">
        <section>
          <SectionHeader
            title={t("component.courses.title")}
            description={courses?.length ? t("component.courses.subtitle") : undefined}
            href={courses && courses.length > MAX_COURSES ? "/courses/search" : undefined}
            linkLabel={t("component.courses.viewAll")}
          />
          {courses === null ? (
            <LoadError message={t("coursesPage.loadFailed")} />
          ) : courses.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border py-14 text-center text-sm text-muted-foreground">
              {t("coursesPage.empty")}
            </p>
          ) : courses.length === 1 ? (
            <CourseCard course={courses[0]} layout="wide" />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {courses.slice(0, MAX_COURSES).map((course) => (
                <CourseCard key={course._id} course={course} layout="grid" />
              ))}
            </div>
          )}
        </section>

        {fields.size > 1 && (
          <section>
            <SectionHeader title={t("coursesPage.pathsTitle")} />
            <ul className="flex flex-wrap gap-2">
              {[...fields.values()].map((field) => (
                <li key={field.slug}>
                  <Link
                    href={`/courses/search?category=${encodeURIComponent(field.slug)}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border/60 bg-card px-4 text-sm font-medium transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {field.name}
                    <span className="text-xs text-muted-foreground">{field.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <SectionHeader title={t("coursesPage.whyTitle")} />
          <div className="grid gap-6 md:grid-cols-3 md:gap-8">
            {REASONS.map(({ key, icon: Icon }) => (
              <div key={key} className="flex gap-4 md:block">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary md:mb-4">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-semibold">{t(`coursesPage.${key}Title`)}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {t(`coursesPage.${key}Desc`)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-col items-start gap-6 rounded-xl border border-border/60 bg-muted/40 p-6 sm:p-8 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-xl font-bold tracking-tight md:text-2xl">{t("coursesPage.teachTitle")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {t("coursesPage.teachDesc")}
            </p>
          </div>
          <Link
            href="/management/my-courses"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-border bg-background px-5 text-sm font-semibold transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("coursesPage.teachCta")}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
      </div>
    </div>
  );
}
