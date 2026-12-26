// The blocks offered by the "Add block" button and by typing "/".
// Names and descriptions are in the locale files under editor.blocks.

import {
  AlertTriangle,
  CircleCheck,
  Code,
  Footprints,
  Heading1,
  Heading2,
  Heading3,
  HelpCircle,
  Image,
  Lightbulb,
  Link,
  ListChecks,
  ListTree,
  Megaphone,
  Pilcrow,
  Quote,
  Scale,
  ShoppingBag,
  ShoppingCart,
  Sparkle,
  Table2,
  Timer,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export type BlockCategory = "content" | "guide" | "more" | "templates";

export interface BlockMenuItem {
  type: string;
  icon: LucideIcon;
  category: BlockCategory;
  /** Extra words to search by, in both languages */
  keywords: string;
}

export const BLOCK_MENU: readonly BlockMenuItem[] = [
  { type: "paragraph", icon: Pilcrow, category: "content", keywords: "text van ban" },
  { type: "heading2", icon: Heading2, category: "content", keywords: "h2 title tieu de" },
  { type: "heading3", icon: Heading3, category: "content", keywords: "h3 title tieu de" },
  { type: "heading1", icon: Heading1, category: "content", keywords: "h1 title tieu de" },
  { type: "image", icon: Image, category: "content", keywords: "photo picture anh hinh" },
  { type: "link", icon: Link, category: "content", keywords: "url lien ket" },
  { type: "blockquote", icon: Quote, category: "content", keywords: "quote trich dan" },
  { type: "codeBlock", icon: Code, category: "content", keywords: "code ma lenh" },

  { type: "step", icon: Footprints, category: "guide", keywords: "step buoc how to huong dan" },
  { type: "checklist", icon: ListChecks, category: "guide", keywords: "todo tools can chuan bi danh sach" },
  { type: "callout", icon: Lightbulb, category: "guide", keywords: "tip note info box khung meo luu y ghi chu" },
  { type: "warning", icon: AlertTriangle, category: "guide", keywords: "caution safety canh bao an toan" },
  { type: "check", icon: CircleCheck, category: "guide", keywords: "verify test kiem tra" },
  { type: "summary", icon: Timer, category: "guide", keywords: "time cost difficulty thong tin nhanh thoi gian chi phi do kho" },
  { type: "troubleshooting", icon: Wrench, category: "guide", keywords: "error fix problem bang xu ly loi su co" },

  { type: "takeaway", icon: Sparkle, category: "more", keywords: "bottom line khung chot lai diem chinh y chinh" },
  { type: "comparison", icon: Table2, category: "more", keywords: "table bang so sanh" },
  { type: "pros_cons", icon: Scale, category: "more", keywords: "pros cons uu nhuoc diem" },
  { type: "faq", icon: HelpCircle, category: "more", keywords: "question cau hoi" },
  { type: "cta", icon: Megaphone, category: "more", keywords: "call to action keu goi" },
  { type: "product_embed", icon: ShoppingBag, category: "more", keywords: "shop the san pham" },

  { type: "guide_template", icon: ListTree, category: "templates", keywords: "how to template mau huong dan" },
  { type: "buying_template", icon: ShoppingCart, category: "templates", keywords: "buying template mau mua" },
];

/** Lower case without Vietnamese marks, so "bang" finds "Bảng". */
export const foldText = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();

/** Items whose name, description or keywords contain the query. Names that start with it come first. */
export function filterBlocks(query: string, t: (key: string) => string): BlockMenuItem[] {
  const wanted = foldText(query);
  if (!wanted) return [...BLOCK_MENU];
  const label = (item: BlockMenuItem) => foldText(t(`editor.blocks.${item.type}.label`));
  const matches = BLOCK_MENU.filter((item) =>
    `${label(item)} ${foldText(t(`editor.blocks.${item.type}.description`))} ${item.keywords}`.includes(wanted),
  );
  const starts = (item: BlockMenuItem) => Number(label(item).startsWith(wanted));
  return matches.sort((a, b) => starts(b) - starts(a));
}
