// Shows the picture under every Mermaid code block. The code stays editable;
// other code blocks keep TipTap's normal rendering.

import "@/styles/articleDiagram.css";
import { Extension } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { NodeView, NodeViewConstructor } from "@tiptap/pm/view";
import {
  createDiagramFigure,
  isMermaidLanguage,
  isPageDark,
  onPageThemeChange,
  renderMermaid,
} from "@/features/diagram/renderMermaid";

const TYPING_PAUSE_MS = 500;

export interface MermaidPreviewOptions {
  /** Read at draw time so the texts follow the current language */
  getTexts: () => { label: string; error: string };
}

class MermaidBlockView implements NodeView {
  readonly dom = document.createElement("div");
  readonly contentDOM = document.createElement("code");
  private readonly pre = document.createElement("pre");
  private readonly preview = document.createElement("div");
  private readonly stopThemeWatch: () => void;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private run = 0;

  constructor(
    private node: ProseMirrorNode,
    private readonly getTexts: MermaidPreviewOptions["getTexts"],
  ) {
    this.dom.className = "mermaid-block";
    this.pre.className = "my-code-block";
    this.contentDOM.className = "language-mermaid";
    this.preview.contentEditable = "false";
    this.pre.append(this.contentDOM);
    this.dom.append(this.pre, this.preview);
    this.stopThemeWatch = onPageThemeChange(() => void this.draw());
    void this.draw();
  }

  update(node: ProseMirrorNode): boolean {
    if (node.type !== this.node.type || !isMermaidLanguage(node.attrs.language)) return false;
    const changed = node.textContent !== this.node.textContent;
    this.node = node;
    if (changed) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => void this.draw(), TYPING_PAUSE_MS);
    }
    return true;
  }

  ignoreMutation(mutation: { type: string; target: Node }): boolean {
    return mutation.type !== "selection" && !this.pre.contains(mutation.target);
  }

  destroy() {
    this.run++;
    clearTimeout(this.timer);
    this.stopThemeWatch();
  }

  private async draw() {
    const run = ++this.run;
    const code = this.node.textContent;
    const texts = this.getTexts();
    if (!code.trim()) {
      this.preview.replaceChildren();
      return;
    }
    try {
      const picture = await renderMermaid(code, isPageDark());
      if (run === this.run) this.preview.replaceChildren(createDiagramFigure(picture, texts.label));
    } catch {
      if (run !== this.run) return;
      const message = document.createElement("p");
      message.className = "mermaid-block__error";
      message.setAttribute("role", "status");
      message.textContent = texts.error;
      this.preview.replaceChildren(message);
    }
  }
}

export const MermaidPreviewExtension = Extension.create<MermaidPreviewOptions>({
  name: "mermaidPreview",

  addOptions() {
    return { getTexts: () => ({ label: "Diagram", error: "The diagram could not be drawn. Check the code." }) };
  },

  addProseMirrorPlugins() {
    const { getTexts } = this.options;
    // ProseMirror falls back to the normal rendering when nothing is returned
    const codeBlock = ((node: ProseMirrorNode) =>
      isMermaidLanguage(node.attrs.language)
        ? new MermaidBlockView(node, getTexts)
        : undefined) as unknown as NodeViewConstructor;
    return [new Plugin({ key: new PluginKey("mermaidPreview"), props: { nodeViews: { codeBlock } } })];
  },
});
