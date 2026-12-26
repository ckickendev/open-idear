// Guide blocks: callouts, checklists, numbered steps and article templates.
//
// They are plain HTML with class names, so the sanitizers on both sides keep
// them without extra rules. The callout label is drawn by styles/guideBlocks.css
// in the language of the article; it is not part of the text.

export type ArticleLocale = "en" | "vi";

export const CALLOUT_VARIANTS = [
  "tip",
  "info",
  "warning",
  "caution",
  "check",
  "summary",
  "takeaway",
] as const;
export type CalloutVariant = (typeof CALLOUT_VARIANTS)[number];

export const isCalloutVariant = (value: unknown): value is CalloutVariant =>
  CALLOUT_VARIANTS.includes(value as CalloutVariant);

/** Text the author still has to replace: [[like this]] */
export const HINT_PATTERN = /\[\[[^[\]]+\]\]/g;

/** "Step 3: ..." or "Bước 3: ..." */
export const STEP_HEADING_PATTERN = /^(?:step|bước)\s+(\d+)\b/iu;

// ─── Markdown → guide blocks ────────────────────────────────────────────────

const LABELS: Record<CalloutVariant, string[]> = {
  tip: ["tip", "pro tip", "mẹo", "mẹo nhỏ", "gợi ý"],
  info: ["note", "info", "important", "lưu ý", "ghi chú", "thông tin", "quan trọng"],
  warning: ["warning", "cảnh báo", "chú ý"],
  caution: ["caution", "danger", "nguy hiểm", "cẩn thận"],
  check: ["check", "how to check", "kiểm tra", "cách kiểm tra"],
  summary: ["at a glance", "tóm tắt", "thông tin nhanh"],
  takeaway: ["bottom line", "key takeaway", "takeaway", "chốt lại", "điểm chính", "ý chính"],
};
const VARIANT_BY_LABEL = new Map(
  Object.entries(LABELS).flatMap(([variant, labels]) =>
    labels.map((label) => [label, variant as CalloutVariant] as const),
  ),
);

const LABEL_AT_START =
  /^\s*<p>\s*(?:<strong>([^<]{2,30}?)\s*:?\s*<\/strong>\s*:?|\[!([a-z]+)\])\s*(?:<br\s*\/?>)?\s*/i;

/**
 * Turns Markdown quotes that start with a known label (`> **Tip:** ...` or
 * `> [!TIP]`) into callouts, and task lists into checklists. Real quotes stay.
 */
export function upgradeGuideBlocks(html: string): string {
  return html
    .replace(/<blockquote>((?:(?!<\/?blockquote)[\s\S])*)<\/blockquote>/gi, (quote, body: string) => {
      const match = body.match(LABEL_AT_START);
      const variant = VARIANT_BY_LABEL.get((match?.[1] ?? match?.[2] ?? "").trim().toLowerCase());
      if (!match || !variant || /<(?:h[1-6]|table|hr)\b/i.test(body)) return quote;
      const rest = body.slice(match[0].length).replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
      const content = `<p>${rest}`.replace(/^<p>\s*<\/p>\s*/, "").trim();
      return content ? calloutHtml(variant, content) : quote;
    })
    .replace(/<ul>(?=\s*<li>\s*(?:<p>)?\s*<input\b)/gi, '<ul class="guide-checklist">')
    .replace(/<input\b[^>]*type="checkbox"[^>]*>\s*/gi, "");
}

export const calloutHtml = (variant: CalloutVariant, content: string): string =>
  `<div class="guide-callout guide-callout--${variant}" role="note">${content}</div>`;

// ─── Blocks the author can insert ───────────────────────────────────────────

const p = (text: string) => `<p>${text}</p>`;
const list = (items: string[], attrs = "") =>
  `<ul${attrs}>${items.map((item) => `<li><p>${item}</p></li>`).join("")}</ul>`;
const checklist = (items: string[]) => list(items, ' class="guide-checklist"');
const table = (rows: string[][]) =>
  `<table><tbody>${rows
    .map((row, i) => {
      const tag = i === 0 ? "th" : "td";
      return `<tr>${row.map((cell) => `<${tag}><p>${cell}</p></${tag}>`).join("")}</tr>`;
    })
    .join("")}</tbody></table>`;

const COPY = {
  en: {
    callout: "[[What the reader should know here]]",
    takeaway: "[[The one thing to remember from this section]]",
    check: "[[What the reader sees or measures when it worked]]",
    step: (n: number) =>
      `<h3>Step ${n}: [[Verb and result, such as Seat the memory]]</h3>` +
      p("[[What to do, in order. One action per sentence.]]") +
      p("[[Why it matters, or what goes wrong if it is skipped]]"),
    summary: [
      "<strong>Time:</strong> [[Realistic range for a first try]]",
      "<strong>Difficulty:</strong> [[Easy, medium or hard, and why]]",
      "<strong>Cost:</strong> [[Range and the date of the prices]]",
      "<strong>For:</strong> [[Who this suits, and who should skip it]]",
    ],
    checklist: ["[[Item: why it is needed]]", "[[Item: why it is needed]]", "[[Optional item: when it helps]]"],
    trouble: [
      ["What happens", "Likely cause", "What to do"],
      ["[[What the reader sees]]", "[[Most common cause first]]", "[[First thing to try]]"],
      ["[[What the reader sees]]", "[[Cause]]", "[[What to try]]"],
    ],
    comparison: [
      ["Criteria", "[[Option A]]", "[[Option B]]"],
      ["[[What the reader notices]]", "[[Value]]", "[[Value]]"],
      ["Best for", "[[Who]]", "[[Who]]"],
    ],
    prosCons: [
      ["Strengths", "Drawbacks"],
      ["[[A concrete advantage]]", "[[A concrete limit or cost]]"],
    ],
    faq: `<h3>[[A question the article has not answered yet]]</h3>${p("[[The answer in the first sentence, then the reason]]")}`,
    cta: `<p><strong>[[What the reader can do next]]</strong></p>${p("[[One sentence, with a link]]")}`,
    guide: {
      opening: "[[The reader's situation, and what they will have at the end]]",
      needs: "What to prepare",
      before: "Before you start",
      safety: "[[The mistake that hurts someone, breaks something or loses data, and how to avoid it]]",
      steps: "[[Name the job, such as Put the parts together]]",
      result: "Test the result",
      resultText: "[[How to test everything together before relying on it]]",
      trouble: "If something goes wrong",
      faq: "Common questions",
    },
    buying: {
      opening: "[[The reader's situation and budget]]",
      answer: "[[What to buy, for whom, and when to buy nothing]]",
      decide: "Decide before looking at products",
      questions: ["[[What will it be used for?]]", "[[What is the budget, with everything included?]]", "[[Which parts can be kept?]]"],
      specs: "The specs that change the decision",
      specRows: [
        ["Spec", "Enough for most people", "Pay more when"],
        ["[[Spec]]", "[[Value]]", "[[Situation]]"],
      ],
      picks: "[[Picks by budget or by use]]",
      fit: "Check that it fits",
      fitItems: ["[[What must match, and where to find it]]", "[[Size or power limit]]"],
      mistakes: "Mistakes that waste money",
      mistake: "[[The mistake, what it costs, and what to do instead]]",
    },
  },
  vi: {
    callout: "[[Điều người đọc cần biết ở đây]]",
    takeaway: "[[Một điều cần nhớ nhất của phần này]]",
    check: "[[Người đọc nhìn thấy hoặc đo được gì khi đã làm đúng]]",
    step: (n: number) =>
      `<h3>Bước ${n}: [[Động từ và kết quả, ví dụ Lắp RAM vào khe]]</h3>` +
      p("[[Cần làm gì, theo thứ tự. Mỗi câu một thao tác.]]") +
      p("[[Vì sao cần làm, hoặc bỏ qua thì hỏng gì]]"),
    summary: [
      "<strong>Thời gian:</strong> [[Khoảng thời gian thực tế cho người làm lần đầu]]",
      "<strong>Độ khó:</strong> [[Dễ, vừa hay khó, và vì sao]]",
      "<strong>Chi phí:</strong> [[Khoảng giá và ngày xem giá]]",
      "<strong>Dành cho:</strong> [[Ai nên làm, ai nên bỏ qua]]",
    ],
    checklist: ["[[Món đồ: cần để làm gì]]", "[[Món đồ: cần để làm gì]]", "[[Món không bắt buộc: khi nào nên có]]"],
    trouble: [
      ["Hiện tượng", "Nguyên nhân thường gặp", "Cách xử lý"],
      ["[[Người đọc nhìn thấy gì]]", "[[Nguyên nhân hay gặp nhất]]", "[[Việc nên thử đầu tiên]]"],
      ["[[Người đọc nhìn thấy gì]]", "[[Nguyên nhân]]", "[[Việc nên thử]]"],
    ],
    comparison: [
      ["Tiêu chí", "[[Lựa chọn A]]", "[[Lựa chọn B]]"],
      ["[[Điểm người đọc nhận ra được]]", "[[Giá trị]]", "[[Giá trị]]"],
      ["Hợp với", "[[Ai]]", "[[Ai]]"],
    ],
    prosCons: [
      ["Điểm mạnh", "Điểm yếu"],
      ["[[Một lợi ích cụ thể]]", "[[Một giới hạn hoặc chi phí cụ thể]]"],
    ],
    faq: `<h3>[[Câu hỏi mà bài chưa trả lời]]</h3>${p("[[Trả lời ngay ở câu đầu, sau đó nêu lý do]]")}`,
    cta: `<p><strong>[[Việc người đọc có thể làm tiếp]]</strong></p>${p("[[Một câu, có đường dẫn]]")}`,
    guide: {
      opening: "[[Tình huống của người đọc, và họ sẽ có gì khi làm xong]]",
      needs: "Cần chuẩn bị những gì",
      before: "Trước khi bắt đầu",
      safety: "[[Lỗi gây nguy hiểm, làm hỏng đồ hoặc mất dữ liệu, và cách tránh]]",
      steps: "[[Tên công việc, ví dụ Lắp các linh kiện]]",
      result: "Kiểm tra kết quả",
      resultText: "[[Cách thử toàn bộ trước khi dùng thật]]",
      trouble: "Khi gặp trục trặc",
      faq: "Câu hỏi thường gặp",
    },
    buying: {
      opening: "[[Tình huống và ngân sách của người đọc]]",
      answer: "[[Nên mua gì, cho ai, và khi nào chưa cần mua]]",
      decide: "Trả lời trước khi xem sản phẩm",
      questions: ["[[Dùng để làm gì?]]", "[[Ngân sách tổng, gồm mọi thứ, là bao nhiêu?]]", "[[Món nào đang có dùng lại được?]]"],
      specs: "Thông số nào thật sự quan trọng",
      specRows: [
        ["Thông số", "Đủ cho đa số", "Nên trả thêm khi"],
        ["[[Thông số]]", "[[Giá trị]]", "[[Tình huống]]"],
      ],
      picks: "[[Gợi ý theo ngân sách hoặc nhu cầu]]",
      fit: "Kiểm tra có tương thích không",
      fitItems: ["[[Điều phải khớp, và xem ở đâu]]", "[[Giới hạn về kích thước hoặc công suất]]"],
      mistakes: "Những lỗi gây tốn tiền",
      mistake: "[[Lỗi, thiệt hại, và nên làm gì thay thế]]",
    },
  },
};

export type InsertableBlock =
  | "callout"
  | "warning"
  | "check"
  | "takeaway"
  | "summary"
  | "checklist"
  | "step"
  | "troubleshooting"
  | "comparison"
  | "pros_cons"
  | "faq"
  | "cta"
  | "guide_template"
  | "buying_template";

/** HTML for a block, in the language of the article. `step` is the number for the next step. */
export function guideBlockHtml(type: InsertableBlock, locale: ArticleLocale, step = 1): string {
  const copy = COPY[locale];
  switch (type) {
    case "callout":
      return calloutHtml("tip", p(copy.callout));
    case "warning":
      return calloutHtml("warning", p(copy.guide.safety));
    case "check":
      return calloutHtml("check", p(copy.check));
    case "takeaway":
      return calloutHtml("takeaway", p(copy.takeaway));
    case "summary":
      return calloutHtml("summary", list(copy.summary));
    case "checklist":
      return checklist(copy.checklist);
    case "step":
      return copy.step(step);
    case "troubleshooting":
      return table(copy.trouble);
    case "comparison":
      return table(copy.comparison);
    case "pros_cons":
      return table(copy.prosCons);
    case "faq":
      return copy.faq;
    case "cta":
      return copy.cta;
    case "guide_template": {
      const { guide } = copy;
      const check = guideBlockHtml("check", locale);
      return [
        p(guide.opening),
        guideBlockHtml("summary", locale),
        `<h2>${guide.needs}</h2>`,
        checklist(copy.checklist),
        `<h2>${guide.before}</h2>`,
        guideBlockHtml("warning", locale),
        `<h2>${guide.steps}</h2>`,
        copy.step(1) + check,
        copy.step(2) + check,
        copy.step(3) + check,
        `<h2>${guide.result}</h2>`,
        p(guide.resultText),
        `<h2>${guide.trouble}</h2>`,
        table(copy.trouble),
        `<h2>${guide.faq}</h2>`,
        copy.faq,
        guideBlockHtml("takeaway", locale),
      ].join("");
    }
    case "buying_template": {
      const { buying } = copy;
      return [
        p(buying.opening),
        calloutHtml("takeaway", p(buying.answer)),
        `<h2>${buying.decide}</h2>`,
        list(buying.questions),
        `<h2>${buying.specs}</h2>`,
        table(buying.specRows),
        `<h2>${buying.picks}</h2>`,
        table(copy.comparison),
        `<h2>${buying.fit}</h2>`,
        checklist(buying.fitItems),
        `<h2>${buying.mistakes}</h2>`,
        p(buying.mistake),
      ].join("");
    }
  }
}
