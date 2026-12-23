"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  HelpCircle,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import FaqList from "../FaqList";
import SupportInboxClient from "../SupportInboxClient";
import { HELP_SECTIONS, SUPPORT_INBOX_HREF } from "../sections";

type Item = { title: string; desc: string };

const heading = "mb-4 text-lg font-bold text-foreground";
const cta =
  "inline-flex h-11 items-center rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90";

function AntiFraudContent() {
  const { t } = useTranslation();
  return (
    <div className="space-y-8">
      <div className="flex items-start gap-4 rounded-2xl border border-orange-500/30 bg-orange-500/10 p-5">
        <ShieldAlert size={24} aria-hidden="true" className="mt-0.5 shrink-0 text-orange-600 dark:text-orange-400" />
        <div>
          <h3 className="mb-1 font-bold text-foreground">{t("helpPage.noticeTitle")}</h3>
          <p className="text-sm leading-relaxed text-foreground/80">{t("helpPage.notice")}</p>
        </div>
      </div>
      <section>
        <h3 className={heading}>{t("helpPage.tipsTitle")}</h3>
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
          {(t("helpPage.tips") as Item[]).map((tip) => (
            <li key={tip.title} className="flex items-start gap-3 p-4">
              <CheckCircle2 size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-green-600 dark:text-green-400" />
              <div>
                <p className="text-sm font-semibold text-foreground">{tip.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{tip.desc}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className={heading}>{t("helpPage.signsTitle")}</h3>
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
          {(t("helpPage.signs") as string[]).map((sign) => (
            <li key={sign} className="flex items-center gap-3 px-4 py-3.5 text-sm text-foreground">
              <XCircle size={18} aria-hidden="true" className="shrink-0 text-red-500" />
              {sign}
            </li>
          ))}
        </ul>
      </section>
      <Link href={SUPPORT_INBOX_HREF} className={cta}>
        {t("helpPage.reportNow")}
      </Link>
    </div>
  );
}

const STATUSES = [
  { key: "statusActive", icon: CheckCircle2, color: "text-green-600 dark:text-green-400" },
  { key: "statusLimited", icon: AlertCircle, color: "text-amber-600 dark:text-amber-400" },
  { key: "statusSuspended", icon: XCircle, color: "text-red-600 dark:text-red-400" },
];

function AccountStatusContent() {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <h3 className={heading}>{t("helpPage.statusTitle")}</h3>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
        {STATUSES.map(({ key, icon: Icon, color }) => (
          <li key={key} className="flex items-start gap-4 p-5">
            <Icon size={22} aria-hidden="true" className={`mt-0.5 shrink-0 ${color}`} />
            <div>
              <p className="mb-1 text-sm font-bold text-foreground">{t(`helpPage.${key}`)}</p>
              <p className="text-sm text-muted-foreground">{t(`helpPage.${key}Desc`)}</p>
            </div>
          </li>
        ))}
      </ul>
      <Link href={SUPPORT_INBOX_HREF} className={cta}>
        {t("helpPage.submit")}
      </Link>
    </div>
  );
}

function ReportIssueContent() {
  const { t } = useTranslation();
  return (
    <div className="space-y-8">
      <div className="flex items-start gap-4 rounded-2xl border border-red-500/30 bg-red-500/10 p-5">
        <AlertTriangle size={22} aria-hidden="true" className="mt-0.5 shrink-0 text-red-600 dark:text-red-400" />
        <div>
          <h3 className="mb-1 text-sm font-bold text-foreground">{t("helpPage.emergencyTitle")}</h3>
          <p className="text-sm text-foreground/80">{t("helpPage.emergency")}</p>
        </div>
      </div>
      <section>
        <h3 className="mb-1 text-lg font-bold text-foreground">{t("helpPage.reportTitle")}</h3>
        <p className="mb-4 text-sm text-muted-foreground">{t("helpPage.reportHow")}</p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {(t("helpPage.reportTypes") as Item[]).map((type) => (
            <li key={type.title} className="rounded-xl border border-border bg-card p-4">
              <p className="text-sm font-semibold text-foreground">{type.title}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">{type.desc}</p>
            </li>
          ))}
        </ul>
      </section>
      <Link href={SUPPORT_INBOX_HREF} className={cta}>
        {t("helpPage.reportNow")}
      </Link>
    </div>
  );
}

const CONTENT: Record<string, React.ComponentType> = {
  help: FaqList,
  fraud: AntiFraudContent,
  status: AccountStatusContent,
  inbox: SupportInboxClient,
  report: ReportIssueContent,
};

export default function HelpSectionPage() {
  const { t } = useTranslation();
  const slug = useParams()?.section as string;
  const section = HELP_SECTIONS.find((s) => s.slug === slug || s.alias === slug);

  if (!section) {
    return (
      <div className="py-20 text-center">
        <HelpCircle size={48} aria-hidden="true" className="mx-auto mb-4 text-muted-foreground" />
        <h2 className="mb-2 text-xl font-bold text-foreground">{t("helpPage.notFound")}</h2>
        <p className="mb-6 text-muted-foreground">{t("helpPage.notFoundDesc")}</p>
        <Link href="/help" className={cta}>
          {t("helpPage.back")}
        </Link>
      </div>
    );
  }

  const { key, icon: Icon, iconBg, iconColor } = section;
  const Content = CONTENT[key];
  const title = t(`helpPage.sections.${key}.title`);

  return (
    <div className="space-y-8">
      <header>
        <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link href="/help" className="transition-colors hover:text-primary">
            {t("helpPage.help")}
          </Link>
          <ChevronRight size={12} aria-hidden="true" />
          <span className="font-medium text-foreground">{title}</span>
        </nav>
        <div className="flex items-start gap-4">
          <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${iconBg}`}>
            <Icon size={28} aria-hidden="true" className={iconColor} />
          </span>
          <div>
            <h2 className="mb-1 text-xl font-black text-foreground">{title}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t(`helpPage.sections.${key}.desc`)}
            </p>
          </div>
        </div>
      </header>
      <Content />
    </div>
  );
}
