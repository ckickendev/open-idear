"use client";

import { useTranslation } from "@/app/hook/useTranslation";

/** Translated text for server components, which cannot call `useTranslation`. */
export default function T({ k }: { k: string }) {
  const { t } = useTranslation();
  return <>{t(k)}</>;
}
