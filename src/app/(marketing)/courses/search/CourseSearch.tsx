"use client";

import { useId, useMemo, useState } from "react";
import Form from "next/form";
import { useRouter } from "next/navigation";
import { LayoutGrid, List, Search, SlidersHorizontal } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import LoadError from "@/components/common/LoadError";
import CourseCard, { type CourseCardData } from "@/features/series/components/CourseCard";
import { getCoursePricing } from "@/features/series/utils/courseDisplay";
import { foldText } from "@/lib/utils/foldText";

const PRICE_RANGES = [
  { id: "free", matches: (price: number) => price === 0 },
  { id: "under500", matches: (price: number) => price > 0 && price < 500000 },
  { id: "above500", matches: (price: number) => price >= 500000 },
];

const priceOf = (course: CourseCardData) => getCoursePricing(course).finalPrice;
const matchesPrice = (course: CourseCardData, ids: string[]) =>
  ids.length === 0 || PRICE_RANGES.some(({ id, matches }) => ids.includes(id) && matches(priceOf(course)));
const matchesCategory = (course: CourseCardData, slugs: string[]) =>
  slugs.length === 0 || slugs.includes(course.category?.slug || "");

const toggle = (list: string[], value: string) =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

interface CourseSearchProps {
  courses: CourseCardData[] | null;
  query: string;
  initialCategory: string;
}

export default function CourseSearch({ courses, query, initialCategory }: CourseSearchProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const filtersId = useId();
  const [layout, setLayout] = useState<"grid" | "wide">("grid");
  const [categories, setCategories] = useState<string[]>(initialCategory ? [initialCategory] : []);
  const [prices, setPrices] = useState<string[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const found = useMemo(() => {
    const words = foldText(query);
    return (courses || []).filter(
      (course) =>
        !words || foldText(course.title).includes(words) || foldText(course.description).includes(words)
    );
  }, [courses, query]);

  // Each group counts what the other group leaves, so a number is what one click gives
  const categoryOptions = useMemo(() => {
    const names = new Map<string, string>();
    found.forEach(({ category }) => category?.slug && names.set(category.slug, category.name));
    return [...names].map(([value, label]) => ({
      value,
      label,
      count: found.filter((course) => course.category?.slug === value && matchesPrice(course, prices)).length,
    }));
  }, [found, prices]);

  const priceOptions = PRICE_RANGES.filter(({ matches }) =>
    found.some((course) => matches(priceOf(course)))
  ).map(({ id, matches }) => ({
    value: id,
    label: t(`courseSearch.${id}`),
    count: found.filter((course) => matches(priceOf(course)) && matchesCategory(course, categories)).length,
  }));

  const results = found.filter(
    (course) => matchesCategory(course, categories) && matchesPrice(course, prices)
  );
  const activeCount = categories.length + prices.length;

  // A group with one choice filters nothing
  const groups = [
    { key: "categories", options: categoryOptions, selected: categories, setSelected: setCategories },
    { key: "price", options: priceOptions, selected: prices, setSelected: setPrices },
  ].filter(({ options, selected }) => options.length > 1 || selected.length > 0);

  const reset = () => {
    setCategories([]);
    setPrices([]);
    if (query || initialCategory) router.push("/courses/search");
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 text-foreground sm:px-6 lg:px-8 lg:py-10">
      <h1 className="break-words text-2xl font-bold tracking-tight md:text-3xl">
        {query ? t("courseSearch.resultsFor", { query }) : t("courseSearch.all")}
      </h1>

      <Form
        action="/courses/search"
        role="search"
        className="mt-5 flex max-w-2xl items-center rounded-xl border border-border bg-card p-1.5 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/30"
      >
        <Search className="ml-3 shrink-0 text-muted-foreground" size={18} aria-hidden="true" />
        <input
          type="search"
          name="q"
          defaultValue={query}
          aria-label={t("coursesPage.searchLabel")}
          placeholder={t("courseSearch.placeholder")}
          className="h-11 w-full min-w-0 bg-transparent px-3 text-base placeholder:text-muted-foreground focus:outline-none"
        />
        <button
          type="submit"
          className="h-11 shrink-0 cursor-pointer rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {t("coursesPage.search")}
        </button>
      </Form>

      {courses === null ? (
        <div className="mt-8">
          <LoadError message={t("coursesPage.loadFailed")} />
        </div>
      ) : (
        <div className="mt-8 flex flex-col gap-6 lg:flex-row lg:gap-10">
          {groups.length > 0 && (
            <aside className="lg:w-60 lg:shrink-0">
              <button
                type="button"
                aria-expanded={filtersOpen}
                aria-controls={filtersId}
                onClick={() => setFiltersOpen((open) => !open)}
                className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-card text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
              >
                <SlidersHorizontal size={16} aria-hidden="true" />
                {t("courseSearch.filters")}
                {activeCount > 0 && ` (${activeCount})`}
              </button>

              <div
                id={filtersId}
                className={`space-y-6 max-lg:mt-3 max-lg:rounded-xl max-lg:border max-lg:border-border/60 max-lg:p-4 lg:sticky lg:top-24 lg:block ${
                  filtersOpen ? "" : "hidden"
                }`}
              >
                {groups.map(({ key, options, selected, setSelected }) => (
                  <fieldset key={key}>
                    <legend className="mb-2 text-sm font-semibold">{t(`courseSearch.${key}`)}</legend>
                    {options.map(({ value, label, count }) => (
                      <label
                        key={value}
                        className="flex min-h-10 cursor-pointer items-center gap-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
                      >
                        <input
                          type="checkbox"
                          checked={selected.includes(value)}
                          onChange={() => setSelected(toggle(selected, value))}
                          className="size-4 shrink-0 cursor-pointer accent-primary"
                        />
                        <span className="flex-1">{label}</span>
                        <span className="text-xs tabular-nums">{count}</span>
                      </label>
                    ))}
                  </fieldset>
                ))}
                {activeCount > 0 && (
                  <button
                    type="button"
                    onClick={reset}
                    className="min-h-10 cursor-pointer rounded-md text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t("courseSearch.reset")}
                  </button>
                )}
              </div>
            </aside>
          )}

          <section className="min-w-0 flex-1" aria-labelledby={`${filtersId}-count`}>
            <div className="mb-4 flex min-h-11 items-center justify-between gap-4">
              <h2
                id={`${filtersId}-count`}
                aria-live="polite"
                className="text-sm font-medium text-muted-foreground"
              >
                {t(results.length === 1 ? "courseSearch.foundOne" : "courseSearch.found", {
                  count: results.length,
                })}
              </h2>
              {results.length > 1 && (
                <div className="flex gap-1 rounded-lg border border-border/60 p-1 max-sm:hidden">
                  {(
                    [
                      ["grid", "a11y.gridView", LayoutGrid],
                      ["wide", "a11y.listView", List],
                    ] as const
                  ).map(([value, label, Icon]) => (
                    <button
                      key={value}
                      type="button"
                      aria-label={t(label)}
                      aria-pressed={layout === value}
                      onClick={() => setLayout(value)}
                      className={`flex size-9 cursor-pointer items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        layout === value
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Icon size={18} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {results.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
                <Search size={28} className="mx-auto mb-3 text-muted-foreground" aria-hidden="true" />
                <p className="font-semibold">{t("courseSearch.none")}</p>
                <p className="mt-1 text-sm text-muted-foreground">{t("courseSearch.noneHint")}</p>
                {(query || activeCount > 0) && (
                  <button
                    type="button"
                    onClick={reset}
                    className="mt-5 min-h-11 cursor-pointer rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    {t("courseSearch.showAll")}
                  </button>
                )}
              </div>
            ) : results.length === 1 || layout === "wide" ? (
              <div className="space-y-4">
                {results.map((course) => (
                  <CourseCard key={course._id} course={course} layout="wide" />
                ))}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {results.map((course) => (
                  <CourseCard key={course._id} course={course} layout="grid" />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
