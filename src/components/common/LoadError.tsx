"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, WifiOff } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";

/** Shown when a server page could not reach the backend, so it is not mistaken for "no results". */
export default function LoadError({ message }: { message: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const [isRetrying, startRetry] = useTransition();

  return (
    <div
      role="alert"
      className="flex flex-col items-center rounded-xl border border-dashed border-border px-6 py-14 text-center"
    >
      <WifiOff size={28} className="mb-3 text-muted-foreground" aria-hidden="true" />
      <p className="font-semibold text-foreground">{message}</p>
      <p className="mt-1 text-sm text-muted-foreground">{t("feedback.tryAgain")}</p>
      <button
        type="button"
        onClick={() => startRetry(() => router.refresh())}
        disabled={isRetrying}
        className="mt-5 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border px-5 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        <RefreshCw size={16} aria-hidden="true" className={isRetrying ? "motion-safe:animate-spin" : ""} />
        {t("a11y.retry")}
      </button>
    </div>
  );
}
