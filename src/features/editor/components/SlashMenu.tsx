"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/react";
import { useTranslation } from "@/app/hook/useTranslation";
import { filterBlocks } from "../constants/blockMenu";
import BlockMenuList from "./BlockMenuList";

interface SlashMenuProps {
  readonly editor: Editor;
  readonly onInsert: (type: string) => void;
}

interface SlashState {
  /** Start of the "/", so a dismissed menu stays closed on the same line */
  from: number;
  query: string;
  left: number;
  top: number;
  bottom: number;
}

const MENU_WIDTH = 304;
const MENU_HEIGHT = 330;
const GAP = 6;

/** Reads "/words" when that is all there is on a top-level line. */
function readSlash(editor: Editor): SlashState | null {
  const { selection } = editor.state;
  const { $from } = selection;
  if (!editor.isFocused || !selection.empty || $from.depth !== 1) return null;
  if ($from.parent.type.name !== "paragraph" || $from.parentOffset !== $from.parent.content.size) return null;
  const match = $from.parent.textContent.match(/^\/(.{0,24})$/u);
  if (!match) return null;
  const { left, top, bottom } = editor.view.coordsAtPos($from.start());
  return { from: $from.start(), query: match[1], left, top, bottom };
}

/** Type "/" on an empty line to add a block without leaving the keyboard. */
export default function SlashMenu({ editor, onInsert }: SlashMenuProps) {
  const { t } = useTranslation();
  const [slash, setSlash] = useState<SlashState | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const dismissedAt = useRef<number | null>(null);

  useEffect(() => {
    const refresh = () => {
      const next = readSlash(editor);
      if (!next) dismissedAt.current = null;
      setSlash(next && dismissedAt.current === next.from ? null : next);
    };
    editor.on("transaction", refresh);
    editor.on("focus", refresh);
    editor.on("blur", refresh);
    window.addEventListener("scroll", refresh, true);
    window.addEventListener("resize", refresh);
    return () => {
      editor.off("transaction", refresh);
      editor.off("focus", refresh);
      editor.off("blur", refresh);
      window.removeEventListener("scroll", refresh, true);
      window.removeEventListener("resize", refresh);
    };
  }, [editor]);

  const query = slash?.query;
  const items = useMemo(() => (query === undefined ? [] : filterBlocks(query, t)), [query, t]);
  useEffect(() => setActiveIndex(0), [query]);

  // With no match the text is just text, for example a path such as /usr/bin
  const isOpen = slash !== null && items.length > 0;

  const select = (type: string) => {
    const { $from } = editor.state.selection;
    editor.view.dispatch(editor.state.tr.delete($from.start(), $from.end()));
    onInsert(type);
  };

  const onKeyRef = useRef<(event: KeyboardEvent) => void>(() => {});
  onKeyRef.current = (event) => {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!editor.view.dom.contains(event.target as Node)) return;
    const move = (step: number) => setActiveIndex((index) => (index + step + items.length) % items.length);
    if (event.key === "ArrowDown") move(1);
    else if (event.key === "ArrowUp") move(-1);
    else if (event.key === "Enter" || event.key === "Tab") select(items[Math.min(activeIndex, items.length - 1)].type);
    else if (event.key === "Escape") {
      dismissedAt.current = slash?.from ?? null;
      setSlash(null);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };

  useEffect(() => {
    if (!isOpen) return;
    // Capture: the menu must get these keys before the editor does
    const onKey = (event: KeyboardEvent) => onKeyRef.current(event);
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [isOpen]);

  if (!isOpen) return null;

  const fitsBelow = slash.bottom + GAP + MENU_HEIGHT < window.innerHeight || slash.top < MENU_HEIGHT;
  return createPortal(
    <div
      className="fixed z-50 overflow-hidden rounded-xl border border-[var(--color-editor-border)] bg-[var(--color-editor-surface)] shadow-xl"
      style={{
        width: MENU_WIDTH,
        left: Math.max(8, Math.min(slash.left, window.innerWidth - MENU_WIDTH - 8)),
        ...(fitsBelow
          ? { top: slash.bottom + GAP }
          : { bottom: window.innerHeight - slash.top + GAP }),
      }}
    >
      <BlockMenuList
        id="slash-menu"
        items={items}
        activeIndex={Math.min(activeIndex, items.length - 1)}
        showCategories={!query}
        onSelect={select}
        onHover={setActiveIndex}
      />
      {/* The cursor stays in the article, so screen readers hear the choice here */}
      <span role="status" className="sr-only">
        {t(`editor.blocks.${items[Math.min(activeIndex, items.length - 1)].type}.label`)}
      </span>
    </div>,
    document.body,
  );
}
