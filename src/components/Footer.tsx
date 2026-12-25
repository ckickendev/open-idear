"use client";
import { useTranslation } from "@/app/hook/useTranslation";
import Logo from "@/components/common/Logo";
import Link from "next/link";

const linkClass =
  "inline-flex min-h-8 items-center rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function FooterColumn({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold text-foreground">{title}</h2>
      <ul className="space-y-1">
        {links.map(({ href, label }) => (
          <li key={label}>
            {/^(https?:|mailto:)/.test(href) ? (
              <a
                href={href}
                className={`${linkClass} break-all`}
                {...(href.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })}
              >
                {label}
              </a>
            ) : (
              <Link href={href} className={linkClass}>
                {label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Footer() {
  const { t, lang } = useTranslation();
  const currentYear = new Date().getFullYear();
  const isVi = lang === "vi";
  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-8 px-4 py-12 sm:grid-cols-3 sm:px-6 lg:grid-cols-[2fr_1fr_1fr_1fr] lg:px-8">
        <div className="col-span-2 sm:col-span-3 lg:col-span-1">
          <Link href={isVi ? "/vi" : "/"} className="inline-flex items-center gap-2 rounded-sm">
            <Logo className="w-9" />
            <span className="text-lg font-bold tracking-tight text-foreground">OpenIdeaR</span>
          </Link>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
            {t("component.footer.description")}
          </p>
        </div>

        <FooterColumn
          title={t("component.footer.explore")}
          links={[
            { href: isVi ? "/vi/recently-post" : "/recently-post", label: t("component.footer.articles") },
            { href: "/courses", label: t("component.footer.courses") },
            { href: "/series", label: t("component.footer.series") },
          ]}
        />
        <FooterColumn
          title={t("component.footer.hottoppic")}
          links={[
            { href: "/category/build-pc", label: isVi ? "Build PC & Phần cứng" : "Build PC & Hardware" },
            { href: "/category/lap-trinh", label: isVi ? "Lập trình & Thuật toán" : "Programming & Algorithms" },
          ]}
        />
        <FooterColumn
          title={t("component.footer.contact")}
          links={[
            { href: "mailto:opentrashtech@gmail.com", label: "opentrashtech@gmail.com" },
            { href: "https://www.youtube.com/channel/UCo8tEi6SrGFP8XG9O0ljFgA", label: "YouTube" },
            { href: "https://www.facebook.com/openidear", label: "Facebook" },
          ]}
        />
      </div>

      <div className="border-t border-border">
        <p className="mx-auto max-w-7xl px-4 py-5 text-sm text-muted-foreground sm:px-6 lg:px-8">
          {t("component.footer.copyright", { year: currentYear })}
        </p>
      </div>
    </footer>
  );
}
