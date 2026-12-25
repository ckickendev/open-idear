"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import "@/styles/articleDiagram.css";
import { useTranslation } from "@/app/hook/useTranslation";
import {
  isPageDark,
  onPageThemeChange,
  renderMermaid,
  type DiagramPicture,
} from "./renderMermaid";

interface MermaidDiagramProps {
  readonly code: string;
  /** Shown until the picture is ready, and when the code has a mistake */
  readonly fallback: ReactNode;
}

export default function MermaidDiagram({ code, fallback }: MermaidDiagramProps) {
  const { t } = useTranslation();
  const isDark = useSyncExternalStore(onPageThemeChange, isPageDark, () => false);
  const [picture, setPicture] = useState<DiagramPicture | null>(null);

  useEffect(() => {
    let active = true;
    renderMermaid(code, isDark).then(
      (result) => active && setPicture(result),
      () => active && setPicture(null),
    );
    return () => {
      active = false;
    };
  }, [code, isDark]);

  if (!picture) return <>{fallback}</>;

  const label = t("diagram.label");
  return (
    <figure className="article-diagram">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={picture.src}
        width={picture.width}
        height={picture.height}
        alt={picture.labels ? `${label}: ${picture.labels}` : label}
      />
    </figure>
  );
}
