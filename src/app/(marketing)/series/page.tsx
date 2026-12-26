import type { Metadata } from "next";
import SeriesBrowser from "./SeriesBrowser";
import { getSeriesList } from "./getSeries";

export const metadata: Metadata = {
  title: "Series | OpenIdear",
  description: "Articles on one subject, collected in reading order.",
};

export default async function SeriesListPage() {
  return <SeriesBrowser items={await getSeriesList()} />;
}
