"use client";

import Link from "next/link";
import { Mail } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import FaqList from "./FaqList";
import { HELP_SECTIONS, SUPPORT_INBOX_HREF } from "./sections";

export default function HelpHome() {
  const { t } = useTranslation();
  return (
    <div className="space-y-10">
      <div>
        <h2 className="mb-1 text-xl font-black text-foreground">{t("helpPage.howHelp")}</h2>
        <p className="text-sm text-muted-foreground">{t("helpPage.browse")}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {HELP_SECTIONS.map(({ key, slug, icon: Icon, iconBg, iconColor }) => (
          <Link
            key={key}
            href={`/help/${slug}`}
            className="group rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/40"
          >
            <span className={`mb-4 flex h-12 w-12 items-center justify-center rounded-2xl ${iconBg}`}>
              <Icon size={24} aria-hidden="true" className={iconColor} />
            </span>
            <h3 className="mb-1.5 font-bold text-foreground transition-colors group-hover:text-primary">
              {t(`helpPage.sections.${key}.title`)}
            </h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t(`helpPage.sections.${key}.desc`)}
            </p>
          </Link>
        ))}
      </div>

      <FaqList />

      <div className="rounded-2xl border border-border bg-primary/5 p-6 text-center">
        <h3 className="mb-1 text-lg font-bold text-foreground">{t("helpPage.stillNeed")}</h3>
        <p className="mb-4 text-sm text-muted-foreground">{t("helpPage.stillNeedDesc")}</p>
        <Link
          href={SUPPORT_INBOX_HREF}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Mail size={16} aria-hidden="true" /> {t("helpPage.submit")}
        </Link>
      </div>
    </div>
  );
}
