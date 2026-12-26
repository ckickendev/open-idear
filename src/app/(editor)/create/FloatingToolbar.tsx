"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useTranslation } from "@/app/hook/useTranslation";
import BlockMenuList from "@/features/editor/components/BlockMenuList";
import { filterBlocks } from "@/features/editor/constants/blockMenu";

interface BlockInsertButtonProps {
  onInsert: (type: string) => void;
}

const BlockInsertButton: React.FC<BlockInsertButtonProps> = ({ onInsert }) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const filterRef = useRef<HTMLInputElement>(null);

  const items = useMemo(() => (isOpen ? filterBlocks(filter, t) : []), [isOpen, filter, t]);

  const close = () => {
    setIsOpen(false);
    setFilter("");
    setActiveIndex(0);
  };

  useEffect(() => {
    if (!isOpen) return;
    filterRef.current?.focus();
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [isOpen]);

  const handleSelect = (type: string) => {
    close();
    onInsert(type);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      close();
      buttonRef.current?.focus();
    } else if (items.length === 0) return;
    else if (e.key === "ArrowDown") setActiveIndex((activeIndex + 1) % items.length);
    else if (e.key === "ArrowUp") setActiveIndex((activeIndex - 1 + items.length) % items.length);
    else if (e.key === "Enter") handleSelect(items[activeIndex].type);
    else return;
    e.preventDefault();
  };

  return (
    <div className="relative flex flex-col items-end" ref={menuRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (isOpen ? close() : setIsOpen(true))}
        className={`flex items-center gap-2 px-4 py-3 rounded-full transition-all duration-200 cursor-pointer shadow-lg border border-[var(--color-editor-border)]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-editor-accent)] ${
          isOpen
            ? "bg-[var(--color-editor-accent)] text-white"
            : "bg-[var(--color-editor-surface)] text-[var(--color-editor-text)] hover:bg-[var(--color-editor-elevated)] hover:shadow-xl"
        }`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <Plus
          size={20}
          aria-hidden="true"
          className={`transition-transform duration-200 ${isOpen ? "rotate-45" : ""}`}
        />
        <span className="text-sm font-semibold pr-1">{t("editor.blocks.add")}</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 bottom-full mb-2 w-76 bg-[var(--color-editor-surface)] border border-[var(--color-editor-border)] rounded-2xl shadow-2xl overflow-hidden animate-[slide-up_0.2s_ease-out] z-50">
          <div className="px-3 py-2.5 border-b border-[var(--color-editor-border)]">
            <input
              ref={filterRef}
              type="text"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder={t("editor.blocks.search")}
              className="w-full bg-transparent text-sm text-[var(--color-editor-text)] placeholder:text-[var(--color-editor-muted)] outline-none"
              role="combobox"
              aria-label={t("editor.blocks.search")}
              aria-expanded="true"
              aria-controls="add-block-menu"
              aria-activedescendant={items[activeIndex] && `add-block-menu-${items[activeIndex].type}`}
            />
          </div>
          <BlockMenuList
            id="add-block-menu"
            items={items}
            activeIndex={activeIndex}
            showCategories={!filter.trim()}
            onSelect={handleSelect}
            onHover={setActiveIndex}
          />
        </div>
      )}
    </div>
  );
};

export default BlockInsertButton;
