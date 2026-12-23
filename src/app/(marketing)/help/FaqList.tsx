"use client";

import { useTranslation } from "@/app/hook/useTranslation";

export default function FaqList() {
  const { t } = useTranslation();
  const faqs = t("helpPage.faqs") as { q: string; a: string }[];
  return (
    <section>
      <h2 className="mb-4 text-lg font-bold text-foreground">{t("helpPage.faqTitle")}</h2>
      <dl className="divide-y divide-border rounded-2xl border border-border bg-card">
        {faqs.map((faq) => (
          <div key={faq.q} className="p-5">
            <dt className="mb-1 text-sm font-semibold text-foreground">{faq.q}</dt>
            <dd className="text-sm leading-relaxed text-muted-foreground">{faq.a}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
