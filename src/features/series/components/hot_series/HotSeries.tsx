"use client";
import { ENV } from "@/api/const";
import React from "react";
import { SeriesInterface } from "@/interfaces/Interface";
import { SeriesCardSkeleton } from "@/components/ui/Skeletons";
import { getCachedFeed, setCachedFeed } from "@/lib/cache/feedCache";
import { useTranslation } from "@/app/hook/useTranslation";
import ScrollRow from "@/components/common/ScrollRow";
import SeriesCard from "../SeriesCard";

export interface HotSeriesProps {
  initialSeries?: SeriesInterface[];
  className?: string;
}

const HotSeries: React.FC<HotSeriesProps> = ({ initialSeries, className = "" }) => {
  const { t } = useTranslation();
  const [series, setSeries] = React.useState<SeriesInterface[]>(initialSeries || []);
  const [isLoading, setIsLoading] = React.useState(!initialSeries || initialSeries.length === 0);

  React.useEffect(() => {
    if (initialSeries && initialSeries.length > 0) {
      return;
    }

    let isMounted = true;
    const fetchSeriesData = async () => {
      const rootApi = ENV?.ROOT_API || "https://open-trash-tech-be.onrender.com/api";

      // Check cache for instant render
      const cached = getCachedFeed<SeriesInterface[]>("open_idear_feed_hot_series");
      if (cached && cached.length > 0) {
        setSeries(cached);
        setIsLoading(false);
      }

      try {
        const res = await fetch(
          `${rootApi}/series/getHotSeries`,
          { signal: AbortSignal.timeout(10000) }
        );
        if (!isMounted) return;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (Array.isArray(json?.series)) {
          setSeries(json.series);
          setCachedFeed("open_idear_feed_hot_series", json.series);
        }
      } catch (error) {
        console.warn("Could not fetch hot series:", error);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };
    fetchSeriesData();

    return () => {
      isMounted = false;
    };
  }, [initialSeries]);

  if (!isLoading && series.length === 0) {
    return null;
  }

  return (
    <section className={className}>
      <ScrollRow
        title={t("component.hotSeries.title")}
        description={t("component.hotSeries.subtitle")}
        href="/series"
        linkLabel={t("component.courses.viewAll")}
      >
        {isLoading
          ? Array.from({ length: 4 }).map((_, idx) => <SeriesCardSkeleton key={idx} />)
          : series.map((serie) => (
              <SeriesCard key={serie._id} series={serie} className="w-60 shrink-0 snap-start" />
            ))}
      </ScrollRow>
    </section>
  );
};

export default HotSeries;
