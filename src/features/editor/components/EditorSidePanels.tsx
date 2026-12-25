"use client";

import dynamic from "next/dynamic";
import type { Editor } from "@tiptap/react";
import type { ContentMetrics } from "@/features/seo/types/seo.types";
import type { ImageSearchResult } from "@/features/ai-visual";
import type { ImportedAssetRecord } from "@/features/ai-visual/types/aiVisual.types";
import type { MediaAsset as LibraryMediaAsset } from "@/features/media-library/types/mediaLibrary.types";
import type { Sprint4ReviewViewModel } from "../utils/sprint4ReviewModel";
import type { useAIPlanner } from "@/features/ai/hooks/useAIPlanner";

export type RightPanel =
  | "planner"
  | "image-gen"
  | "image-edit"
  | "diagram"
  | "seo"
  | "asset-picker"
  | "ai-review"
  | null;

export interface AssetPickerContextState {
  heading?: string;
  searchQuery?: string;
  imagePrompt?: string;
  alt?: string;
  placeholderPos?: number;
}

const AIPlannerView = dynamic(
  () => import("@/features/ai/components/AIPlannerView").then((m) => m.AIPlannerView),
  { ssr: false },
);
const AIImageGeneratorView = dynamic(
  () => import("@/features/ai/components/AIImageGeneratorView").then((m) => m.AIImageGeneratorView),
  { ssr: false },
);
const AIImageEditorView = dynamic(
  () => import("@/features/ai/components/AIImageEditorView").then((m) => m.AIImageEditorView),
  { ssr: false },
);
const AIDiagramView = dynamic(
  () => import("@/features/ai/components/AIDiagramView").then((m) => m.AIDiagramView),
  { ssr: false },
);
const SEOScoreSidebar = dynamic(() => import("./SEOScoreSidebar"), { ssr: false });
const Sprint4ReviewSidebar = dynamic(
  () => import("./Sprint4ReviewSidebar").then((m) => m.Sprint4ReviewSidebar),
  { ssr: false },
);
const AssetPickerDrawer = dynamic(
  () => import("./AssetPickerDrawer").then((m) => m.AssetPickerDrawer),
  { ssr: false },
);

interface EditorSidePanelsProps {
  activeSidePanel: RightPanel;
  onClosePanel: () => void;
  editor: Editor | null;
  editorLocale: "en" | "vi";
  title: string;
  description: string;
  metrics: ContentMetrics;
  aiPlanner: ReturnType<typeof useAIPlanner>;
  onApplyTitle: (title: string) => void;
  onStartWriting: (instructions: string) => Promise<void>;
  onImageGenerated: (media: any) => void;
  sourceAssetToEdit: LibraryMediaAsset | null;
  onSelectSourceForEdit: () => void;
  onImageEdited: (media: any) => void;
  onCancelImageEdit: () => void;
  onInsertDiagram: (mermaidCode: string, title: string) => void;
  assetPickerContext: AssetPickerContextState | null;
  onCloseAssetPicker: () => void;
  onSelectAssetForPlaceholder: (
    asset: ImageSearchResult,
    altText: string,
    importedAsset?: ImportedAssetRecord,
  ) => void;
  sprint4ReviewModel: Sprint4ReviewViewModel;
}

/**
 * Exclusive right-side drawer container for the Editor.
 * Only mounts the currently active panel.
 */
export function EditorSidePanels({
  activeSidePanel,
  onClosePanel,
  editor,
  editorLocale,
  title,
  description,
  metrics,
  aiPlanner,
  onApplyTitle,
  onStartWriting,
  onImageGenerated,
  sourceAssetToEdit,
  onSelectSourceForEdit,
  onImageEdited,
  onCancelImageEdit,
  onInsertDiagram,
  assetPickerContext,
  onCloseAssetPicker,
  onSelectAssetForPlaceholder,
  sprint4ReviewModel,
}: EditorSidePanelsProps) {
  if (!activeSidePanel) return null;

  return (
    <>
      {activeSidePanel === "planner" && (
        <aside className="w-80 border-l border-[var(--color-editor-border)] bg-[var(--color-editor-bg)] h-full overflow-y-auto p-5 shrink-0 animate-[slide-left_0.2s_ease-out] z-30">
          <AIPlannerView
            plan={aiPlanner.plan}
            writeStream={aiPlanner.writeStream}
            cancelWriting={aiPlanner.cancelWriting}
            isRunning={aiPlanner.isRunning}
            isWriting={aiPlanner.isWriting}
            outline={aiPlanner.outline}
            error={aiPlanner.error}
            clear={aiPlanner.clear}
            onApplyTitle={onApplyTitle}
            onStartWriting={onStartWriting}
            initialTopic={title}
            language={editorLocale}
            onClose={onClosePanel}
          />
        </aside>
      )}

      {activeSidePanel === "image-gen" && (
        <aside className="w-80 border-l border-[var(--color-editor-border)] bg-[var(--color-editor-bg)] h-full overflow-y-auto p-5 shrink-0 animate-[slide-left_0.2s_ease-out] z-30">
          <AIImageGeneratorView
            onInsertImage={onImageGenerated}
            onClose={onClosePanel}
          />
        </aside>
      )}

      {activeSidePanel === "image-edit" && (
        <aside className="w-80 border-l border-[var(--color-editor-border)] bg-[var(--color-editor-bg)] h-full overflow-y-auto p-5 shrink-0 animate-[slide-left_0.2s_ease-out] z-30">
          <AIImageEditorView
            // A new source starts clean, without the result of the previous image
            key={sourceAssetToEdit?._id ?? "none"}
            sourceAsset={sourceAssetToEdit}
            onSelectSourceTrigger={onSelectSourceForEdit}
            onInsertEditedImage={onImageEdited}
            onCancel={onCancelImageEdit}
          />
        </aside>
      )}

      {activeSidePanel === "diagram" && (
        <aside className="w-80 border-l border-[var(--color-editor-border)] bg-[var(--color-editor-bg)] h-full overflow-y-auto p-5 shrink-0 animate-[slide-left_0.2s_ease-out] z-30">
          <AIDiagramView
            editorContent={editor ? editor.getText() : ""}
            onInsertDiagram={onInsertDiagram}
            onClose={onClosePanel}
          />
        </aside>
      )}

      {activeSidePanel === "seo" && (
        <aside className="w-80 border-l border-[var(--color-editor-border)] bg-[var(--color-editor-bg)] h-full shrink-0 animate-[slide-left_0.2s_ease-out] z-30">
          <SEOScoreSidebar
            metrics={metrics}
            title={title}
            description={description}
            onClose={onClosePanel}
          />
        </aside>
      )}

      {activeSidePanel === "asset-picker" && (
        <aside className="w-88 border-l border-[var(--color-editor-border)] bg-[var(--color-editor-bg)] h-full overflow-hidden shrink-0 animate-[slide-left_0.2s_ease-out] z-30">
          <AssetPickerDrawer
            context={assetPickerContext}
            onClose={onCloseAssetPicker}
            onSelectAsset={onSelectAssetForPlaceholder}
          />
        </aside>
      )}

      {activeSidePanel === "ai-review" && sprint4ReviewModel.hasAnySprint4Data && (
        <aside className="w-88 border-l border-[var(--color-editor-border)] bg-[var(--color-editor-bg)] h-full overflow-hidden shrink-0 animate-[slide-left_0.2s_ease-out] z-30">
          <Sprint4ReviewSidebar
            model={sprint4ReviewModel}
            onClose={onClosePanel}
          />
        </aside>
      )}
    </>
  );
}
