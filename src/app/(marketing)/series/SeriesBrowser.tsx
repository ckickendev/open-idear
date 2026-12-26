"use client";

import { useState } from "react";
import { Library, Search } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import LoadError from "@/components/common/LoadError";
import SeriesCard from "@/features/series/components/SeriesCard";
import { foldText } from "@/lib/utils/foldText";
import type { SeriesListItem } from "./getSeries";

/** Below this the whole list is in view, and a search box only gets in the way. */
const SEARCH_FROM = 7;

export default function SeriesBrowser({ items }: { items: SeriesListItem[] | null }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");

  const words = foldText(query);
  const shown = (items || []).filter(
    ({ series }) =>
      !words ||
      [series.title, series.description, series.user?.name, series.user?.username].some((text) =>
        foldText(text).includes(words)
      )
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 text-foreground sm:px-6 lg:px-8 lg:py-14">
      <div className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t("seriesPage.title")}</h1>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">{t("seriesPage.subtitle")}</p>
        </div>
        {items && items.length >= SEARCH_FROM && (
          <div className="relative w-full md:max-w-xs">
            <Search
              size={18}
              aria-hidden="true"
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label={t("seriesPage.searchLabel")}
              placeholder={t("seriesPage.searchLabel")}
              className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-3 text-base placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/30"
            />
          </div>
        )}
      </div>

      {items === null ? (
        <LoadError message={t("seriesPage.loadFailed")} />
      ) : shown.length > 0 ? (
        <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((item) => (
            <SeriesCard key={item.series._id} {...item} />
          ))}
        </div>
      ) : (
        <div
          role="status"
          className="flex flex-col items-center rounded-xl border border-dashed border-border px-6 py-14 text-center"
        >
          <Library size={28} className="mb-3 text-muted-foreground" aria-hidden="true" />
          <p className="font-semibold">{t(query ? "seriesPage.noMatch" : "seriesPage.empty", { query })}</p>
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="mt-4 min-h-11 cursor-pointer rounded-md px-3 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t("seriesPage.clearSearch")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
