"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Bot,
  Brain,
  Code,
  Database,
  LayoutDashboard,
  PlayCircle,
  Search,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import RecentCourses from "@/features/series/components/recent_courses/RecentCourses";

const SUGGESTED_SEARCHES = ["Python", "React", "Next.js", "Docker", "AI"];

const TOPICS = [
  "Python",
  "JavaScript",
  "React",
  "Java",
  "C#",
  "AWS",
  "SQL",
  "Docker",
  "Machine Learning",
];

// `query` stays in English because it is matched against course titles.
const FIELDS = [
  { key: "web", query: "Web", icon: Code },
  { key: "ai", query: "AI", icon: Brain },
  { key: "data", query: "Data", icon: Database },
  { key: "mobile", query: "Mobile", icon: Smartphone },
];

const REASONS = [
  { key: "why1", icon: PlayCircle },
  { key: "why2", icon: Bot },
  { key: "why3", icon: Sparkles },
];

const searchHref = (query: string) =>
  `/courses/search?q=${encodeURIComponent(query)}`;

export default function CoursesPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-blue-950/40 bg-[#070B14] py-12 text-white lg:py-20">
        <div className="pointer-events-none absolute right-1/4 top-0 h-[500px] w-[500px] rounded-full bg-blue-500/15 blur-[120px]" />
        <div className="relative mx-auto flex max-w-7xl flex-col items-center gap-12 px-6 lg:flex-row">
          <div className="w-full max-w-2xl flex-1">
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-400/25 bg-blue-500/10 px-3.5 py-1.5 text-xs font-semibold text-blue-300">
              <Sparkles size={14} aria-hidden="true" />
              {t("coursesPage.badge")}
            </p>
            <h1 className="mb-6 text-4xl font-black leading-[1.12] tracking-tight sm:text-5xl lg:text-6xl">
              {t("coursesPage.title1")}
              <br />
              <span className="text-blue-400">{t("coursesPage.title2")}</span>
            </h1>
            <p className="mb-8 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              {t("coursesPage.subtitle")}
            </p>

            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                const query = searchTerm.trim();
                router.push(query ? searchHref(query) : "/courses/search");
              }}
              className="flex max-w-xl items-center rounded-2xl border border-slate-700/80 bg-slate-900/90 p-2 transition-colors focus-within:border-blue-400"
            >
              <Search className="ml-3 shrink-0 text-slate-400" size={20} aria-hidden="true" />
              <input
                type="search"
                aria-label={t("coursesPage.searchLabel")}
                placeholder={t("coursesPage.searchPlaceholder")}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full min-w-0 bg-transparent px-3 py-2.5 text-base text-white placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 sm:px-7"
              >
                {t("coursesPage.search")}
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-300">{t("coursesPage.popular")}</span>
              {SUGGESTED_SEARCHES.map((tag) => (
                <Link
                  key={tag}
                  href={searchHref(tag)}
                  className="rounded-lg border border-slate-700/60 bg-slate-800/70 px-2.5 py-1.5 text-slate-300 transition-colors hover:border-blue-500/50 hover:text-blue-300"
                >
                  {tag}
                </Link>
              ))}
            </div>
          </div>

          <div className="hidden max-w-lg flex-1 overflow-hidden rounded-2xl border border-slate-700/80 lg:block">
            <img
              src="https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=700&q=80"
              alt={t("coursesPage.heroAlt")}
              className="h-[400px] w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Instructor ribbon */}
      <section className="border-b border-primary/20 bg-primary/5">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-6 py-4 sm:flex-row sm:items-center">
          <p className="flex items-center gap-3 text-sm">
            <Award size={18} className="shrink-0 text-primary" aria-hidden="true" />
            <span>
              <strong>{t("coursesPage.instructorQ")}</strong> {t("coursesPage.instructorDesc")}
            </span>
          </p>
          <Link
            href="/management/my-courses"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-primary/30 px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary/10"
          >
            <LayoutDashboard size={16} aria-hidden="true" />
            {t("coursesPage.instructorCta")}
          </Link>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6">
        <RecentCourses />
      </div>

      {/* Fields and topics */}
      <section className="border-y border-border/60 bg-muted/40 py-16">
        <div className="mx-auto max-w-7xl px-6">
          <h2 className="mb-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
            {t("coursesPage.pathsTitle")}
          </h2>
          <p className="mb-8 text-sm text-muted-foreground">{t("coursesPage.pathsDesc")}</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FIELDS.map(({ key, query, icon: Icon }) => (
              <Link
                key={key}
                href={searchHref(query)}
                className="group rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/40"
              >
                <Icon size={26} className="mb-5 text-primary" aria-hidden="true" />
                <h3 className="mb-1.5 font-bold">{t(`coursesPage.${key}`)}</h3>
                <span className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors group-hover:text-primary">
                  {t("coursesPage.viewCourses")}
                  <ArrowRight size={14} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>

          <h2 className="mb-4 mt-12 text-lg font-bold">{t("coursesPage.topicsTitle")}</h2>
          <div className="flex flex-wrap gap-2.5">
            {TOPICS.map((topic) => (
              <Link
                key={topic}
                href={searchHref(topic)}
                className="rounded-full border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground/80 transition-colors hover:border-primary/40 hover:text-primary"
              >
                {topic}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Reasons */}
      <section className="py-16">
        <div className="mx-auto max-w-7xl px-6">
          <h2 className="mb-10 text-2xl font-extrabold tracking-tight sm:text-3xl">
            {t("coursesPage.whyTitle")}
          </h2>
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            {REASONS.map(({ key, icon: Icon }) => (
              <div key={key}>
                <Icon size={28} className="mb-4 text-primary" aria-hidden="true" />
                <h3 className="mb-2 text-lg font-bold">{t(`coursesPage.${key}Title`)}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {t(`coursesPage.${key}Desc`)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Teach */}
      <section className="border-t border-border/60 py-16">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-12 px-6 md:flex-row">
          <img
            src="https://images.unsplash.com/photo-1531482615713-2afd69097998?auto=format&fit=crop&w=800&q=80"
            alt={t("coursesPage.teachAlt")}
            loading="lazy"
            className="h-72 w-full rounded-2xl border border-border object-cover md:h-96 md:w-1/2"
          />
          <div className="flex-1">
            <h2 className="mb-4 text-3xl font-extrabold tracking-tight">
              {t("coursesPage.teachTitle")}
            </h2>
            <p className="mb-8 leading-relaxed text-muted-foreground">
              {t("coursesPage.teachDesc")}
            </p>
            <Link
              href="/management/my-courses"
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-8 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {t("coursesPage.teachCta")}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
