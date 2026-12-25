"use client";

import { toast } from "sonner";
import { useCallback, useEffect, useRef } from "react";
import { useMediaLibraryStore } from "../store/mediaLibraryStore";
import { mediaLibraryApi } from "../api/mediaLibrary.api";
import type {
  BrowseMediaParams,
  MediaAsset,
} from "../types/mediaLibrary.types";

// ═══════════════════════════════════════════════════════════════════
//  useMediaLibrary — orchestrates data fetching for the library
// ═══════════════════════════════════════════════════════════════════

export function useMediaLibrary(editorContent?: string) {
  const store = useMediaLibraryStore();
  const abortRef = useRef<AbortController | null>(null);

  // ─── Fetch media based on current filters ─────────────────────

  const fetchMedia = useCallback(
    async (page = 1, append = false) => {
      // Abort any in-flight request
      abortRef.current?.abort();
      abortRef.current = new AbortController();

      store.setIsLoading(true);

      try {
        let result;

        if (store.activeFilter === "online") {
          const query = store.searchQuery.trim() || "workspace";
          result = await mediaLibraryApi.semanticSearch(query, page, 30, store.sortBy);
          if (result.success) {
            if (append) {
              store.appendMedia(result.data);
            } else {
              store.setMedia(result.data);
            }
            store.setPagination({
              page,
              limit: 30,
              total: result.data.length + page * 30,
              totalPages: page + 1,
              hasMore: result.data.length === 30,
            });
          }
          store.setIsLoading(false);
          return;
        } else if (store.searchQuery.trim()) {
          // Search mode
          result = await mediaLibraryApi.search({
            q: store.searchQuery,
            page,
            limit: 30,
            sort: store.sortBy,
          });
        } else if (store.activeFilter === "suggested") {
          // Suggested mode
          result = await mediaLibraryApi.suggestImages(editorContent || "");
          if (result.success) {
            if (append) {
              store.appendMedia(result.data);
            } else {
              store.setMedia(result.data);
            }
            store.setPagination({
              page: 1,
              limit: 100,
              total: result.data.length,
              totalPages: 1,
              hasMore: false,
            });
          }
          store.setIsLoading(false);
          return;
        } else {
          // Browse mode
          const params: BrowseMediaParams = {
            page,
            limit: 30,
            sort: store.sortBy,
          };

          // Apply filters
          if (store.currentFolder) {
            params.folder = store.currentFolder;
          }
          if (store.activeFilter === "favorites") {
            params.isFavorite = true;
          }

          result = await mediaLibraryApi.browse(params);
        }

        if (result.success) {
          if (append) {
            store.appendMedia(result.data.media);
          } else {
            store.setMedia(result.data.media);
          }
          store.setPagination(result.data.pagination);
        }
      } catch {
        // AbortError is expected on rapid filter changes — ignore
      } finally {
        store.setIsLoading(false);
      }
    },
    [store.searchQuery, store.sortBy, store.currentFolder, store.activeFilter, editorContent]
  );

  // ─── Fetch folders ────────────────────────────────────────────

  const fetchFolders = useCallback(async () => {
    const result = await mediaLibraryApi.getFolders(true);
    if (result.success) {
      store.setFolders(result.data);
    }
  }, []);

  // ─── Load more (infinite scroll) ─────────────────────────────

  const loadMore = useCallback(() => {
    if (store.pagination?.hasMore && !store.isLoading) {
      fetchMedia(store.pagination.page + 1, true);
    }
  }, [store.pagination, store.isLoading, fetchMedia]);

  // ─── Refetch on filter changes ────────────────────────────────

  useEffect(() => {
    if (store.isOpen) {
      fetchMedia(1, false);
    }
  }, [
    store.isOpen,
    store.searchQuery,
    store.sortBy,
    store.currentFolder,
    store.activeFilter,
    editorContent,
  ]);

  // ─── Load folders when modal opens ────────────────────────────

  useEffect(() => {
    if (store.isOpen) {
      fetchFolders();
    }
  }, [store.isOpen]);

  // ─── Actions ──────────────────────────────────────────────────

  /** Bulk actions change the grid first, so a refused one reloads the real list. */
  const reportBulk = useCallback(
    (result: { success: boolean; message?: string }, done: string, failed: string) => {
      if (result.success) {
        toast.success(done);
      } else {
        toast.error(result.message || failed);
        fetchMedia(1, false);
      }
    },
    [fetchMedia]
  );

  const toggleFavorite = useCallback(
    async (media: MediaAsset) => {
      const newValue = !media.isFavorite;
      // Optimistic update
      store.updateMediaItem(media._id, { isFavorite: newValue });

      const result = await mediaLibraryApi.updateMetadata(media._id, {
        isFavorite: newValue,
      });
      if (result.success) {
        toast.success(newValue ? "Added to favorites" : "Removed from favorites");
      } else {
        // Revert on failure
        store.updateMediaItem(media._id, { isFavorite: !newValue });
        toast.error(result.message || "Failed to update favorites");
      }
    },
    []
  );

  const deleteMedia = useCallback(
    async (mediaId: string) => {
      const result = await mediaLibraryApi.deleteAsset(mediaId);
      if (result.success) {
        store.removeMediaItem(mediaId);
        toast.success("Image deleted");
      } else {
        toast.error(result.message || "Failed to delete the image");
      }
      return result.success;
    },
    []
  );

  const bulkDelete = useCallback(async () => {
    const ids = Array.from(store.selectedIds);
    if (ids.length === 0) return;

    // Optimistic: remove from UI
    ids.forEach((id) => store.removeMediaItem(id));
    store.clearSelection();

    const result = await mediaLibraryApi.bulkDelete(ids);
    reportBulk(result, `Deleted ${ids.length} image(s)`, "Failed to delete the images");
  }, [store.selectedIds, reportBulk]);

  const bulkMove = useCallback(
    async (folderId: string | null) => {
      const ids = Array.from(store.selectedIds);
      if (ids.length === 0) return;

      // Optimistic update
      ids.forEach((id) => store.updateMediaItem(id, { folder: folderId }));
      store.clearSelection();

      const result = await mediaLibraryApi.bulkMove({ mediaIds: ids, folderId });
      reportBulk(result, `Moved ${ids.length} image(s)`, "Failed to move the images");
      fetchFolders(); // Refresh folder counts
    },
    [store.selectedIds, fetchFolders, reportBulk]
  );

  const bulkFavorite = useCallback(
    async (isFavorite: boolean) => {
      const ids = Array.from(store.selectedIds);
      if (ids.length === 0) return;

      ids.forEach((id) => store.updateMediaItem(id, { isFavorite }));
      store.clearSelection();

      const result = await mediaLibraryApi.bulkFavorite({ mediaIds: ids, isFavorite });
      reportBulk(result, `Updated ${ids.length} favorite(s)`, "Failed to update favorites");
    },
    [store.selectedIds, reportBulk]
  );

  return {
    ...store,
    fetchMedia,
    fetchFolders,
    loadMore,
    toggleFavorite,
    deleteMedia,
    bulkDelete,
    bulkMove,
    bulkFavorite,
  };
}
