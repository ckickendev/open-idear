"use client";

import { ENV } from "@/api/const";
import { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import axios from "axios";
import Link from "next/link";
import { useTranslation } from "@/app/hook/useTranslation";
import { CourseCardSkeleton, SearchResultSkeleton } from "@/components/ui/Skeletons";
import {
  Search,
  Filter,
  Star,
  ArrowRight,
  Grid,
  List,
  X,
  Code,
  Brain,
  Database,
  Lock,
  Cloud,
  Terminal,
  Smartphone,
  Layout,
} from "lucide-react";

type Course = {
  _id: string;
  title: string;
  slug: string;
  description: string;
  price: number;
  discountPrice?: number;
  thumbnail: { url: string };
  instructor: { name: string; avatar: string };
  status: string;
  category?: string;
  averageRating?: number;
  ratingCount?: number;
};

const CATEGORIES = [
  { id: "web", label: "Web Development", icon: Code },
  { id: "ai", label: "Artificial Intelligence", icon: Brain },
  { id: "data", label: "Data Science", icon: Database },
  { id: "security", label: "Cybersecurity", icon: Lock },
  { id: "cloud", label: "Cloud Computing", icon: Cloud },
  { id: "devops", label: "DevOps", icon: Terminal },
  { id: "mobile", label: "Mobile App", icon: Smartphone },
  { id: "uiux", label: "UI/UX Design", icon: Layout },
];

const PRICE_RANGES = [
  { id: "free" },
  { id: "under500" },
  { id: "above500" },
];

const SearchResultsContent = () => {
  const { t } = useTranslation();
  const searchParams = useSearchParams();
  const router = useRouter();
  const query = searchParams.get("q") || "";

  const [courses, setCourses] = useState<Course[]>([]);
  const [filteredCourses, setFilteredCourses] = useState<Course[]>([]);
  const [searchTerm, setSearchTerm] = useState(query);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedPrices, setSelectedPrices] = useState<string[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchCourses = async () => {
      try {
        setIsLoading(true);
        const response = await axios.get(
          `${ENV.ROOT_API}/course`,
        );
        const courseList = response.data?.courses || response.data?.data || [];
        setCourses(Array.isArray(courseList) ? courseList : []);
      } catch (error) {
        console.error(error);
        setCourses([]);
      } finally {
        setIsLoading(false);
      }
    };
    fetchCourses();
  }, []);

  useEffect(() => {
    setSearchTerm(query);
  }, [query]);

  useEffect(() => {
    const cleanQuery = (query || "").trim().toLowerCase();
    let results = (courses || []).filter((course) => {
      if (!cleanQuery) return true;
      const titleMatch = course.title?.toLowerCase().includes(cleanQuery);
      const descMatch = course.description?.toLowerCase().includes(cleanQuery);
      return titleMatch || descMatch;
    });

    if (selectedCategories.length > 0) {
      results = results.filter((course) =>
        selectedCategories.some((catId) => {
          const cat = CATEGORIES.find((c) => c.id === catId);
          const courseCat =
            typeof course.category === "object" && course.category !== null
              ? (course.category as any).name || (course.category as any).slug
              : course.category;
          return (
            courseCat?.toLowerCase() === cat?.label.toLowerCase() ||
            courseCat?.toLowerCase() === cat?.id.toLowerCase()
          );
        }),
      );
    }

    if (selectedPrices.length > 0) {
      results = results.filter((course) => {
        const effectivePrice =
          course.discountPrice !== undefined ? course.discountPrice : course.price;
        if (selectedPrices.includes("free") && effectivePrice === 0) return true;
        if (
          selectedPrices.includes("under500") &&
          effectivePrice > 0 &&
          effectivePrice < 500000
        )
          return true;
        if (selectedPrices.includes("above500") && effectivePrice >= 500000)
          return true;
        return false;
      });
    }

    setFilteredCourses(results);
  }, [query, courses, selectedCategories, selectedPrices]);

  const handleSearch = () => {
    const trimmed = searchTerm.trim();
    if (trimmed) {
      router.push(`/courses/search?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push(`/courses/search`);
    }
  };

  const toggleCategory = (id: string) => {
    setSelectedCategories((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const togglePrice = (id: string) => {
    setSelectedPrices((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const clearFilters = () => {
    setSelectedCategories([]);
    setSelectedPrices([]);
    setSearchTerm("");
    router.push("/courses/search");
  };

  return (
    <div className="bg-background min-h-screen">
      {/* Search Header */}
      <div className="bg-muted/30 border-b">
        <div className="max-w-7xl mx-auto px-4 py-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex-1 max-w-2xl relative">
              <Search
                className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground"
                size={20}
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                aria-label={t("courseSearch.placeholder")}
                placeholder={t("courseSearch.placeholder")}
                className="w-full pl-12 pr-4 py-4 rounded-2xl border border-border focus:outline-none focus:ring-2 focus:ring-primary bg-background shadow-sm transition-all"
              />
            </div>
            <div className="flex items-center gap-4">
              <span className="text-muted-foreground font-medium whitespace-nowrap">
                {!isLoading && t("courseSearch.found", { count: filteredCourses.length })}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="flex flex-col lg:flex-row gap-12">
          {/* Mobile Filter Toggle */}
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="lg:hidden flex items-center justify-center gap-2 bg-background border border-border p-4 rounded-xl font-bold text-foreground/80 shadow-sm"
          >
            <Filter size={18} /> {t("courseSearch.filterResults")}
          </button>

          {/* Sidebar Filters */}
          <aside
            className={`fixed inset-0 z-50 lg:relative lg:z-0 lg:block w-72 h-full bg-background transition-transform duration-300 transform ${isSidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
          >
            <div className="lg:sticky lg:top-24 h-full overflow-y-auto lg:overflow-visible">
              <div className="flex items-center justify-between p-6 lg:p-0 mb-8 border-b lg:border-0">
                <h3 className="text-xl font-bold text-foreground flex items-center gap-2">
                  <Filter size={20} className="text-primary" /> {t("courseSearch.filters")}
                </h3>
                <button aria-label={t("a11y.close")}
                  onClick={() => setIsSidebarOpen(false)}
                  className="lg:hidden text-muted-foreground"
                >
                  <X size={24} />
                </button>
              </div>

              {/* Categories Filter */}
              <div className="px-6 lg:px-0 mb-10">
                <h4 className="font-bold text-foreground mb-6 flex items-center justify-between">
                  {t("courseSearch.categories")}
                  {selectedCategories.length > 0 && (
                    <button
                      onClick={() => setSelectedCategories([])}
                      className="text-xs text-primary hover:underline"
                    >
                      {t("courseSearch.clear")}
                    </button>
                  )}
                </h4>
                <div className="space-y-3">
                  {CATEGORIES.map((cat) => (
                    <label
                      key={cat.id}
                      className="flex items-center gap-3 group cursor-pointer"
                    >
                      <div className="relative flex items-center">
                        <input
                          type="checkbox"
                          className="peer sr-only"
                          checked={selectedCategories.includes(cat.id)}
                          onChange={() => toggleCategory(cat.id)}
                        />
                        <div className="w-5 h-5 border-2 border-border rounded group-hover:border-primary peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-checked:border-primary transition-all flex items-center justify-center">
                          <div className="w-2.5 h-2.5 bg-background rounded-sm opacity-0 peer-checked:opacity-100 transition-opacity"></div>
                        </div>
                      </div>
                      <cat.icon size={18} className="text-muted-foreground" />
                      <span className="text-sm text-muted-foreground font-medium group-hover:text-primary transition-colors">
                        {t(`courseSearch.${cat.id}`)}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Price Filter */}
              <div className="px-6 lg:px-0 mb-10">
                <h4 className="font-bold text-foreground mb-6 flex items-center justify-between">
                  {t("courseSearch.price")}
                  {selectedPrices.length > 0 && (
                    <button
                      onClick={() => setSelectedPrices([])}
                      className="text-xs text-primary hover:underline"
                    >
                      {t("courseSearch.clear")}
                    </button>
                  )}
                </h4>
                <div className="space-y-3">
                  {PRICE_RANGES.map((price) => (
                    <label
                      key={price.id}
                      className="flex items-center gap-3 group cursor-pointer"
                    >
                      <div className="relative flex items-center">
                        <input
                          type="checkbox"
                          className="peer sr-only"
                          checked={selectedPrices.includes(price.id)}
                          onChange={() => togglePrice(price.id)}
                        />
                        <div className="w-5 h-5 border-2 border-border rounded group-hover:border-primary peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-checked:border-primary transition-all flex items-center justify-center">
                          <div className="w-2.5 h-2.5 bg-background rounded-sm opacity-0 peer-checked:opacity-100 transition-opacity"></div>
                        </div>
                      </div>
                      <span className="text-sm text-muted-foreground font-medium group-hover:text-primary transition-colors">
                        {t(`courseSearch.${price.id}`)}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <button
                onClick={clearFilters}
                className="w-full py-4 border-2 border-dashed border-border text-muted-foreground font-bold rounded-2xl hover:border-red-500 hover:text-red-500 transition-all text-sm mb-12"
              >
                {t("courseSearch.reset")}
              </button>
            </div>
          </aside>

          {/* Results Grid */}
          <div className="flex-1">
            <div className="flex items-center justify-between mb-8 pb-6 border-b border-border">
              <h1 className="text-2xl font-extrabold text-foreground">
                {query ? t("courseSearch.resultsFor", { query }) : t("courseSearch.all")}
              </h1>
              <div className="flex items-center gap-2 bg-muted/30 p-1 rounded-xl border border-border">
                <button aria-label={t("a11y.gridView")}
                  onClick={() => setViewMode("grid")}
                  className={`p-2 rounded-lg transition-all ${viewMode === "grid" ? "bg-background text-primary shadow-sm" : "text-muted-foreground hover:text-muted-foreground"}`}
                >
                  <Grid size={20} />
                </button>
                <button aria-label={t("a11y.listView")}
                  onClick={() => setViewMode("list")}
                  className={`p-2 rounded-lg transition-all ${viewMode === "list" ? "bg-background text-primary shadow-sm" : "text-muted-foreground hover:text-muted-foreground"}`}
                >
                  <List size={20} />
                </button>
              </div>
            </div>

            {isLoading ? (
              <div
                className={
                  viewMode === "grid"
                    ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8"
                    : "space-y-6"
                }
              >
                {Array.from({ length: 6 }).map((_, idx) =>
                  viewMode === "grid" ? (
                    <CourseCardSkeleton key={idx} className="w-full" />
                  ) : (
                    <SearchResultSkeleton key={idx} className="h-48" />
                  )
                )}
              </div>
            ) : filteredCourses?.length > 0 ? (
              <div
                className={
                  viewMode === "grid"
                    ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8"
                    : "space-y-6"
                }
              >
                {filteredCourses.map((course) => (
                  <Link
                    key={course._id}
                    href={`/courses/${course.slug}`}
                    className={`group bg-background rounded-2xl overflow-hidden border border-border hover:shadow-[0_20px_50px_rgba(0,0,0,0.1)] transition-all flex ${viewMode === "list" ? "flex-row h-48" : "flex-col h-full"}`}
                  >
                    <div
                      className={`relative overflow-hidden ${viewMode === "list" ? "w-1/3" : "aspect-video"}`}
                    >
                      <img
                        src={
                          course.thumbnail?.url ||
                          "https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=400&q=80"
                        }
                        alt={course.title}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                      />
                    </div>
                    <div className={`p-6 flex flex-col flex-1`}>
                      <h3
                        className={`font-bold text-foreground mb-2 line-clamp-2 group-hover:text-primary transition-colors ${viewMode === "list" ? "text-lg" : "text-xl"}`}
                      >
                        {course.title}
                      </h3>
                      <div className="flex items-center gap-2 mb-4">
                        <div className="w-8 h-8 rounded-full bg-muted">
                          {course.instructor?.avatar && (
                            <img src={course.instructor.avatar} alt="" className="w-full h-full rounded-full object-cover" />
                          )}
                        </div>
                        <div className="text-sm text-muted-foreground font-medium">
                          {course.instructor?.name}
                        </div>
                      </div>
                      {Boolean(course.averageRating && course.ratingCount) && (
                        <div className="flex items-center gap-1 mb-4 text-xs font-bold text-muted-foreground">
                          <Star size={14} fill="currentColor" className="text-amber-500" />
                          {course.averageRating?.toFixed(1)} ({course.ratingCount})
                        </div>
                      )}
                      <div className="mt-auto flex items-center justify-between pt-4 border-t border-border">
                        <div>
                          {course.price === 0 ? (
                            <div className="text-xl font-black text-foreground">
                              {t("courseSearch.free")}
                            </div>
                          ) : course.discountPrice &&
                            course.discountPrice > 0 ? (
                            <div className="flex flex-col">
                              <span className="text-xl font-black text-foreground">
                                {course.discountPrice.toLocaleString()} VND
                              </span>
                              <span className="text-xs text-muted-foreground line-through">
                                {course.price.toLocaleString()} VND
                              </span>
                            </div>
                          ) : (
                            <div className="text-xl font-black text-foreground">
                              {course.price.toLocaleString()} VND
                            </div>
                          )}
                        </div>
                        <div className="bg-primary/10 text-primary p-2 rounded-lg group-hover:bg-primary group-hover:text-primary-foreground transition-all">
                          <ArrowRight size={18} />
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="text-center py-24 bg-muted/30 rounded-3xl border border-dashed border-border">
                <div className="w-20 h-20 bg-background rounded-full flex items-center justify-center mx-auto mb-6 shadow-sm">
                  <Search className="text-muted-foreground/70" size={32} />
                </div>
                <h3 className="text-2xl font-bold text-foreground mb-2">
                  {t("courseSearch.none")}
                </h3>
                <p className="text-muted-foreground mb-8 max-w-sm mx-auto">
                  {t("courseSearch.noneHint")}
                </p>
                <button
                  onClick={clearFilters}
                  className="bg-primary text-primary-foreground px-8 py-3 rounded-xl font-bold hover:bg-primary/90 transition-all shadow-md"
                >
                  {t("courseSearch.showAll")}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const SearchResultsPage = () => {
  return (
    <Suspense
      fallback={
        <div className="bg-background min-h-screen pt-20 animate-pulse">
          <div className="bg-muted/30 border-b">
            <div className="max-w-7xl mx-auto px-4 py-8">
              <div className="h-12 bg-muted/50 rounded-2xl max-w-2xl animate-pulse" />
            </div>
          </div>
          <div className="max-w-7xl mx-auto px-4 py-12">
            <div className="flex gap-12">
              <div className="hidden lg:block w-72 space-y-6">
                <div className="h-6 bg-muted/50 rounded w-1/3 animate-pulse" />
                <div className="h-32 bg-muted/40 rounded-xl animate-pulse" />
                <div className="h-32 bg-muted/40 rounded-xl animate-pulse" />
              </div>
              <div className="flex-1 space-y-6">
                <div className="h-8 bg-muted/50 rounded w-1/4 animate-pulse" />
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="bg-card border border-border/50 rounded-xl p-3 h-80 animate-pulse bg-muted/20" />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      }
    >
      <SearchResultsContent />
    </Suspense>
  );
};

export default SearchResultsPage;
