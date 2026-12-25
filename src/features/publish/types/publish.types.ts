import type { CoverCredit } from "@/lib/utils/postImage";
import type { Category, Series, MediaAsset } from "@/features/editor/types/editor.types";

// ─── Publish State ──────────────────────────────────────────────────────────

export type PublishState =
  | "draft"
  | "publishing"
  | "published"
  | "scheduled"
  | "error";

// ─── Publish Config ─────────────────────────────────────────────────────────

export interface PublishConfig {
  postId: string;
  description: string;
  image: string | ({ url: string } & CoverCredit) | null;
  background?: string;
  series: string;
  category: string;
  locale?: "en" | "vi";
  title?: string;
  content?: string;
}

// ─── Hook Return ────────────────────────────────────────────────────────────

export interface UsePublishPostOptions {
  postId: string | null;
  isPublished: boolean;
  locale?: "en" | "vi";
}

export interface UsePublishPostReturn {
  isPublishing: boolean;
  isPublished: boolean;
  canPublish: boolean;
  validationErrors: string[];
  publish: (config: PublishConfig) => Promise<boolean>;
  unpublish: (targetLocale?: "en" | "vi") => Promise<boolean>;
  setIsPublished: (published: boolean) => void;
}

// ─── Publish Drawer Props ───────────────────────────────────────────────────

export interface PublishDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onPublish: () => Promise<void>;
  /** Categories list */
  categories: Category[];
  selectedCategory: string;
  onCategoryChange: (val: string) => void;
  /** Series list */
  seriesList: Series[];
  selectedSeries: string;
  onSeriesChange: (val: string) => void;
  onCreateSeries: (name: string) => void;
  /** Description */
  description: string;
  onDescriptionChange: (val: string) => void;
  /** Cover image */
  currentImage?: string | null;
  onCoverImageUploaded: (image: MediaAsset | any) => void;
  onRemoveCoverImage?: () => void;
  /** Hero Background */
  background?: string;
  onBackgroundChange?: (val: string) => void;
  /** Publishing in progress */
  isPublishing?: boolean;
}
