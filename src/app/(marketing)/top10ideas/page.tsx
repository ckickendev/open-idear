import T from "@/components/common/T";
import Top10IdeasClient from "./Top10IdeasClient";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Top 10 Ideas of the Month — OpenIdear",
  description:
    "Discover the most impactful ideas shared by our community this month, ranked by engagement, views, and community interaction.",
};

export default function Top10IdeasPage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Hero Banner */}
      <div className="relative h-80 md:h-96 overflow-hidden">
        {/* Background gradient */}
        <div className="absolute inset-0 bg-[#0A0D14]" />

        {/* Animated grid overlay */}
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />

        {/* Glow orbs */}
        <div className="absolute top-10 left-1/4 w-72 h-72 bg-violet-500/20 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-96 h-48 bg-blue-500/20 rounded-full blur-3xl" />

        {/* Content */}
        <div className="relative h-full max-w-7xl mx-auto px-4 flex flex-col justify-center">
          <div className="flex items-center gap-3 mb-4">
            <span className="inline-flex items-center gap-1.5 bg-white/10 backdrop-blur-sm border border-white/20 text-white text-xs font-semibold uppercase tracking-widest px-3 py-1.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-yellow-400 animate-pulse" />
              <T k="top10Page.badge" />
            </span>
          </div>

          <h1 className="text-5xl md:text-6xl lg:text-7xl font-black text-white leading-tight mb-4">
            <T k="top10Page.title1" />{" "}
            <span className="text-amber-400">
              10
            </span>{" "}
            <T k="top10Page.title2" />
          </h1>

          <p className="text-white/70 text-lg md:text-xl max-w-2xl leading-relaxed">
            <T k="top10Page.desc" />
          </p>
        </div>
      </div>

      {/* Main Content */}
      <div className="bg-background">
        <Top10IdeasClient />
      </div>
    </div>
  );
}
