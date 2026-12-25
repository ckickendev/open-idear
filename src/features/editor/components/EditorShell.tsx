"use client";

import React, { useState, useCallback, useEffect, useRef, useMemo } from "react";
import dynamic from "next/dynamic";
import { useSearchParams, usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";

import "@/styles/editor.css";

// ─── Feature Hooks ──────────────────────────────────────────────────────────
import { usePostEditor } from "../hooks/usePostEditor";
import { useAutoSave } from "@/features/autosave/hooks/useAutoSave";
import { usePublishPost } from "@/features/publish/hooks/usePublishPost";
import { mediaLibraryApi } from "@/features/media-library/api/mediaLibrary.api";
import { useEditorShortcuts } from "../hooks/useEditorShortcuts";
import { useContentMetrics } from "@/features/seo/hooks/useContentMetrics";
import { useAIPlanner } from "@/features/ai/hooks/useAIPlanner";
import { useImageEnhancementReview } from "@/features/ai/hooks/useImageEnhancementReview";
import type { PipelineData } from "@/features/ai/types/pipeline.types";
import { toEditorHtml } from "@/features/ai/utils/contentTransformer";
import { mergeAiDraftWithExistingEditorImages } from "../utils/editorImagePreservation";
import {
  getCoverQuery,
  resolvePostEditorContent,
  isSafeImageUrl,
  type PostContentSource,
} from "../utils/studioHandoff";
import {
  formatHtml,
  isMongoObjectId,
  convertBlocksToHtml,
  getStudioDraftRaw,
  clearStudioDraft,
  htmlToPreviewMarkdown,
} from "../utils/editorHtmlHelpers";
import { useEditorTranslation } from "../hooks/useEditorTranslation";
import { useTranslation } from "@/app/hook/useTranslation";
import { useLanguageStore } from "@/store/useLanguage";

// ─── Context ────────────────────────────────────────────────────────────────
import { EditorProvider } from "../context/EditorContext";
import { EditorErrorBoundary } from "./EditorErrorBoundary";

// ─── Child Components (critical path) ───────────────────────────────────────
import Toolbar from "@/app/(editor)/create/ToolBar";
import BlockInsertButton from "@/app/(editor)/create/FloatingToolbar";
import PostListPanel from "@/app/(editor)/create/PostLists";
import { RecentPostsSection } from "@/app/(editor)/create/RecentPostsSection";
import EditorHeader from "@/app/(editor)/create/EditorHeader";
import EditorTitle from "@/app/(editor)/create/EditorTitle";
import EditorCanvas from "./EditorCanvas";
import StickyOutlineNav from "./StickyOutlineNav";
import BlockActionMenu from "./BlockActionMenu";
import { EditorBubbleCopilot } from "./EditorBubbleCopilot";
import {
  EditorSidePanels,
  type RightPanel,
  type AssetPickerContextState,
} from "./EditorSidePanels";
import { TranslateConfirmModal } from "./TranslateConfirmModal";
import { InsertLinkModal } from "./InsertLinkModal";
import { HumanVoiceBadge } from "./HumanVoiceBadge";
import { FixedAIModelDock } from "@/features/ai/components/FixedAIModelDock";
import { buildSprint4ReviewViewModel } from "../utils/sprint4ReviewModel";
import {
  extractEditorContextForAiImage,
  trackAiImageTelemetry,
  type ContextSourceType,
  type VisualSuggestionInput,
} from "../utils/aiAssistContext";
import { isVisualIntent } from "../constants/aiVisualTaxonomy";
import { showImageInsertedToast } from "./ImageInsertedToast";
import {
  aiVisualApi,
  type GeneratedIllustrationAsset,
  type IllustrationPreset,
  type ImageSearchResult,
  type VisualIntent,
} from "@/features/ai-visual";
import type { ImportedAssetRecord } from "@/features/ai-visual/types/aiVisual.types";
import { useBlockActions } from "../hooks/useBlockActions";
import ImageCheckNotice from "./ImageCheckNotice";
import type { ArticleImage } from "../utils/imageChecks";
import { hasPendingImageUploads, uploadImagesIntoEditor } from "../extensions/imageUpload";
import {
  IMAGE_ACTION_EVENT,
  findImagePos,
  insertImage,
  mediaAssetToImage,
  placeBlockAtCursor,
  swapEditedImage,
  type ImageActionDetail,
  type ImageDetails,
  type ImageTarget,
} from "../utils/editorImage";
import { getEditableAsset, uploadArticleImage } from "../utils/articleImageAssets";

// ─── Lazy-Loaded Modals & Secondary Modes ───────────────────────────────────
const HtmlEditor = dynamic(() => import("@/app/(editor)/create/HtmlEditor"), { ssr: false });
const LivePreviewSystem = dynamic(
  () => import("@/features/preview").then((m) => m.LivePreviewSystem),
  { ssr: false }
);
const Instruction = dynamic(() => import("@/app/(editor)/create/Instruction"), { ssr: false });
const PublishDrawer = dynamic(() => import("@/app/(editor)/create/PublishDrawer"), { ssr: false });
const MediaLibraryModal = dynamic(
  () => import("@/features/media-library/components/MediaLibraryModal").then((m) => m.MediaLibraryModal),
  { ssr: false }
);
const ImageEnhancementReviewModal = dynamic(
  () => import("@/features/ai/components/ImageEnhancementReviewModal").then((m) => m.ImageEnhancementReviewModal),
  { ssr: false }
);
const AIGenerationModal = dynamic(
  () => import("@/features/ai/components/AIGenerationModal").then((m) => m.AIGenerationModal),
  { ssr: false }
);
const BatchVisualsModal = dynamic(
  () => import("./BatchVisualsModal").then((m) => m.BatchVisualsModal),
  { ssr: false }
);
const AIImageModal = dynamic(
  () => import("./AIImageModal").then((m) => m.AIImageModal),
  { ssr: false }
);
const InsertProductModal = dynamic(
  () => import("./InsertProductModal").then((m) => m.InsertProductModal),
  { ssr: false }
);
const TranslationLoadingEffect = dynamic(
  () => import("./TranslationLoadingEffect").then((m) => m.TranslationLoadingEffect),
  { ssr: false }
);

// ─── APIs ───────────────────────────────────────────────────────────────────
import { categoryApi } from "@/features/categories/api/category.api";
import { seriesApi } from "@/features/series/api/series.api";
import { postApi } from "@/features/ideas/api/post.api";

// ─── Types ──────────────────────────────────────────────────────────────────
import type {
  Category,
  Series,
  EditorMode,
} from "../types/editor.types";
import type { MediaAsset } from "@/features/media-library/types/mediaLibrary.types";
import { getCoverCredit, type CoverCredit } from "@/lib/utils/postImage";

/** What the editor needs from a saved post or a Content Studio draft */
type LoadedPost = PostContentSource & { _id?: string; title?: string };

/** A cover is a library asset, a generated or stock image, or a plain URL */
type CoverImage = string | ({ _id?: string; url?: string } & CoverCredit) | null | undefined;

// ─── Writer Metrics (inline — simple enough to keep here) ───────────────────
import {
  Clock,
  Sparkles,
  Loader2,
  Languages,
  ShieldAlert,
  ShieldCheck,
  Minimize2,
} from "lucide-react";

function WriterMetricsBar({
  wordCount,
  charCount,
  readingTime,
  humanVoiceSlot,
}: {
  wordCount: number;
  charCount: number;
  readingTime: number;
  humanVoiceSlot?: React.ReactNode;
}) {
  if (wordCount === 0) return null;

  return (
    <div className="flex items-center justify-center gap-4 py-4 animate-[fade-in_0.2s_ease-out]">
      <div className="flex items-center gap-3 px-4 py-2 rounded-full bg-[var(--color-editor-surface)] border border-[var(--color-editor-border)] shadow-sm">
        <span className="text-[11px] text-[var(--color-editor-muted)] tabular-nums">
          {wordCount.toLocaleString()} {wordCount === 1 ? "word" : "words"}
        </span>
        <span className="w-px h-3 bg-[var(--color-editor-border)]" />
        <span className="text-[11px] text-[var(--color-editor-muted)] tabular-nums">
          {charCount.toLocaleString()} chars
        </span>
        <span className="w-px h-3 bg-[var(--color-editor-border)]" />
        <span className="flex items-center gap-1 text-[11px] text-[var(--color-editor-muted)]">
          <Clock size={10} />
          {readingTime} min read
        </span>
        {humanVoiceSlot && (
          <>
            <span className="w-px h-3 bg-[var(--color-editor-border)]" />
            {humanVoiceSlot}
          </>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// EditorShell — Main editor orchestrator
// ═══════════════════════════════════════════════════════════════════════════

export default function EditorShell() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const { t, language } = useTranslation();

  // ─── Local UI State ───────────────────────────────────────────────────
  const [postId, setPostId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<EditorMode>("visual");
  const [focusMode, setFocusMode] = useState(false);
  const [rawHtml, setRawHtml] = useState("");
  const [pageLoading, setPageLoading] = useState(() =>
    Boolean(searchParams.get("id")),
  );

  useEffect(() => {
    if (!focusMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFocusMode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focusMode]);

  // ─── Locale & Bilingual Editing State (Sprint 3) ──────────────────────
  const [editorLocale, setEditorLocale] = useState<"en" | "vi">(() => {
    const param = searchParams.get("locale");
    if (param === "vi" || param === "en") return param;
    const storeLang = useLanguageStore.getState().lang;
    return storeLang === "vi" ? "vi" : "en";
  });
  const [localesStatus, setLocalesStatus] = useState<{
    en?: { exists: boolean; published: boolean };
    vi?: { exists: boolean; published: boolean };
  }>({});
  const [isNewTranslationDraft, setIsNewTranslationDraft] = useState(false);
  const loadSeqRef = useRef(0);
  const switchingLocaleRef = useRef(false);
  const loadedLocaleRef = useRef<{ id: string; locale: string } | null>(null);

  // Panel states
  const [postListOpen, setPostListOpen] = useState(true);
  const [publishDrawerOpen, setPublishDrawerOpen] = useState(false);
  const [showImageUpload, setShowImageUpload] = useState(false);
  // Where the image picked in the Media Library goes
  const [imageTarget, setImageTarget] = useState<ImageTarget | null>(null);

  // Responsive & persisted state for postListOpen
  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("editor_post_list_open");
      if (saved !== null) {
        setPostListOpen(saved === "true");
      } else if (window.innerWidth < 1024) {
        setPostListOpen(false);
      }
    }
  }, []);

  const handleTogglePostList = useCallback(() => {
    setPostListOpen((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        localStorage.setItem("editor_post_list_open", String(next));
      }
      return next;
    });
  }, []);

  const handleClosePostList = useCallback(() => {
    setPostListOpen(false);
    if (typeof window !== "undefined") {
      localStorage.setItem("editor_post_list_open", "false");
    }
  }, []);

  // Publish form state
  const [categories, setCategories] = useState<Category[]>([]);
  const [seriesList, setSeriesList] = useState<Series[]>([]);
  const [descriptionPublic, setDescriptionPublic] = useState("");
  const [seriesPublic, setSeriesPublic] = useState("");
  const [categoryPublic, setCategoryPublic] = useState("");
  const [imagePublic, setImagePublic] = useState<string | null>(null);
  /** Belongs to imagePublic: change both together */
  const [coverCredit, setCoverCredit] = useState<CoverCredit | null>(null);
  const [backgroundPublic, setBackgroundPublic] = useState<string>("");

  // ─── Unified right-panel state ────────────────────────────────────────
  // Only one panel can be open at a time (exclusive drawer pattern).
  const [activeSidePanel, setActiveSidePanel] = useState<RightPanel>(null);

  // Derived boolean helpers for EditorHeader props
  const aiPlannerOpen = activeSidePanel === "planner";
  const aiImageGenOpen = activeSidePanel === "image-gen";
  const aiImageEditOpen = activeSidePanel === "image-edit";
  const aiDiagramOpen = activeSidePanel === "diagram";
  const seoOpen = activeSidePanel === "seo";
  const aiReviewOpen = activeSidePanel === "ai-review";

  // Shop Product Embed Modal state (Sprint S5)
  const [showProductModal, setShowProductModal] = useState(false);

  // Inline Link Insert Modal state
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkInsertPos, setLinkInsertPos] = useState<number | null>(null);

  const [assetPickerContext, setAssetPickerContext] =
    useState<AssetPickerContextState | null>(null);

  function togglePanel(panel: RightPanel) {
    setActiveSidePanel((prev) => (prev === panel ? null : panel));
  }

  // Listen for ImagePlaceholder search button triggers
  useEffect(() => {
    const handleOpenAssetPicker = (e: Event) => {
      const customEvent = e as CustomEvent<{
        heading?: string;
        searchQuery?: string;
        imagePrompt?: string;
        alt?: string;
        placeholderPos?: number;
      }>;
      if (customEvent.detail) {
        setAssetPickerContext(customEvent.detail);
        setActiveSidePanel("asset-picker");
      }
    };

    window.addEventListener("open-asset-picker", handleOpenAssetPicker);
    return () => {
      window.removeEventListener("open-asset-picker", handleOpenAssetPicker);
    };
  }, []);

  /** Adds an image to the article and records where the library asset is used. */
  const addImage = (image: ImageDetails, target: ImageTarget): number | undefined => {
    if (!editor || !image.src) return undefined;
    // Temporary ids, such as the one of a pasted link, are not library assets
    const mediaId = isMongoObjectId(image.mediaId) ? image.mediaId : undefined;
    const pos = insertImage(editor, { ...image, mediaId }, target);
    trackImageUsage(mediaId);
    return pos;
  };

  const trackImageUsage = (mediaId?: string) => {
    if (postId && mediaId) {
      mediaLibraryApi.addUsage(mediaId, "post", postId, "content").catch(() => {});
    }
  };

  const handleSelectAssetForPlaceholder = (
    asset: ImageSearchResult,
    altText: string,
    importedAsset?: ImportedAssetRecord
  ) => {
    if (!editor) return;

    // Use alt text from confirmation card (user may have edited it)
    const targetAlt = altText || asset.alt || assetPickerContext?.alt || asset.title || "Section visual";
    // Prefer imported asset URL (Cloudinary CDN) over raw external URL
    const targetUrl = importedAsset?.url || asset.url;
    const targetId  = importedAsset?._id || (asset.source === "asset_library" ? asset.id : undefined);
    const pos = assetPickerContext?.placeholderPos;

    const insertedPos = addImage(
      {
        src: targetUrl,
        alt: targetAlt,
        mediaId: targetId,
        author: asset.author,
        attributionUrl: asset.attributionUrl || asset.sourceUrl,
        provider: asset.sourceProvider,
      },
      typeof pos === "number" && pos >= 0 ? { type: "replace", pos } : { type: "cursor" },
    );

    // Telemetry: visual_search_selected
    aiVisualApi.trackAnalytics({
      heading: assetPickerContext?.heading,
      actionTaken: "visual_search_selected",
      postId: postId || undefined,
      metadata: { assetId: targetId, source: asset.source },
    });

    // Show post-insertion action bar
    showImageInsertedToast({
      pos: insertedPos,
      currentAlt: targetAlt,
      heading:    assetPickerContext?.heading,
      searchQuery: assetPickerContext?.searchQuery,
      imagePrompt: assetPickerContext?.imagePrompt,
      assetId:    targetId,
    });

    setActiveSidePanel(null);
    setAssetPickerContext(null);
    autoSave.markDirty();
  };

  // 1-Click AI Publisher Modal state
  const [is1ClickAIModalOpen, setIs1ClickAIModalOpen] = useState(false);

  // Batch Visuals Modal state (Sprint 3)
  const [isBatchVisualsModalOpen, setIsBatchVisualsModalOpen] = useState(false);

  const handleApply1ClickAIPipeline = (data: PipelineData) => {
    const generatedTitle = data.planner?.title || title;
    if (generatedTitle) {
      handleTitleChange(generatedTitle);
    }

    const markdown = data.enhancedMarkdown || data.writerMarkdown || "";
    if (markdown && editor) {
      const { html, markdown: mergedMarkdown, preservedCount } = mergeAiDraftWithExistingEditorImages(
        markdown,
        editor,
        data.visualSuggestions || data.imageSuggestions
      );
      editor.commands.setContent(html);
      setGeneratedMarkdown(mergedMarkdown);
      setGeneratedAiContext((prev) => ({
        ...prev,
        ...(data.aiContext || {}),
      }));
      if (preservedCount > 0) {
        toast.info(`Preserved ${preservedCount} existing image${preservedCount > 1 ? "s" : ""} in article`);
      }
    }
    toast.success("1-Click Article pipeline generated and applied!");
    autoSave.markDirty();
  };

  const aiPlanner = useAIPlanner();

  // AI Image Modal States (Sprint 1, 2 & 3)
  const [isAiImageModalOpen, setIsAiImageModalOpen] = useState(false);
  const [aiImageContext, setAiImageContext] = useState<{
    prompt: string;
    heading?: string;
    sourceContext?: string;
    suggestedAlt?: string;
    visualSuggestion?: VisualSuggestionInput;
    visualType?: string;
    visualIntent?: VisualIntent;
    confidence?: number;
    recommendationReason?: string;
    recommendedPreset?: IllustrationPreset;
    recommendedRatio?: string;
    contextType?: ContextSourceType;
  }>({ prompt: "" });

  // ─── Editor Hook ──────────────────────────────────────────────────────

  const {
    editor,
    isReady,
    getHTML,
    getText,
    setContent,
  } = usePostEditor({
    placeholder: "Start writing your ideas...",
    onContentChange: () => {
      hasUserEditedRef.current = true;
      // When editor content changes, mark auto-save as dirty
      if (postId) {
        autoSave.markDirty();
      }
    },
    onImageFiles: (files, pos, currentEditor) => {
      void uploadImagesIntoEditor(currentEditor, files, pos, async (file) => {
        const image = await uploadArticleImage(file, t);
        trackImageUsage(image.mediaId);
        return image;
      });
    },
  });

  // Debounced HTML snapshot for StickyOutlineNav (avoids synchronous getHTML() on every render)
  const [outlineHtml, setOutlineHtml] = useState("");
  useEffect(() => {
    if (!editor) return;
    setOutlineHtml(editor.getHTML());
    let timer: ReturnType<typeof setTimeout> | null = null;
    const handleOutlineUpdate = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        setOutlineHtml(editor.getHTML());
      }, 300);
    };
    editor.on("update", handleOutlineUpdate);
    return () => {
      editor.off("update", handleOutlineUpdate);
      if (timer) clearTimeout(timer);
    };
  }, [editor]);

  const handleInsertProduct = useCallback(
    (data: {
      productId: string;
      contextualLabel?: string;
      layout?: "card" | "compact";
    }) => {
      if (!editor) return;
      editor.chain().focus().insertProductEmbed(data).run();
    },
    [editor]
  );

  // ─── Post-Insertion Event Handlers (edit-image-alt, remove-image-node) ────────
  useEffect(() => {
    const handleEditAlt = (e: Event) => {
      if (!editor) return;
      const { pos, newAlt } = (e as CustomEvent<{ pos?: number; newAlt: string }>).detail;
      if (!newAlt) return;
      try {
        if (typeof pos === "number" && pos >= 0) {
          const node = editor.state.doc.nodeAt(pos);
          if (node?.type.name === "image") {
            editor.chain().focus().setNodeSelection(pos).updateAttributes("image", { alt: newAlt }).run();
          }
        }
      } catch (err) {
        console.warn("[EditorShell] edit-image-alt failed:", err);
      }
    };

    const handleRemoveNode = (e: Event) => {
      if (!editor) return;
      const { pos } = (e as CustomEvent<{ pos?: number }>).detail;
      try {
        if (typeof pos === "number" && pos >= 0) {
          const node = editor.state.doc.nodeAt(pos);
          if (node?.type.name === "image") {
            editor.chain().focus().setNodeSelection(pos).deleteSelection().run();
          }
        }
      } catch (err) {
        console.warn("[EditorShell] remove-image-node failed:", err);
      }
    };

    window.addEventListener("edit-image-alt", handleEditAlt);
    window.addEventListener("remove-image-node", handleRemoveNode);
    return () => {
      window.removeEventListener("edit-image-alt", handleEditAlt);
      window.removeEventListener("remove-image-node", handleRemoveNode);
    };
  }, [editor]);

  const [generatedMarkdown, setGeneratedMarkdown] = useState<string>("");
  const [generatedAiContext, setGeneratedAiContext] = useState<Record<string, unknown> | null>(null);
  const [loadedSeo, setLoadedSeo] = useState<Record<string, unknown> | null>(null);
  const hasUserEditedRef = useRef(false);

  // Kept only for explicit AI preview panels (never sent over autosave to overwrite rich HTML)
  const getCurrentArticleMarkdown = useCallback(() => {
    if (editor && !editor.isEmpty) {
      const md = htmlToPreviewMarkdown(editor.getHTML());
      if (md) return md;
    }
    if (generatedMarkdown && generatedMarkdown.trim()) {
      return generatedMarkdown;
    }
    return "";
  }, [generatedMarkdown, editor]);

  // ─── Auto-Save Hook ──────────────────────────────────────────────────

  const autoSave = useAutoSave({
    postId,
    locale: editorLocale,
    getContent: () => ({
      title,
      html: getHTML(),
      text: getText().replace(/\n+/g, " ").trim(),
      description: descriptionPublic,
      ...(generatedAiContext ? { aiContext: generatedAiContext } : {}),
      ...(loadedSeo ? { seo: loadedSeo } : {}),
      ...(imagePublic && isSafeImageUrl(imagePublic)
        ? {
            hero: {
              title,
              subtitle: descriptionPublic,
              image: { src: imagePublic, alt: title, ...coverCredit },
            },
          }
        : {}),
    }),
    enabled: !!postId,
    onPostCreated: (newPostId, savedLocale) => {
      loadedLocaleRef.current = { id: newPostId, locale: savedLocale };
      contentAppliedKeyRef.current = `${newPostId}::${savedLocale}`;
      setPostId(newPostId);
    },
  });

  // ─── Publish Hook ────────────────────────────────────────────────────

  const publishHook = usePublishPost({
    postId,
    locale: editorLocale,
    isPublished: false, // Will be updated on load
  });

  // ─── AI Image Enhancement Review Hook ─────────────────────────────

  const enhancementReview = useImageEnhancementReview({
    editor,
    onSuccess: (count) => {
      if (count > 0) {
        toast.success(`Successfully inserted ${count} contextual images!`);
      }
    },
    onError: (msg) => {
      toast.error(msg);
    },
  });

  // ─── Content Metrics ─────────────────────────────────────────────────

  const { metrics } = useContentMetrics(editor);

  // ─── Block Actions Hook ────────────────────────────────────────────────

  const blockActions = useBlockActions({
    editor,
    title,
    category: categoryPublic,
    enabled: mode === "visual",
  });

  // ─── AI Image Editor source selection state ───────────────────────────

  const [sourceAssetToEdit, setSourceAssetToEdit] = useState<MediaAsset | null>(null);
  const [selectingSourceForEdit, setSelectingSourceForEdit] = useState(false);
  // The article image being edited, or null when the source came from the library
  const [imageEditTarget, setImageEditTarget] = useState<{ pos: number; src: string } | null>(null);
  const imageEditRequestRef = useRef(0);

  // ─── Image toolbar: Replace and Edit with AI ──────────────────────────
  useEffect(() => {
    const handleImageAction = async (e: Event) => {
      const { action, pos, src, mediaId } = (e as CustomEvent<ImageActionDetail>).detail;
      if (action === "replace") {
        setSelectingSourceForEdit(false);
        setImageTarget({ type: "replace", pos, src });
        setShowImageUpload(true);
        return;
      }

      const request = ++imageEditRequestRef.current;
      setFocusMode(false); // Side panels are hidden in focus mode
      setSourceAssetToEdit(null);
      setImageEditTarget(null);
      const toastId = toast.loading(t("editor.image.edit_preparing"));
      const asset = await getEditableAsset(src, mediaId);
      if (request !== imageEditRequestRef.current) {
        toast.dismiss(toastId);
        return;
      }
      if (!asset) {
        toast.error(t("editor.image.edit_unavailable"), { id: toastId });
        return;
      }
      toast.dismiss(toastId);
      setSourceAssetToEdit(asset);
      setImageEditTarget({ pos, src });
      setActiveSidePanel("image-edit");
    };

    window.addEventListener(IMAGE_ACTION_EVENT, handleImageAction);
    return () => window.removeEventListener(IMAGE_ACTION_EVENT, handleImageAction);
  }, [t]);

  // ─── Keyboard Shortcuts ──────────────────────────────────────────────

  useEditorShortcuts({
    editor,
    onSave: () => autoSave.save(),
    onPublish: () => setPublishDrawerOpen(true),
    onTogglePreview: () =>
      setMode((prev) => (prev === "preview" ? "visual" : "preview")),
    onTogglePostList: handleTogglePostList,
  });

  // ─── Track fetched post for editor sync ──────────────────────────────
  const [loadedPost, setLoadedPost] = useState<LoadedPost | null>(null);
  const contentAppliedKeyRef = useRef<string>("");

  // Sync post content into TipTap editor whenever editor becomes ready or loadedPost updates
  useEffect(() => {
    if (editor) {
      const draftToken = searchParams.get("studioDraft");
      if (loadedPost) {
        const key = `${loadedPost._id || loadedPost.title}::${editorLocale}`;
        if (contentAppliedKeyRef.current !== key && !hasUserEditedRef.current) {
          const resolved = resolvePostEditorContent(loadedPost, toEditorHtml, convertBlocksToHtml);
          if (resolved.html) {
            editor.commands.setContent(resolved.html, { emitUpdate: false });
            contentAppliedKeyRef.current = key;
            clearStudioDraft(draftToken);
          }
          if (resolved.markdown) {
            setGeneratedMarkdown(resolved.markdown);
          }
        }
      } else if (!searchParams.get("id") && !hasUserEditedRef.current) {
        // Immediate fallback: load studio draft from storage if editor mounted asynchronously
        try {
          const studioDraftRaw = getStudioDraftRaw(draftToken);
          if (studioDraftRaw) {
            const draft = JSON.parse(studioDraftRaw);
            if (draft.title) setTitle(draft.title);
            if (draft.description) setDescriptionPublic(draft.description);
            if (draft.category) setCategoryPublic(draft.category);
            if (draft.image || draft.hero?.image?.src) {
              setImagePublic(draft.image || draft.hero?.image?.src || null);
              setCoverCredit(getCoverCredit(draft.hero?.image));
            }
            if (draft.seo) setLoadedSeo(draft.seo);
            if (draft.aiContext) setGeneratedAiContext(draft.aiContext);
            const resolved = resolvePostEditorContent(draft, toEditorHtml, convertBlocksToHtml);
            if (resolved.markdown) setGeneratedMarkdown(resolved.markdown);
            setLoadedPost(draft);
            if (resolved.html) {
              editor.commands.setContent(resolved.html, { emitUpdate: false });
              contentAppliedKeyRef.current = `${draft._id || draft.title}::${editorLocale}`;
              clearStudioDraft(draftToken);
            }
          }
        } catch (e) {
          console.warn("[EditorShell] Fallback draft load error:", e);
        }
      }
    }
  }, [editor, isReady, loadedPost, editorLocale, searchParams]);

  // ─── Locale-Aware Post Data Loader (Sprint 3) ────────────────────────
  const loadPostLocaleData = useCallback(
    async (targetPostId: string, targetLocale?: "en" | "vi") => {
      const seq = ++loadSeqRef.current;
      setPageLoading(true);

      // If switching to a different post, clear published status so stale status is not displayed
      if (loadedLocaleRef.current?.id !== targetPostId) {
        publishHook.setIsPublished(false);
      }

      try {
        const resPost = await postApi.getPostToEdit(targetPostId, targetLocale);
        if (seq !== loadSeqRef.current) {
          // Stale network response: author already switched to another tab
          return;
        }

        if (resPost.success && resPost.data?.post) {
          const post = resPost.data.post;
          const resolvedLocale = (post.activeLocale || post.defaultLocale || targetLocale || "en") as "en" | "vi";
          if (editorLocale !== resolvedLocale) {
            setEditorLocale(resolvedLocale);
          }
          useLanguageStore.getState().setLang(resolvedLocale);
          loadedLocaleRef.current = { id: targetPostId, locale: resolvedLocale };

          // Shared parent Post fields
          setCategoryPublic(
            typeof post.category === "object" ? post.category?._id || "" : post.category || ""
          );
          setSeriesPublic(
            typeof post.series === "object" ? post.series?._id || "" : post.series || ""
          );
          const imgVal =
            (typeof post.image === "object" ? post.image?.url || null : post.image || null) ||
            post.hero?.image?.src ||
            post.translation?.hero?.image?.src ||
            null;
          setImagePublic(imgVal);
          setCoverCredit(getCoverCredit(post.image));
          const bgVal = post.background || post.hero?.background || post.translation?.background || post.translation?.hero?.background || "";
          setBackgroundPublic(bgVal);
          setLoadedSeo(post.translation?.seo || post.seo || null);
          setGeneratedAiContext(
            post.isNewTranslation
              ? null
              : post.translation?.aiContext || post.aiContext || null
          );
          hasUserEditedRef.current = false;

          // Update available locales status
          const translations: { locale: string; published?: boolean }[] = post.translations || [];
          const enTrans = translations.find((t) => t.locale === "en");
          const viTrans = translations.find((t) => t.locale === "vi");
          const defLoc = post.defaultLocale || "en";

          const enExists = !!enTrans || defLoc === "en" || (!post.isNewTranslation && resolvedLocale === "en");
          const viExists = !!viTrans || defLoc === "vi" || (!post.isNewTranslation && resolvedLocale === "vi");

          setLocalesStatus({
            en: {
              exists: enExists,
              published: enTrans ? !!enTrans.published : (defLoc === "en" && !post.isNewTranslation ? !!post.published : false),
            },
            vi: {
              exists: viExists,
              published: viTrans ? !!viTrans.published : (defLoc === "vi" && !post.isNewTranslation ? !!post.published : false),
            },
          });

          // Check if this locale translation is new / uncreated
          const isNew = !!post.isNewTranslation;
          setIsNewTranslationDraft(isNew);

          if (isNew) {
            setTitle("");
            setDescriptionPublic("");
            setGeneratedMarkdown("");
            setBackgroundPublic("");
            publishHook.setIsPublished(false);
            if (editor) {
              editor.commands.setContent("", { emitUpdate: false });
            }
            contentAppliedKeyRef.current = `${targetPostId}::${resolvedLocale}`;
            autoSave.resetHash(`${resolvedLocale}::::`);
          } else {
            setTitle(post.title || "");
            setDescriptionPublic(post.description || "");
            publishHook.setIsPublished(!!post.published);

            const resolved = resolvePostEditorContent(post, toEditorHtml, convertBlocksToHtml);
            setGeneratedMarkdown(resolved.markdown);

            if (editor) {
              editor.commands.setContent(resolved.html, { emitUpdate: false });
              contentAppliedKeyRef.current = `${targetPostId}::${resolvedLocale}`;
            }
            autoSave.resetHash(`${resolvedLocale}::${post.title || ""}::${resolved.html}`);

            clearStudioDraft(searchParams.get("studioDraft"));
          }

          setLoadedPost(post);
        }
      } catch (err) {
        console.error("Error loading post translation:", err);
        toast.error("Failed to load translation data");
      } finally {
        if (seq === loadSeqRef.current) {
          setPageLoading(false);
        }
      }
    },
    [editor, publishHook, autoSave, editorLocale, searchParams]
  );

  // ─── Locale Tab Switcher Handler (Sprint 3) ───────────────────────────
  const handleSelectLocale = useCallback(
    async (newLocale: "en" | "vi") => {
      if (newLocale === editorLocale || switchingLocaleRef.current) return;
      switchingLocaleRef.current = true;

      try {
        // 1. Flush any pending debounced autosave before switching
        if (autoSave.hasUnsavedChanges) {
          toast.info("Saving pending changes before switching language...");
          await autoSave.save();
        }

        // 2. Clear editor content temporarily to prevent stale content flash
        setTitle("");
        if (editor) {
          editor.commands.setContent("");
        }

        // 3. Switch locale state
        setEditorLocale(newLocale);
        useLanguageStore.getState().setLang(newLocale);

        // 4. Update URL query params without full reload
        const currentParams = new URLSearchParams(window.location.search);
        currentParams.set("locale", newLocale);
        router.replace(`${pathname}?${currentParams.toString()}`, { scroll: false });

        // 5. If we have an active post ID, load the target locale
        const currentPostId = searchParams.get("id") || postId;
        if (currentPostId) {
          await loadPostLocaleData(currentPostId, newLocale);
        }
      } finally {
        switchingLocaleRef.current = false;
      }
    },
    [editorLocale, autoSave, editor, router, pathname, searchParams, postId, loadPostLocaleData]
  );

  // Sync isNewTranslationDraft when an autosave completes
  useEffect(() => {
    if (autoSave.status === "saved" && isNewTranslationDraft) {
      setIsNewTranslationDraft(false);
      setLocalesStatus((prev) => ({
        ...prev,
        [editorLocale]: { exists: true, published: publishHook.isPublished },
      }));
    }
  }, [autoSave.status, isNewTranslationDraft, editorLocale, publishHook.isPublished]);

  const categoriesLoadedRef = useRef(false);
  const seriesLoadedRef = useRef(false);
  const metadataInFlightRef = useRef(false);

  // ─── Fetch Initial Data ──────────────────────────────────────────────

  useEffect(() => {
    const fetchPreData = async () => {
      const currentPostId = searchParams.get("id");
      const token = localStorage.getItem("access_token");
      if (!token) {
        setPageLoading(false);
        return;
      }

      const localeParam = searchParams.get("locale") as "en" | "vi" | null;
      const needsPostLoad =
        Boolean(currentPostId) &&
        (loadedLocaleRef.current?.id !== currentPostId ||
          (localeParam && loadedLocaleRef.current?.locale !== localeParam) ||
          (!localeParam && !loadedLocaleRef.current));

      if (needsPostLoad) {
        setPageLoading(true);
      }

      try {
        if (localeParam && (localeParam === "en" || localeParam === "vi")) {
          if (localeParam !== editorLocale) {
            setEditorLocale(localeParam);
          }
        }

        // Load categories + series in the background so blank/draft editor startup never blocks on metadata
        const needCategory = !categoriesLoadedRef.current;
        const needSeries = !seriesLoadedRef.current;
        if ((needCategory || needSeries) && !metadataInFlightRef.current) {
          metadataInFlightRef.current = true;
          Promise.allSettled([
            needCategory ? categoryApi.getCategories() : Promise.resolve(null),
            needSeries ? seriesApi.getSeriesByUser() : Promise.resolve(null),
          ])
            .then((results) => {
              if (needCategory && results[0].status === "fulfilled" && results[0].value?.success) {
                setCategories(results[0].value.data.categories);
                categoriesLoadedRef.current = true;
              }
              if (needSeries && results[1].status === "fulfilled" && results[1].value?.success) {
                setSeriesList(results[1].value.data.series);
                seriesLoadedRef.current = true;
              }
            })
            .finally(() => {
              metadataInFlightRef.current = false;
            });
        }

        setPostId(currentPostId);
        if (!currentPostId) {
          loadedLocaleRef.current = null;
          hasUserEditedRef.current = false;
          const draftToken = searchParams.get("studioDraft");
          try {
            const studioDraftRaw = getStudioDraftRaw(draftToken);
            if (studioDraftRaw) {
              const draft = JSON.parse(studioDraftRaw);
              if (draft.title) setTitle(draft.title);
              if (draft.description) setDescriptionPublic(draft.description);
              if (draft.category) setCategoryPublic(draft.category);
              if (draft.image || draft.hero?.image?.src) {
                setImagePublic(draft.image || draft.hero?.image?.src || null);
                setCoverCredit(getCoverCredit(draft.hero?.image));
              }
              if (draft.seo) setLoadedSeo(draft.seo);
              if (draft.aiContext) setGeneratedAiContext(draft.aiContext);
              const resolved = resolvePostEditorContent(draft, toEditorHtml, convertBlocksToHtml);
              if (resolved.markdown) setGeneratedMarkdown(resolved.markdown);
              setLoadedPost(draft);
              if (editor && resolved.html) {
                const draftKey = `${draft._id || draft.title}::${localeParam || editorLocale}`;
                editor.commands.setContent(resolved.html, { emitUpdate: false });
                contentAppliedKeyRef.current = draftKey;
                clearStudioDraft(draftToken);
              }
              setPageLoading(false);
              return;
            }
          } catch (e) {
            console.warn("[EditorShell] Error loading content_studio_draft:", e);
          }

          setTitle("");
          setDescriptionPublic("");
          setCategoryPublic("");
          setSeriesPublic("");
          setImagePublic(null);
          setCoverCredit(null);
          setBackgroundPublic("");
          setLoadedPost(null);
          setLoadedSeo(null);
          setIsNewTranslationDraft(false);
          setLocalesStatus({});
          setGeneratedMarkdown("");
          setGeneratedAiContext(null);
          publishHook.setIsPublished(false);
          setActiveSidePanel(null);
          aiPlanner.clear();
          try {
            localStorage.removeItem("ai_planner_last_outline");
          } catch {}
          if (editor) {
            editor.commands.setContent("", { emitUpdate: false });
            contentAppliedKeyRef.current = "";
          }
          autoSave.resetHash(`${editorLocale}::::`);
          setPageLoading(false);
          return;
        }

        if (
          loadedLocaleRef.current?.id !== currentPostId ||
          (localeParam && loadedLocaleRef.current?.locale !== localeParam) ||
          (!localeParam && !loadedLocaleRef.current)
        ) {
          if (loadedLocaleRef.current?.id !== currentPostId) {
            publishHook.setIsPublished(false);
            contentAppliedKeyRef.current = "";
          }
          await loadPostLocaleData(currentPostId, localeParam || undefined);
        }
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setPageLoading(false);
      }
    };
    fetchPreData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, pathname]);

  // ─── AI Image Gen Integration ─────────────────────────────────────────

  const handleImageGenerated = (media: MediaAsset) => {
    const image = mediaAssetToImage(media);
    addImage({ ...image, alt: image.alt || media.description || "" }, { type: "cursor" });
    setActiveSidePanel(null);
  };

  const handleImageEdited = (media: MediaAsset) => {
    if (!editor) return;
    const image = mediaAssetToImage(media);
    if (imageEditTarget && swapEditedImage(editor, imageEditTarget, image)) {
      trackImageUsage(image.mediaId);
      toast.success(t("editor.image.edited_swapped"));
    } else {
      // The edited asset's own alt is a label such as "Cropped — photo.png"
      addImage({ ...image, alt: sourceAssetToEdit?.altText || "" }, { type: "cursor" });
    }
    setActiveSidePanel(null);
    setSourceAssetToEdit(null);
    setImageEditTarget(null);
  };

  const handleInsertDiagram = (mermaidCode: string) => {
    if (!editor) return;
    const { schema } = editor;
    const block = schema.nodes.codeBlock.create(
      { language: "mermaid" },
      mermaidCode ? schema.text(mermaidCode) : null,
    );
    editor.view.dispatch(placeBlockAtCursor(editor.state, block).tr.scrollIntoView());
    editor.view.focus();
    setActiveSidePanel(null);
  };

  // ─── AI Image Modal Integration ─────────────────────────────────────────

  const handleOpenAiImageModal = useCallback((suggestion?: VisualSuggestionInput) => {
    const ctx = extractEditorContextForAiImage(editor, suggestion, {
      title,
      category: categoryPublic,
    });
    setAiImageContext({
      prompt: ctx.suggestedPrompt,
      heading: ctx.heading,
      sourceContext: ctx.contextSnippet,
      suggestedAlt: ctx.suggestedAlt,
      visualSuggestion: ctx.visualSuggestion,
      visualType: ctx.visualIntent,
      visualIntent: ctx.visualIntent,
      confidence: ctx.confidence,
      recommendationReason: ctx.recommendationReason,
      recommendedPreset: ctx.recommendedPreset,
      recommendedRatio: ctx.recommendedRatio,
      contextType: ctx.contextType,
    });
    setIsAiImageModalOpen(true);
  }, [editor, title, categoryPublic]);

  const handleInsertAIImage = (asset: GeneratedIllustrationAsset, customAlt?: string, customCaption?: string) => {
    if (!editor) return;
    addImage(
      {
        src: asset.url,
        alt: customAlt || asset.alt || asset.prompt || "AI generated illustration",
        mediaId: asset._id,
        caption: customCaption,
        author: asset.author,
        attributionUrl: asset.attributionUrl,
        provider: asset.sourceProvider,
      },
      { type: "cursor" },
    );

    // Telemetry: ai_image_inserted
    trackAiImageTelemetry("ai_image_inserted", {
      heading: aiImageContext.heading,
      intent: aiImageContext.visualIntent,
      postId: postId || undefined,
      contextType: aiImageContext.contextType,
    });

    setIsAiImageModalOpen(false);
    autoSave.markDirty();
    toast.success("AI Image inserted into editor!");
  };

  // ─── HTML Mode ────────────────────────────────────────────────────────

  const applyHtml = () => {
    if (editor) {
      editor.commands.setContent(rawHtml);
      setMode("visual");
    }
  };

  /** From the publish drawer: shows an image or an empty image slot in the article. */
  const showImageInArticle = (image: ArticleImage) => {
    if (!editor) return;
    setPublishDrawerOpen(false);
    if (mode === "html") applyHtml();
    else setMode("visual");
    // Wait until the drawer is gone and the article is back on screen
    setTimeout(() => {
      const pos = image.src ? findImagePos(editor.state.doc, image.pos, image.src) : image.pos;
      if (pos === null || !editor.state.doc.nodeAt(pos)) return;
      editor.chain().focus(undefined, { scrollIntoView: false }).setNodeSelection(pos).run();
      const element = editor.view.nodeDOM(pos);
      if (element instanceof HTMLElement) element.scrollIntoView({ block: "center" });
    }, 100);
  };

  const toggleHtmlMode = () => {
    if (mode !== "html") {
      if (editor) {
        setRawHtml(formatHtml(editor.getHTML()));
      }
      setMode("html");
    } else {
      applyHtml();
    }
  };

  // ─── Block Insert ────────────────────────────────────────────────────

  const insertElementAtPosition = (type: string) => {
    if (!editor) return;
    const position = editor.state.doc.content.size;

    switch (type) {
      case "paragraph":
        editor
          .chain()
          .focus()
          .insertContentAt(position, "<p>Type your paragraph here</p>")
          .run();
        break;
      case "heading1":
        editor
          .chain()
          .focus()
          .insertContentAt(position, "<h1>Heading 1</h1>")
          .run();
        break;
      case "heading2":
        editor
          .chain()
          .focus()
          .insertContentAt(position, "<h2>Heading 2</h2>")
          .run();
        break;
      case "heading3":
        editor
          .chain()
          .focus()
          .insertContentAt(position, "<h3>Heading 3</h3>")
          .run();
        break;
      case "image":
        setImageTarget({ type: "cursor" });
        setShowImageUpload(true);
        break;
      case "link": {
        setLinkInsertPos(position);
        setShowLinkModal(true);
        break;
      }
      case "blockquote":
        editor
          .chain()
          .focus()
          .insertContentAt(
            position,
            "<blockquote>Add a quote here</blockquote>",
          )
          .run();
        break;
      case "codeBlock":
        editor
          .chain()
          .focus()
          .insertContentAt(
            position,
            "<pre><code>// insert code here</code></pre>",
          )
          .run();
        break;
      case "callout":
        editor
          .chain()
          .focus()
          .insertContentAt(
            position,
            "<blockquote><p><strong>Note:</strong> Add your callout content here.</p></blockquote>",
          )
          .run();
        break;
      case "takeaway":
        editor
          .chain()
          .focus()
          .insertContentAt(
            position,
            "<blockquote><p><strong>Key Takeaway:</strong> Summarize the single most important insight readers should remember from this section.</p></blockquote>",
          )
          .run();
        break;
      case "faq":
        editor
          .chain()
          .focus()
          .insertContentAt(
            position,
            "<p><strong>Q: What is your question?</strong></p><p>A: Your answer goes here.</p>",
          )
          .run();
        break;
      case "comparison":
        editor
          .chain()
          .focus()
          .insertContentAt(
            position,
            "<table><tr><th>Criteria</th><th>Option A</th><th>Option B</th></tr><tr><td>Performance</td><td>Baseline</td><td>Faster</td></tr><tr><td>Cost</td><td>Lower</td><td>Higher</td></tr><tr><td>Best For</td><td>Budget builds</td><td>Long-term upgrades</td></tr></table>",
          )
          .run();
        break;
      case "pros_cons":
        editor
          .chain()
          .focus()
          .insertContentAt(
            position,
            "<table><tr><th>Strengths (Pros)</th><th>Trade-offs (Cons)</th></tr><tr><td>Clear real-world advantage</td><td>Key limitation or cost</td></tr><tr><td>Easy to adopt</td><td>Compatibility caveat</td></tr></table>",
          )
          .run();
        break;
      case "cta":
        editor
          .chain()
          .focus()
          .insertContentAt(
            position,
            "<p><strong>🚀 Get Started Today</strong></p><p>Take the next step. <a href=\"#\">Click here to learn more</a>.</p>",
          )
          .run();
        break;
      case "product_embed":
        setShowProductModal(true);
        break;
    }
  };

  // ─── Image Upload Handlers ───────────────────────────────────────────

  const handleMediaSelected = (media: MediaAsset) => {
    if (selectingSourceForEdit) {
      setSourceAssetToEdit(media);
      setImageEditTarget(null);
      setSelectingSourceForEdit(false);
      setShowImageUpload(false);
      return;
    }

    if (imageTarget) addImage(mediaAssetToImage(media), imageTarget);
    setShowImageUpload(false);
    setImageTarget(null);
  };

  const handleImageUploadedPublic = (image: CoverImage) => {
    setShowImageUpload(false);
    setImageTarget(null);
    setImagePublic(typeof image === "string" ? image : image?._id || image?.url || null);
    setCoverCredit(getCoverCredit(image));
  };

  // ─── Series ──────────────────────────────────────────────────────────

  const createNewSeriesHandler = async (name: string) => {
    const res = await seriesApi.createSeries({ newSeries: name });
    if (res.success) {
      setSeriesList((prev) => [...prev, res.data.data]);
      toast.success("New series created successfully!");
    } else {
      toast.error(res.message || "Error creating series");
    }
  };

  // ─── Publish ─────────────────────────────────────────────────────────

  const onPublishHandle = async () => {
    if (hasPendingImageUploads(editor)) {
      toast.error(t("editor.image.publish_wait"));
      return;
    }
    // Always flush any pending edits (or create draft if not yet saved) before publishing
    let targetPostId = postId;
    if (!targetPostId || autoSave.hasUnsavedChanges) {
      const saveResult = await autoSave.save();
      if (!saveResult || saveResult.outcome === "error") {
        return;
      }
      if (saveResult.postId) {
        targetPostId = saveResult.postId;
      }
    }

    if (!targetPostId) {
      toast.error("Post must be saved before publishing.");
      return;
    }

    const success = await publishHook.publish({
      postId: targetPostId,
      locale: editorLocale,
      title: title,
      content: getHTML(),
      description: descriptionPublic,
      image: imagePublic && coverCredit ? { url: imagePublic, ...coverCredit } : imagePublic,
      background: backgroundPublic,
      series: seriesPublic,
      category: categoryPublic,
    });

    if (success) {
      setPublishDrawerOpen(false);
      // Auto-hide and reset AI Planner side panel upon publish completion
      setActiveSidePanel(null);
      aiPlanner.clear();
      try {
        localStorage.removeItem("ai_planner_last_outline");
      } catch {}
      setLocalesStatus((prev) => ({
        ...prev,
        [editorLocale]: { exists: true, published: true },
      }));
      setIsNewTranslationDraft(false);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("refresh-post-list"));
      }
    }
  };

  const handleUnpublish = async () => {
    if (!postId) return;
    const success = await publishHook.unpublish(editorLocale);
    if (success) {
      setLocalesStatus((prev) => ({
        ...prev,
        [editorLocale]: { ...prev[editorLocale], exists: true, published: false },
      }));
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("refresh-post-list"));
      }
    }
  };

  const handleHeaderPublish = async () => {
    if (!title.trim()) {
      toast.error("Please enter a title before publishing.");
      return;
    }
    if (!postId) {
      toast.info("Saving draft before publishing...");
      const saveResult = await autoSave.save();
      if (!saveResult || saveResult.outcome === "error" || !saveResult.postId) {
        return;
      }
    }
    setPublishDrawerOpen(true);
  };

  // ─── Title Change ────────────────────────────────────────────────────

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (postId) {
      autoSave.markDirty();
    }
  };

  // ─── Post List Navigation ───────────────────────────────────────────

  const handleSelectPost = useCallback(
    (selectedPostId: string | null) => {
      if (selectedPostId) {
        if (selectedPostId === postId) return;
        router.push(`/create?id=${selectedPostId}`);
      } else {
        // Immediate clean reset for new post creation
        setTitle("");
        setDescriptionPublic("");
        setCategoryPublic("");
        setSeriesPublic("");
        setImagePublic(null);
        setBackgroundPublic("");
        setLoadedPost(null);
        setLoadedSeo(null);
        hasUserEditedRef.current = false;
        setIsNewTranslationDraft(false);
        setLocalesStatus({});
        setGeneratedMarkdown("");
        setGeneratedAiContext(null);
        publishHook.setIsPublished(false);
        setActiveSidePanel(null);
        aiPlanner.clear();
        try {
          localStorage.removeItem("ai_planner_last_outline");
        } catch {}
        if (editor) {
          editor.commands.setContent("", { emitUpdate: false });
          contentAppliedKeyRef.current = "";
        }
        autoSave.resetHash(`${editorLocale}::::`);
        loadedLocaleRef.current = null;
        setPostId(null);
        router.push(`/create`);
      }
    },
    [router, postId, editor, publishHook, autoSave, editorLocale, aiPlanner],
  );

  // ─── AI Writer Stream Integration ────────────────────────────────────

  const handleStartWriting = async (instructions: string) => {
    if (!aiPlanner.outline) return;

    // 1. Update Title automatically based on plan
    const generatedTitle = aiPlanner.outline.title;
    handleTitleChange(generatedTitle);

    // 2. Clear editor content
    setContent("");
    if (editor) {
      editor.commands.setContent("");
    }

    let accumulatedMarkdown = "";
    let lastFlushTs = 0;
    let flushTimer: ReturnType<typeof setTimeout> | null = null;
    const STREAM_FLUSH_INTERVAL_MS = 120;

    const flushStreamToEditor = () => {
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      if (editor) {
        const html = toEditorHtml(accumulatedMarkdown);
        editor.commands.setContent(html, { emitUpdate: false });
      }
      lastFlushTs = Date.now();
    };

    // 3. Trigger writing stream call
    await aiPlanner.writeStream(
      {
        additionalInstructions: instructions,
        language: editorLocale,
        userPreference: "",
      },
      (chunk) => {
        accumulatedMarkdown += chunk;
        const elapsed = Date.now() - lastFlushTs;
        if (elapsed >= STREAM_FLUSH_INTERVAL_MS) {
          flushStreamToEditor();
        } else if (!flushTimer) {
          flushTimer = setTimeout(flushStreamToEditor, STREAM_FLUSH_INTERVAL_MS - elapsed);
        }
      },
      async () => {
        flushStreamToEditor();
        toast.success("Article compiled successfully!");
        setGeneratedMarkdown(accumulatedMarkdown);
        const wCount = accumulatedMarkdown.split(/\s+/).filter(Boolean).length;
        setGeneratedAiContext({
          plannerOutput: aiPlanner.outline,
          writerOutput: {
            wordCount: wCount,
            estimatedReadingTime: Math.max(1, Math.ceil(wCount / 225)),
          },
        });
        // Run review modal enhancement pipeline
        enhancementReview.runEnhancementPipeline(accumulatedMarkdown, postId || undefined);
        autoSave.markDirty();
      }
    );
  };

  // ─── AI-Assisted Translation Integration (Sprint 4) ──────────────────
  const {
    isTranslating,
    showTranslateConfirmModal,
    setShowTranslateConfirmModal,
    executeTranslation,
    handleTranslateFromSource,
  } = useEditorTranslation({
    postId,
    editorLocale,
    editor,
    title,
    language,
    t,
    onApplyTitle: handleTitleChange,
    onApplyDescription: setDescriptionPublic,
    onApplyMarkdown: setGeneratedMarkdown,
    onMarkDirty: autoSave.markDirty,
    onSave: autoSave.save,
  });

  // ─── Sprint 4 Advisory Research, Fact-Check & AEO View Model ─────────
  const sprint4ReviewModel = useMemo(
    () => buildSprint4ReviewViewModel(generatedAiContext),
    [generatedAiContext]
  );

  // ─── Render ──────────────────────────────────────────────────────────

  return (
    <EditorProvider editor={editor}>
      <div className="min-h-screen bg-editor-bg flex flex-col h-screen w-full max-w-full overflow-x-hidden relative">
        {pageLoading && (
          <div className="absolute inset-0 z-50 bg-[var(--color-editor-bg)]/85 backdrop-blur-xs flex items-center justify-center">
            <div className="flex flex-col items-center gap-4 animate-[fade-in_0.2s_ease-out]">
              <div className="w-8 h-8 border-2 border-[var(--color-editor-accent)] border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-[var(--color-editor-muted)]">
                Loading editor...
              </p>
            </div>
          </div>
        )}
        <Instruction />

        {/* Sticky header (hidden in Focus Mode for distraction-free writing) */}
        {!focusMode ? (
          <EditorHeader
            isEditMode={!!postId}
            isPublished={!!postId && publishHook.isPublished}
            previewMode={mode === "preview"}
            onTogglePreview={() =>
              setMode((prev) => (prev === "preview" ? "visual" : "preview"))
            }
            htmlMode={mode === "html"}
            onToggleHtmlMode={toggleHtmlMode}
            onSave={() => autoSave.save()}
            onPublish={handleHeaderPublish}
            onTogglePostList={handleTogglePostList}
            postListOpen={postListOpen}
            saveStatus={autoSave.status === "conflict" ? "error" : autoSave.status}
            onRetrySave={() => autoSave.retry()}
            hasTitle={!!title.trim()}
            onToggleAIPlanner={() => togglePanel("planner")}
            aiPlannerOpen={aiPlannerOpen}
            onToggleAIImageGen={() => togglePanel("image-gen")}
            aiImageGenOpen={aiImageGenOpen}
            onToggleAIImageEdit={() => togglePanel("image-edit")}
            aiImageEditOpen={aiImageEditOpen}
            onToggleAIDiagram={() => togglePanel("diagram")}
            aiDiagramOpen={aiDiagramOpen}
            onToggleSEO={() => togglePanel("seo")}
            seoOpen={seoOpen}
            onOpen1ClickAI={() => setIs1ClickAIModalOpen(true)}
            onOpenBatchVisuals={() => setIsBatchVisualsModalOpen(true)}
            activeLocale={editorLocale}
            onSelectLocale={handleSelectLocale}
            localesStatus={localesStatus}
            onTranslateFromSource={postId && localesStatus[editorLocale === "vi" ? "en" : "vi"]?.exists ? () => handleTranslateFromSource(false) : undefined}
            isTranslating={isTranslating}
            focusMode={focusMode}
            onToggleFocusMode={() => setFocusMode((v) => !v)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setFocusMode(false)}
            className="fixed top-4 right-5 z-50 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--color-editor-surface)]/85 hover:bg-[var(--color-editor-surface)] text-[var(--color-editor-secondary)] hover:text-[var(--color-editor-text)] border border-[var(--color-editor-border)]/70 shadow-sm backdrop-blur-md opacity-50 hover:opacity-100 transition-all cursor-pointer"
            title="Exit Focus Mode (Esc)"
          >
            <Minimize2 size={13} />
            <span>Exit Focus</span>
          </button>
        )}

        {/* Active AI Translation Loading Bar */}
        {isTranslating && (
          <div className="sticky top-14 z-30 w-full h-1 bg-amber-500/15 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-amber-500 via-purple-500 to-amber-400 w-1/2 animate-[shimmer_1.5s_infinite] bg-[length:200%_100%]" />
          </div>
        )}

        {/* Main Editor Wrapper with side-by-side post menu, outline, editor & AI planning */}
        <div className="flex-1 flex relative w-full overflow-hidden">
          {/* Post list panel (left bar) */}
          {!focusMode && (
            <PostListPanel
              isOpen={postListOpen}
              onClose={handleClosePostList}
              activePostId={postId}
              onSelectPost={handleSelectPost}
              locale={editorLocale}
              currentTitle={title}
            />
          )}

          {/* Sticky Left Outline Navigation ("Xem nhanh") — only renders aside when headings exist */}
          {!focusMode && mode === "visual" && (
            <StickyOutlineNav
              asAside
              html={outlineHtml}
              outlinePlan={aiPlanner.outline?.outline}
              className={postListOpen ? "hidden 2xl:block" : "hidden xl:block"}
            />
          )}

          {/* Main editor area */}
          <main className="flex-1 h-full min-w-0 overflow-y-auto custom-scrollbar flex flex-col items-center">
            {/* Subtle sticky formatting bar above the page in visual mode (hidden in Focus Mode) */}
            {!focusMode && mode === "visual" && editor && !isTranslating && (
              <div className="sticky top-0 z-20 w-full flex justify-center py-2.5 px-4 bg-[var(--color-editor-bg)]/85 backdrop-blur-md border-b border-[var(--color-editor-border)]/40">
                <Toolbar
                  editor={editor}
                  onInsertProduct={() => setShowProductModal(true)}
                />
              </div>
            )}

            <div
              className={`w-full flex flex-col min-h-full flex-1 transition-all duration-200 ${
                mode === "preview"
                  ? "max-w-7xl px-2 sm:px-4 md:px-6 py-4"
                  : focusMode
                    ? "max-w-3xl px-6 sm:px-10 py-12 sm:py-16"
                    : "max-w-3xl px-4 sm:px-8 py-8 sm:py-10"
              }`}
            >
              {/* Quick access shelf to author's previous posts & drafts (only in non-preview, non-focus mode) */}
              {!focusMode && mode !== "preview" && (
                <RecentPostsSection
                  activePostId={postId}
                  onSelectPost={handleSelectPost}
                  onOpenSidebar={() => setPostListOpen(true)}
                  locale={editorLocale}
                />
              )}

              {/* Subtle Content Studio Helper for Blank Posts */}
              {!focusMode && mode !== "preview" && !postId && (!title || title.trim() === "") && (
                <div className="mb-6 px-4 py-3 rounded-xl border border-[var(--color-editor-border)]/70 bg-[var(--color-editor-elevated)]/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-[fade-in_0.25s_ease-out]">
                  <p className="text-xs text-[var(--color-editor-secondary)]">
                    {t("editor.ai_banner.description", "Start writing freely below, or draft an outline first in Content Studio.")}
                  </p>
                  <Link
                    href="/management/content-studio"
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--color-editor-text)] bg-[var(--color-editor-surface)] hover:bg-[var(--color-editor-elevated)] border border-[var(--color-editor-border)] transition-colors cursor-pointer shrink-0"
                  >
                    <Sparkles size={13} className="text-[var(--color-editor-accent)]" />
                    <span>{t("editor.ai_banner.button", "Open Content Studio")}</span>
                  </Link>
                </div>
              )}

              {/* Sprint 4 Advisory Grounding, Fact-Check & AEO Status Banner */}
              {mode !== "preview" && sprint4ReviewModel.hasAnySprint4Data && (
                <div
                  className={`mb-5 p-3.5 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-[fade-in_0.2s_ease-out] ${
                    sprint4ReviewModel.reviewRequired
                      ? "border-amber-500/35 bg-amber-500/10"
                      : "border-emerald-500/30 bg-emerald-500/10"
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    {sprint4ReviewModel.reviewRequired ? (
                      <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
                    ) : (
                      <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5 sm:mt-0" />
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[var(--color-editor-text)]">
                          {sprint4ReviewModel.reviewRequired
                            ? "Editorial Review Required Before Publishing"
                            : "AI Grounding & Advisory Review Attached"}
                        </span>
                        {sprint4ReviewModel.factCheck.available && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full border border-[var(--color-editor-border)] bg-[var(--color-editor-bg)] text-[var(--color-editor-text)] font-medium">
                            Fact-Check: {sprint4ReviewModel.factCheck.counts.supported}/
                            {sprint4ReviewModel.factCheck.counts.total} supported
                            {sprint4ReviewModel.factCheck.attentionCount > 0
                              ? ` • ${sprint4ReviewModel.factCheck.attentionCount} need review`
                              : ""}
                          </span>
                        )}
                        {sprint4ReviewModel.aeo.available &&
                          sprint4ReviewModel.aeo.overallScore !== null && (
                            <span
                              title={sprint4ReviewModel.aeo.disclaimer}
                              className="text-[11px] px-2 py-0.5 rounded-full border border-[var(--color-editor-border)] bg-[var(--color-editor-bg)] text-[var(--color-editor-text)] font-medium"
                            >
                              AEO Heuristic: {sprint4ReviewModel.aeo.overallScore}/100
                            </span>
                          )}
                        {sprint4ReviewModel.research.available && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full border border-[var(--color-editor-border)] bg-[var(--color-editor-bg)] text-[var(--color-editor-text)] font-medium">
                            Sources: {sprint4ReviewModel.research.retrievedCount}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--color-editor-muted)]">
                        Draft remains unpublished until manual approval. AEO scores are structural heuristics and do not verify factual truth.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => togglePanel("ai-review")}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--color-editor-bg)] hover:bg-[var(--color-editor-elevated)] text-[var(--color-editor-text)] border border-[var(--color-editor-border)] focus-visible:ring-2 focus-visible:ring-[var(--color-editor-accent)] transition-all shrink-0 cursor-pointer"
                  >
                    {aiReviewOpen ? "Hide AI Review" : "Inspect Findings"}
                  </button>
                </div>
              )}

              {/* Translation Creation Notice Banner (Sprint 3 & 4) */}
              {mode !== "preview" && isNewTranslationDraft && (
                <div className="mb-6 p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-[fade-in_0.2s_ease-out]">
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-amber-500/20 text-amber-800 dark:text-amber-300 shrink-0 mt-0.5">
                      <Languages className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-semibold text-sm sm:text-base text-amber-950 dark:text-amber-100 flex items-center gap-2">
                        {t("editor.banner.new_translation_draft", { locale: editorLocale === "vi" ? (language === "vi" ? "Tiếng Việt (VI)" : "Vietnamese (VI)") : (language === "vi" ? "Tiếng Anh (EN)" : "English (EN)") })}
                        <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-900 dark:text-amber-300 font-medium">{t("editor.banner.uncreated")}</span>
                      </div>
                      <p className="text-xs text-amber-900 dark:text-amber-300/80 mt-1">
                        {t("editor.banner.uncreated_desc", { source: editorLocale === "vi" ? (language === "vi" ? "Tiếng Anh" : "English") : (language === "vi" ? "Tiếng Việt" : "Vietnamese") })}
                      </p>
                    </div>
                  </div>

                  {postId && localesStatus[editorLocale === "vi" ? "en" : "vi"]?.exists && (
                    <button
                      type="button"
                      onClick={() => handleTranslateFromSource(false)}
                      disabled={isTranslating}
                      className={`relative overflow-hidden flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all shadow-md shrink-0 cursor-pointer ${
                        isTranslating
                          ? "bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-slate-950 shadow-amber-500/25 ring-2 ring-amber-400/50 cursor-wait animate-pulse"
                          : "bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950"
                      }`}
                    >
                      {isTranslating && (
                        <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full animate-[shimmer_1.5s_infinite]" />
                      )}
                      {isTranslating ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-950 shrink-0" />
                          <span className="font-bold">{t("editor.banner.translating")}</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5 text-slate-950" />
                          <span>{t("editor.banner.translate_with_ai", { source: editorLocale === "vi" ? "EN" : "VI" })}</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}

              {/* Main content: If translating, show the rich TranslationLoadingEffect page state! */}
              {isTranslating ? (
                <TranslationLoadingEffect
                  sourceLocale={editorLocale === "vi" ? "en" : "vi"}
                  targetLocale={editorLocale}
                />
              ) : (
                <>
                  {/* Title input (only in editing modes, as LivePreviewSystem renders the article title in context) */}
                  {mode !== "preview" && (
                    <>
                      <EditorTitle
                        value={title}
                        onChange={handleTitleChange}
                        placeholder="Untitled"
                      />
                      <div className="h-5" />
                    </>
                  )}

            {/* Editor content area */}
            <EditorErrorBoundary>
              {mode === "html" ? (
                /* HTML mode */
                <div className="animate-[fade-in_0.15s_ease-out]">
                  <HtmlEditor
                    editor={editor}
                    setRawHtml={setRawHtml}
                    rawHtml={rawHtml}
                  />
                  <div className="flex justify-end mt-4">
                    <button
                      onClick={applyHtml}
                      className="px-4 py-2 text-sm font-medium bg-[var(--color-editor-accent)] text-white rounded-lg hover:bg-[var(--color-editor-accent-hover)] transition-all duration-150 cursor-pointer"
                    >
                      Apply HTML
                    </button>
                  </div>
                </div>
              ) : mode === "preview" ? (
                /* Dynamic Viewport and Theme Preview System */
                <LivePreviewSystem html={getHTML()} title={title} />
              ) : (
                /* Visual editor */
                <div className="animate-[fade-in_0.15s_ease-out] relative">
                  {/* Editor canvas */}
                  <EditorCanvas editor={editor} locale={editorLocale} />

                  {/* Contextual AI Assist Bubble Menu */}
                  {editor && (
                    <EditorBubbleCopilot
                      editor={editor}
                      mode={mode}
                      editorLocale={editorLocale}
                      title={title}
                      category={categoryPublic}
                      onOpenAiImageModal={handleOpenAiImageModal}
                    />
                  )}

                  {/* Floating Block insert button */}
                  <div
                    className={`fixed bottom-8 ${
                      activeSidePanel ? "right-[21.5rem]" : "right-8"
                    } z-30 transition-all duration-200 animate-[slide-up_0.3s_ease-out]`}
                  >
                    <BlockInsertButton onInsert={insertElementAtPosition} />
                  </div>

                  {/* Fixed Bottom-Left AI Model Selector Dock (hidden in Focus Mode) */}
                  {!focusMode && (
                    <FixedAIModelDock
                      className={postListOpen ? "lg:left-[18.5rem]" : ""}
                    />
                  )}

                  {/* Block Action Menu — hover overlay */}
                  {blockActions.hoveredBlockRect && (
                    <BlockActionMenu
                      blockRect={blockActions.hoveredBlockRect}
                      showAIActions={blockActions.hoveredHasText}
                      isAIWorking={blockActions.isAIWorking}
                      aiActionLabel={blockActions.aiActionLabel}
                      onMoveUp={blockActions.moveHoveredUp}
                      onMoveDown={blockActions.moveHoveredDown}
                      onDuplicate={blockActions.duplicateHovered}
                      onDelete={blockActions.deleteHovered}
                      onRewrite={blockActions.rewriteBlock}
                      onShorten={blockActions.shortenBlock}
                      onExpand={blockActions.expandBlock}
                      onMouseEnter={blockActions.cancelHide}
                      onMouseLeave={blockActions.scheduleHide}
                    />
                  )}
                </div>
              )}
            </EditorErrorBoundary>

            {/* Writer metrics + Human-Voice Quality Gate */}
            <WriterMetricsBar
              wordCount={metrics.wordCount}
              charCount={metrics.characterCount}
              readingTime={metrics.readingTime}
              humanVoiceSlot={
                mode === "visual" && editor ? (
                  <HumanVoiceBadge
                    editor={editor}
                    contentVersion={metrics.characterCount + metrics.wordCount}
                    editorLocale={editorLocale}
                    category={categoryPublic}
                  />
                ) : undefined
              }
            />
          </>
        )}
            </div>
          </main>

          {/* Exclusive right-side panels */}
          {!focusMode && (
            <EditorSidePanels
              activeSidePanel={activeSidePanel}
            onClosePanel={() => setActiveSidePanel(null)}
            editor={editor}
            editorLocale={editorLocale}
            title={title}
            description={descriptionPublic}
            metrics={metrics}
            aiPlanner={aiPlanner}
            onApplyTitle={(t) => handleTitleChange(t)}
            onStartWriting={handleStartWriting}
            onImageGenerated={handleImageGenerated}
            sourceAssetToEdit={sourceAssetToEdit}
            onSelectSourceForEdit={() => {
              setSelectingSourceForEdit(true);
              setShowImageUpload(true);
            }}
            onImageEdited={handleImageEdited}
            onCancelImageEdit={() => {
              setSourceAssetToEdit(null);
              setImageEditTarget(null);
              setSelectingSourceForEdit(false);
              setActiveSidePanel(null);
            }}
            onInsertDiagram={handleInsertDiagram}
            assetPickerContext={assetPickerContext}
            onCloseAssetPicker={() => {
              setActiveSidePanel(null);
              setAssetPickerContext(null);
            }}
            onSelectAssetForPlaceholder={handleSelectAssetForPlaceholder}
            sprint4ReviewModel={sprint4ReviewModel}
            />
          )}
        </div>

        {/* Publish drawer */}
        {publishDrawerOpen && (
          <PublishDrawer
            isOpen={publishDrawerOpen}
            onClose={() => setPublishDrawerOpen(false)}
            onPublish={onPublishHandle}
            onUnpublish={handleUnpublish}
            notice={editor && <ImageCheckNotice editor={editor} onOpenImage={showImageInArticle} />}
            activeLocale={editorLocale}
            isPublished={!!postId && publishHook.isPublished}
            categories={categories}
            selectedCategory={categoryPublic}
            onCategoryChange={setCategoryPublic}
            seriesList={seriesList}
            selectedSeries={seriesPublic}
            onSeriesChange={setSeriesPublic}
            onCreateSeries={createNewSeriesHandler}
            description={descriptionPublic}
            onDescriptionChange={setDescriptionPublic}
            currentImage={imagePublic}
            onCoverImageUploaded={handleImageUploadedPublic}
            coverCredit={coverCredit}
            onRemoveCoverImage={() => {
              setImagePublic(null);
              setCoverCredit(null);
            }}
            background={backgroundPublic}
            onBackgroundChange={setBackgroundPublic}
            isPublishing={publishHook.isPublishing}
            initialTopic={title}
            coverQuery={getCoverQuery(generatedAiContext)}
            onAutoFillAI={async (result) => {
              if (result.title) handleTitleChange(result.title);
              if (result.markdown && editor) {
                const { html, markdown: mergedMarkdown, preservedCount } = mergeAiDraftWithExistingEditorImages(
                  result.markdown,
                  editor,
                  result.visualSuggestions || result.imageSuggestions
                );
                editor.commands.setContent(html);
                setGeneratedMarkdown(mergedMarkdown);
                if (preservedCount > 0) {
                  toast.info(`Preserved ${preservedCount} existing image${preservedCount > 1 ? "s" : ""} in article`);
                }
              }
              if (result.description) setDescriptionPublic(result.description);
              autoSave.markDirty();
              await autoSave.save();
              toast.success("AI Publisher generated content and auto-saved Draft!");
            }}
          />
        )}

        {/* Media Library modal — replaces old ImageUpload */}
        {showImageUpload && (
          <MediaLibraryModal
            isOpen={showImageUpload}
            onClose={() => {
              setShowImageUpload(false);
              setImageTarget(null);
            }}
            onSelect={handleMediaSelected}
            allowDrag={true}
            typeFilter="image"
            editorContent={editor ? editor.getText() : ""}
          />
        )}

        {/* AI Image Enhancement Review Modal */}
        {enhancementReview.reviewModalOpen && (
          <ImageEnhancementReviewModal
            isOpen={enhancementReview.reviewModalOpen}
            onClose={() => enhancementReview.setReviewModalOpen(false)}
            resolvedImages={enhancementReview.resolvedImages}
            onConfirm={enhancementReview.applyApprovedImages}
            isLoading={enhancementReview.isEnhancing}
          />
        )}

        {/* 1-Click AI Publisher Modal */}
        {is1ClickAIModalOpen && (
          <AIGenerationModal
            isOpen={is1ClickAIModalOpen}
            onClose={() => setIs1ClickAIModalOpen(false)}
            initialTopic={title}
            initialCategory={categoryPublic || "general"}
            onApplyGeneratedContent={handleApply1ClickAIPipeline}
            onAutosaveDraft={async (data) => {
              if (data.planner?.title) {
                setTitle(data.planner.title);
              }
              if (data.aiContext) {
                setGeneratedAiContext((prev) => ({
                  ...prev,
                  ...(data.aiContext || {}),
                }));
              }
              if (data.enhancedMarkdown || data.writerMarkdown) {
                setGeneratedMarkdown(data.enhancedMarkdown || data.writerMarkdown || "");
              }
              autoSave.markDirty();
              await autoSave.save();
            }}
          />
        )}

        {/* Batch Visuals Pipeline Modal (Sprint 3) */}
        {isBatchVisualsModalOpen && (
          <BatchVisualsModal
            isOpen={isBatchVisualsModalOpen}
            onClose={() => setIsBatchVisualsModalOpen(false)}
            markdown={getCurrentArticleMarkdown()}
            postId={postId || undefined}
            editor={editor}
            onOpenAiFallback={(fallbackCtx) => {
              setAiImageContext({
                prompt: `${fallbackCtx.heading} technical illustration`,
                heading: fallbackCtx.heading,
                sourceContext: fallbackCtx.heading,
                visualIntent: isVisualIntent(fallbackCtx.visualType) ? fallbackCtx.visualType : "diagram",
                recommendedPreset: "blueprint",
                recommendedRatio: "16:9",
                confidence: 0.85,
                recommendationReason: `Fallback AI generation for section "${fallbackCtx.heading}"`,
                contextType: "selection",
              });
              setIsBatchVisualsModalOpen(false);
              setIsAiImageModalOpen(true);
            }}
            onApplyResult={(updatedMarkdown) => {
              if (!editor || !updatedMarkdown) return;
              const html = toEditorHtml(updatedMarkdown);
              editor.commands.setContent(html);
              setGeneratedMarkdown(updatedMarkdown);
              autoSave.markDirty();
            }}
          />
        )}

        {/* AI Assist Image Generation Modal (Sprint 1, 2 & 3) */}
        {isAiImageModalOpen && (
          <AIImageModal
            isOpen={isAiImageModalOpen}
            onClose={() => setIsAiImageModalOpen(false)}
            initialPrompt={aiImageContext.prompt}
            heading={aiImageContext.heading}
            sourceContext={aiImageContext.sourceContext}
            visualSuggestion={aiImageContext.visualSuggestion}
            initialIntent={aiImageContext.visualIntent}
            initialConfidence={aiImageContext.confidence}
            recommendationReason={aiImageContext.recommendationReason}
            initialStyle={aiImageContext.recommendedPreset}
            initialAspectRatio={aiImageContext.recommendedRatio}
            contextType={aiImageContext.contextType}
            articleTitle={title}
            postId={postId || undefined}
            onInsert={handleInsertAIImage}
          />
        )}

        {/* Translation Overwrite Confirmation Modal */}
        <TranslateConfirmModal
          isOpen={showTranslateConfirmModal}
          language={language}
          editorLocale={editorLocale}
          onCancel={() => setShowTranslateConfirmModal(false)}
          onConfirm={() => {
            setShowTranslateConfirmModal(false);
            executeTranslation();
          }}
        />

        {/* Shop Product Embed Modal (Sprint S5 Content Commerce) */}
        {showProductModal && (
          <InsertProductModal
            isOpen={showProductModal}
            onClose={() => setShowProductModal(false)}
            onInsert={handleInsertProduct}
          />
        )}

        {/* Inline Link Insert Modal */}
        <InsertLinkModal
          isOpen={showLinkModal}
          onClose={() => {
            setShowLinkModal(false);
            setLinkInsertPos(null);
          }}
          onInsert={(cleanUrl, cleanText) => {
            if (!editor) return;
            const pos =
              typeof linkInsertPos === "number"
                ? Math.max(0, Math.min(linkInsertPos, editor.state.doc.content.size))
                : editor.state.doc.content.size;
            editor
              .chain()
              .focus()
              .insertContentAt(pos, cleanText)
              .setTextSelection({ from: pos, to: pos + cleanText.length })
              .setLink({ href: cleanUrl })
              .setTextSelection(pos + cleanText.length)
              .run();
          }}
        />
      </div>
    </EditorProvider>
  );
}
