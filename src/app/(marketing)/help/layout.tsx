"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HelpCircle, Search } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import { HELP_SECTIONS } from "./sections";

function HelpSidebar() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const [search, setSearch] = useState("");

  const items = HELP_SECTIONS.map((section) => ({
    ...section,
    href: `/help/${section.slug}`,
    label: t(`helpPage.sections.${section.key}.title`) as string,
  })).filter((item) => item.label.toLowerCase().includes(search.toLowerCase()));

  return (
    <aside className="sticky top-20 hidden w-72 shrink-0 overflow-hidden rounded-2xl border border-border bg-card md:block">
      <h2 className="border-b border-border px-5 py-4 text-base font-bold text-foreground">
        {t("helpPage.nav")}
      </h2>
      <div className="relative border-b border-border px-4 py-3">
        <Search size={14} aria-hidden="true" className="absolute left-7 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          aria-label={t("helpPage.searchNav")}
          placeholder={t("helpPage.searchNav")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-lg bg-muted py-2 pl-8 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring"
        />
      </div>
      <nav aria-label={t("helpPage.nav")} className="p-2">
        {items.map(({ key, href, label, icon: Icon, iconColor }) => {
          const isActive = pathname === href;
          return (
            <Link
              key={key}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={`flex h-12 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
                isActive ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted"
              }`}
            >
              <Icon size={18} aria-hidden="true" className={iconColor} />
              {label}
            </Link>
          );
        })}
        {items.length === 0 && (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("helpPage.noResults")}</p>
        )}
      </nav>
    </aside>
  );
}

export default function HelpLayout({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen bg-muted/30">
      <div className="bg-[#0A0D14] py-10">
        <div className="mx-auto max-w-6xl px-4">
          <h1 className="mb-2 flex items-center gap-3 text-2xl font-black text-white md:text-3xl">
            <HelpCircle size={28} aria-hidden="true" className="text-white/80" />
            {t("helpPage.title")}
          </h1>
          <p className="text-sm text-white/70 md:text-base">{t("helpPage.subtitle")}</p>
        </div>
      </div>
      <div className="mx-auto flex max-w-6xl items-start gap-8 px-4 py-8">
        <HelpSidebar />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
