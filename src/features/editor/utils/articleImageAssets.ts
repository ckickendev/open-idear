// Gets article images into the Media Library, the only place AI editing reads from.

import { mediaLibraryApi } from "@/features/media-library/api/mediaLibrary.api";
import type { MediaAsset } from "@/features/media-library/types/mediaLibrary.types";
import { isMongoObjectId } from "./editorHtmlHelpers";
import { mediaAssetToImage, type ImageDetails } from "./editorImage";

const MAX_BYTES = 10 * 1024 * 1024; // Same limit as the backend
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];

/** Uploads a pasted or dropped file. Throws an error the author can read. */
export async function uploadArticleImage(
  file: File,
  t: (key: string) => string,
): Promise<ImageDetails> {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error(t("editor.image.bad_type"));
  if (file.size > MAX_BYTES) throw new Error(t("editor.image.too_large"));

  const res = await mediaLibraryApi.upload(file);
  const image = res.success && res.data?.media ? mediaAssetToImage(res.data.media) : null;
  if (!image?.src) throw new Error(res.message || t("editor.image.upload_failed"));
  return image;
}

/**
 * Returns the author's library asset behind an article image. Images stored
 * elsewhere (AI illustrations, stock photos, older uploads) are copied into the
 * library first. Returns null when the image cannot be copied.
 */
export async function getEditableAsset(src: string, mediaId?: string): Promise<MediaAsset | null> {
  if (mediaId && isMongoObjectId(mediaId)) {
    const found = await mediaLibraryApi.getById(mediaId);
    if (found.success && found.data?._id) return found.data;
  }
  try {
    const response = await fetch(src);
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!IMAGE_TYPES.includes(blob.type) || blob.size > MAX_BYTES) return null;
    const file = new File([blob], `article-image.${blob.type.split("/")[1]}`, { type: blob.type });
    const res = await mediaLibraryApi.upload(file);
    return res.success ? (res.data?.media ?? null) : null;
  } catch {
    return null; // The image's site does not allow copying
  }
}
