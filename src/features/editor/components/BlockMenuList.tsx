"use client";

import { Fragment, useEffect, useRef } from "react";
import { useTranslation } from "@/app/hook/useTranslation";
import type { BlockMenuItem } from "../constants/blockMenu";

interface BlockMenuListProps {
  readonly id: string;
  readonly items: readonly BlockMenuItem[];
  readonly activeIndex: number;
  /** Category names only make sense while the list is in its own order */
  readonly showCategories: boolean;
  readonly onSelect: (type: string) => void;
  readonly onHover: (index: number) => void;
}

/** The list of blocks shared by the "Add block" button and the "/" menu. The caller handles the keys. */
export default function BlockMenuList({
  id,
  items,
  activeIndex,
  showCategories,
  onSelect,
  onHover,
}: BlockMenuListProps) {
  const { t } = useTranslation();
  const activeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  if (items.length === 0) {
    return (
      <p className="px-4 py-6 text-center text-xs text-[var(--color-editor-muted)]">
        {t("editor.blocks.none")}
      </p>
    );
  }

  return (
    <div id={id} role="listbox" aria-label={t("editor.blocks.menu")} className="max-h-80 overflow-y-auto py-1">
      {items.map((item, index) => {
        const Icon = item.icon;
        const isActive = index === activeIndex;
        return (
          <Fragment key={item.type}>
            {showCategories && item.category !== items[index - 1]?.category && (
              <p
                role="presentation"
                className="px-3 pt-2.5 pb-1 text-2xs font-semibold text-[var(--color-editor-muted)]"
              >
                {t(`editor.blocks.category.${item.category}`)}
              </p>
            )}
            <div
              id={`${id}-${item.type}`}
              ref={isActive ? activeRef : undefined}
              role="option"
              aria-selected={isActive}
              // Keeps the text cursor in the article
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onSelect(item.type)}
              onMouseMove={() => !isActive && onHover(index)}
              className={`flex cursor-pointer items-center gap-3 px-3 py-2 ${
                isActive ? "bg-[var(--color-editor-elevated)]" : ""
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-editor-elevated)] ${
                  isActive ? "text-[var(--color-editor-accent)]" : "text-[var(--color-editor-secondary)]"
                }`}
              >
                <Icon size={16} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-[var(--color-editor-text)]">
                  {t(`editor.blocks.${item.type}.label`)}
                </span>
                <span className="block text-[11px] text-[var(--color-editor-muted)]">
                  {t(`editor.blocks.${item.type}.description`)}
                </span>
              </span>
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}
